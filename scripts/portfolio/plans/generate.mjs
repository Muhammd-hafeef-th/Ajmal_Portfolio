/**
 * Generates the conceptual floor plans for the three demonstration projects.
 *
 *   node scripts/portfolio/plans/generate.mjs
 *
 * Writes an SVG (the editable source) and a 3600 px PNG (what is uploaded to
 * Cloudinary — a raster, so no SVG is ever served from an upload) for each
 * plan, next to this file. Coordinates are in centimetres.
 *
 * These are illustrative concept plans made for the demonstration projects.
 * They are not measured or construction drawings, and each sheet says so.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const INK = "#151515";
const MUTE = "#7a7a7a";
const FONT = "Helvetica Neue, Helvetica, Arial, sans-serif";

const f = (n) => Math.round(n * 10) / 10;

class Plan {
  constructor(w, h, { ext = 24 } = {}) {
    this.w = w;
    this.h = h;
    this.ext = ext;
    this.layers = { floor: [], walls: [], cut: [], detail: [], furniture: [], text: [], dims: [] };
  }
  push(layer, s) {
    this.layers[layer].push(s);
  }

  /* ── Structure ── */
  footprint(points) {
    // A polygon (or the full rectangle) filled solid: the walls are what remains between rooms.
    const pts = points ?? [[0, 0], [this.w, 0], [this.w, this.h], [0, this.h]];
    this.push("walls", `<polygon points="${pts.map((p) => p.map(f).join(",")).join(" ")}" fill="${INK}"/>`);
  }
  room(x1, y1, x2, y2) {
    this.push("walls", `<rect x="${f(x1)}" y="${f(y1)}" width="${f(x2 - x1)}" height="${f(y2 - y1)}" fill="#fff"/>`);
  }
  column(cx, cy, s = 40) {
    this.push("cut", `<rect x="${f(cx - s / 2)}" y="${f(cy - s / 2)}" width="${s}" height="${s}" fill="${INK}"/>`);
  }
  /** An opening through a wall. */
  opening(x, y, w, h) {
    this.push("cut", `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" fill="#fff"/>`);
  }

  /** Hinged door. orient "h": opening spans x..x+w in a wall y..y+t; side ±1 is the swing direction. */
  door(x, y, w, t, orient, side, hinge = "start") {
    let hingePt, leafEnd, jamb;
    if (orient === "h") {
      this.opening(x, y - 0.5, w, t + 1);
      const yf = side > 0 ? y + t : y;
      const hx = hinge === "start" ? x : x + w;
      hingePt = [hx, yf];
      leafEnd = [hx, yf + side * w];
      jamb = [hinge === "start" ? x + w : x, yf];
    } else {
      this.opening(x - 0.5, y, t + 1, w);
      const xf = side > 0 ? x + t : x;
      const hy = hinge === "start" ? y : y + w;
      hingePt = [xf, hy];
      leafEnd = [xf + side * w, hy];
      jamb = [xf, hinge === "start" ? y + w : y];
    }
    const v1 = [leafEnd[0] - hingePt[0], leafEnd[1] - hingePt[1]];
    const v2 = [jamb[0] - hingePt[0], jamb[1] - hingePt[1]];
    const sweep = v1[0] * v2[1] - v1[1] * v2[0] > 0 ? 1 : 0;
    this.push(
      "detail",
      `<line x1="${f(hingePt[0])}" y1="${f(hingePt[1])}" x2="${f(leafEnd[0])}" y2="${f(leafEnd[1])}" stroke="${INK}" stroke-width="2"/>` +
        `<path d="M${f(leafEnd[0])},${f(leafEnd[1])} A${w},${w} 0 0 ${sweep} ${f(jamb[0])},${f(jamb[1])}" fill="none" stroke="${INK}" stroke-width="0.8" stroke-dasharray="5 4"/>`,
    );
  }

  /** Sliding door: two thin panels within the wall thickness. */
  sliding(x, y, w, t, orient) {
    if (orient === "h") {
      this.opening(x, y - 0.5, w, t + 1);
      const p = w / 2 + 6;
      this.push(
        "detail",
        `<rect x="${f(x)}" y="${f(y + t * 0.18)}" width="${f(p)}" height="${f(t * 0.28)}" fill="#fff" stroke="${INK}" stroke-width="1.2"/>` +
          `<rect x="${f(x + w - p)}" y="${f(y + t * 0.54)}" width="${f(p)}" height="${f(t * 0.28)}" fill="#fff" stroke="${INK}" stroke-width="1.2"/>`,
      );
    } else {
      this.opening(x - 0.5, y, t + 1, w);
      const p = w / 2 + 6;
      this.push(
        "detail",
        `<rect x="${f(x + t * 0.18)}" y="${f(y)}" width="${f(t * 0.28)}" height="${f(p)}" fill="#fff" stroke="${INK}" stroke-width="1.2"/>` +
          `<rect x="${f(x + t * 0.54)}" y="${f(y + w - p)}" width="${f(t * 0.28)}" height="${f(p)}" fill="#fff" stroke="${INK}" stroke-width="1.2"/>`,
      );
    }
  }

  /** Window in an exterior wall: the cut, a frame and a double line for the glass. */
  window(x, y, w, t, orient, { mullions = 0 } = {}) {
    let s = "";
    if (orient === "h") {
      this.opening(x, y - 0.5, w, t + 1);
      s += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(t)}" fill="none" stroke="${INK}" stroke-width="1"/>`;
      s += `<line x1="${f(x)}" y1="${f(y + t / 2 - 2)}" x2="${f(x + w)}" y2="${f(y + t / 2 - 2)}" stroke="${INK}" stroke-width="0.9"/>`;
      s += `<line x1="${f(x)}" y1="${f(y + t / 2 + 2)}" x2="${f(x + w)}" y2="${f(y + t / 2 + 2)}" stroke="${INK}" stroke-width="0.9"/>`;
      for (let i = 1; i <= mullions; i++) {
        const mx = x + (w / (mullions + 1)) * i;
        s += `<line x1="${f(mx)}" y1="${f(y)}" x2="${f(mx)}" y2="${f(y + t)}" stroke="${INK}" stroke-width="1.6"/>`;
      }
    } else {
      this.opening(x - 0.5, y, t + 1, w);
      s += `<rect x="${f(x)}" y="${f(y)}" width="${f(t)}" height="${f(w)}" fill="none" stroke="${INK}" stroke-width="1"/>`;
      s += `<line x1="${f(x + t / 2 - 2)}" y1="${f(y)}" x2="${f(x + t / 2 - 2)}" y2="${f(y + w)}" stroke="${INK}" stroke-width="0.9"/>`;
      s += `<line x1="${f(x + t / 2 + 2)}" y1="${f(y)}" x2="${f(x + t / 2 + 2)}" y2="${f(y + w)}" stroke="${INK}" stroke-width="0.9"/>`;
      for (let i = 1; i <= mullions; i++) {
        const my = y + (w / (mullions + 1)) * i;
        s += `<line x1="${f(x)}" y1="${f(my)}" x2="${f(x + t)}" y2="${f(my)}" stroke="${INK}" stroke-width="1.6"/>`;
      }
    }
    this.push("detail", s);
  }

  /** A glass partition between rooms: a thin double line with mullions. */
  glass(x1, y1, x2, y2, { step = 120 } = {}) {
    const horiz = y1 === y2;
    let s = "";
    if (horiz) {
      s += `<line x1="${f(x1)}" y1="${f(y1 - 2)}" x2="${f(x2)}" y2="${f(y1 - 2)}" stroke="${INK}" stroke-width="1"/>`;
      s += `<line x1="${f(x1)}" y1="${f(y1 + 2)}" x2="${f(x2)}" y2="${f(y1 + 2)}" stroke="${INK}" stroke-width="1"/>`;
      for (let x = x1; x <= x2 + 0.1; x += step) s += `<rect x="${f(x - 3)}" y="${f(y1 - 5)}" width="6" height="10" fill="${INK}"/>`;
    } else {
      s += `<line x1="${f(x1 - 2)}" y1="${f(y1)}" x2="${f(x1 - 2)}" y2="${f(y2)}" stroke="${INK}" stroke-width="1"/>`;
      s += `<line x1="${f(x1 + 2)}" y1="${f(y1)}" x2="${f(x1 + 2)}" y2="${f(y2)}" stroke="${INK}" stroke-width="1"/>`;
      for (let y = y1; y <= y2 + 0.1; y += step) s += `<rect x="${f(x1 - 5)}" y="${f(y - 3)}" width="10" height="6" fill="${INK}"/>`;
    }
    this.push("detail", s);
  }

  /* ── Furniture & fittings (thin lines) ── */
  rect(x, y, w, h, { rx = 0, sw = 1.3, dash = "", layer = "furniture", fill = "none" } = {}) {
    this.push(
      layer,
      `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${rx}" fill="${fill}" stroke="${INK}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`,
    );
  }
  line(x1, y1, x2, y2, { sw = 1, dash = "", layer = "furniture", color = INK } = {}) {
    this.push(
      layer,
      `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${color}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`,
    );
  }
  circle(cx, cy, r, { sw = 1.3, dash = "", layer = "furniture", fill = "none" } = {}) {
    this.push(
      layer,
      `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${fill}" stroke="${INK}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`,
    );
  }
  ellipse(cx, cy, rx, ry, { sw = 1.1 } = {}) {
    this.push("furniture", `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="none" stroke="${INK}" stroke-width="${sw}"/>`);
  }

  /** Bed with its head against side n/s/e/w. */
  bed(x, y, w, h, head) {
    this.rect(x, y, w, h, { rx: 3 });
    const vertical = head === "n" || head === "s";
    if (vertical) {
      const py = head === "n" ? y + 10 : y + h - 10 - 38;
      const pw = (w - 30) / 2;
      this.rect(x + 10, py, pw, 38, { rx: 8, sw: 1 });
      this.rect(x + 20 + pw, py, pw, 38, { rx: 8, sw: 1 });
      const fy = head === "n" ? y + 70 : y + h - 70;
      this.line(x, fy, x + w, fy, { sw: 1 });
      const ty = head === "n" ? y + h * 0.72 : y + h * 0.28;
      this.line(x, ty, x + w, ty, { sw: 0.8 });
    } else {
      const px = head === "w" ? x + 10 : x + w - 10 - 38;
      const ph = (h - 30) / 2;
      this.rect(px, y + 10, 38, ph, { rx: 8, sw: 1 });
      this.rect(px, y + 20 + ph, 38, ph, { rx: 8, sw: 1 });
      const fx = head === "w" ? x + 70 : x + w - 70;
      this.line(fx, y, fx, y + h, { sw: 1 });
      const tx = head === "w" ? x + w * 0.72 : x + w * 0.28;
      this.line(tx, y, tx, y + h, { sw: 0.8 });
    }
  }

  /** Sofa with its back on side n/s/e/w. */
  sofa(x, y, w, h, back, { seats = 3 } = {}) {
    this.rect(x, y, w, h, { rx: 5 });
    const b = 20;
    const a = 18;
    if (back === "n" || back === "s") {
      const by = back === "n" ? y : y + h - b;
      this.rect(x, by, w, b, { rx: 4, sw: 1 });
      this.rect(x, y, a, h, { rx: 4, sw: 1 });
      this.rect(x + w - a, y, a, h, { rx: 4, sw: 1 });
      const sx = (w - 2 * a) / seats;
      for (let i = 1; i < seats; i++) this.line(x + a + sx * i, back === "n" ? y + b : y, x + a + sx * i, back === "n" ? y + h : y + h - b, { sw: 0.8 });
    } else {
      const bx = back === "w" ? x : x + w - b;
      this.rect(bx, y, b, h, { rx: 4, sw: 1 });
      this.rect(x, y, w, a, { rx: 4, sw: 1 });
      this.rect(x, y + h - a, w, a, { rx: 4, sw: 1 });
      const sy = (h - 2 * a) / seats;
      for (let i = 1; i < seats; i++) this.line(back === "w" ? x + b : x, y + a + sy * i, back === "w" ? x + w : x + w - b, y + a + sy * i, { sw: 0.8 });
    }
  }

  /** A chair facing a direction (the back is on the opposite side). */
  chair(cx, cy, facing, s = 44) {
    const x = cx - s / 2;
    const y = cy - s / 2;
    this.rect(x, y, s, s, { rx: 6, sw: 1.1 });
    const k = 7;
    if (facing === "s") this.line(x + 4, y + k, x + s - 4, y + k, { sw: 1.6 });
    if (facing === "n") this.line(x + 4, y + s - k, x + s - 4, y + s - k, { sw: 1.6 });
    if (facing === "e") this.line(x + k, y + 4, x + k, y + s - 4, { sw: 1.6 });
    if (facing === "w") this.line(x + s - k, y + 4, x + s - k, y + s - 4, { sw: 1.6 });
  }
  armchair(cx, cy, facing, s = 80) {
    const x = cx - s / 2;
    const y = cy - s / 2;
    this.rect(x, y, s, s, { rx: 8 });
    const k = 16;
    if (facing === "s") this.rect(x, y, s, k, { rx: 6, sw: 1 });
    if (facing === "n") this.rect(x, y + s - k, s, k, { rx: 6, sw: 1 });
    if (facing === "e") this.rect(x, y, k, s, { rx: 6, sw: 1 });
    if (facing === "w") this.rect(x + s - k, y, k, s, { rx: 6, sw: 1 });
  }
  stool(cx, cy, r = 17) {
    this.circle(cx, cy, r, { sw: 1.1 });
  }
  wc(x, y, facing) {
    // Tank against the wall, bowl in front.
    if (facing === "s") {
      this.rect(x, y, 46, 18, { rx: 3, sw: 1.1 });
      this.ellipse(x + 23, y + 18 + 27, 19, 27);
    } else if (facing === "n") {
      this.rect(x, y + 54, 46, 18, { rx: 3, sw: 1.1 });
      this.ellipse(x + 23, y + 27, 19, 27);
    } else if (facing === "e") {
      this.rect(x, y, 18, 46, { rx: 3, sw: 1.1 });
      this.ellipse(x + 18 + 27, y + 23, 27, 19);
    } else {
      this.rect(x + 54, y, 18, 46, { rx: 3, sw: 1.1 });
      this.ellipse(x + 27, y + 23, 27, 19);
    }
  }
  vanity(x, y, w, h, bowls = 1) {
    this.rect(x, y, w, h, { sw: 1.2 });
    for (let i = 0; i < bowls; i++) {
      const cx = x + (w / bowls) * (i + 0.5);
      this.ellipse(cx, y + h / 2, Math.min(22, w / bowls / 3), h * 0.3);
    }
  }
  shower(x, y, w, h) {
    this.rect(x, y, w, h, { sw: 1.2 });
    this.line(x, y, x + w, y + h, { sw: 0.7 });
    this.line(x + w, y, x, y + h, { sw: 0.7 });
    this.circle(x + w / 2, y + h / 2, 5, { sw: 0.9 });
  }
  tub(x, y, w, h) {
    this.rect(x, y, w, h, { rx: 6, sw: 1.2 });
    this.rect(x + 10, y + 10, w - 20, h - 20, { rx: Math.min(w, h) / 2 - 10, sw: 1 });
  }
  counter(x, y, w, h) {
    this.rect(x, y, w, h, { sw: 1.2 });
  }
  sink(cx, cy, w = 70, h = 40) {
    this.rect(cx - w / 2, cy - h / 2, w, h, { rx: 5, sw: 1 });
    this.circle(cx, cy, 3, { sw: 0.8 });
  }
  hob(cx, cy, s = 56) {
    this.rect(cx - s / 2, cy - s / 2, s, s, { sw: 0.9 });
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.circle(cx + dx * s * 0.24, cy + dy * s * 0.24, s * 0.14, { sw: 0.8 });
  }
  fridge(x, y, w, h) {
    this.rect(x, y, w, h, { sw: 1.2 });
    this.line(x, y, x + w, y + h, { sw: 0.7 });
    this.line(x + w, y, x, y + h, { sw: 0.7 });
  }
  wardrobe(x, y, w, h) {
    this.rect(x, y, w, h, { sw: 1.2 });
    const horiz = w > h;
    if (horiz) this.line(x + 6, y + h / 2, x + w - 6, y + h / 2, { sw: 0.8, dash: "6 5" });
    else this.line(x + w / 2, y + 6, x + w / 2, y + h - 6, { sw: 0.8, dash: "6 5" });
  }
  shelves(x, y, w, h, n = 4) {
    this.rect(x, y, w, h, { sw: 1.1 });
    const horiz = w > h;
    for (let i = 1; i < n; i++) {
      if (horiz) this.line(x + (w / n) * i, y, x + (w / n) * i, y + h, { sw: 0.7 });
      else this.line(x, y + (h / n) * i, x + w, y + (h / n) * i, { sw: 0.7 });
    }
  }
  rug(x, y, w, h) {
    this.rect(x, y, w, h, { sw: 0.7, dash: "2 4" });
  }
  plant(cx, cy, r = 22) {
    this.circle(cx, cy, r, { sw: 1 });
    for (let a = 0; a < 6; a++) {
      const t = (a / 6) * Math.PI * 2 + 0.3;
      this.line(cx, cy, cx + Math.cos(t) * r * 0.85, cy + Math.sin(t) * r * 0.85, { sw: 0.7 });
    }
  }
  tree(cx, cy, r) {
    this.circle(cx, cy, r, { sw: 0.9, dash: "3 5" });
    this.circle(cx, cy, r * 0.12, { sw: 1.2 });
    for (let a = 0; a < 10; a++) {
      const t = (a / 10) * Math.PI * 2;
      this.line(cx + Math.cos(t) * r * 0.2, cy + Math.sin(t) * r * 0.2, cx + Math.cos(t) * r * 0.75, cy + Math.sin(t) * r * 0.75, { sw: 0.6 });
    }
  }
  desk(x, y, w, h, chairSide) {
    this.rect(x, y, w, h, { sw: 1.2 });
    const cx = x + w / 2;
    const cy = y + h / 2;
    if (chairSide === "s") this.chair(cx, y + h + 26, "n", 46);
    if (chairSide === "n") this.chair(cx, y - 26, "s", 46);
    if (chairSide === "e") this.chair(x + w + 26, cy, "w", 46);
    if (chairSide === "w") this.chair(x - 26, cy, "e", 46);
  }

  /* ── Floor finishes ── */
  hatchLines(x, y, w, h, step, dir = "h", sw = 0.5) {
    let s = "";
    if (dir === "h") for (let yy = y + step; yy < y + h; yy += step) s += `<line x1="${f(x)}" y1="${f(yy)}" x2="${f(x + w)}" y2="${f(yy)}" stroke="${INK}" stroke-width="${sw}"/>`;
    else for (let xx = x + step; xx < x + w; xx += step) s += `<line x1="${f(xx)}" y1="${f(y)}" x2="${f(xx)}" y2="${f(y + h)}" stroke="${INK}" stroke-width="${sw}"/>`;
    this.push("floor", s);
  }
  grid(x, y, w, h, step, sw = 0.45) {
    this.hatchLines(x, y, w, h, step, "h", sw);
    this.hatchLines(x, y, w, h, step, "v", sw);
  }

  /* ── Annotation ── */
  label(x, y, name, sub = "") {
    this.push(
      "text",
      `<text x="${f(x)}" y="${f(y)}" text-anchor="middle" font-family="${FONT}" font-size="24" font-weight="500" letter-spacing="2.8" fill="${INK}" stroke="#fff" stroke-width="7" paint-order="stroke">${name}</text>` +
        (sub
          ? `<text x="${f(x)}" y="${f(y + 26)}" text-anchor="middle" font-family="${FONT}" font-size="15" letter-spacing="1" fill="${MUTE}">${sub}</text>`
          : ""),
    );
  }
  note(x, y, text, { anchor = "start", size = 15, color = MUTE } = {}) {
    this.push("text", `<text x="${f(x)}" y="${f(y)}" text-anchor="${anchor}" font-family="${FONT}" font-size="${size}" letter-spacing="1" fill="${color}">${text}</text>`);
  }
  /** Horizontal chain dimension along y with ticks at the given x positions. */
  dimH(xs, y, from) {
    let s = "";
    s += `<line x1="${f(xs[0] - 14)}" y1="${f(y)}" x2="${f(xs[xs.length - 1] + 14)}" y2="${f(y)}" stroke="${INK}" stroke-width="0.8"/>`;
    for (const x of xs) {
      s += `<line x1="${f(x)}" y1="${f(from)}" x2="${f(x)}" y2="${f(y + (y > from ? 12 : -12))}" stroke="${INK}" stroke-width="0.5"/>`;
      s += `<line x1="${f(x - 8)}" y1="${f(y + 8)}" x2="${f(x + 8)}" y2="${f(y - 8)}" stroke="${INK}" stroke-width="1.6"/>`;
    }
    for (let i = 0; i < xs.length - 1; i++) {
      const mid = (xs[i] + xs[i + 1]) / 2;
      s += `<text x="${f(mid)}" y="${f(y - 10)}" text-anchor="middle" font-family="${FONT}" font-size="18" letter-spacing="0.5" fill="${INK}">${((xs[i + 1] - xs[i]) / 100).toFixed(2)}</text>`;
    }
    this.push("dims", s);
  }
  dimV(ys, x, from) {
    let s = "";
    s += `<line x1="${f(x)}" y1="${f(ys[0] - 14)}" x2="${f(x)}" y2="${f(ys[ys.length - 1] + 14)}" stroke="${INK}" stroke-width="0.8"/>`;
    for (const y of ys) {
      s += `<line x1="${f(from)}" y1="${f(y)}" x2="${f(x + (x > from ? 12 : -12))}" y2="${f(y)}" stroke="${INK}" stroke-width="0.5"/>`;
      s += `<line x1="${f(x - 8)}" y1="${f(y + 8)}" x2="${f(x + 8)}" y2="${f(y - 8)}" stroke="${INK}" stroke-width="1.6"/>`;
    }
    for (let i = 0; i < ys.length - 1; i++) {
      const mid = (ys[i] + ys[i + 1]) / 2;
      s += `<text x="${f(x - 10)}" y="${f(mid)}" text-anchor="middle" font-family="${FONT}" font-size="18" letter-spacing="0.5" fill="${INK}" transform="rotate(-90 ${f(x - 10)} ${f(mid)})">${((ys[i + 1] - ys[i]) / 100).toFixed(2)}</text>`;
    }
    this.push("dims", s);
  }

  svg({ title, project, kind, margin = 190, below = 0 }) {
    const vbX = -margin;
    const vbY = -margin;
    const vbW = this.w + margin * 2;
    const ty = this.h + below + 150;
    const vbH = ty + 120 - vbY;
    const north = `<g transform="translate(${f(this.w - 30)}, ${f(ty - 16)})">
      <circle r="30" fill="none" stroke="${INK}" stroke-width="1"/>
      <path d="M0,-24 L9,10 L0,4 L-9,10 Z" fill="${INK}"/>
      <text y="56" text-anchor="middle" font-family="${FONT}" font-size="16" letter-spacing="2" fill="${INK}">N</text>
    </g>`;
    const titleBlock = `<line x1="0" y1="${f(ty - 62)}" x2="${f(this.w)}" y2="${f(ty - 62)}" stroke="${INK}" stroke-width="0.8"/>
      <text x="0" y="${f(ty - 14)}" font-family="${FONT}" font-size="30" font-weight="600" letter-spacing="3.4" fill="${INK}">${title}</text>
      <text x="0" y="${f(ty + 22)}" font-family="${FONT}" font-size="20" letter-spacing="1" fill="${INK}">${project} — ${kind}</text>
      <text x="0" y="${f(ty + 52)}" font-family="${FONT}" font-size="16" letter-spacing="1" fill="${MUTE}">Conceptual illustration for a demonstration project · Not a measured or construction drawing · Not to scale · Dimensions in metres, indicative</text>`;
    const L = this.layers;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbX} ${vbY} ${vbW} ${f(vbH)}" width="${vbW}" height="${f(vbH)}">
  <rect x="${vbX}" y="${vbY}" width="${vbW}" height="${f(vbH)}" fill="#fff"/>
  <g>${L.walls.join("")}</g>
  <g>${L.floor.join("")}</g>
  <g>${L.cut.join("")}</g>
  <g>${L.detail.join("")}</g>
  <g>${L.furniture.join("")}</g>
  <g>${L.text.join("")}</g>
  <g>${L.dims.join("")}</g>
  ${titleBlock}
  ${north}
</svg>`;
  }
}

/* ══════════════════════════════════════════════════════════════
   01 — The Courtyard Residence: a single-storey house around an open court.
   Private rooms and the court to the north, one open living space to the south.
   ══════════════════════════════════════════════════════════════ */
function courtyard() {
  const W = 1600, H = 1100, E = 24, I = 12;
  const p = new Plan(W, H);
  p.footprint();
  // North band (y 24–524)
  const BED = [E, E, 524, 524];
  const BATH = [536, E, 836, 324];
  const STORE = [536, 336, 836, 524];
  const HALL = [848, E, 1148, 524];
  const COURT = [1160, E, W - E, 524];
  // South band: living, dining and kitchen as one open space
  const OPEN = [E, 536, W - E, H - E];
  for (const r of [BED, BATH, STORE, HALL, COURT, OPEN]) p.room(...r);

  // The court is open to the sky: paving and a tree.
  p.grid(COURT[0], COURT[1], COURT[2] - COURT[0], COURT[3] - COURT[1], 60, 0.4);
  p.room(1250, 150, 1460, 360); // planting bed
  p.tree(1355, 255, 105);
  p.rect(1200, 420, 170, 45, { rx: 2, sw: 1.1 }); // bench

  // Glazing between the court and the hall / living space.
  p.opening(1148, 60, I, 430);
  p.glass(1154, 60, 1154, 490, { step: 108 });
  p.opening(1180, 524, 380, I);
  p.glass(1180, 530, 1560, 530, { step: 95 });

  // Doors
  p.door(940, 0, 110, E, "h", 1, "end"); // front door
  p.opening(890, 524, 220, I); // hall opens to the living space
  p.door(70, 524, 90, I, "h", -1, "start"); // bedroom
  p.door(524, 220, 80, I, "v", 1, "start"); // en-suite
  p.door(836, 420, 80, I, "v", -1, "end"); // store from hall

  // Windows
  p.window(0, 120, 300, E, "v", { mullions: 1 });
  p.window(700, 0, 110, E, "h");
  p.window(0, 640, 330, E, "v", { mullions: 1 });
  p.window(90, H - E, 560, E, "h", { mullions: 3 });
  p.window(760, H - E, 330, E, "h", { mullions: 2 });
  p.window(1170, H - E, 300, E, "h", { mullions: 2 });
  p.window(W - E, 660, 160, E, "v");

  // Bedroom
  p.bed(230, 314, 180, 210, "s");
  p.rect(180, 480, 42, 40, { sw: 1 });
  p.rect(418, 480, 42, 40, { sw: 1 });
  p.wardrobe(110, E, 300, 60);
  p.armchair(110, 200, "e", 74);
  p.label(330, 210, "BEDROOM");
  // Bath
  p.shower(716, E, 120, 150);
  p.vanity(556, E, 130, 50);
  p.wc(778, 236, "w");
  p.label(640, 160, "BATH");
  // Store
  p.shelves(548, 348, 276, 40, 5);
  p.shelves(548, 400, 40, 112, 3);
  p.label(700, 470, "STORE");
  // Hall
  p.rect(868, 120, 40, 170, { sw: 1.1 });
  p.plant(1100, 80, 22);
  p.rug(905, 300, 190, 150);
  p.label(998, 220, "ENTRANCE");
  p.label(1360, 500, "COURTYARD");

  // Living
  p.rug(150, 640, 360, 300);
  p.sofa(180, 600, 280, 92, "n");
  p.armchair(240, 900, "n", 78);
  p.armchair(400, 900, "n", 78);
  p.circle(320, 790, 46);
  p.plant(80, 1020, 26);
  p.label(330, 1020, "LIVING");
  // Dining
  p.rect(815, 756, 220, 100, { rx: 2 });
  for (const x of [850, 925, 1000]) {
    p.chair(x, 726, "s");
    p.chair(x, 886, "n");
  }
  p.label(925, 1010, "DINING");
  // Kitchen
  p.counter(W - E - 64, 600, 64, 350);
  p.sink(W - E - 32, 700, 40, 70);
  p.hob(W - E - 32, 860);
  p.fridge(W - E - 64, 960, 64, 80);
  p.rect(1300, 690, 100, 240, { sw: 1.3 });
  for (const y of [740, 810, 880]) p.stool(1262, y);
  p.label(1350, 1010, "KITCHEN");
  p.line(700, 560, 700, 1050, { sw: 0.6, dash: "1 7", color: MUTE });
  p.line(1140, 560, 1140, 1050, { sw: 0.6, dash: "1 7", color: MUTE });

  p.dimH([0, 530, 842, 1154, W], -70, -10);
  p.dimH([0, W], -130, -10);
  p.dimV([0, 530, H], -70, -10);
  return p.svg({ title: "GROUND FLOOR PLAN", project: "The Courtyard Residence", kind: "Concept plan" });
}

/* ══════════════════════════════════════════════════════════════
   02 — Still House: a long, double-loaded plan. Service rooms to the north,
   a quiet gallery through the middle, and the rooms facing south onto an
   engawa (timber veranda).
   ══════════════════════════════════════════════════════════════ */
function stillHouse() {
  const W = 1800, H = 860, E = 20, I = 12;
  const DECK = 150;
  const p = new Plan(W, H, { ext: E });
  // Engawa deck outside the south wall.
  p.rect(0, H, W, DECK, { sw: 1.1, layer: "floor" });
  p.hatchLines(0, H, W, DECK, 15, "h", 0.45);
  for (const x of [260, 980, 1500]) p.rect(x, H + DECK + 24, 70, 40, { rx: 20, sw: 1 }); // stepping stones
  p.footprint();

  const GENKAN = [E, E, 320, 300];
  const STORE = [332, E, 572, 300];
  const BATH = [584, E, 944, 300];
  const KITCHEN = [956, E, W - E, 300];
  const GALLERY = [E, 312, 944, 452];
  const READING = [E, 464, 400, H - E];
  const BED = [412, 464, 944, H - E];
  const LIVING = [956, 312, W - E, H - E];
  for (const r of [GENKAN, STORE, BATH, GALLERY, READING, BED]) p.room(...r);
  p.room(KITCHEN[0], KITCHEN[1], KITCHEN[2], LIVING[3]); // kitchen and living are one space

  // Floors: tatami in the reading room, boards in the gallery.
  const tx = 30, ty = 474, T = 360;
  p.rect(tx, ty, T, T, { sw: 1, layer: "floor" });
  // Eight-mat layout (each mat 90 × 180).
  for (const [x, y, w, h] of [
    [0, 0, 180, 90], [180, 0, 90, 180], [270, 0, 90, 180], [0, 90, 90, 180], [90, 90, 180, 90],
    [90, 180, 180, 90], [270, 180, 90, 180], [0, 270, 180, 90], [180, 270, 90, 90],
  ]) p.rect(tx + x, ty + y, w, h, { sw: 0.7, layer: "floor" });
  p.hatchLines(GALLERY[0], GALLERY[1], GALLERY[2] - GALLERY[0], GALLERY[3] - GALLERY[1], 18, "h", 0.35);
  p.line(E, 230, 320, 230, { sw: 1, dash: "8 5", layer: "floor" }); // genkan step

  // Doors
  p.door(120, 0, 100, E, "h", 1, "start"); // entrance
  p.opening(60, 300, 230, I); // genkan to gallery
  p.sliding(400, 300, 100, I, "h"); // store
  p.sliding(640, 300, 100, I, "h"); // bath
  p.sliding(110, 452, 110, I, "h"); // reading room
  p.sliding(470, 452, 110, I, "h"); // bedroom
  p.opening(944, 330, I, 104); // gallery into living

  // South glazing onto the engawa, sliding panels.
  p.window(60, H - E, 300, E, "h", { mullions: 1 });
  p.window(470, H - E, 420, E, "h", { mullions: 2 });
  p.window(1010, H - E, 720, E, "h", { mullions: 3 });
  p.window(0, 60, 160, E, "v");
  p.window(700, 0, 180, E, "h");
  p.window(1060, 0, 520, E, "h", { mullions: 2 });
  p.window(W - E, 420, 300, E, "v", { mullions: 1 });

  // Genkan & store
  p.rect(260, 40, 46, 170, { sw: 1.1 }); // shoe cabinet
  p.label(140, 150, "ENTRY");
  p.shelves(344, 32, 216, 40, 5);
  p.shelves(344, 84, 40, 200, 4);
  p.label(470, 200, "STORE");
  // Bath: soaking tub, wet area, basin, WC
  p.tub(800, 40, 130, 160);
  p.rect(700, 40, 92, 160, { sw: 0.7, dash: "3 4" });
  p.circle(746, 120, 5, { sw: 0.9 });
  p.vanity(600, 40, 80, 50);
  p.wc(600, 210, "e");
  p.label(760, 260, "BATH");
  // Gallery
  p.label(560, 395, "GALLERY");
  // Reading room
  p.rect(150, 600, 110, 80, { rx: 2 }); // low table
  p.rect(166, 556, 78, 34, { rx: 10, sw: 1 });
  p.rect(166, 690, 78, 34, { rx: 10, sw: 1 });
  p.label(210, 795, "READING ROOM");
  // Bedroom
  p.bed(724, 560, 200, 170, "e");
  p.wardrobe(600, 464, 330, 62);
  p.rect(440, 740, 140, 50, { sw: 1.1 }); // bench
  p.plant(460, 560, 22);
  p.label(560, 660, "BEDROOM");
  // Kitchen
  p.counter(1000, E, 620, 62);
  p.sink(1180, E + 31, 70, 40);
  p.hob(1420, E + 31, 52);
  p.rect(1660, E, 120, 62, { sw: 1.2 });
  p.line(1660, E, 1780, E + 62, { sw: 0.7 });
  p.rect(1100, 170, 320, 80, { sw: 1.3 }); // island
  for (const x of [1160, 1260, 1360]) p.stool(x, 280);
  p.label(1600, 222, "KITCHEN");
  // Dining
  p.rect(1440, 380, 220, 96, { rx: 2 });
  for (const x of [1475, 1550, 1625]) {
    p.chair(x, 350, "s");
    p.chair(x, 506, "n");
  }
  p.label(1550, 560, "DINING");
  // Living
  p.rug(1030, 610, 420, 200);
  p.sofa(1050, 720, 260, 86, "s");
  p.armchair(1380, 660, "w", 76);
  p.circle(1180, 650, 40);
  p.circle(1700, 760, 30, { sw: 1.2 }); // stove
  p.circle(1700, 760, 14, { sw: 0.8 });
  p.label(1190, 450, "LIVING");
  p.note(W / 2, H + DECK - 50, "ENGAWA  ·  TIMBER DECK", { anchor: "middle", size: 16, color: "#111" });

  p.dimH([0, 326, 578, 950, W], -70, -10);
  p.dimH([0, W], -130, -10);
  p.dimV([0, 306, 458, H], -70, -10);
  return p.svg({ title: "GROUND FLOOR PLAN", project: "Still House", kind: "Spatial layout", below: DECK + 70 });
}

/* ══════════════════════════════════════════════════════════════
   03 — Forma Studio: an open-plan creative office on a column grid.
   Reception and waiting to the west, enclosed rooms behind glass to the
   north, workstations along the glazed south and east facades.
   ══════════════════════════════════════════════════════════════ */
function formaStudio() {
  const W = 2200, H = 1300, E = 26, I = 12;
  const p = new Plan(W, H, { ext: E });
  p.footprint();
  const STORE = [E, E, 420, 360];
  const PANTRY = [432, E, 920, 360];
  const MEET = [932, E, 1520, 500];
  const OFFICE = [1532, E, W - E, 500];
  const OPEN = [E, 372, W - E, H - E];
  for (const r of [STORE, PANTRY, OPEN]) p.room(...r);
  // Glass-fronted rooms: open the plan, then draw the partitions.
  p.room(MEET[0], MEET[1], MEET[2], MEET[3]);
  p.room(OFFICE[0], OFFICE[1], OFFICE[2], OFFICE[3]);
  p.room(MEET[0], 360, OFFICE[2], 520); // continuous floor under the partitions
  p.room(MEET[2], 360, OFFICE[0], 520);
  p.glass(932, 500, 1520, 500, { step: 98 });
  p.glass(1532, 500, W - E, 500, { step: 107 });
  p.glass(1526, E + 10, 1526, 500, { step: 95 });
  p.line(932, E, 932, 372, { sw: 12, layer: "cut" }); // solid wall pantry | meeting

  // Concrete floor joints across the open studio.
  p.grid(E, 520, W - 2 * E, H - 520 - E, 300, 0.35);
  // Structural columns.
  for (const x of [620, 1220, 1820]) {
    p.column(x, 600);
    p.column(x, 1000);
  }

  // Doors
  p.door(E - E, 560, 140, E, "v", 1, "start"); // entrance (west)
  p.door(260, 360, 80, I, "h", -1, "end"); // store
  p.opening(560, 360, 160, I); // pantry opens to the studio
  p.door(1360, 500, 90, 1, "h", -1, "start"); // meeting (glass door)
  p.door(1560, 500, 90, 1, "h", -1, "end"); // office

  // Windows: long south and east facades, a few to the north.
  p.window(120, H - E, 1960, E, "h", { mullions: 11 });
  p.window(W - E, 560, 640, E, "v", { mullions: 3 });
  p.window(1020, 0, 420, E, "h", { mullions: 2 });
  p.window(1620, 0, 470, E, "h", { mullions: 2 });
  p.window(500, 0, 300, E, "h", { mullions: 1 });

  // Store
  p.shelves(40, 40, 360, 44, 6);
  p.shelves(40, 100, 44, 240, 4);
  p.shelves(356, 100, 44, 240, 4);
  p.label(220, 250, "STORAGE");
  // Pantry
  p.counter(450, E, 450, 64);
  p.sink(560, E + 32, 70, 40);
  p.fridge(820, E, 80, 64);
  p.rect(560, 170, 220, 80, { rx: 2 });
  for (const x of [600, 670, 740]) {
    p.stool(x, 140);
    p.stool(x, 280);
  }
  p.label(670, 330, "PANTRY");
  // Meeting room
  p.rect(1050, 180, 360, 130, { rx: 6 });
  for (const x of [1100, 1180, 1260, 1340]) {
    p.chair(x, 148, "s");
    p.chair(x, 342, "n");
  }
  p.chair(1018, 245, "e");
  p.chair(1442, 245, "w");
  p.line(1080, E + 6, 1380, E + 6, { sw: 3 }); // screen
  p.label(1226, 445, "MEETING ROOM");
  // Private office
  p.desk(1700, 160, 200, 90, "n");
  p.shelves(2110, 60, 50, 300, 5);
  p.armchair(1640, 335, "e", 76);
  p.armchair(1780, 335, "w", 76);
  p.circle(1710, 335, 26, { sw: 1 });
  p.label(1850, 445, "PRIVATE OFFICE");

  // Reception & waiting
  p.rect(190, 470, 210, 70, { rx: 3, sw: 1.4 }); // desk
  p.rect(330, 540, 70, 120, { rx: 3, sw: 1.4 }); // return
  p.chair(290, 444, "s", 46);
  p.label(250, 790, "RECEPTION");
  p.sofa(60, 990, 92, 230, "w");
  p.armchair(260, 1170, "n", 80);
  p.armchair(380, 1170, "n", 80);
  p.circle(270, 1060, 44);
  p.plant(470, 960, 26);
  p.label(300, 935, "WAITING");

  // Workstations: three benches of eight, along the light.
  for (const [bx, by] of [[760, 700], [1260, 700], [1760, 700], [760, 1030], [1260, 1030]]) {
    for (let i = 0; i < 2; i++) {
      p.desk(bx + i * 160, by, 160, 75, "n");
      p.desk(bx + i * 160, by + 75, 160, 75, "s");
    }
  }
  p.rect(1760, 1085, 320, 115, { rx: 4, sw: 1.2 }); // project table
  for (const x of [1800, 1880, 1960, 2040]) {
    p.stool(x, 1058);
    p.stool(x, 1228);
  }
  p.label(1260, 965, "WORKSTATIONS");
  p.note(1920, 1148, "PROJECT TABLE", { anchor: "middle", size: 14, color: "#111" });

  // Circulation: the main route from the entrance through the studio.
  p.line(60, 690, 520, 690, { sw: 1.2, dash: "10 8", color: MUTE, layer: "text" });
  p.line(520, 690, 520, 548, { sw: 1.2, dash: "10 8", color: MUTE, layer: "text" });
  p.line(520, 548, 2100, 548, { sw: 1.2, dash: "10 8", color: MUTE, layer: "text" });
  p.push("text", `<path d="M2100,538 L2120,548 L2100,558" fill="none" stroke="${MUTE}" stroke-width="1.4"/>`);
  p.note(700, 538, "CIRCULATION", { size: 14 });

  p.dimH([0, 426, 926, 1526, W], -70, -10);
  p.dimH([0, W], -130, -10);
  p.dimV([0, 366, 506, H], -70, -10);
  return p.svg({ title: "GROUND FLOOR PLAN", project: "Forma Studio", kind: "Spatial layout" });
}

const PLANS = { "courtyard-residence-plan": courtyard, "still-house-plan": stillHouse, "forma-studio-plan": formaStudio };

const svgs = Object.entries(PLANS).map(([name, fn]) => {
  const svg = fn();
  writeFileSync(path.join(HERE, `${name}.svg`), svg);
  return [name, svg];
});

// Rasterise with the Playwright Chromium already used by the browser tests.
const { chromium } = await import("playwright");
const browser = await chromium.launch();
for (const [name, svg] of svgs) {
  const [, , w, h] = svg.match(/viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/).slice(1).map(Number);
  const scale = 3600 / w;
  const page = await browser.newPage({ viewport: { width: Math.ceil(w), height: Math.ceil(h) }, deviceScaleFactor: scale });
  await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
  await page.locator("svg").screenshot({ path: path.join(HERE, `${name}.png`) });
  await page.close();
  console.log(`${name}: ${Math.round(w * scale)} × ${Math.round(h * scale)} px`);
}
await browser.close();
