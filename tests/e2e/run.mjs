/**
 * End-to-end tests against a fully isolated copy of the site.
 *
 *   npm run test:e2e                 – run every suite
 *   npm run test:e2e -- hero menu    – run selected suites
 *   SHOTS=1 npm run test:e2e         – also save screenshots to tests/e2e/output
 *
 * Isolation: the tests start their own throwaway in-memory MongoDB (deleted
 * afterwards), seed it with the three demonstration projects using small local
 * fixture images (tests/e2e/fixtures), and run Next.js on port 3100 with its
 * own build folder (.next-e2e), so neither your database, your Cloudinary
 * account nor the data cache of your dev server is ever touched. The fixtures
 * and any files uploaded during the run are removed from public/uploads at the end.
 */
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MongoMemoryServer } from "mongodb-memory-server";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PORT = Number(process.env.E2E_PORT) || 3100;
const BASE = `http://localhost:${PORT}`;
const OUT = path.join(ROOT, "tests/e2e/output");
const UPLOADS = path.join(ROOT, "public/uploads");
const FIXTURES = path.join(ROOT, "tests/e2e/fixtures");
const ADMIN = { email: "e2e@example.test", password: "e2e-password-1234" };

// Read-only suites first; the later ones change the (throwaway) content.
const SUITES = ["responsive", "menu", "lightbox", "footer", "images", "hero", "admin", "videos"];
const only = process.argv.slice(2).filter((a) => !a.startsWith("-"));
const suites = only.length ? SUITES.filter((s) => only.includes(s)) : SUITES;

const log = (...a) => console.log(...a);
let failures = 0;

function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else child.kill("SIGTERM");
}

async function waitFor(url, ms = 180_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

// The data cache is keyed by query, not by database, so a previous run's
// content would otherwise be served from it. Start every run clean.
for (const dir of ["cache/fetch-cache", "dev/cache/fetch-cache"]) {
  rmSync(path.join(ROOT, ".next-e2e", dir), { recursive: true, force: true });
}

// Next adds its build folder's types to tsconfig.json; put the file back afterwards.
const TSCONFIG = path.join(ROOT, "tsconfig.json");
const tsconfigBefore = readFileSync(TSCONFIG, "utf8");

const uploadsBefore = existsSync(UPLOADS) ? new Set(readdirSync(UPLOADS)) : new Set();
mkdirSync(OUT, { recursive: true });

log("› Starting an isolated in-memory MongoDB…");
const mongo = await MongoMemoryServer.create();
const MONGODB_URI = mongo.getUri("portfolio_e2e");

const env = {
  ...process.env,
  NODE_ENV: "development",
  MONGODB_URI,
  AUTH_SECRET: randomBytes(32).toString("hex"),
  ADMIN_EMAIL: ADMIN.email,
  ADMIN_PASSWORD: ADMIN.password,
  NEXT_PUBLIC_SITE_URL: BASE,
  NEXT_DIST_DIR: ".next-e2e",
  // Force the local upload fallback, never a real Cloudinary account.
  CLOUDINARY_CLOUD_NAME: "",
  CLOUDINARY_API_KEY: "",
  CLOUDINARY_API_SECRET: "",
  SEED_SKIP_CACHE_CLEAR: "1",
  NEXT_TELEMETRY_DISABLED: "1",
};

let server;
let browser;
try {
  log("› Seeding profile, settings and the demo projects…");
  cpSync(FIXTURES, path.join(UPLOADS, "e2e-fixtures"), { recursive: true });
  for (const script of ["scripts/seed.ts", "tests/e2e/seed-demo.ts"]) {
    const seed = spawnSync(process.execPath, [path.join(ROOT, "node_modules/tsx/dist/cli.mjs"), script], {
      cwd: ROOT,
      env,
      encoding: "utf8",
    });
    if (seed.status !== 0) throw new Error(`Seed failed (${script}):\n${seed.stdout}\n${seed.stderr}`);
  }

  log(`› Starting Next.js on ${BASE} (build folder .next-e2e)…`);
  server = spawn(process.execPath, [path.join(ROOT, "node_modules/next/dist/bin/next"), "dev", "--port", String(PORT)], {
    cwd: ROOT,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let serverLog = "";
  server.stdout.on("data", (d) => (serverLog += d));
  server.stderr.on("data", (d) => (serverLog += d));
  await waitFor(`${BASE}/`);

  browser = await chromium.launch();
  const ctx = {
    BASE,
    ADMIN,
    browser,
    MONGODB_URI,
    shots: !!process.env.SHOTS,
    out: OUT,
    serverLog: () => serverLog,
  };

  for (const name of suites) {
    log(`\n■ ${name}`);
    const mod = await import(`./${name}.mjs`);
    for (const [title, fn] of mod.tests) {
      const started = Date.now();
      try {
        await fn(ctx);
        log(`  ✓ ${title} (${Date.now() - started} ms)`);
      } catch (err) {
        failures++;
        log(`  ✗ ${title}\n    ${String(err?.stack || err).split("\n").slice(0, 14).join("\n    ")}`);
      }
    }
  }
} catch (err) {
  failures++;
  console.error(err);
} finally {
  await browser?.close().catch(() => {});
  killTree(server);
  await mongo.stop();
  if (readFileSync(TSCONFIG, "utf8") !== tsconfigBefore) writeFileSync(TSCONFIG, tsconfigBefore);
  // Remove the fixtures and anything the tests uploaded (only entries created during this run).
  if (existsSync(UPLOADS)) {
    rmSync(path.join(UPLOADS, "e2e-fixtures"), { recursive: true, force: true });
    for (const f of readdirSync(UPLOADS)) {
      if (!uploadsBefore.has(f)) rmSync(path.join(UPLOADS, f), { recursive: true, force: true });
    }
    if (uploadsBefore.size === 0 && readdirSync(UPLOADS).length === 0) rmSync(UPLOADS, { recursive: true, force: true });
  }
}

log(failures ? `\n${failures} test(s) failed.` : "\nAll tests passed.");
process.exit(failures ? 1 : 0);
