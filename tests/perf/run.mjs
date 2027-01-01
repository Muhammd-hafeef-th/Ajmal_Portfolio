/**
 * Lab performance measurements against a running production build.
 *
 *   PERF_BASE=http://localhost:3200 PERF_LABEL=after node tests/perf/run.mjs
 *   node tests/perf/compare.mjs before after
 *
 * For each page, viewport and network profile it records, in Google Chrome
 * (real codecs) with a fresh browser profile:
 *   - LCP, CLS, FCP and TTFB of a cold load (empty cache) and a warm reload
 *   - every request, grouped as document / script / css / font / image / video / other,
 *     with transferred bytes, before any scrolling and after scrolling the whole page
 *   - video requests (mp4, webm, mov, HLS manifests and segments): must be zero
 *     before playback is requested
 *   - images delivered far larger than they are displayed
 *   - the latency of one representative interaction (Event Timing: a lab stand-in for INP)
 *
 * These are laboratory numbers from one machine, not field (real-user) data.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const BASE = process.env.PERF_BASE || "http://localhost:3200";
const LABEL = process.env.PERF_LABEL || "run";
const OUT = path.join(ROOT, "tests/perf/output");
const RUNS = Number(process.env.PERF_RUNS) || 3;

const PAGES = (process.env.PERF_PAGES || "/,/projects,/projects/the-courtyard-residence,/about").split(",");

const VIEWPORTS = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
};
// "slow": a fast-3G-like link with a 4× slower CPU; "fast": no throttling.
const PROFILES = {
  fast: null,
  slow: { latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8, cpu: 4 },
};

const VIDEO_RE = /\.(mp4|webm|mov|m4v|m3u8|ts|m4s|mpd)(\?|$)|\/video\/upload\/(?!.*\.(jpe?g|png|webp|avif)(\?|$))/i;

function kindOf(type, url, mime) {
  if (VIDEO_RE.test(url) || /^video\/|mpegurl|dash\+xml/i.test(mime || "")) return "video";
  if (type === "Document") return "document";
  if (type === "Script") return "script";
  if (type === "Stylesheet") return "css";
  if (type === "Font") return "font";
  if (type === "Image" || /^image\//.test(mime || "")) return "image";
  return "other";
}

const median = (xs) => {
  const s = xs.filter((x) => typeof x === "number").sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)] : null;
};

async function measure(browser, url, vpName, profileName) {
  const context = await browser.newContext({ ...VIEWPORTS[vpName] });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  const profile = PROFILES[profileName];
  if (profile) {
    await cdp.send("Network.emulateNetworkConditions", { offline: false, ...profile });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
  }

  const requests = new Map();
  let phase = "initial";
  cdp.on("Network.requestWillBeSent", (e) => {
    if (!requests.has(e.requestId)) requests.set(e.requestId, { url: e.request.url, type: e.type, phase, bytes: 0, status: 0, mime: "", cached: false });
  });
  cdp.on("Network.responseReceived", (e) => {
    const r = requests.get(e.requestId);
    if (r) Object.assign(r, { status: e.response.status, mime: e.response.mimeType, cached: e.response.fromDiskCache || e.response.fromPrefetchCache || false, type: e.type || r.type });
  });
  cdp.on("Network.loadingFinished", (e) => {
    const r = requests.get(e.requestId);
    if (r) r.bytes = e.encodedDataLength;
  });

  await page.addInitScript(() => {
    window.__perf = { lcp: 0, cls: 0, fcp: 0, events: [] };
    new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__perf.lcp = e.startTime))).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) =>
      l.getEntries().forEach((e) => {
        if (!e.hadRecentInput) window.__perf.cls += e.value;
      }),
    ).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => e.name === "first-contentful-paint" && (window.__perf.fcp = e.startTime))).observe({ type: "paint", buffered: true });
    new PerformanceObserver((l) => l.getEntries().forEach((e) => e.interactionId && window.__perf.events.push(e.duration))).observe({ type: "event", buffered: true, durationThreshold: 16 });
  });

  const result = { url, viewport: vpName, profile: profileName };
  const read = async () => {
    // LCP is final once the page has been interacted with or hidden; read what was observed.
    const p = await page.evaluate(() => ({ ...window.__perf, ttfb: performance.getEntriesByType("navigation")[0]?.responseStart ?? 0 }));
    return { lcp: Math.round(p.lcp), cls: Number(p.cls.toFixed(4)), fcp: Math.round(p.fcp), ttfb: Math.round(p.ttfb) };
  };

  // Cold load.
  await page.goto(BASE + url, { waitUntil: "load", timeout: 120_000 });
  await page.waitForTimeout(profile ? 4000 : 1500);
  result.cold = await read();
  const summarize = (filter) => {
    const out = {};
    for (const r of requests.values()) {
      if (!filter(r)) continue;
      const k = kindOf(r.type, r.url, r.mime);
      out[k] ??= { count: 0, bytes: 0 };
      out[k].count++;
      out[k].bytes += r.bytes;
    }
    return out;
  };
  result.initial = summarize((r) => r.phase === "initial");

  // Scroll through the whole page (lazy images load), then measure CLS again.
  phase = "scroll";
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 400) {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(profile ? 250 : 120);
  }
  await page.waitForTimeout(profile ? 3000 : 1200);
  result.afterScroll = summarize(() => true);
  result.clsAfterScroll = Number((await page.evaluate(() => window.__perf.cls)).toFixed(4));
  result.videoRequests = [...requests.values()].filter((r) => kindOf(r.type, r.url, r.mime) === "video").map((r) => r.url);

  // Images delivered much larger than displayed (natural width > 1.6 × displayed width × DPR).
  result.oversized = await page.evaluate(() => {
    const dpr = window.devicePixelRatio;
    return [...document.images]
      .filter((i) => i.complete && i.naturalWidth && i.getBoundingClientRect().width > 0)
      .map((i) => ({ src: i.currentSrc.slice(-90), natural: i.naturalWidth, needed: Math.round(i.getBoundingClientRect().width * dpr) }))
      .filter((i) => i.natural > i.needed * 1.6 && i.natural > 400);
  });
  result.brokenImages = await page.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute("src")).length);

  // One representative interaction.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  const target = await page.$('[data-perf-interaction], #work a, a[href^="/projects/"], button');
  if (target) {
    await target.scrollIntoViewIfNeeded().catch(() => {});
    await target.click({ trial: false, noWaitAfter: true, timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(800);
  }
  const events = await page.evaluate(() => window.__perf.events).catch(() => []);
  result.interaction = events.length ? Math.round(Math.max(...events)) : null;

  // Warm reload (same profile, HTTP cache primed).
  phase = "warm";
  const before = requests.size;
  await page.goto(BASE + url, { waitUntil: "load", timeout: 120_000 });
  await page.waitForTimeout(profile ? 3000 : 1200);
  result.warm = await read();
  const warmReqs = [...requests.values()].slice(before);
  result.warmTransfer = warmReqs.reduce((n, r) => n + (r.cached ? 0 : r.bytes), 0);

  await context.close();
  return result;
}

const browser = await chromium.launch({ channel: process.env.PERF_CHANNEL || "chrome" });
const all = [];
try {
  for (const url of PAGES) {
    for (const vp of Object.keys(VIEWPORTS)) {
      for (const prof of Object.keys(PROFILES)) {
        const runs = [];
        for (let i = 0; i < RUNS; i++) runs.push(await measure(browser, url, vp, prof));
        const pick = (f) => median(runs.map(f));
        const row = {
          url,
          viewport: vp,
          profile: prof,
          runs: RUNS,
          cold: { lcp: pick((r) => r.cold.lcp), cls: pick((r) => r.cold.cls), fcp: pick((r) => r.cold.fcp), ttfb: pick((r) => r.cold.ttfb) },
          warm: { lcp: pick((r) => r.warm.lcp), cls: pick((r) => r.warm.cls) },
          clsAfterScroll: pick((r) => r.clsAfterScroll),
          interaction: pick((r) => r.interaction),
          warmTransfer: pick((r) => r.warmTransfer),
          initial: runs[0].initial,
          afterScroll: runs[0].afterScroll,
          videoRequests: runs.flatMap((r) => r.videoRequests),
          oversized: runs[0].oversized,
          brokenImages: runs[0].brokenImages,
        };
        all.push(row);
        const img = row.initial.image ?? { count: 0, bytes: 0 };
        console.log(
          `${url.padEnd(36)} ${vp.padEnd(7)} ${prof.padEnd(4)}  LCP ${String(row.cold.lcp).padStart(5)}ms  CLS ${row.clsAfterScroll}  img ${img.count}/${Math.round(img.bytes / 1024)}KB  video ${row.videoRequests.length}  oversized ${row.oversized.length}`,
        );
      }
    }
  }
} finally {
  await browser.close();
}
mkdirSync(OUT, { recursive: true });
writeFileSync(path.join(OUT, `${LABEL}.json`), JSON.stringify({ base: BASE, label: LABEL, date: new Date().toISOString(), results: all }, null, 1));
console.log(`\nSaved tests/perf/output/${LABEL}.json`);
