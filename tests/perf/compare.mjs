/**
 * Compares two (or more) runs of tests/perf/run.mjs.
 *
 *   node tests/perf/compare.mjs before after [after-films]
 *
 * Prints a Markdown table per page, viewport and network profile, and writes it
 * to tests/perf/output/compare.md. Values are medians of the runs (lab data).
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "output");
const labels = process.argv.slice(2);
if (labels.length < 2) {
  console.error("Usage: node tests/perf/compare.mjs <label> <label> [label…]");
  process.exit(1);
}
const runs = labels.map((l) => ({ label: l, ...JSON.parse(readFileSync(path.join(OUT, `${l}.json`), "utf8")) }));

const kb = (b) => (b == null ? "—" : `${Math.round(b / 1024)}`);
const total = (kinds) => Object.values(kinds ?? {}).reduce((s, k) => s + k.bytes, 0);
const count = (kinds) => Object.values(kinds ?? {}).reduce((s, k) => s + k.count, 0);
const ms = (v) => (v == null || v === 0 ? "—" : `${Math.round(v)}`);

const keys = [...new Set(runs.flatMap((r) => r.results.map((x) => `${x.url}|${x.viewport}|${x.profile}`)))];
const lines = [
  `Lab measurements (Playwright + Chrome, medians of ${runs.map((r) => `${r.label}: ${r.results[0]?.runs ?? "?"} runs`).join(", ")}).`,
  "Phone: 390×844 at DPR 3; desktop: 1440×900. Slow: 150 ms latency, 1.6 Mbps down, CPU ×4.",
  "",
  `| Page | Viewport | Network | ${labels.map((l) => `LCP ms (${l})`).join(" | ")} | ${labels.map((l) => `CLS (${l})`).join(" | ")} | ${labels.map((l) => `Initial req / KB (${l})`).join(" | ")} | ${labels.map((l) => `Images / KB (${l})`).join(" | ")} | ${labels.map((l) => `JS KB (${l})`).join(" | ")} | ${labels.map((l) => `Video req (${l})`).join(" | ")} |`,
  `|${"---|".repeat(3 + labels.length * 6)}`,
];
for (const key of keys) {
  const [url, viewport, profile] = key.split("|");
  const rows = runs.map((r) => r.results.find((x) => x.url === url && x.viewport === viewport && x.profile === profile));
  const cell = (f) => rows.map((x) => (x ? f(x) : "—")).join(" | ");
  lines.push(
    `| ${url} | ${viewport} | ${profile} | ${cell((x) => ms(x.cold.lcp))} | ${cell((x) => x.cold.cls.toFixed(3))} | ${cell((x) => `${count(x.initial)} / ${kb(total(x.initial))}`)} | ${cell((x) => `${x.initial.image?.count ?? 0} / ${kb(x.initial.image?.bytes ?? 0)}`)} | ${cell((x) => kb(x.initial.script?.bytes ?? 0))} | ${cell((x) => String(x.videoRequests.length))} |`,
  );
}
lines.push("", "After scrolling to the bottom (everything the page loads for a reader who never plays a film):", "");
lines.push(`| Page | Viewport | Network | ${labels.map((l) => `Images / KB (${l})`).join(" | ")} | ${labels.map((l) => `Video req (${l})`).join(" | ")} | ${labels.map((l) => `CLS after scroll (${l})`).join(" | ")} | ${labels.map((l) => `Interaction ms (${l})`).join(" | ")} | ${labels.map((l) => `Oversized img (${l})`).join(" | ")} |`);
lines.push(`|${"---|".repeat(3 + labels.length * 5)}`);
for (const key of keys) {
  const [url, viewport, profile] = key.split("|");
  const rows = runs.map((r) => r.results.find((x) => x.url === url && x.viewport === viewport && x.profile === profile));
  const cell = (f) => rows.map((x) => (x ? f(x) : "—")).join(" | ");
  lines.push(
    `| ${url} | ${viewport} | ${profile} | ${cell((x) => `${x.afterScroll.image?.count ?? 0} / ${kb(x.afterScroll.image?.bytes ?? 0)}`)} | ${cell((x) => String(x.videoRequests.length))} | ${cell((x) => (x.clsAfterScroll ?? 0).toFixed(3))} | ${cell((x) => ms(x.interaction))} | ${cell((x) => String(x.oversized.length))} |`,
  );
}
const md = lines.join("\n");
writeFileSync(path.join(OUT, "compare.md"), md + "\n");
console.log(md);
