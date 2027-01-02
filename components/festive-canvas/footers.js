// The scene standing on the footer for each occasion other than Christmas and
// New Year (those have the snow drift in Festive.js). Each is painted on one
// canvas in layers, from pale and hazy at the back to the footer's own ink at
// the front, so the scene grows out of the footer. They move gently and react
// to the mouse: the distance shifts, grass parts, hearts scatter, water ripples.
//
// Runs in a worker (footers.worker.js), so there is no `window` or `document`
// here; FestiveCanvas.js sends the size, the mouse and whether it is on screen.
// Loaded only when an occasion is on. Nothing runs while the scene is off
// screen, and visitors who prefer reduced motion get a still.
import { paint as paintPage } from "./paint";

const INK = "#1b2430"; // --color-ink, the footer's background
const PAD = 60; // extra drawn past each side, for layers that shift
const TAU = Math.PI * 2;

/* ---------- Helpers ---------- */

const rnd = (i, salt = 0) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const pick = (arr, i, salt) => arr[Math.floor(rnd(i, salt) * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let dpr = 1; // set by start(); at most 2
const dprNow = () => dpr;

// Draw once to an offscreen canvas; returns it with its CSS size.
function sprite(w, h, draw) {
  const d = dprNow();
  const cw = Math.max(1, Math.round(w * d));
  const ch = Math.max(1, Math.round(h * d));
  const cv = typeof document === "undefined" ? new OffscreenCanvas(cw, ch) : Object.assign(document.createElement("canvas"), { width: cw, height: ch });
  const g = cv.getContext("2d");
  g.scale(d, d);
  draw(g);
  return { cv, w, h };
}
// Many small drawings packed onto one canvas. Hundreds of separate canvases
// make the browser crawl, and it can drop them altogether.
function sheet(items) {
  const d = dprNow();
  const width = Math.max(1400, ...items.map((i) => Math.ceil(i.w) + 2));
  let x = 0;
  let y = 0;
  let tall = 0;
  for (const i of [...items].sort((a, b) => b.h - a.h)) {
    if (x + i.w + 2 > width) {
      x = 0;
      y += tall;
      tall = 0;
    }
    i.sx = x;
    i.sy = y;
    x += Math.ceil(i.w) + 2;
    tall = Math.max(tall, Math.ceil(i.h) + 2);
  }
  const { cv } = sprite(width, y + tall, (g) => {
    for (const i of items) {
      g.save();
      g.translate(i.sx, i.sy);
      g.beginPath();
      g.rect(0, 0, i.w, i.h);
      g.clip();
      i.draw(g);
      g.restore();
    }
  });
  // Find each drawing's painted area, so the empty margin is never redrawn.
  const px = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
  for (const i of items) {
    const X = Math.round(i.sx * d);
    const Y = Math.round(i.sy * d);
    const X2 = Math.min(cv.width, Math.ceil((i.sx + i.w) * d));
    const Y2 = Math.min(cv.height, Math.ceil((i.sy + i.h) * d));
    let [l, t, r, b] = [X2, Y2, X, Y];
    for (let y = Y; y < Y2; y++)
      for (let x = X; x < X2; x++)
        if (px[(y * cv.width + x) * 4 + 3]) {
          if (x < l) l = x;
          if (x >= r) r = x + 1;
          if (y < t) t = y;
          b = y + 1;
        }
    Object.assign(i, { cv, d, l, t, cw: Math.max(1, r - l), ch: Math.max(1, b - t), dx: l / d - i.sx, dy: t / d - i.sy });
  }
}
const cut = (w, h, draw) => ({ w, h, draw });
const blit = (ctx, s, x, y) => {
  ctx.drawImage(s.cv, s.l, s.t, s.cw, s.ch, x + s.dx, y + s.dy, s.cw / s.d, s.ch / s.d);
};
// A full-width static layer, drawn in page coordinates from -PAD to W + PAD.
function layer(W, H, draw) {
  const s = sprite(W + PAD * 2, H, (g) => {
    g.translate(PAD, 0);
    draw(g);
  });
  return (ctx, dx = 0, dy = 0) => ctx.drawImage(s.cv, -PAD + clamp(dx, -PAD, PAD), dy, s.w, s.h);
}
// The same, for a layer with nothing above y0: the empty part is never redrawn.
function strip(W, H, y0, draw) {
  const top = Math.max(0, Math.floor(y0));
  const s = sprite(W + PAD * 2, H - top, (g) => {
    g.translate(PAD, -top);
    draw(g);
  });
  return (ctx, dx = 0) => ctx.drawImage(s.cv, -PAD + clamp(dx, -PAD, PAD), top, s.w, s.h);
}
function sky(g, W, H, stops) {
  const gr = g.createLinearGradient(0, 0, 0, H);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  g.fillStyle = gr;
  g.fillRect(-PAD, 0, W + PAD * 2, H);
}
// A soft rolling line: y for any x.
const ridge = (base, amp, len, seed) => (x) =>
  base - amp * (0.55 * Math.sin(x / len + seed) + 0.3 * Math.sin((x / len) * 2.3 + seed * 2.1) + 0.15 * Math.sin((x / len) * 5.1 + seed * 3.7));
function land(g, W, H, yAt, fill) {
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(-PAD, H);
  for (let x = -PAD; x <= W + PAD; x += 6) g.lineTo(x, yAt(x));
  g.lineTo(W + PAD, H);
  g.fill();
}
// Craggy mountains.
function peaks(g, W, H, base, amp, step, seed, fill, snow) {
  const pts = [];
  for (let x = -PAD - step, i = 0; x <= W + PAD + step; x += step * (0.6 + rnd(i, seed) * 0.8), i++) pts.push([x, base - amp * (i % 2 ? 0.55 + rnd(i, seed + 1) * 0.45 : rnd(i, seed + 2) * 0.4)]);
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(pts[0][0], H);
  pts.forEach(([x, y]) => g.lineTo(x, y));
  g.lineTo(pts[pts.length - 1][0], H);
  g.fill();
  if (!snow) return;
  g.fillStyle = snow;
  pts.forEach(([x, y], i) => {
    if (i % 2 === 0 || !pts[i + 1]) return;
    const [lx, ly] = pts[i - 1];
    const [rx, ry] = pts[i + 1];
    const k = 0.3;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rx - x) * k, y + (ry - y) * k);
    g.lineTo(x + (rx - x) * k * 0.45, y + (ry - y) * k * 0.72);
    g.lineTo(x, y + (base - y) * k * 1.05);
    g.lineTo(x + (lx - x) * k * 0.5, y + (ly - y) * k * 0.7);
    g.lineTo(x + (lx - x) * k, y + (ly - y) * k);
    g.fill();
  });
}
// Still blades of grass along a line.
function tufts(g, W, yAt, n, lo, hi, color, seed) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const x = -PAD + rnd(i, seed) * (W + PAD * 2);
    const h = lo + rnd(i, seed + 1) * (hi - lo);
    const lean = (rnd(i, seed + 2) - 0.5) * h * 0.9;
    const y = yAt(x) + 2;
    const w = 1 + h * 0.045;
    g.moveTo(x - w, y);
    g.quadraticCurveTo(x - w * 0.4 + lean * 0.25, y - h * 0.6, x + lean, y - h);
    g.quadraticCurveTo(x + w * 0.6 + lean * 0.25, y - h * 0.55, x + w, y);
  }
  g.fill();
}
const glowSprite = (r, rgb, a = 0.9) =>
  sprite(r * 2, r * 2, (g) => {
    const gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, `rgba(${rgb},${a})`);
    gr.addColorStop(0.35, `rgba(${rgb},${a * 0.35})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, r * 2, r * 2);
  });
const put = (ctx, s, x, y, k = 1) => ctx.drawImage(s.cv, x - (s.w * k) / 2, y - (s.h * k) / 2, s.w * k, s.h * k);
const dot = (g, x, y, r) => {
  g.moveTo(x + r, y);
  g.arc(x, y, r, 0, TAU);
};
const shape = (g, d, x, y, k, flip) => {
  g.save();
  g.translate(x, y);
  g.scale(flip ? -k : k, k);
  g.fill(new Path2D(d));
  g.restore();
};

/* ---------- Things that stand in the scenes ---------- */

function leafTree(g, x, y, h, colors, trunk, seed) {
  g.strokeStyle = trunk;
  g.lineCap = "round";
  g.lineWidth = h * 0.06;
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + (rnd(seed, 1) - 0.5) * h * 0.1, y - h * 0.3, x, y - h * 0.55);
  g.stroke();
  g.lineWidth = h * 0.03;
  g.beginPath();
  g.moveTo(x, y - h * 0.3);
  g.lineTo(x - h * 0.16, y - h * 0.5);
  g.moveTo(x, y - h * 0.36);
  g.lineTo(x + h * 0.17, y - h * 0.56);
  g.stroke();
  colors.forEach((c, k) => {
    g.fillStyle = c;
    g.beginPath();
    for (let i = 0; i < 13; i++) {
      const a = rnd(i + seed * 17, 3) * TAU;
      const d = Math.sqrt(rnd(i + seed * 17, 4)) * (1 - k * 0.22);
      dot(g, x + Math.cos(a) * h * 0.25 * d - k * h * 0.035, y - h * 0.68 + Math.sin(a) * h * 0.2 * d - k * h * 0.045, h * (0.1 + rnd(i + seed, 5) * 0.045) * (1 - k * 0.3));
    }
    g.fill();
  });
}

// A flat-topped acacia: a splayed trunk and tiers of layered leaf pads.
function acacia(g, x, y, h, leaf, trunk, seed, light) {
  g.strokeStyle = trunk;
  g.lineCap = "round";
  const tips = [-0.5, -0.27, -0.03, 0.24, 0.5];
  tips.forEach((t, i) => {
    const ty = y - h * (0.8 + 0.1 * Math.cos(t * 3) - rnd(i, seed) * 0.05);
    g.lineWidth = h * 0.03;
    g.beginPath();
    g.moveTo(x + t * h * 0.05, y - h * 0.3);
    g.bezierCurveTo(x + t * h * 0.15, y - h * 0.5, x + t * h * 0.6, y - h * 0.6, x + t * h * 1.05, ty);
    g.stroke();
  });
  g.fillStyle = trunk;
  g.beginPath();
  g.moveTo(x - h * 0.06, y + 2);
  g.quadraticCurveTo(x - h * 0.02, y - h * 0.15, x - h * 0.035, y - h * 0.36);
  g.lineTo(x + h * 0.035, y - h * 0.36);
  g.quadraticCurveTo(x + h * 0.02, y - h * 0.15, x + h * 0.06, y + 2);
  g.fill();
  const pads = (c, lift, k) => {
    g.fillStyle = c;
    g.beginPath();
    tips.forEach((t, i) => {
      for (let j = 0; j < 6; j++) {
        const px = x + t * h * 1.05 + (rnd(j + i * 7, seed + 2) - 0.5) * h * 0.4;
        const py = y - h * (0.84 + 0.1 * Math.cos(t * 3) + (rnd(j + i * 7, seed + 3) - 0.4) * 0.07) - lift;
        const rx = h * (0.1 + rnd(j + i, seed + 4) * 0.07) * k;
        g.moveTo(px + rx, py);
        g.ellipse(px, py, rx, rx * 0.3, 0, 0, TAU);
      }
    });
    g.fill();
  };
  pads(leaf, 0, 1);
  if (light) pads(light, h * 0.025, 0.62);
}

function bareTree(g, x, y, h, color, seed) {
  g.strokeStyle = color;
  g.lineCap = "round";
  let c = seed * 31;
  const grow = (bx, by, a, len, w) => {
    const ex = bx + Math.cos(a) * len;
    const ey = by + Math.sin(a) * len;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(bx, by);
    g.quadraticCurveTo((bx + ex) / 2 + (rnd(c++, 1) - 0.5) * len * 0.5, (by + ey) / 2, ex, ey);
    g.stroke();
    if (len < h * 0.045) return;
    const n = rnd(c++, 2) < 0.35 ? 3 : 2;
    for (let i = 0; i < n; i++) grow(ex, ey, a + (i - (n - 1) / 2) * (0.75 + rnd(c++, 3) * 0.4) + (rnd(c++, 4) - 0.5) * 0.35, len * (0.62 + rnd(c++, 5) * 0.16), Math.max(0.8, w * 0.62));
  };
  grow(x, y, -Math.PI / 2 + (rnd(seed, 6) - 0.5) * 0.3, h * 0.28, h * 0.07);
}

// An onion dome with a crescent, `w` wide, sitting on y.
function dome(g, x, y, w, tip = true) {
  g.beginPath();
  g.moveTo(x - w / 2, y);
  g.bezierCurveTo(x - w * 0.72, y - w * 0.42, x - w * 0.2, y - w * 0.6, x, y - w * 0.95);
  g.bezierCurveTo(x + w * 0.2, y - w * 0.6, x + w * 0.72, y - w * 0.42, x + w / 2, y);
  g.fill();
  if (!tip) return;
  g.fillRect(x - w * 0.015 - 0.4, y - w * 1.18, w * 0.03 + 0.8, w * 0.28);
  const r = w * 0.08 + 1;
  const cy = y - w * 1.2 - r;
  g.beginPath();
  g.arc(x, cy, r, 0.9 - Math.PI / 2, TAU - 0.9 - Math.PI / 2);
  g.arc(x, cy - r * 0.45, r * 0.78, TAU - 0.75 - Math.PI / 2, 0.75 - Math.PI / 2, true);
  g.fill();
}
function minaret(g, x, y, h) {
  const w = h * 0.055;
  g.fillRect(x - w, y - h * 0.5, w * 2, h * 0.5);
  g.fillRect(x - w * 0.75, y - h * 0.8, w * 1.5, h * 0.32);
  g.fillRect(x - w * 1.5, y - h * 0.52, w * 3, h * 0.025);
  g.fillRect(x - w * 1.3, y - h * 0.8, w * 2.6, h * 0.022);
  for (let i = -1; i <= 1; i++) g.fillRect(x + i * w * 0.55 - w * 0.12, y - h * 0.86, w * 0.24, h * 0.07);
  dome(g, x, y - h * 0.85, w * 1.9);
}
const arch = (g, x, y, w, h) => {
  g.moveTo(x - w / 2, y);
  g.lineTo(x - w / 2, y - h * 0.55);
  g.quadraticCurveTo(x - w / 2, y - h * 0.85, x, y - h);
  g.quadraticCurveTo(x + w / 2, y - h * 0.85, x + w / 2, y - h * 0.55);
  g.lineTo(x + w / 2, y);
};
function mosque(g, x, y, s, color, lit) {
  g.fillStyle = color;
  [-0.98, -0.66, 0.66, 0.98].forEach((t, i) => minaret(g, x + t * s, y, s * (i === 0 || i === 3 ? 1.25 : 1.5)));
  g.fillRect(x - s * 0.9, y - s * 0.3, s * 1.8, s * 0.32);
  g.fillRect(x - s * 0.52, y - s * 0.46, s * 1.04, s * 0.2);
  g.fillRect(x - s * 0.29, y - s * 0.58, s * 0.58, s * 0.14);
  dome(g, x, y - s * 0.57, s * 0.6);
  [-0.4, 0.4].forEach((t) => dome(g, x + t * s, y - s * 0.45, s * 0.24));
  [-0.76, 0.76].forEach((t) => dome(g, x + t * s, y - s * 0.29, s * 0.2));
  // Crenellations along the walls.
  for (let t = -0.88; t < 0.89; t += 0.05) g.fillRect(x + t * s, y - s * 0.322, s * 0.024, s * 0.03);
  if (!lit) return;
  g.fillStyle = lit;
  g.beginPath();
  arch(g, x, y, s * 0.17, s * 0.34);
  [-0.76, -0.62, -0.48, -0.34, -0.2, 0.2, 0.34, 0.48, 0.62, 0.76].forEach((t) => arch(g, x + t * s, y - s * 0.06, s * 0.07, s * 0.17));
  [-0.2, -0.1, 0, 0.1, 0.2].forEach((t) => arch(g, x + t * s, y - s * 0.475, s * 0.04, s * 0.08));
  g.fill();
}

// A person in silhouette, feet at (x, y). arm: angle of each raised arm.
function person(g, x, y, h, { arms = [], dress, hat, sit } = {}) {
  const r = h * 0.078;
  const legs = sit ? 0 : h * 0.46;
  const hip = y - legs;
  const sh = hip - h * 0.34;
  g.beginPath();
  dot(g, x, sh - r * 1.55, r);
  g.fill();
  g.fillRect(x - r * 0.4, sh - r * 0.9, r * 0.8, r);
  g.beginPath();
  g.moveTo(x - h * 0.115, sh + h * 0.03);
  g.quadraticCurveTo(x, sh - h * 0.05, x + h * 0.115, sh + h * 0.03);
  if (dress) {
    g.lineTo(x + h * 0.07, hip - h * 0.1);
    g.lineTo(x + h * 0.16, y - h * 0.14);
    g.lineTo(x - h * 0.16, y - h * 0.14);
    g.lineTo(x - h * 0.07, hip - h * 0.1);
  } else {
    g.lineTo(x + h * 0.085, hip + h * 0.02);
    g.lineTo(x - h * 0.085, hip + h * 0.02);
  }
  g.fill();
  g.lineCap = "round";
  g.lineJoin = "round";
  g.lineWidth = h * 0.07;
  g.beginPath();
  if (sit) {
    [-1, 1].forEach((k) => {
      g.moveTo(x + k * h * 0.045, hip);
      g.lineTo(x + k * h * 0.06 + h * 0.03, hip + h * 0.06);
      g.lineTo(x + k * h * 0.06 + h * 0.01, hip + h * 0.34);
      g.lineTo(x + k * h * 0.06 + h * 0.06, hip + h * 0.36);
    });
  } else {
    [-1, 1].forEach((k) => {
      g.moveTo(x + k * h * 0.045, hip);
      g.lineTo(x + k * h * 0.06, y - h * 0.02);
    });
  }
  g.stroke();
  g.lineWidth = h * 0.055;
  arms.forEach(([a, b], i) => {
    const k = i ? 1 : -1;
    const sx = x + k * h * 0.1;
    const ex = sx + Math.cos(a) * h * 0.16;
    const ey = sh + h * 0.04 + Math.sin(a) * h * 0.16;
    g.beginPath();
    g.moveTo(sx, sh + h * 0.04);
    g.lineTo(ex, ey);
    g.lineTo(ex + Math.cos(b) * h * 0.17, ey + Math.sin(b) * h * 0.17);
    g.stroke();
  });
  if (hat) {
    const keep = g.fillStyle;
    g.fillStyle = hat;
    g.beginPath();
    g.arc(x, sh - r * 1.75, r * 1.12, Math.PI, 0);
    g.fill();
    g.fillRect(x - r * 1.5, sh - r * 1.9, r * 3, r * 0.34);
    g.fillStyle = keep;
  }
}

const GIRAFFE = "M30 14 L29 5 L32 5 L33 12 L36 12 L38 5 L41 6 L40 15 Q43 19 46 30 L60 64 C72 60 86 62 93 68 C98 73 98 83 95 92 L97 132 L91 132 L87 98 L83 93 L82 132 L76 132 L75 94 C68 96 62 95 57 93 L56 132 L50 132 L49 96 L46 132 L40 132 L42 84 C42 70 37 50 32 31 L21 31 C14 31 13 24 19 22 L28 16Z M94 70 Q102 78 99 98 L96 98 Q98 84 92 74Z";
const ELEPHANT = "M30 32 C36 10 58 8 74 16 C96 6 130 10 139 34 C145 50 143 72 141 98 L122 98 L120 72 C108 76 97 76 88 74 L86 98 L66 98 L64 68 C58 68 52 64 48 60 C43 66 38 66 34 64 C31 76 27 90 17 92 C10 93 9 86 14 84 C23 80 20 56 24 44Z M138 32 Q150 46 147 66 L144 66 Q145 48 136 38Z";

// Birds wheeling in the distance.
function birds(ctx, W, t, y, n, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  const lead = ((t * 16) % (W + 300)) - 150;
  for (let i = 0; i < n; i++) {
    const row = Math.ceil(i / 2) * (i % 2 ? 1 : -1);
    const x = lead - Math.abs(row) * 17 + rnd(i, 1) * 6;
    const by = y + row * 8 + Math.sin(t * 0.7 + i) * 3;
    const f = Math.sin(t * 5 + i * 0.9) * 3.5;
    ctx.moveTo(x - 6, by - f);
    ctx.quadraticCurveTo(x - 2, by - 2, x, by);
    ctx.quadraticCurveTo(x + 2, by - 2, x + 6, by - f);
  }
  ctx.stroke();
}
// Slow banks of mist.
function mist(ctx, W, t, y, rgb, a, seed) {
  for (let i = 0; i < 5; i++) {
    const w = W * 0.5 + 220;
    const x = ((rnd(i, seed) * (W + w) + t * (5 + i * 2)) % (W + w)) - w / 2;
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    gr.addColorStop(0, `rgba(${rgb},${a})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    ctx.save();
    ctx.translate(x, y + rnd(i, seed + 1) * 24);
    ctx.scale(1, 0.1);
    ctx.fillStyle = gr;
    ctx.fillRect(-w / 2, -w / 2, w, w);
    ctx.restore();
  }
}
// A Kenyan flag rippling from a pole top at (x, y).
function kenyaFlag(ctx, x, y, w, t, tone = 1) {
  const h = w * 0.66;
  const n = Math.max(10, Math.round(w / 2));
  const bands = [[0, 0.3, "#20242b"], [0.3, 0.05, "#ffffff"], [0.35, 0.3, "#c8202f"], [0.65, 0.05, "#ffffff"], [0.7, 0.3, "#1f7a3d"]];
  ctx.globalAlpha = tone;
  const off = (u) => Math.sin(u * 7 - t * 5) * w * 0.05 * u;
  for (const [a, b, c] of bands) {
    ctx.fillStyle = c;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) ctx.lineTo(x + (i / n) * w, y + a * h + off(i / n));
    for (let i = n; i >= 0; i--) ctx.lineTo(x + (i / n) * w, y + (a + b) * h + off(i / n) + 0.4);
    ctx.fill();
  }
  const cy = y + h / 2 + off(0.5);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = Math.max(0.8, w * 0.018);
  ctx.beginPath();
  ctx.moveTo(x + w * 0.39, cy - h * 0.36);
  ctx.lineTo(x + w * 0.61, cy + h * 0.36);
  ctx.moveTo(x + w * 0.61, cy - h * 0.36);
  ctx.lineTo(x + w * 0.39, cy + h * 0.36);
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.ellipse(x + w / 2, cy, w * 0.088, h * 0.32, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#c8202f";
  ctx.beginPath();
  ctx.ellipse(x + w / 2, cy, w * 0.07, h * 0.285, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#20242b";
  ctx.beginPath();
  ctx.ellipse(x + w * 0.44, cy, w * 0.022, h * 0.15, 0, 0, TAU);
  ctx.ellipse(x + w * 0.56, cy, w * 0.022, h * 0.15, 0, 0, TAU);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/* ---------- Scenes ----------
   Each is (W, H, k, still) => frame(ctx, t, dt, mouse). k scales drawings to
   the height (1 at 300px). mouse: x, y in the scene, `in` when over it, `p` the
   smoothed sideways position from -1 to 1, v its speed. */

// A faceted heart, as a 3D artist would block it out: rings of points from the
// rim to the crown, front and back. It turns, catches the light, and shows its
// wireframe when the mouse is near.
function polyHeart() {
  const N = 18;
  const rings = [[1, 0], [0.82, 0.34], [0.48, 0.56]];
  const pts = [];
  const ring = (s, z, turn) => {
    const from = pts.length;
    for (let i = 0; i < N; i++) {
      const a = ((i + turn) / N) * TAU;
      const x = 16 * Math.sin(a) ** 3;
      const y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
      pts.push([(x * s) / 16, ((y - 1) * s + 1) / 16, z]);
    }
    return from;
  };
  const faces = [];
  const rim = ring(1, 0, 0);
  for (const side of [1, -1]) {
    let outer = rim;
    for (const [s, z] of rings.slice(1)) {
      const inner = ring(s, z * side, 0);
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        if (i % 2) faces.push([outer + i, outer + j, inner + i], [outer + j, inner + j, inner + i]);
        else faces.push([outer + i, outer + j, inner + j], [outer + i, inner + j, inner + i]);
      }
      outer = inner;
    }
    const top = pts.push([0, 0.1, 0.64 * side]) - 1;
    for (let i = 0; i < N; i++) faces.push([outer + i, outer + ((i + 1) % N), top]);
  }
  const ramp = [[122, 16, 62], [205, 38, 92], [243, 92, 134], [255, 178, 200], [255, 236, 242]];
  const light = [-0.46, -0.62, 0.64];
  return (ctx, x, y, r, turn, tilt, wire) => {
    const [cy, sy, cx, sx] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)];
    const at = pts.map(([a, b, c]) => {
      const x1 = a * cy + c * sy;
      const z1 = c * cy - a * sy;
      return [x1, b * cx - z1 * sx, z1 * cx + b * sx];
    });
    const shown = [];
    for (const f of faces) {
      const [a, b, c] = f.map((i) => at[i]);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const mid = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3 - 0.06, (a[2] + b[2] + c[2]) / 3];
      const len = Math.hypot(...n) || 1;
      const out = n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0 ? -1 : 1;
      n = n.map((q) => (q / len) * out);
      if (n[2] <= 0) continue;
      const lit = clamp(0.34 + 0.66 * (n[0] * light[0] + n[1] * light[1] + n[2] * light[2]), 0, 0.999) * (ramp.length - 1);
      const k = Math.floor(lit);
      shown.push([mid[2], a, b, c, ramp[k].map((q, i) => Math.round(q + (ramp[k + 1][i] - q) * (lit - k)))]);
    }
    shown.sort((a, b) => a[0] - b[0]);
    ctx.lineJoin = "round";
    for (const [, a, b, c, rgb] of shown) {
      ctx.beginPath();
      ctx.moveTo(x + a[0] * r, y + a[1] * r);
      ctx.lineTo(x + b[0] * r, y + b[1] * r);
      ctx.lineTo(x + c[0] * r, y + c[1] * r);
      ctx.closePath();
      ctx.fillStyle = ctx.strokeStyle = `rgb(${rgb.join()})`;
      ctx.lineWidth = 0.8;
      ctx.fill();
      ctx.stroke();
      if (wire > 0.02) {
        ctx.strokeStyle = `rgba(255,255,255,${0.85 * wire})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.fillStyle = `rgba(255,255,255,${wire})`;
        for (const q of [a, b, c]) ctx.fillRect(x + q[0] * r - 1.7, y + q[1] * r - 1.7, 3.4, 3.4);
      }
    }
  };
}

// Valentine's: a rosy sky with heart balloons and a turning low-poly heart,
// over a drift of candy hearts that tumble in and scatter under the mouse.
function hearts(W, H, k, still) {
  const words = ["XOXO", "LOVE", "3D", "HUG", "POLY", "BE MINE", "CUTE"];
  const colors = ["#d92f5b", "#ef5b7b", "#f7a1bd", "#fbd0e0", "#b3244d", "#c9b5f5", "#f58aa6"];
  const n = clamp(Math.round(W / 14), 28, 150);
  const path = (g, r) => {
    g.beginPath();
    g.moveTo(0, r * 1.02);
    g.bezierCurveTo(-r * 1.5, r * 0.1, -r * 1.05, -r * 1.12, 0, -r * 0.45);
    g.bezierCurveTo(r * 1.05, -r * 1.12, r * 1.5, r * 0.1, 0, r * 1.02);
  };
  const cache = new Map();
  const art = (r, c, word) => {
    const key = `${r}${c}${word}`;
    if (!cache.has(key)) {
      cache.set(key, sprite(r * 2.6, r * 2.6, (g) => {
        g.translate(r * 1.3, r * 1.3);
        path(g, r);
        g.fillStyle = c;
        g.fill();
        g.save();
        g.clip();
        g.fillStyle = "rgba(120,10,50,.13)";
        g.beginPath();
        g.ellipse(r * 0.55, r * 0.5, r * 1.15, r * 0.9, -0.7, 0, TAU);
        g.ellipse(-r * 0.15, -r * 0.1, r * 1.05, r * 0.95, -0.7, 0, TAU);
        g.fill("evenodd");
        g.restore();
        g.strokeStyle = "rgba(255,255,255,.75)";
        g.lineWidth = r * 0.13;
        g.lineCap = "round";
        g.beginPath();
        g.arc(-r * 0.42, -r * 0.24, r * 0.36, Math.PI * 0.95, Math.PI * 1.45);
        g.stroke();
        if (word) {
          g.fillStyle = "#b3244d";
          g.font = `700 ${r * (word.length > 4 ? 0.34 : 0.46)}px sans-serif`;
          g.textAlign = "center";
          g.fillText(word, 0, r * 0.16);
        }
      }));
    }
    return cache.get(key);
  };
  const b = Array.from({ length: n }, (_, i) => {
    const big = i % 11 === 5;
    const r = Math.round((big ? 23 : 8 + rnd(i, 1) * 10) * (0.55 + 0.45 * k));
    const x = r + rnd(i, 2) * (W - 2 * r);
    const y = -30 - rnd(i, 3) * 900;
    return { x, y, px: x, py: y, r, a: (rnd(i, 4) - 0.5) * 1.6, s: art(r, big ? pick(["#fbd0e0", "#fff0f5", "#e6dcff"], i, 6) : pick(colors, i, 5), big ? pick(words, i, 7) : "") };
  });
  const step = (dt, m) => {
    for (const o of b) {
      const vx = (o.x - o.px) * 0.985;
      const vy = (o.y - o.py) * 0.985;
      o.px = o.x;
      o.py = o.y;
      o.x += vx;
      o.y += vy + 1300 * dt * dt;
      if (m && m.in) {
        const dx = o.x - m.x;
        const dy = o.y - m.y;
        const d = Math.hypot(dx, dy);
        const R = 44 + o.r;
        if (d < R && d > 0.1) {
          const f = ((R - d) / R) * 7;
          o.x += (dx / d) * f;
          o.y += (dy / d) * f - 1;
        }
      }
    }
    for (let it = 0; it < 4; it++) {
      for (let i = 0; i < n; i++) {
        const p = b[i];
        for (let j = i + 1; j < n; j++) {
          const q = b[j];
          const dx = q.x - p.x;
          const min = (p.r + q.r) * 0.9;
          if (dx > min || dx < -min) continue;
          const dy = q.y - p.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= min * min || d2 === 0) continue;
          const d = Math.sqrt(d2);
          const o = (min - d) / d / 2;
          p.x -= dx * o;
          p.y -= dy * o;
          q.x += dx * o;
          q.y += dy * o;
        }
      }
      for (const o of b) {
        if (o.y > H - o.r * 0.75) {
          o.y = H - o.r * 0.75;
          o.px += (o.x - o.px) * 0.4; // friction
        }
        o.x = clamp(o.x, o.r * 0.6, W - o.r * 0.6);
      }
    }
    for (const o of b) o.a += ((o.x - o.px) / o.r) * 0.5;
  };
  if (still) for (let i = 0; i < 420; i++) step(1 / 60);

  let pile = null;
  let pileTop = H * 0.55;
  let rest = 0;
  const drawPile = (g) => {
    for (const o of b) {
      if (o.y < -40) continue;
      g.save();
      g.translate(o.x, o.y);
      g.rotate(o.a);
      g.drawImage(o.s.cv, -o.s.w / 2, -o.s.h / 2, o.s.w, o.s.h);
      g.restore();
    }
  };
  const wide = W > 700;
  const hx = W * 0.5;
  const hy = H * 0.43;
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.22, "#fbe6ee"], [0.55, "#fbc3d3"], [0.85, "#f39ab8"], [1, "#e77aa2"]]);
    [[126, 0.3], [108, 0.45]].forEach(([r, a]) => {
      g.fillStyle = `rgba(255,246,236,${a})`;
      g.beginPath();
      dot(g, hx, hy, r * k);
      g.fill();
    });
  });
  // Banks of cloud: overlapping puffs on a flat base.
  const bank = (base, size, gap, fill, seed) =>
    strip(W, H, base - size * 0.9, (g) => {
      g.fillStyle = fill;
      g.fillRect(-PAD, base, W + PAD * 2, H);
      g.beginPath();
      for (let i = 0, x = -PAD - size; x < W + PAD + size; i++, x += gap * (0.6 + rnd(i, seed) * 0.8)) dot(g, x, base + size * 0.25, size * (0.45 + rnd(i, seed + 1) * 0.65));
      g.fill();
    });
  const far = bank(H * 0.74, 40 * k, 50 * k, "#fbd5e1", 3);
  const mid = bank(H * 0.84, 46 * k, 58 * k, "#f8bccf", 8);
  const near = bank(H * 0.95, 48 * k, 62 * k, "#f19ab7", 14);
  // Small clouds drifting by.
  const puff = (w) =>
    sprite(w, w * 0.45, (g) => {
      g.fillStyle = "rgba(255,255,255,.75)";
      g.beginPath();
      [[0.2, 0.72, 0.12], [0.37, 0.52, 0.19], [0.58, 0.44, 0.2], [0.78, 0.68, 0.14]].forEach(([x, y, r]) => dot(g, w * x, w * 0.45 * y, w * r * 0.9));
      g.fill();
      g.clearRect(0, w * 0.36, w, w);
    });
  const drift = [[0.06, 0.24, 96], [0.3, 0.13, 70], [0.69, 0.2, 110], [0.92, 0.33, 78]].slice(0, wide ? 4 : 2).map(([x, y, w], i) => ({ x, y, s: puff(w * k), v: 5 + i * 2 }));
  // Hot-air balloons shaped like hearts.
  const balloon = (r, [c, d, e]) =>
    sprite(r * 2.6, r * 3.7, (g) => {
      const cx = r * 1.3;
      g.strokeStyle = "#8c3a5c";
      g.lineWidth = Math.max(0.8, r * 0.03);
      g.beginPath();
      [-1, 1].forEach((q) => {
        g.moveTo(cx + q * r * 0.34, r * 1.95);
        g.lineTo(cx + q * r * 0.17, r * 2.85);
      });
      g.stroke();
      g.translate(cx, r * 1.2);
      path(g, r);
      g.save();
      g.clip();
      g.fillStyle = c;
      g.fillRect(-r * 2, -r * 2, r * 4, r * 4);
      // Panels, gathered at the foot of the balloon.
      g.fillStyle = d;
      [[-1.5, -0.86], [-0.3, 0.3], [0.86, 1.5]].forEach(([a, b]) => {
        g.beginPath();
        g.moveTo(0, r * 1.05);
        g.bezierCurveTo(a * r * 0.9, r * 0.45, a * r, -r * 0.3, a * r * 0.8, -r * 1.2);
        g.lineTo(b * r * 0.8, -r * 1.2);
        g.bezierCurveTo(b * r, -r * 0.3, b * r * 0.9, r * 0.45, 0, r * 1.05);
        g.fill();
      });
      g.fillStyle = "rgba(110,10,60,.12)";
      g.beginPath();
      g.rect(-r * 2, -r * 2, r * 4, r * 4);
      g.ellipse(-r * 0.25, -r * 0.25, r * 1.15, r * 1.25, -0.5, 0, TAU);
      g.fill("evenodd");
      g.restore();
      g.fillStyle = e;
      g.beginPath();
      g.roundRect ? g.roundRect(-r * 0.2, r * 1.62, r * 0.4, r * 0.32, r * 0.07) : g.rect(-r * 0.2, r * 1.62, r * 0.4, r * 0.32);
      g.fill();
      g.fillStyle = "rgba(255,255,255,.45)";
      g.fillRect(-r * 0.2, r * 1.68, r * 0.4, r * 0.05);
    });
  const SKINS = [["#ef5b7b", "#fff0f5", "#8c4a5c"], ["#c9b5f5", "#8f77d6", "#6b4a7c"], ["#fff0f5", "#f7a1bd", "#a0566e"], ["#d92f5b", "#f58aa6", "#7c3550"]];
  const balloons = (wide ? [[0.11, 0.4, 36, 0], [0.235, 0.24, 22, 1], [0.345, 0.5, 17, 3], [0.66, 0.3, 19, 2], [0.77, 0.47, 31, 1], [0.9, 0.26, 25, 3]] : [[0.13, 0.32, 24, 0], [0.86, 0.26, 20, 1]]).map(([x, y, r, c], i) => ({ x: x * W, y: y * H, i, s: balloon(Math.round(r * k), SKINS[c]), depth: r / 36, lift: 0 }));
  const solid = polyHeart();
  let wire = 0;
  let turn = 0;
  return (ctx, t, dt, m) => {
    // Once the pile is at rest it is one picture, until the mouse comes near.
    const stir = m.in && m.y > pileTop - 60;
    if (stir) {
      rest = 0;
      pile = null;
    }
    if (!still && !pile) {
      step(1 / 60, m);
      let most = 0;
      for (const o of b) most = Math.max(most, Math.abs(o.x - o.px) + Math.abs(o.y - o.py));
      rest = most < 0.35 ? rest + 1 : 0;
      if (rest > 45) {
        pileTop = Math.max(0, Math.min(...b.map((o) => o.y - o.r * 1.3)));
        pile = strip(W, H, pileTop, drawPile);
      }
    }
    back(ctx, -m.p * 4);
    for (const c of drift) ctx.drawImage(c.s.cv, ((c.x * W + t * c.v) % (W + c.s.w * 2)) - c.s.w, c.y * H, c.s.w, c.s.h);
    far(ctx, -m.p * 8);
    for (const q of balloons) {
      const x = q.x + Math.sin(t * 0.22 + q.i * 1.9) * 16 * k - m.p * 22 * q.depth;
      const y = q.y + Math.sin(t * 0.6 + q.i * 2.3) * 6 * k;
      const over = m.in && Math.hypot(m.x - x, m.y - y) < q.s.w * 0.6;
      q.lift += ((over ? 1 : 0) - q.lift) * Math.min(1, dt * 3);
      ctx.save();
      ctx.translate(x, y - q.lift * 20 * k);
      ctx.rotate(Math.sin(t * 0.6 + q.i) * 0.05);
      ctx.drawImage(q.s.cv, -q.s.w / 2, -q.s.h * 0.36, q.s.w, q.s.h);
      ctx.restore();
    }
    // The heart: rocks from side to side, leans to the mouse, and beats.
    const close = m.in && Math.hypot(m.x - hx, m.y - hy) < 150 * k;
    wire += ((close ? 1 : 0) - wire) * Math.min(1, dt * 5);
    turn += ((m.in ? clamp((m.x - hx) / (W * 0.4), -1, 1) * 0.7 : 0) - turn) * Math.min(1, dt * 3);
    const u = (t * 0.9) % 1;
    const beat = 1 + 0.035 * Math.exp(-(((u - 0.12) / 0.05) ** 2)) + 0.025 * Math.exp(-(((u - 0.32) / 0.06) ** 2));
    solid(ctx, hx - m.p * 12, hy + Math.sin(t * 0.8) * 3 * k, 88 * k * beat, Math.sin(t * 0.45) * 0.62 + turn, 0.1 + Math.sin(t * 0.33) * 0.1, wire);
    mid(ctx, -m.p * 14);
    near(ctx, -m.p * 20);
    if (pile) pile(ctx);
    else drawPile(ctx);
  };
}

// Eid al-Fitr: an old city of domes and minarets at dusk, lamps coming on.
function domes(W, H, k) {
  const town = (g, base, seed, color, lo, hi, lit) => {
    for (let x = -PAD, i = 0; x < W + PAD; i++) {
      const w = (26 + rnd(i, seed) * 42) * k;
      const h = (lo + rnd(i, seed + 1) * (hi - lo)) * k;
      g.fillStyle = color;
      g.fillRect(x, base - h, w + 1, h + H);
      const kind = rnd(i, seed + 2);
      if (kind < 0.3) dome(g, x + w / 2, base - h + 1, w * 0.72, kind < 0.16);
      else if (kind < 0.45) minaret(g, x + w / 2, base - h * 0.4, h * 1.5 + 30 * k);
      else for (let c = 0; c < w - 3; c += 7 * k) g.fillRect(x + c, base - h - 3 * k, 4 * k, 4 * k);
      if (lit) {
        g.fillStyle = lit;
        g.beginPath();
        for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) if (rnd(i * 9 + r * 3 + c, seed + 3) < 0.42) arch(g, x + w * (0.22 + c * 0.28), base - h + (20 + r * 17) * k, 5 * k, 9 * k);
        g.fill();
      }
      x += w;
    }
  };
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.4, "#fbe6cf"], [0.75, "#f7c3a0"], [1, "#e79a8b"]]);
    g.fillStyle = "#fff3dc";
    g.beginPath();
    dot(g, W * 0.68, H * 0.42, 34 * k);
    g.fill();
    town(g, H * 0.86, 3, "#eab7a0", 20, 74);
  });
  const mid = layer(W, H, (g) => {
    mosque(g, W * 0.24, H * 0.92, 104 * k, "#b87f86", "#ffdf9a");
    if (W > 800) mosque(g, W * 0.83, H * 0.93, 82 * k, "#b87f86", "#ffdf9a");
    town(g, H * 0.97, 11, "#a87381", 14, 44);
  });
  const front = layer(W, H, (g) => {
    mosque(g, W * 0.54, H * 0.985, 122 * k, "#4d4560", "#ffd27a");
    town(g, H * 1.03, 23, INK, 20, 56, "#f4c25a");
  });
  const glow = glowSprite(16, "255,205,110", 0.75);
  const lamps = Array.from({ length: Math.round(W / 46) }, (_, i) => [i * 46 + rnd(i, 30) * 30, H - (26 + rnd(i, 31) * 30) * k]);
  return (ctx, t, dt, m) => {
    back(ctx, -m.p * 6);
    birds(ctx, W, t, H * 0.3, 9, "#a87381");
    mid(ctx, -m.p * 14);
    front(ctx, -m.p * 28);
    lamps.forEach(([x, y], i) => {
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 1.6 + i * 2.4);
      put(ctx, glow, x - m.p * 28, y);
    });
    ctx.globalAlpha = 1;
  };
}

// Eid al-Adha: a shepherd bringing the flock over the hills.
function flock(W, H, k) {
  const path = ridge(H * 0.82, 13 * k, 210, 2.4);
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.5, "#fbe9c4"], [1, "#f8cf94"]]);
    g.fillStyle = "#fbd78b";
    g.beginPath();
    dot(g, W * 0.3, H * 0.44, 30 * k);
    g.fill();
    land(g, W, H, ridge(H * 0.52, 26 * k, 170, 1), "#d5e5cf");
    land(g, W, H, ridge(H * 0.6, 24 * k, 230, 4), "#b6d6b3");
  });
  const mid = layer(W, H, (g) => {
    const y = ridge(H * 0.72, 20 * k, 260, 5.2);
    mosque(g, W * 0.7, y(W * 0.7) + 8 * k, 66 * k, "#f6e6bd", "#5f9a70");
    for (let i = 0; i < W / 62; i++) {
      // Cypresses in loose groups.
      const x = -PAD + i * 66 + rnd(i, 3) * 50;
      if (Math.abs(x - W * 0.7) < 78 * k || rnd(i, 4) < 0.3) continue;
      const h = (34 + rnd(i, 5) * 34) * k;
      g.fillStyle = i % 2 ? "#5f9a70" : "#74ab80";
      g.beginPath();
      g.ellipse(x, y(x) - h * 0.45, h * 0.13, h * 0.55, 0, 0, TAU);
      g.fill();
    }
    land(g, W, H, y, "#8fc294");
    // Field lines following the slope.
    g.strokeStyle = "rgba(255,255,255,.22)";
    g.lineWidth = 1.5;
    for (let j = 1; j < 5; j++) {
      g.beginPath();
      for (let x = -PAD; x < W + PAD; x += 8) g.lineTo(x, y(x) + j * 9 * k + Math.sin(x / 90 + j) * 3);
      g.stroke();
    }
    land(g, W, H, path, "#5fa873");
    tufts(g, W, path, W / 7, 4, 11 * k, "#5fa873", 8);
  });
  const fy = ridge(H * 0.965, 7 * k, 150, 7);
  const front = layer(W, H, (g) => {
    tufts(g, W, fy, W / 2.6, 9 * k, 34 * k, "#2f6b4d", 12);
    land(g, W, H, fy, INK);
    tufts(g, W, fy, W / 3, 6 * k, 22 * k, INK, 15);
  });
  const sheep = (ctx, x, y, s, t, i) => {
    const g = t * 5 + i * 1.7;
    ctx.strokeStyle = "#39404b";
    ctx.lineWidth = s * 0.075;
    ctx.lineCap = "round";
    ctx.beginPath();
    [-0.3, -0.16, 0.2, 0.34].forEach((o, j) => {
      const sw = Math.sin(g + j * 1.9) * s * 0.09;
      ctx.moveTo(x + o * s, y - s * 0.34);
      ctx.lineTo(x + o * s + sw, y - Math.max(0, Math.cos(g + j * 1.9)) * s * 0.05);
    });
    ctx.stroke();
    const by = y - s * 0.5 + Math.sin(g * 2) * s * 0.012;
    const wool = (c, dx, dy, q) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      for (let j = 0; j < 11; j++) {
        const a = (j / 11) * TAU;
        dot(ctx, x + dx + Math.cos(a) * s * 0.33 * q, by + dy + Math.sin(a) * s * 0.17 * q, s * 0.145 * q);
      }
      ctx.ellipse(x + dx, by + dy, s * 0.36 * q, s * 0.2 * q, 0, 0, TAU);
      ctx.fill();
    };
    wool("#d9d3c6", 0, s * 0.025, 1);
    wool("#fffdf7", -s * 0.015, -s * 0.035, 0.9);
    const graze = Math.max(0, Math.sin(t * 0.35 + i * 2.1)) * s * 0.1;
    const hx = x - s * 0.5;
    const hy = by - s * 0.1 + graze;
    ctx.fillStyle = "#39404b";
    ctx.beginPath();
    ctx.ellipse(hx, hy, s * 0.095, s * 0.155, 0.45, 0, TAU);
    ctx.ellipse(hx + s * 0.1, hy - s * 0.07, s * 0.085, s * 0.035, 0.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#fffdf7";
    ctx.beginPath();
    dot(ctx, hx + s * 0.045, hy - s * 0.15, s * 0.07);
    dot(ctx, hx - s * 0.03, hy - s * 0.02, s * 0.018);
    ctx.fill();
  };
  return (ctx, t, dt, m) => {
    back(ctx, -m.p * 5);
    mid(ctx, -m.p * 12);
    const span = W + 760 * k;
    const lead = W + 60 - ((t * 15 + W * 0.45) % span);
    for (let i = 0; i < 11; i++) {
      const x = lead + 62 * k + i * 50 * k + (rnd(i, 1) - 0.5) * 22 * k - m.p * 12;
      sheep(ctx, x, path(x + m.p * 12) + (3 + rnd(i, 2) * 13) * k, (i % 4 === 3 ? 34 : 50 + rnd(i, 3) * 10) * k, t, i);
    }
    ctx.fillStyle = ctx.strokeStyle = "#4b3a4e";
    const sx = lead - m.p * 12;
    const sy = path(lead) + 7 * k;
    person(ctx, sx, sy, 74 * k, { dress: true, arms: [[2.2, 2.9], [1.5, 1.7]] });
    ctx.lineWidth = 2.4 * k;
    ctx.beginPath();
    ctx.moveTo(sx - 21 * k, sy);
    ctx.lineTo(sx - 21 * k, sy - 72 * k);
    ctx.arc(sx - 16 * k, sy - 72 * k, 5 * k, Math.PI, 0.2);
    ctx.stroke();
    front(ctx, -m.p * 26);
  };
}

/* Meadows: blades and flowers that sway and part around the mouse. */

const petals = (g, n, rx, ry, off) => {
  for (let i = 0; i < n; i++) {
    g.save();
    g.rotate((i / n) * TAU);
    g.beginPath();
    g.ellipse(0, -off, rx, ry, 0, 0, TAU);
    g.fill();
    g.restore();
  }
};
const BLOOMS = {
  daisy: (g, r, c) => {
    g.fillStyle = c;
    petals(g, 12, r * 0.17, r * 0.44, r * 0.56);
    g.fillStyle = "#f4b630";
    g.beginPath();
    dot(g, 0, 0, r * 0.3);
    g.fill();
    g.fillStyle = "#d98f16";
    g.beginPath();
    for (let i = 0; i < 7; i++) dot(g, Math.cos(i * 2.4) * r * 0.035 * i, Math.sin(i * 2.4) * r * 0.035 * i, r * 0.04);
    g.fill();
  },
  peony: (g, r, c) => {
    [[9, 0.42, 0.46, 0.54, 1], [8, 0.34, 0.38, 0.38, 0.85], [6, 0.26, 0.3, 0.2, 0.7]].forEach(([n, rx, ry, off, a], i) => {
      g.fillStyle = c;
      petals(g, n, r * rx, r * ry, r * off);
      g.fillStyle = `rgba(255,255,255,${0.16 + i * 0.12})`;
      petals(g, n, r * rx * 0.72, r * ry * 0.7, r * off * 1.1 * a);
    });
    g.fillStyle = "#ffe08a";
    g.beginPath();
    for (let i = 0; i < 6; i++) dot(g, Math.cos(i) * r * 0.1, Math.sin(i) * r * 0.1, r * 0.05);
    g.fill();
  },
  poppy: (g, r, c) => {
    g.fillStyle = c;
    petals(g, 4, r * 0.56, r * 0.48, r * 0.42);
    g.fillStyle = "rgba(90,10,20,.28)";
    petals(g, 4, r * 0.2, r * 0.26, r * 0.24);
    g.fillStyle = "#2c2430";
    g.beginPath();
    dot(g, 0, 0, r * 0.19);
    g.fill();
  },
  tulip: (g, r, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(0, r * 0.9);
    g.bezierCurveTo(-r * 0.95, r * 0.8, -r * 0.75, -r * 0.3, -r * 0.62, -r * 0.95);
    g.quadraticCurveTo(-r * 0.3, -r * 0.7, -r * 0.2, -r * 0.35);
    g.quadraticCurveTo(-r * 0.1, -r * 0.8, 0, -r * 1.1);
    g.quadraticCurveTo(r * 0.1, -r * 0.8, r * 0.2, -r * 0.35);
    g.quadraticCurveTo(r * 0.3, -r * 0.7, r * 0.62, -r * 0.95);
    g.bezierCurveTo(r * 0.75, -r * 0.3, r * 0.95, r * 0.8, 0, r * 0.9);
    g.fill();
    g.fillStyle = "rgba(255,255,255,.28)";
    g.beginPath();
    g.moveTo(0, r * 0.85);
    g.bezierCurveTo(-r * 0.5, r * 0.4, -r * 0.35, -r * 0.5, 0, -r * 1.1);
    g.bezierCurveTo(r * 0.35, -r * 0.5, r * 0.5, r * 0.4, 0, r * 0.85);
    g.fill();
  },
  spire: (g, r, c) => {
    // Foxglove or lupin: bells up a stem.
    for (let i = 0; i < 9; i++) {
      const y = r * 1.7 - i * r * 0.42;
      const q = r * (0.42 - i * 0.034);
      g.fillStyle = c;
      g.beginPath();
      g.ellipse(-q * 0.72, y, q * 0.72, q * 0.52, 0.5, 0, TAU);
      g.ellipse(q * 0.72, y - r * 0.16, q * 0.72, q * 0.52, -0.5, 0, TAU);
      g.fill();
      g.fillStyle = "rgba(255,255,255,.35)";
      g.beginPath();
      dot(g, -q * 0.9, y + q * 0.12, q * 0.2);
      dot(g, q * 0.9, y - r * 0.16 + q * 0.12, q * 0.2);
      g.fill();
    }
  },
};

// rows: back to front, each { y, n, lo, hi, greens, blooms, size }
// Blades are painted once, in clumps, and each flower once with its stem; the
// clumps and flowers are then leaned over about their feet every frame.
function meadow(W, H, k, rows, extras = {}) {
  const blade = (g, x, y, h, lean, w) => {
    g.moveTo(x - w, y + 3);
    g.quadraticCurveTo(x - w * 0.7 + lean * 0.2, y - h * 0.6, x + lean, y - h);
    g.quadraticCurveTo(x + w * 0.7 + lean * 0.2, y - h * 0.55, x + w, y + 3);
  };
  const SIDE = 18 * k + 6;
  const built = rows.map((row, ri) => {
    const count = Math.round((W / 1440) * row.n * 1.5) + 12;
    const gap = 50 * k;
    const clumps = Array.from({ length: Math.ceil((W + 40) / gap) }, (_, i) => ({ x: -20 + i * gap, list: [] }));
    const things = [];
    const tall = row.hi * k * 1.05;
    for (let i = 0; i < count; i++) {
      const x = -20 + rnd(i, ri + 10) * (W + 40);
      const h = (row.lo + rnd(i, ri + 30) * (row.hi - row.lo)) * k;
      const lean = (rnd(i, ri + 60) - 0.5) * 2 * 16 * k;
      const color = row.greens[Math.floor(rnd(i, ri + 80) * row.greens.length)];
      const drop = rnd(i, ri + 20) * 9 * k;
      if (row.blooms && rnd(i, ri + 40) < row.share * 0.67) {
        const [kind, c] = pick(row.blooms, i, ri + 50);
        const r = Math.round(row.size * k * (0.8 + rnd(i, ri + 90) * 0.5));
        const fh = h * 1.12;
        const art = cut(r * 3 + 44 * k, fh + r * 2.2 + 6, (g) => {
          const cx = (r * 3 + 44 * k) / 2;
          const y = fh + r * 2.2;
          g.fillStyle = color;
          g.beginPath();
          blade(g, cx, y, fh, 0, (1.4 + ri * 0.6) * k);
          [-1, 1].forEach((d) => {
            const ly = y - fh * (0.3 + d * 0.06);
            g.moveTo(cx, ly);
            g.quadraticCurveTo(cx + d * 9 * k, ly - 13 * k, cx + d * 18 * k, ly - 15 * k);
            g.quadraticCurveTo(cx + d * 14 * k, ly - 1 * k, cx, ly + 3 * k);
          });
          g.fill();
          g.translate(cx, r * 2.2);
          g.rotate(lean * 0.012);
          BLOOMS[kind](g, r, c);
        });
        things.push({ x, y: row.y * H + drop, h: fh, art, foot: 6, push: 0 });
      } else clumps[clamp(Math.floor((x + 20) / gap), 0, clumps.length - 1)].list.push([x, h, lean, color, drop]);
    }
    for (const c of clumps) {
      if (!c.list.length) continue;
      const w = gap + SIDE * 2;
      const art = cut(w, tall + 14 * k + 4, (g) => {
        for (const color of row.greens) {
          g.fillStyle = color;
          g.beginPath();
          for (const [x, h, lean, col, drop] of c.list) if (col === color) blade(g, x - c.x + SIDE, tall + drop, h, lean, (2.2 + ri * 1.1) * k);
          g.fill();
        }
      });
      things.push({ x: c.x + gap / 2, y: row.y * H, h: tall, art, foot: 14 * k + 4, push: 0 });
    }
    // Mixed along the row, so flowers sit among the grass.
    return { ...row, things: things.sort((a, b) => rnd(a.x, 1) - rnd(b.x, 1)) };
  });
  sheet(built.flatMap((row) => row.things.map((p) => p.art)));
  const back = extras.back && layer(W, H, extras.back);
  const flies = Array.from({ length: extras.flies || 0 }, (_, i) => i);
  return (ctx, t, dt, m) => {
    back?.(ctx, -m.p * 8);
    built.forEach((row, ri) => {
      for (const p of row.things) {
        const d = p.x - m.x;
        const want = m.in && Math.abs(d) < 110 ? Math.sign(d || 1) * (1 - Math.abs(d) / 110) * 0.62 : 0;
        p.push += (want - p.push) * Math.min(1, dt * 7);
        const a = Math.sin(t * 1.15 + p.x * 0.013 + ri) * 0.05 + Math.sin(t * 2.3 + p.x * 0.05) * 0.018 + p.push;
        ctx.save();
        ctx.transform(1, 0, -a, 1 - Math.abs(a) * 0.14, p.x, p.y);
        blit(ctx, p.art, -p.art.w / 2, p.foot - p.art.h);
        ctx.restore();
      }
      extras.after?.[ri]?.(ctx, t, m);
    });
    flies.forEach((i) => {
      // Butterflies.
      const x = W * rnd(i, 1) + Math.sin(t * 0.35 + i * 2) * 120 + Math.sin(t * 1.3 + i) * 16;
      const y = H * (0.24 + rnd(i, 2) * 0.28) + Math.sin(t * 0.9 + i * 3) * 16;
      const f = 0.35 + 0.65 * Math.abs(Math.sin(t * 7 + i));
      const s = (7 + rnd(i, 3) * 4) * k;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(t * 0.5 + i) * 0.5);
      ctx.fillStyle = extras.wing[i % extras.wing.length];
      ctx.beginPath();
      [-1, 1].forEach((d) => {
        ctx.ellipse(d * s * 0.6 * f, -s * 0.35, s * 0.62 * f, s * 0.6, d * 0.6, 0, TAU);
        ctx.ellipse(d * s * 0.45 * f, s * 0.4, s * 0.42 * f, s * 0.45, -d * 0.5, 0, TAU);
      });
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.fillRect(-0.9, -s * 0.6, 1.8, s * 1.2);
      ctx.restore();
    });
  };
}

// Easter: painted eggs nestled in spring grass, and ears that duck away.
function easterMeadow(W, H, k) {
  const pal = [["#c9c6f7", "#7d74e0", "#fff"], ["#fbeb9a", "#e0882b", "#fff"], ["#fbd0e0", "#dd4f86", "#fff3c0"], ["#b6f0e0", "#16927f", "#fff"], ["#fbd3b4", "#d9603c", "#fff"], ["#cfe6fb", "#3d7fc0", "#ffe58a"]];
  const egg = ([c, d, e], kind, s) =>
    cut(s, s * 1.3, (g) => {
      const w = s;
      const h = s * 1.3;
      g.beginPath();
      g.moveTo(w / 2, 1);
      g.bezierCurveTo(w * 0.86, 1, w - 1, h * 0.45, w - 1, h * 0.63);
      g.bezierCurveTo(w - 1, h * 0.9, w * 0.72, h - 1, w / 2, h - 1);
      g.bezierCurveTo(w * 0.28, h - 1, 1, h * 0.9, 1, h * 0.63);
      g.bezierCurveTo(1, h * 0.45, w * 0.14, 1, w / 2, 1);
      g.clip();
      g.fillStyle = c;
      g.fillRect(0, 0, w, h);
      const band = (y, th, col) => {
        g.strokeStyle = col;
        g.lineWidth = th;
        g.beginPath();
        g.moveTo(0, y);
        g.quadraticCurveTo(w / 2, y + h * 0.09, w, y);
        g.stroke();
      };
      const zig = (y, amp, col) => {
        g.strokeStyle = col;
        g.lineWidth = h * 0.03;
        g.beginPath();
        for (let i = 0; i <= 10; i++) g.lineTo((i / 10) * w, y + (i % 2 ? amp : -amp) + Math.sin((i / 10) * Math.PI) * h * 0.045);
        g.stroke();
      };
      const dots = (y, r, col) => {
        g.fillStyle = col;
        g.beginPath();
        for (let i = 0; i < 7; i++) dot(g, w * (0.06 + i * 0.147), y + Math.sin((i / 6) * Math.PI) * h * 0.045, r);
        g.fill();
      };
      if (kind === 0) { band(h * 0.3, h * 0.05, d); zig(h * 0.46, h * 0.045, d); dots(h * 0.46 + h * 0.13, h * 0.026, e); band(h * 0.7, h * 0.07, d); dots(h * 0.82, h * 0.022, d); }
      if (kind === 1) { dots(h * 0.24, h * 0.028, d); band(h * 0.37, h * 0.12, e); zig(h * 0.37, h * 0.032, d); dots(h * 0.53, h * 0.035, d); band(h * 0.68, h * 0.12, e); zig(h * 0.68, h * 0.032, d); }
      if (kind === 2) for (let i = 0; i < 9; i++) { g.save(); g.translate(w * (0.2 + (i % 3) * 0.3 + (Math.floor(i / 3) % 2) * 0.1), h * (0.27 + Math.floor(i / 3) * 0.24)); g.fillStyle = e; petals(g, 5, w * 0.045, w * 0.06, w * 0.065); g.fillStyle = d; g.beginPath(); dot(g, 0, 0, w * 0.035); g.fill(); g.restore(); }
      g.fillStyle = "rgba(40,20,70,.10)";
      g.beginPath();
      g.rect(0, 0, w, h);
      g.ellipse(w * 0.42, h * 0.44, w * 0.52, h * 0.52, 0, 0, TAU);
      g.fill("evenodd");
      g.fillStyle = "rgba(255,255,255,.55)";
      g.beginPath();
      g.ellipse(w * 0.3, h * 0.28, w * 0.07, h * 0.1, 0.4, 0, TAU);
      g.fill();
    });
  const eggs = Array.from({ length: Math.round(W / 105) + 1 }, (_, i) => ({ x: i * 108 + rnd(i, 1) * 46 - 10, s: egg(pal[i % 6], (i * 2 + Math.floor(i / 3)) % 3, Math.round((46 + rnd(i, 2) * 26) * k)), a: (rnd(i, 3) - 0.5) * 0.6, row: i % 2 }));
  sheet(eggs.map((e) => e.s));
  const show = (row, y) => (ctx, t, m) => {
    for (const e of eggs) {
      if (e.row !== row) continue;
      ctx.save();
      ctx.translate(e.x, y * H);
      ctx.rotate(e.a + (m.in && Math.abs(m.x - e.x) < 50 ? Math.sin(t * 16) * 0.09 : 0));
      blit(ctx, e.s, -e.s.w / 2, -e.s.h);
      ctx.restore();
    }
  };
  const ears = [0.16, 0.47, 0.79].map((f, i) => ({ x: f * W, up: 1, i }));
  const bunnies = (ctx, t, m) => {
    for (const b of ears) {
      const near = m.in && Math.abs(m.x - b.x) < 150;
      b.up += ((near ? 0 : 1) - b.up) * 0.09;
      const y = H * 0.75 + (1 - b.up) * 90 * k;
      const s = 40 * k;
      const tw = Math.max(0, Math.sin(t * 1.4 + b.i * 2)) ** 12 * 0.35;
      [[-1, 0], [1, tw]].forEach(([d, a]) => {
        ctx.save();
        ctx.translate(b.x + d * s * 0.3, y - s * 0.6);
        ctx.rotate(d * (0.16 + a));
        ctx.fillStyle = "#eadccf";
        ctx.beginPath();
        ctx.ellipse(0, -s * 0.72, s * 0.22, s * 0.85, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = "#f6bccb";
        ctx.beginPath();
        ctx.ellipse(0, -s * 0.66, s * 0.11, s * 0.62, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      });
      ctx.fillStyle = "#eadccf";
      ctx.beginPath();
      ctx.ellipse(b.x, y, s * 0.78, s * 0.76, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = INK;
      const blink = Math.sin(t * 0.9 + b.i * 3) > 0.985 ? 0.1 : 1;
      ctx.beginPath();
      ctx.ellipse(b.x - s * 0.3, y - s * 0.12, s * 0.08, s * 0.11 * blink, 0, 0, TAU);
      ctx.ellipse(b.x + s * 0.3, y - s * 0.12, s * 0.08, s * 0.11 * blink, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#e8829c";
      ctx.beginPath();
      ctx.ellipse(b.x, y + s * 0.08, s * 0.09, s * 0.06, 0, 0, TAU);
      ctx.fill();
    }
  };
  const spring = [["daisy", "#ffffff"], ["tulip", "#f08bb4"], ["tulip", "#f6c445"], ["daisy", "#fbeb9a"], ["tulip", "#a79bf0"]];
  return meadow(W, H, k, [
    { y: 0.84, n: 340, lo: 50, hi: 104, greens: ["#b5dfae", "#a3d59f"], blooms: spring, share: 0.1, size: 9 },
    { y: 0.93, n: 420, lo: 34, hi: 78, greens: ["#7cc688", "#69b87a"], blooms: spring, share: 0.11, size: 12 },
    { y: 1.0, n: 480, lo: 22, hi: 56, greens: ["#3f9a62", "#338553"], blooms: spring, share: 0.05, size: 11 },
    { y: 1.03, n: 460, lo: 12, hi: 30, greens: [INK, "#20493c"] },
  ], { after: [(c, t, m) => { bunnies(c, t, m); show(0, 0.95)(c, t, m); }, show(1, 0.99)], flies: 5, wing: ["#f6c445", "#a79bf0", "#f08bb4"] });
}

// Mother's Day: a cottage garden in full flower.
function garden(W, H, k) {
  const soft = [["peony", "#f6a5c1"], ["spire", "#b9a5ee"], ["daisy", "#fff"], ["peony", "#fbc9a8"], ["spire", "#f2a0c0"]];
  const full = [["peony", "#e9638f"], ["daisy", "#fff"], ["poppy", "#ef5b4a"], ["tulip", "#f08bb4"], ["peony", "#f7a884"], ["spire", "#8f7be0"], ["tulip", "#f6c445"]];
  return meadow(W, H, k, [
    { y: 0.95, n: 190, lo: 120, hi: 205, greens: ["#bfe0bd", "#aed6ad"], blooms: soft, share: 0.42, size: 14 },
    { y: 0.99, n: 240, lo: 74, hi: 150, greens: ["#86c68c", "#72b87c"], blooms: full, share: 0.4, size: 18 },
    { y: 1.02, n: 300, lo: 34, hi: 90, greens: ["#3f8f5d", "#347c50"], blooms: full, share: 0.27, size: 20 },
    { y: 1.04, n: 420, lo: 12, hi: 34, greens: [INK, "#21483b"] },
  ], { flies: 7, wing: ["#f6c445", "#f08bb4", "#7db6ee"] });
}

// Women's Day: lavender rows running to the horizon.
function lavender(W, H, k) {
  const hy = H * 0.42;
  const vx = W * 0.58;
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.28, "#fdeede"], [0.42, "#fbd2c8"], [1, "#fbd2c8"]]);
    g.fillStyle = "#fff6e6";
    g.beginPath();
    dot(g, vx + 60 * k, hy - 12 * k, 40 * k);
    g.fill();
    land(g, W, H, ridge(hy - 8 * k, 20 * k, 190, 2), "#d8c3e6");
    land(g, W, H, ridge(hy + 2 * k, 12 * k, 130, 5), "#b9a0d6");
    const tx = W * 0.3;
    for (let i = 0; i < 9; i++) leafTree(g, -PAD + i * (W / 7) + rnd(i, 3) * 60, hy + 10 * k, (26 + rnd(i, 4) * 22) * k, ["#8b78b5", "#9a88c2"], "#7d6aa6", i);
    // A farmhouse.
    g.fillStyle = "#fff1e4";
    g.fillRect(tx, hy - 18 * k, 52 * k, 30 * k);
    g.fillStyle = "#c9655f";
    g.beginPath();
    g.moveTo(tx - 5 * k, hy - 17 * k);
    g.lineTo(tx + 12 * k, hy - 34 * k);
    g.lineTo(tx + 42 * k, hy - 34 * k);
    g.lineTo(tx + 57 * k, hy - 17 * k);
    g.fill();
    g.fillStyle = "#7d6aa6";
    [8, 22, 36].forEach((o) => g.fillRect(tx + o * k, hy - 10 * k, 7 * k, 10 * k));
    g.fillStyle = "#cbb0a0";
    g.fillRect(-PAD, hy + 10 * k, W + PAD * 2, H);
  });
  // Plants along converging rows, far to near.
  const plants = [];
  const rows = Math.ceil(W / (105 * k)) + 6;
  for (let d = 0; d < 22; d++) {
    const z = Math.pow((d + 0.5) / 22, 1.9);
    for (let r = -rows; r <= rows; r++) {
      const x0 = vx + r * 118 * k * (0.06 + z * 1.05);
      {
        const i = plants.length;
        const x = x0;
        if (x < -70 || x > W + 70) continue;
        plants.push({ x: x + (rnd(i, 1) - 0.5) * 12 * z * k, y: hy + 12 * k + z * (H * 1.06 - hy), s: (0.05 + z) * k, ph: rnd(i, 2) * TAU, c: Math.floor(rnd(i, 3) * 3), push: 0 });
      }
    }
  }
  const tone = (z) => (z < 0.25 ? ["#b79bdc", "#ab8ed4", "#c4abe4"] : z < 0.6 ? ["#9673d2", "#8a63c9", "#a888de"] : ["#7a4fc0", "#6b41b0", "#9168d2"]);
  const spike = new Map();
  const art = (s, c, z) => {
    const q = Math.max(0.1, Math.round(s * 10) / 10);
    const key = `${q}${c}`;
    if (!spike.has(key)) {
      const h = 104 * q;
      spike.set(key, cut(h * 1.5 + 6, h + 4, (g) => {
        const cx = (h * 1.5 + 6) / 2;
        g.lineCap = "round";
        for (let e = 0; e < 11; e++) {
          const j = (e * 4) % 11; // outer and inner stems interleaved
          const a = (j - 5) * 0.145;
          const len = h * (0.96 - Math.abs(j - 5) * 0.045 - rnd(j, c + 9) * 0.08);
          const tx = cx + Math.sin(a) * len;
          const ty = h + 2 - Math.cos(a) * len;
          g.strokeStyle = z > 0.6 ? "#46725e" : "#8aa890";
          g.lineWidth = Math.max(0.6, 2.2 * q);
          g.beginPath();
          g.moveTo(cx, h + 2);
          g.lineTo(tx, ty);
          g.stroke();
          for (let b = 0; b < 8; b++) {
            const f = b / 8;
            g.fillStyle = tone(z)[(c + b) % 3];
            g.beginPath();
            g.ellipse(tx + (cx - tx) * f * 0.5 + (b % 2 ? 1 : -1) * 2.4 * q, ty + (h - ty) * f * 0.5 + 2 * q, (2 + b * 0.38) * q + 0.3, 3.4 * q + 0.3, 0, 0, TAU);
            g.fill();
          }
        }
      }));
    }
    return spike.get(key);
  };
  plants.forEach((p) => { p.a = art(p.s, p.c, p.s / k); });
  sheet([...spike.values()]);
  const front = layer(W, H, (g) => tufts(g, W, () => H + 2, W / 2.4, 8 * k, 30 * k, INK, 4));
  return (ctx, t, dt, m) => {
    back(ctx, -m.p * 5);
    for (const p of plants) {
      const d = p.x - m.x;
      const r = 120 * (p.s / k);
      const want = m.in && Math.abs(d) < r && Math.abs(p.y - 40 * p.s - m.y) < r ? Math.sign(d || 1) * (1 - Math.abs(d) / r) * 0.6 : 0;
      p.push += (want - p.push) * Math.min(1, dt * 6);
      const a = Math.sin(t * 1.2 + p.x * 0.01 + p.ph * 0.3) * 0.06 + p.push;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.transform(1, 0, -a, 1, 0, 0);
      blit(ctx, p.a, -p.a.w / 2, -p.a.h);
      ctx.restore();
    }
    front(ctx, -m.p * 20);
  };
}

// Halloween: a graveyard under a full moon, with a house on the hill.
function graveyard(W, H, k) {
  const moon = [W * 0.72, H * 0.36];
  const hill = ridge(H * 0.72, 30 * k, 250, 0.8);
  const near = ridge(H * 0.9, 12 * k, 190, 3);
  const house = W > 700 ? W * 0.235 : W * 0.24;
  const win = [];
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.35, "#dcd3ee"], [0.7, "#a48fd0"], [1, "#6c55a4"]]);
    g.fillStyle = "rgba(255,248,220,.35)";
    g.beginPath();
    dot(g, ...moon, 66 * k);
    g.fill();
    g.fillStyle = "#fff6d8";
    g.beginPath();
    dot(g, ...moon, 50 * k);
    g.fill();
    g.fillStyle = "#f0e2b6";
    g.beginPath();
    [[-16, -12, 9], [12, 8, 12], [-8, 20, 6], [20, -18, 5], [-27, 9, 5]].forEach(([x, y, r]) => dot(g, moon[0] + x * k, moon[1] + y * k, r * k));
    g.fill();
    land(g, W, H, ridge(H * 0.66, 22 * k, 120, 6), "#8b75bd");
  });
  const mid = layer(W, H, (g) => {
    const c = "#4a3877";
    for (let i = 0; i < W / 190; i++) bareTree(g, 60 + i * 200 + rnd(i, 2) * 70, hill(60 + i * 200) + 12 * k, (110 + rnd(i, 3) * 60) * k, "#5a478a", i + 3);
    land(g, W, H, hill, c);
    // The house: crooked towers, gables, a porch.
    const y = hill(house) + 8 * k;
    const box = (x, w, h, roof, lean = 0) => {
      g.fillStyle = "#38295f";
      g.beginPath();
      g.moveTo(house + x * k, y);
      g.lineTo(house + (x + lean) * k, y - h * k);
      g.lineTo(house + (x + w + lean) * k, y - h * k);
      g.lineTo(house + (x + w) * k, y);
      g.fill();
      g.beginPath();
      g.moveTo(house + (x + lean - 6) * k, y - h * k);
      g.quadraticCurveTo(house + (x + lean + w * 0.35) * k, y - (h + roof * 0.35) * k, house + (x + lean + w / 2) * k, y - (h + roof) * k);
      g.quadraticCurveTo(house + (x + lean + w * 0.65) * k, y - (h + roof * 0.35) * k, house + (x + lean + w + 6) * k, y - h * k);
      g.fill();
      g.fillRect(house + (x + lean + w / 2 - 0.8) * k, y - (h + roof + 10) * k, 1.6 * k, 12 * k);
    };
    box(-58, 30, 62, 36, -3);
    box(-32, 62, 52, 30);
    box(-14, 26, 92, 46, 2);
    box(28, 26, 74, 40, 4);
    g.fillRect(house + 40 * k, y - 104 * k, 8 * k, 34 * k);
    [[-48, 40], [-20, 30], [0, 30], [0, 74], [1, 56], [42, 52], [41, 28], [14, 30]].forEach(([x, h]) => win.push([house + x * k, y - h * k]));
  });
  const stone = (g, x, y, s, kind, lean, color, mark) => {
    g.save();
    g.translate(x, y);
    g.rotate(lean);
    g.fillStyle = color;
    if (kind === 0) { g.beginPath(); g.moveTo(-s * 0.32, 6); g.lineTo(-s * 0.32, -s * 0.6); g.arc(0, -s * 0.6, s * 0.32, Math.PI, 0); g.lineTo(s * 0.32, 6); g.fill(); }
    if (kind === 1) { g.fillRect(-s * 0.08, -s, s * 0.16, s + 6); g.fillRect(-s * 0.28, -s * 0.78, s * 0.56, s * 0.15); g.fillRect(-s * 0.2, -s * 0.1, s * 0.4, s * 0.2); }
    if (kind === 2) { g.beginPath(); g.moveTo(-s * 0.3, 6); g.lineTo(-s * 0.3, -s * 0.66); g.quadraticCurveTo(-s * 0.14, -s * 0.68, 0, -s * 0.92); g.quadraticCurveTo(s * 0.14, -s * 0.68, s * 0.3, -s * 0.66); g.lineTo(s * 0.3, 6); g.fill(); g.fillRect(-s * 0.38, -s * 0.08, s * 0.76, s * 0.14); }
    if (mark && kind !== 1) {
      g.fillStyle = mark;
      g.font = `700 ${s * 0.19}px sans-serif`;
      g.textAlign = "center";
      g.fillText("RIP", 0, -s * 0.52);
      g.fillRect(-s * 0.16, -s * 0.42, s * 0.32, s * 0.025);
      g.fillRect(-s * 0.12, -s * 0.34, s * 0.24, s * 0.025);
    }
    g.restore();
  };
  const pumps = Array.from({ length: Math.max(4, Math.round(W / 210)) }, (_, i) => ({ x: (i + 0.35 + rnd(i, 5) * 0.4) * (W / Math.max(4, Math.round(W / 210))), s: (30 + rnd(i, 6) * 30) * k, i }));
  const front = layer(W, H, (g) => {
    for (let i = 0; i < W / 74; i++) {
      const x = -30 + i * 76 + rnd(i, 7) * 36;
      stone(g, x, near(x) + 2, (38 + rnd(i, 8) * 26) * k, Math.floor(rnd(i, 9) * 3), (rnd(i, 10) - 0.5) * 0.3, i % 2 ? "#36295a" : "#2d2450", "#5d4c8c");
    }
    land(g, W, H, near, "#272544");
    tufts(g, W, near, W / 3, 5 * k, 19 * k, "#272544", 21);
    // Iron railings along the front.
    const fy = H * 0.99;
    g.fillStyle = INK;
    for (let x = -PAD, i = 0; x < W + PAD; x += 13 * k, i++) {
      if (i % 29 > 24) continue; // gaps where the fence has fallen
      const tall = i % 10 === 0;
      const h = (tall ? 62 : 48) * k;
      g.fillRect(x, fy - h, (tall ? 4.5 : 2.2) * k, h + 10);
      g.beginPath();
      if (tall) dot(g, x + 2.2 * k, fy - h - 3 * k, 4.4 * k);
      else { g.moveTo(x - 2.4 * k, fy - h); g.lineTo(x + 1.1 * k, fy - h - 9 * k); g.lineTo(x + 4.6 * k, fy - h); }
      g.fill();
      if (i % 29 < 24) { g.fillRect(x, fy - 39 * k, 14 * k, 2.4 * k); g.fillRect(x, fy - 10 * k, 14 * k, 2.4 * k); }
    }
    bareTree(g, W * 0.93, H, 250 * k, INK, 12);
  });
  const ground = layer(W, H, (g) => tufts(g, W, () => H + 2, W / 2.5, 6 * k, 24 * k, INK, 33));
  const glow = glowSprite(70, "255,160,50", 0.6);
  const winGlow = glowSprite(18, "255,200,90", 0.55);
  const pumpkin = (ctx, x, y, s, f) => {
    ctx.globalAlpha = 0.6 + f * 0.4;
    put(ctx, glow, x, y - s * 0.35, s / 42);
    ctx.globalAlpha = 1;
    [[-0.34, "#c9581a"], [0.34, "#c9581a"], [-0.18, "#e06f1f"], [0.18, "#e06f1f"], [0, "#f08a2e"]].forEach(([o, c]) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.ellipse(x + o * s, y - s * 0.38, s * 0.26, s * 0.4, 0, 0, TAU);
      ctx.fill();
    });
    ctx.strokeStyle = "#4d6b34";
    ctx.lineWidth = s * 0.1;
    ctx.beginPath();
    ctx.moveTo(x, y - s * 0.75);
    ctx.quadraticCurveTo(x, y - s * 0.94, x + s * 0.13, y - s * 0.97);
    ctx.stroke();
    ctx.fillStyle = `rgb(255,${200 + Math.round(f * 45)},${90 + Math.round(f * 50)})`;
    ctx.beginPath();
    [-1, 1].forEach((d) => { ctx.moveTo(x + d * s * 0.1, y - s * 0.42); ctx.lineTo(x + d * s * 0.3, y - s * 0.42); ctx.lineTo(x + d * s * 0.2, y - s * 0.6); });
    ctx.moveTo(x - s * 0.36, y - s * 0.32);
    [[-0.2, 0.25], [-0.13, 0.31], [-0.04, 0.24], [0.05, 0.31], [0.14, 0.24], [0.21, 0.3], [0.36, 0.32]].forEach(([a, b]) => ctx.lineTo(x + a * s, y - b * s));
    ctx.quadraticCurveTo(x + s * 0.2, y - s * 0.05, x + s * 0.06, y - s * 0.12);
    ctx.lineTo(x, y - s * 0.17);
    ctx.lineTo(x - s * 0.06, y - s * 0.1);
    ctx.quadraticCurveTo(x - s * 0.24, y - s * 0.08, x - s * 0.36, y - s * 0.32);
    ctx.fill();
  };
  return (ctx, t, dt, m) => {
    back(ctx, -m.p * 4);
    // Bats across the moon.
    ctx.fillStyle = "#3a2a66";
    for (let i = 0; i < 8; i++) {
      const a = t * (0.3 + rnd(i, 1) * 0.25) + i * 0.9;
      const s = (7 + rnd(i, 2) * 8) * k;
      const x = moon[0] + Math.cos(a) * (90 + i * 24) * k;
      const y = moon[1] + Math.sin(a * 1.6) * 36 * k + 8;
      const f = Math.sin(t * 11 + i * 2) * s * 0.5;
      ctx.beginPath();
      ctx.moveTo(x, y - s * 0.3);
      ctx.quadraticCurveTo(x - s * 0.8, y - s * 0.7 - f, x - s * 1.7, y - f * 0.6);
      ctx.quadraticCurveTo(x - s * 1.1, y - f * 0.3, x - s * 0.9, y + s * 0.25);
      ctx.quadraticCurveTo(x - s * 0.4, y, x, y + s * 0.5);
      ctx.quadraticCurveTo(x + s * 0.4, y, x + s * 0.9, y + s * 0.25);
      ctx.quadraticCurveTo(x + s * 1.1, y - f * 0.3, x + s * 1.7, y - f * 0.6);
      ctx.quadraticCurveTo(x + s * 0.8, y - s * 0.7 - f, x, y - s * 0.3);
      ctx.fill();
    }
    mid(ctx, -m.p * 12);
    win.forEach(([x, y], i) => {
      if (Math.sin(t * 0.5 + i * 4) < -0.75) return;
      const wx = x - m.p * 12;
      put(ctx, winGlow, wx, y);
      ctx.fillStyle = "#ffd876";
      ctx.beginPath();
      arch(ctx, wx, y + 6 * k, 7 * k, 12 * k);
      ctx.fill();
      ctx.fillStyle = "#38295f";
      ctx.fillRect(wx - 0.5 * k, y - 6 * k, k, 12 * k);
    });
    mist(ctx, W, t, H * 0.74, "214,200,240", 0.5, 4);
    front(ctx, -m.p * 24);
    pumps.forEach((p) => pumpkin(ctx, p.x - m.p * 24, H * 0.985 - rnd(p.i, 8) * 8 * k, p.s, 0.5 + 0.5 * Math.sin(t * 9 + p.i * 3) * Math.sin(t * 5.3 + p.i)));
    mist(ctx, W, t * 1.5 + 90, H * 0.9, "190,175,225", 0.28, 9);
    ground(ctx, -m.p * 30);
  };
}

// Madaraka Day: morning under Mt Kenya, giraffes among the acacias.
function savannah(W, H, k) {
  const plain = ridge(H * 0.76, 7 * k, 240, 2);
  const near = ridge(H * 0.9, 9 * k, 170, 5);
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.35, "#fdebcb"], [0.68, "#fbc987"], [1, "#f4a35f"]]);
    g.fillStyle = "rgba(255,255,255,.35)";
    g.beginPath();
    dot(g, W * 0.66, H * 0.52, 74 * k);
    g.fill();
    g.fillStyle = "#fff4d8";
    g.beginPath();
    dot(g, W * 0.66, H * 0.52, 52 * k);
    g.fill();
    // Mt Kenya: broad shoulders and the twin jagged summits.
    const x = W * 0.34;
    const P = [[-420, 0], [-250, -46], [-150, -78], [-84, -112], [-58, -118], [-40, -150], [-28, -172], [-20, -160], [-8, -184], [4, -166], [14, -172], [30, -140], [52, -120], [96, -106], [170, -70], [290, -40], [470, 0]];
    const at = ([a, b]) => [x + a * 1.1 * k, H * 0.74 + b * 0.92 * k];
    g.fillStyle = "#c9a5ab";
    g.beginPath();
    P.forEach((p) => g.lineTo(...at(p)));
    g.fill();
    g.fillStyle = "#b28e9c";
    g.beginPath();
    [[-8, -184], [4, -166], [14, -172], [30, -140], [52, -120], [96, -106], [170, -70], [290, -40], [470, 0], [120, 0], [60, -50], [20, -70], [10, -120]].forEach((p) => g.lineTo(...at(p)));
    g.fill();
    g.fillStyle = "#fffaf0";
    [[[-40, -150], [-28, -172], [-20, -160], [-8, -184], [4, -166], [6, -146], [-4, -152], [-12, -138], [-22, -146], [-34, -134]], [[14, -172], [30, -140], [22, -134], [14, -146], [8, -160]], [[-84, -112], [-58, -118], [-48, -106], [-62, -100], [-72, -104]], [[52, -120], [78, -111], [66, -102], [54, -108]]].forEach((s) => { g.beginPath(); s.forEach((p) => g.lineTo(...at(p))); g.fill(); });
    land(g, W, H, ridge(H * 0.69, 9 * k, 150, 8), "#dca07a");
  });
  const mid = layer(W, H, (g) => {
    for (let i = 0; i < W / 120; i++) { const x = i * 128 + rnd(i, 2) * 70; acacia(g, x, plain(x) + 3, (34 + rnd(i, 3) * 26) * k, "#b0754e", "#9c6443", i); }
    g.fillStyle = "#a06848";
    [[0.52, 0.5, 0], [0.55, 0.36, 0], [0.475, 0.44, 1]].forEach(([f, s, fl]) => shape(g, GIRAFFE, W * f, plain(W * f) - 130 * s * k, s * k, fl));
    shape(g, ELEPHANT, W * 0.77, plain(W * 0.77) - 48 * k, 0.5 * k);
    shape(g, ELEPHANT, W * 0.84, plain(W * 0.84) - 30 * k, 0.32 * k);
    land(g, W, H, plain, "#c47f4c");
    tufts(g, W, plain, W / 5, 3, 10 * k, "#c47f4c", 7);
  });
  const front = layer(W, H, (g) => {
    const c = "#4a3330";
    acacia(g, W * 0.1, near(W * 0.1) + 4, 205 * k, c, c, 2, "#64443a");
    acacia(g, W * 0.9, near(W * 0.9) + 4, 172 * k, c, c, 5, "#64443a");
    g.fillStyle = c;
    shape(g, GIRAFFE, W * 0.19, near(W * 0.2) - 148 * k, 1.16 * k, true);
    shape(g, GIRAFFE, W * 0.235, near(W * 0.25) - 92 * k, 0.72 * k, true);
    land(g, W, H, near, c);
    tufts(g, W, near, W / 2.6, 8 * k, 32 * k, c, 9);
    tufts(g, W, () => H + 3, W / 2.2, 10 * k, 38 * k, INK, 14);
  });
  return (ctx, t, dt, m) => {
    back(ctx, -m.p * 5);
    birds(ctx, W, t, H * 0.3, 11, "#a8705a");
    mid(ctx, -m.p * 13);
    const fx = W * (W < 640 ? 0.42 : 0.68) - m.p * 28;
    ctx.fillStyle = "#4a3330";
    ctx.fillRect(fx, H * 0.34, 4 * k, H * 0.6);
    kenyaFlag(ctx, fx + 3 * k, H * 0.36, 82 * k, t);
    front(ctx, -m.p * 28);
  };
}

// Jamhuri Day: the Nairobi skyline at nightfall, lit in the flag's colours.
function nairobi(W, H, k) {
  const block = (g, x, y, w, h, color, lit, seed, step = 7) => {
    g.fillStyle = color;
    g.fillRect(x, y - h, w, h + H);
    if (!lit) return;
    g.fillStyle = lit;
    for (let r = 0; r < (h - 6 * k) / (step * k); r++) for (let c = 0; c < (w - 6 * k) / (6 * k); c++) if (rnd(r * 31 + c * 7, seed) < 0.4) g.fillRect(x + (4 + c * 6) * k, y - h + (6 + r * step) * k, 3 * k, 3.2 * k);
  };
  const row = (g, base, lo, hi, color, lit, seed) => {
    for (let x = -PAD, i = 0; x < W + PAD; i++) {
      const w = (28 + rnd(i, seed) * 40) * k;
      const h = (lo + rnd(i, seed + 1) ** 1.6 * (hi - lo)) * k;
      block(g, x, base, w, h, color, lit, seed + i);
      g.fillStyle = color;
      const q = rnd(i, seed + 2);
      if (q < 0.25) g.fillRect(x + w * 0.48, base - h - 20 * k, 2 * k, 22 * k);
      else if (q < 0.5) g.fillRect(x + w * 0.2, base - h - 7 * k, w * 0.5, 8 * k);
      x += w + (rnd(i, seed + 3) < 0.3 ? 8 * k : 1);
    }
  };
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.35, "#dfd9ea"], [0.68, "#b9a3c8"], [1, "#e0937f"]]);
    row(g, H * 0.95, 40, 120, "#a58fb6", null, 2);
  });
  const mid = layer(W, H, (g) => row(g, H, 40, 128, "#6d5d86", "rgba(255,222,150,.75)", 8));
  const front = layer(W, H, (g) => {
    const y = H;
    const c = "#3a3552";
    const lit = "#ffdf94";
    // KICC: the ribbed cylinder, its flared crown, and the cone-roofed hall.
    const x = W * 0.5;
    const s = 1.12 * k;
    g.fillStyle = c;
    g.fillRect(x - 24 * s, y - 176 * s, 48 * s, 176 * s);
    g.beginPath();
    g.moveTo(x - 24 * s, y - 174 * s);
    g.lineTo(x - 36 * s, y - 186 * s);
    g.lineTo(x - 36 * s, y - 198 * s);
    g.lineTo(x + 36 * s, y - 198 * s);
    g.lineTo(x + 36 * s, y - 186 * s);
    g.lineTo(x + 24 * s, y - 174 * s);
    g.fill();
    g.fillRect(x - 17 * s, y - 207 * s, 34 * s, 10 * s);
    g.fillRect(x - 1.2 * s, y - 234 * s, 2.4 * s, 30 * s);
    g.fillStyle = "#524b70";
    for (let i = -3; i <= 3; i++) g.fillRect(x + i * 7 * s - 1 * s, y - 172 * s, 1.6 * s, 172 * s);
    g.fillStyle = lit;
    for (let i = -5; i <= 5; i++) g.fillRect(x + i * 6.4 * s - 1.6 * s, y - 194 * s, 3.4 * s, 4.5 * s);
    for (let r = 0; r < 20; r++) for (let q = -3; q < 3; q++) if (rnd(r * 7 + q, 77) < 0.45) g.fillRect(x + q * 7 * s + 2 * s, y - (164 - r * 7.4) * s, 3.4 * s, 3 * s);
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x + 38 * s, y - 34 * s);
    g.quadraticCurveTo(x + 66 * s, y - 50 * s, x + 74 * s, y - 92 * s);
    g.quadraticCurveTo(x + 82 * s, y - 50 * s, x + 110 * s, y - 34 * s);
    g.lineTo(x + 104 * s, y);
    g.lineTo(x + 44 * s, y);
    g.fill();
    // Times Tower: a tall slab with a stepped, curved top.
    const tx = W * 0.36;
    block(g, tx, y, 40 * k, 196 * k, c, lit, 41);
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(tx, y - 195 * k);
    g.quadraticCurveTo(tx + 6 * k, y - 222 * k, tx + 40 * k, y - 226 * k);
    g.lineTo(tx + 40 * k, y - 195 * k);
    g.fill();
    block(g, tx - 20 * k, y, 22 * k, 140 * k, c, lit, 43);
    // Britam Tower: a tapering prism with three masts.
    const bx = W * 0.66;
    g.fillStyle = "#332f4a";
    g.beginPath();
    g.moveTo(bx, y);
    g.lineTo(bx + 7 * k, y - 186 * k);
    g.lineTo(bx + 42 * k, y - 232 * k);
    g.lineTo(bx + 50 * k, y);
    g.fill();
    [30, 35, 40].forEach((o) => g.fillRect(bx + o * k, y - 256 * k, 1.8 * k, 60 * k));
    g.fillStyle = lit;
    for (let r = 0; r < 22; r++) for (let q = 0; q < 5; q++) if (rnd(r * 5 + q, 91) < 0.4) g.fillRect(bx + (11 + q * 7 - r * 0.1) * k, y - (176 - r * 7.6) * k, 3.4 * k, 3 * k);
    // UAP Old Mutual: a slab with a pointed blade of a crown.
    const ux = W * 0.79;
    block(g, ux, y, 44 * k, 170 * k, c, lit, 47);
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(ux, y - 169 * k);
    g.lineTo(ux + 30 * k, y - 214 * k);
    g.lineTo(ux + 44 * k, y - 169 * k);
    g.fill();
    g.fillRect(ux + 29 * k, y - 234 * k, 2 * k, 30 * k);
    row(g, H + 8, 16, 62, "#272a40", "#f6c766", 60);
    // Street trees in the foreground.
    for (let i = 0; i < W / 42; i++) leafTree(g, -PAD + i * 46 + rnd(i, 5) * 30, H + 10 * k, (34 + rnd(i, 6) * 26) * k, [INK], INK, i + 50);
  });
  const beams = [[0.5, "200,32,47"], [0.38, "31,140,70"], [0.67, "255,255,255"], [0.2, "200,32,47"], [0.84, "31,140,70"]];
  const red = glowSprite(9, "255,70,60", 1);
  return (ctx, t, dt, m) => {
    back(ctx, -m.p * 5);
    beams.forEach(([f, rgb], i) => {
      const a = Math.sin(t * 0.35 + i * 1.8) * 0.42 + m.p * 0.18;
      ctx.save();
      ctx.translate(W * f, H);
      ctx.rotate(a);
      const L = H * 1.05;
      const gr = ctx.createLinearGradient(0, 0, 0, -L);
      gr.addColorStop(0, `rgba(${rgb},.55)`);
      gr.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.moveTo(-5 * k, 0);
      ctx.lineTo(-34 * k, -L);
      ctx.lineTo(34 * k, -L);
      ctx.lineTo(5 * k, 0);
      ctx.fill();
      ctx.restore();
    });
    mid(ctx, -m.p * 12);
    front(ctx, -m.p * 24);
    const dx = -m.p * 24;
    ctx.globalAlpha = Math.max(0, Math.sin(t * 2.4));
    put(ctx, red, W * 0.5 + dx, H - 262 * k);
    put(ctx, red, W * 0.79 + 30 * k + dx, H - 235 * k);
    ctx.globalAlpha = 1;
  };
}

// Mashujaa Day: a crowd with flags against the sunrise.
function crowd(W, H, k) {
  const back = layer(W, H, (g) => sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.4, "#fde6cf"], [0.75, "#f7b291"], [1, "#e57f6b"]]));
  const mass = (n, y, lo, hi, color, seed, raise) =>
    layer(W, H, (g) => {
      g.fillStyle = g.strokeStyle = color;
      const cnt = Math.round((W / 1440) * n) + 6;
      for (let i = 0; i < cnt; i++) {
        const x = -PAD + ((i + rnd(i, seed) * 0.7) / cnt) * (W + PAD * 2);
        const up = rnd(i, seed + 1);
        const arms = up < raise * 0.5 ? [[-2, -1.7], [-1.1, -1.4]] : up < raise ? [[2, 1.7], [-1.2, -1.5]] : [[2, 1.4], [1.1, 1.7]];
        person(g, x, y * H + 60 * k + rnd(i, seed + 2) * 10 * k, (lo + rnd(i, seed + 3) * (hi - lo)) * k, { arms, dress: rnd(i, seed + 4) < 0.35 });
      }
      g.fillRect(-PAD, y * H + 30 * k, W + PAD * 2, H);
    });
  const rowsL = [mass(64, 0.78, 98, 116, "#d98a78", 3, 0.3), mass(46, 0.88, 120, 142, "#8a4450", 13, 0.45), mass(33, 1.0, 146, 176, INK, 23, 0.5)];
  const flags = [[0, 0.07, 40], [0, 0.3, 44], [0, 0.57, 40], [0, 0.78, 46], [0, 0.94, 38], [1, 0.16, 64], [1, 0.43, 60], [1, 0.69, 68], [1, 0.88, 58], [2, 0.05, 88], [2, 0.34, 96], [2, 0.6, 84]].filter(([, , s], i) => W > 700 || i % 2 === 0 || s > 90);
  const sx = W * 0.5;
  const sy = H * 0.72;
  return (ctx, t, dt, m) => {
    back(ctx);
    // Slow rays behind the crowd.
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(t * 0.02);
    const gr = ctx.createRadialGradient(0, 0, 40 * k, 0, 0, Math.max(H * 1.1, W * 0.42));
    gr.addColorStop(0, "rgba(255,246,214,.85)");
    gr.addColorStop(1, "rgba(255,246,214,0)");
    ctx.fillStyle = gr;
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * W, Math.sin(a) * W);
      ctx.lineTo(Math.cos(a + 0.12) * W, Math.sin(a + 0.12) * W);
    }
    ctx.globalCompositeOperation = "source-atop";
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#fff6dc";
    ctx.beginPath();
    dot(ctx, sx, sy, 76 * k);
    ctx.fill();
    rowsL.forEach((r, ri) => {
      const dx = -m.p * (8 + ri * 11);
      const bob = Math.sin(t * 1.5 + ri * 1.4) * 1.6 * k;
      flags.forEach(([row, f, s], i) => {
        if (row !== ri) return;
        const sway = Math.sin(t * 1.1 + i) * 6 * k;
        const x = W * f + dx + sway;
        const top = [0.34, 0.24, 0.1][ri] * H + rnd(i, 4) * 22 * k;
        ctx.strokeStyle = ["#d98a78", "#8a4450", INK][ri];
        ctx.lineWidth = (1.8 + ri) * k;
        ctx.beginPath();
        ctx.moveTo(x - sway, H);
        ctx.lineTo(x, top);
        ctx.stroke();
        kenyaFlag(ctx, x, top, s * k, t + i, [0.55, 0.85, 1][ri]);
      });
      r(ctx, dx, bob);
    });
    ctx.fillStyle = INK;
    ctx.fillRect(0, H - 5 * k, W, 6 * k);
  };
}

// Labour Day: lunch on a beam, high over the city.
function beam(W, H, k) {
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.45, "#f7ecd8"], [1, "#f3cf9a"]]);
    [["#dcd3cb", 60, 150, 2, 0.98], ["#bdb9c2", 30, 110, 9, 1]].forEach(([c, lo, hi, seed, y]) => {
      for (let x = -PAD, i = 0; x < W + PAD; i++) {
        const w = (26 + rnd(i, seed) * 40) * k;
        const h = (lo + rnd(i, seed + 1) * (hi - lo)) * k;
        g.fillStyle = c;
        g.fillRect(x, y * H - h, w + 1, h + 40);
        if (rnd(i, seed + 2) < 0.35) { g.fillRect(x + w * 0.2, y * H - h - 12 * k, w * 0.6, 13 * k); g.fillRect(x + w * 0.48, y * H - h - 34 * k, 2 * k, 24 * k); }
        g.fillStyle = "rgba(255,255,255,.3)";
        for (let r = 0; r < h / (11 * k) - 1; r++) for (let q = 0; q < w / (9 * k) - 1; q++) if (rnd(r * 13 + q + i, seed + 3) < 0.5) g.fillRect(x + (5 + q * 9) * k, y * H - h + (7 + r * 11) * k, 4 * k, 5 * k);
        x += w;
      }
    });
  });
  const truss = (g, x1, y1, x2, y2, w, step) => {
    // A lattice girder between two points.
    const len = Math.hypot(x2 - x1, y2 - y1);
    g.save();
    g.translate(x1, y1);
    g.rotate(Math.atan2(y2 - y1, x2 - x1));
    g.beginPath();
    g.moveTo(0, -w / 2);
    g.lineTo(len, -w / 2);
    g.moveTo(0, w / 2);
    g.lineTo(len, w / 2);
    for (let i = 0; i < len / step; i++) { g.moveTo(i * step, (i % 2 ? 1 : -1) * (w / 2)); g.lineTo(Math.min(len, (i + 1) * step), (i % 2 ? -1 : 1) * (w / 2)); }
    g.stroke();
    g.restore();
  };
  const cranes = [[W * 0.13, 1, 0], [W * 0.88, -1, 2]];
  const site = layer(W, H, (g) => {
    // Steel frames going up.
    const frame = (x, cols, floors, cw, fh, c) => {
      g.strokeStyle = c;
      g.lineWidth = 4 * k;
      g.beginPath();
      for (let i = 0; i <= cols; i++) { g.moveTo(x + i * cw * k, H); g.lineTo(x + i * cw * k, H - (floors - (i === cols ? 1 : 0) + 0.35) * fh * k); }
      for (let f = 1; f <= floors; f++) { g.moveTo(x - 5 * k, H - f * fh * k); g.lineTo(x + (cols - (f === floors ? 1 : 0)) * cw * k + 5 * k, H - f * fh * k); }
      g.stroke();
      g.lineWidth = 1.5 * k;
      g.beginPath();
      for (let f = 0; f < floors - 1; f++) { const i = (f * 2) % cols; g.moveTo(x + i * cw * k, H - f * fh * k); g.lineTo(x + (i + 1) * cw * k, H - (f + 1) * fh * k); g.moveTo(x + (i + 1) * cw * k, H - f * fh * k); g.lineTo(x + i * cw * k, H - (f + 1) * fh * k); }
      g.stroke();
    };
    frame(W * 0.16, W > 700 ? 5 : 2, 4, 38, 32, "#5a5c70");
    frame(W * 0.7, W > 700 ? 6 : 2, 3, 40, 34, "#5a5c70");
    frame(W * 0.02, W > 700 ? 4 : 2, 2, 42, 32, INK);
    frame(W * 0.8, W > 700 ? 6 : 2, 2, 44, 30, INK);
    g.fillStyle = INK;
    g.fillRect(-PAD, H - 7 * k, W + PAD * 2, 20);
  });
  const n = W > 700 ? 9 : 5;
  const span = (n * 47 + 50) * k;
  const hats = ["#f4c430", "#f4c430", "#ef6a4a", "#5d9fd6", "#f4c430", "#ffffff", "#f4c430", "#5d9fd6", "#ef6a4a"];
  let swing = 0;
  let sv = 0;
  return (ctx, t, dt, m) => {
    back(ctx, -m.p * 6);
    cranes.forEach(([x, d, ph]) => {
      if (W < 700 && d < 0) return;
      const cx = x - m.p * 14;
      const top = H * 0.16;
      ctx.strokeStyle = "#e0a21c";
      ctx.lineWidth = 1.7 * k;
      truss(ctx, cx, H, cx, top, 13 * k, 13 * k);
      const jib = Math.min(W * 0.27, 330 * k);
      truss(ctx, cx - d * 74 * k, top, cx + d * jib, top, 10 * k, 12 * k);
      ctx.beginPath();
      ctx.moveTo(cx - d * 70 * k, top);
      ctx.lineTo(cx, top - 34 * k);
      ctx.lineTo(cx + d * jib * 0.72, top);
      ctx.moveTo(cx, top);
      ctx.lineTo(cx, top - 34 * k);
      ctx.stroke();
      ctx.fillStyle = "#4c4f63";
      ctx.fillRect(cx - d * 66 * k - 13 * k, top, 26 * k, 20 * k);
      ctx.fillRect(cx - 9 * k, top + 4 * k, 18 * k, 17 * k);
      // Trolley and hook, travelling.
      const u = 0.5 + 0.32 * Math.sin(t * 0.22 + ph);
      const hx = cx + d * jib * u * 0.62;
      const hy = top + (52 + 26 * Math.sin(t * 0.31 + ph)) * k;
      ctx.strokeStyle = "#4c4f63";
      ctx.lineWidth = 1.3 * k;
      ctx.beginPath();
      ctx.moveTo(hx, top);
      ctx.lineTo(hx, hy);
      ctx.moveTo(hx - 15 * k, hy + 13 * k);
      ctx.lineTo(hx, hy);
      ctx.lineTo(hx + 15 * k, hy + 13 * k);
      ctx.stroke();
      ctx.fillStyle = "#b5563c";
      ctx.fillRect(hx - 21 * k, hy + 13 * k, 42 * k, 6 * k);
      ctx.fillRect(hx - 17 * k, hy + 20 * k, 34 * k, 5 * k);
    });
    site(ctx, -m.p * 18);
    // The beam hangs from above and swings if you brush it.
    if (m.in && Math.abs(m.x - W / 2) < span / 2) sv += clamp(m.v, -40, 40) * 0.00009;
    sv += (-swing * 2.2 - sv * 0.7) * dt;
    swing = clamp(swing + sv * dt * 3, -0.12, 0.12);
    ctx.save();
    ctx.translate(W / 2, -H * 0.5);
    ctx.rotate(swing + Math.sin(t * 0.6) * 0.008);
    const by = H * 1.14;
    ctx.strokeStyle = "#5a5c70";
    ctx.lineWidth = 1.5 * k;
    ctx.beginPath();
    [-1, 1].forEach((d) => { ctx.moveTo(0, H * 0.02); ctx.lineTo(d * span * 0.46, by); });
    ctx.stroke();
    ctx.fillStyle = "#a8452f";
    ctx.fillRect(-span / 2, by, span, 5 * k);
    ctx.fillRect(-span / 2, by + 13 * k, span, 5 * k);
    ctx.fillStyle = "#8a3524";
    ctx.fillRect(-span / 2, by + 5 * k, span, 8 * k);
    ctx.fillStyle = "#c9684f";
    for (let x = -span / 2 + 8 * k; x < span / 2; x += 16 * k) ctx.fillRect(x, by + 1.6 * k, 1.8 * k, 1.8 * k);
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 47 * k;
      ctx.fillStyle = ctx.strokeStyle = ["#2c3343", "#3b3f55", "#27374a"][i % 3];
      const wave = i === n - 2 ? -1.9 + Math.sin(t * 5) * 0.3 : null;
      person(ctx, x, by + 1, 82 * k, { sit: true, hat: hats[i], arms: wave ? [[1.9, 0.9], [-0.9, wave]] : [[1.8, 0.5 + 0.12 * Math.sin(t + i)], i % 2 ? [1.2, 2.5] : [1, -0.9 + 0.2 * Math.sin(t * 1.3 + i * 2)]] });
      if (i % 3 === 0) { ctx.fillStyle = "#d9d3c6"; ctx.fillRect(x + 17 * k, by - 11 * k, 12 * k, 10 * k); }
    }
    ctx.restore();
    birds(ctx, W, t + 40, H * 0.2, 5, "#9a98a5");
  };
}

// Mazingira Day: deep forest in the morning mist.
function forest(W, H, k) {
  const wall = (base, lo, hi, gap, cols, trunk, seed, open = 0) =>
    layer(W, H, (g) => {
      for (let x = -PAD, i = 0; x < W + PAD; i++) {
        const h = (lo + rnd(i, seed) * (hi - lo)) * k;
        if (Math.abs(x - W * 0.52) > open * k) leafTree(g, x, base * H + rnd(i, seed + 1) * 8, h, cols, trunk, i + seed * 5);
        x += gap * k * (0.6 + rnd(i, seed + 2) * 0.8);
      }
      g.fillStyle = cols[0];
      g.fillRect(-PAD, base * H - 1, W + PAD * 2, H);
    });
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.5, "#eaf5dc"], [1, "#d3ecc6"]]);
    land(g, W, H, ridge(H * 0.5, 22 * k, 160, 3), "#cfe6cd");
  });
  const a = wall(0.74, 96, 150, 46, ["#b3d8b4", "#bfe0be"], "#a3c9a6", 2);
  const b = wall(0.84, 120, 180, 62, ["#7fbd8b", "#90c998"], "#6c9f78", 5);
  const c = wall(0.95, 140, 215, 112, ["#3f8c5c", "#519e6a", "#68b07a"], "#4b4a38", 8, 205);
  const front = layer(W, H, (g) => {
    // Ferns and undergrowth in the footer's own colour.
    g.strokeStyle = INK;
    g.fillStyle = INK;
    g.lineCap = "round";
    for (let i = 0; i < W / 27; i++) {
      const x = -PAD + i * 30 + rnd(i, 3) * 24;
      const n = 5 + Math.floor(rnd(i, 4) * 3);
      const low = Math.abs(x - W * 0.52) < 190 * k ? 0.62 : 1; // shorter in the clearing
      for (let j = 0; j < n; j++) {
        const s = (j / (n - 1)) * 2 - 1;
        const L = (36 + rnd(i * 7 + j, 5) * 34) * k * low;
        const ex = x + s * L * 0.95;
        const ey = H - L * (1 - Math.abs(s) * 0.55);
        const cx = x + s * L * 0.25;
        const cy = H - L * 0.95;
        g.lineWidth = 1.5 * k;
        g.beginPath();
        g.moveTo(x, H + 4);
        g.quadraticCurveTo(cx, cy, ex, ey);
        g.stroke();
        for (let q = 2; q < 11; q++) {
          const u = q / 11;
          const px = (1 - u) ** 2 * x + 2 * u * (1 - u) * cx + u * u * ex;
          const py = (1 - u) ** 2 * (H + 4) + 2 * u * (1 - u) * cy + u * u * ey;
          const r = (1 - u) * 8.5 * k + 1.5;
          const an = Math.atan2(ey - cy, ex - cx);
          [-1, 1].forEach((d) => { g.beginPath(); g.ellipse(px + Math.cos(an + d * 1.2) * r * 0.8, py + Math.sin(an + d * 1.2) * r * 0.8, r, r * 0.27, an + d * 1.1, 0, TAU); g.fill(); });
        }
      }
    }
    g.fillRect(-PAD, H - 17 * k, W + PAD * 2, 30);
  });
  const family = layer(W, H, (g) => {
    g.fillStyle = "#4d5f5c";
    shape(g, ELEPHANT, W * 0.52 - 120 * k, H * 0.92 - 98 * 1.05 * k, 1.05 * k);
    shape(g, ELEPHANT, W * 0.52 + 44 * k, H * 0.92 - 98 * 0.55 * k, 0.55 * k);
  });
  const fly = glowSprite(8, "255,244,150", 1);
  return (ctx, t, dt, m) => {
    back(ctx, -m.p * 3);
    a(ctx, -m.p * 7);
    mist(ctx, W, t, H * 0.6, "255,255,255", 0.6, 2);
    b(ctx, -m.p * 13);
    // Shafts of light.
    ctx.save();
    ctx.globalCompositeOperation = "source-atop";
    for (let i = 0; i < 6; i++) {
      const x = W * (0.08 + i * 0.17) - m.p * 10;
      const al = 0.16 + 0.1 * Math.sin(t * 0.5 + i * 2);
      const gr = ctx.createLinearGradient(0, H * 0.1, 0, H);
      gr.addColorStop(0, `rgba(255,252,215,${al})`);
      gr.addColorStop(1, "rgba(255,252,215,0)");
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 34 * k, 0);
      ctx.lineTo(x + 150 * k, H);
      ctx.lineTo(x + 60 * k, H);
      ctx.fill();
    }
    ctx.restore();
    mist(ctx, W, t * 1.4 + 60, H * 0.76, "240,250,235", 0.55, 6);
    family(ctx, -m.p * 17);
    c(ctx, -m.p * 22);
    for (let i = 0; i < W / 48; i++) {
      ctx.globalAlpha = Math.max(0, Math.sin(t * 1.3 + i * 2.7)) * 0.9;
      put(ctx, fly, rnd(i, 1) * W + Math.sin(t * 0.4 + i) * 24, H * (0.5 + rnd(i, 2) * 0.42) + Math.cos(t * 0.5 + i * 2) * 13);
    }
    ctx.globalAlpha = 1;
    front(ctx, -m.p * 34);
  };
}

// Earth Day: a small planet, planted all the way round.
function planet(W, H, k) {
  const R = clamp(W * 0.36, 260, 520) * (0.6 + 0.4 * k);
  const top = H * 0.46;
  const cx = W / 2;
  const cy = top + R;
  const rim = 118 * k;
  const S = (R + rim) * 2;
  const spinners = [];
  const ball = sprite(S, S, (g) => {
    g.translate(S / 2, S / 2);
    const at = (deg, fn) => { g.save(); g.rotate((deg * Math.PI) / 180); g.translate(0, -R + 2); fn(); g.restore(); };
    let i = 0;
    const gap = (360 / (TAU * R)) * 30 * k;
    for (let d = 0; d < 360 - gap / 2; d += gap, i++) {
      const q = rnd(i, 1);
      at(d, () => {
        if (q < 0.5) leafTree(g, 0, 2, (44 + rnd(i, 2) * 38) * k, [["#3f9a5c", "#55ad6e"], ["#5cb06a", "#78c284"], ["#2f8660", "#43996f"]][i % 3], "#7a5a3c", i);
        else if (q < 0.66) { g.fillStyle = "#2f7d5c"; for (let j = 0; j < 4; j++) { g.beginPath(); g.moveTo(-(15 - j * 3) * k, -(8 + j * 13) * k); g.lineTo(0, -(34 + j * 13) * k); g.lineTo((15 - j * 3) * k, -(8 + j * 13) * k); g.fill(); } g.fillStyle = "#7a5a3c"; g.fillRect(-2 * k, -9 * k, 4 * k, 12 * k); }
        else if (q < 0.76) { g.fillStyle = "#fdf3e3"; g.fillRect(-13 * k, -20 * k, 26 * k, 22 * k); g.fillStyle = pick(["#e5735a", "#5d9fd6", "#f0a53c"], i, 4); g.beginPath(); g.moveTo(-17 * k, -19 * k); g.lineTo(0, -35 * k); g.lineTo(17 * k, -19 * k); g.fill(); g.fillStyle = "#7c94ab"; g.fillRect(-8 * k, -14 * k, 6 * k, 6 * k); g.fillRect(3 * k, -14 * k, 6 * k, 15 * k); }
        else if (q < 0.84) { g.fillStyle = "#f4f7fa"; g.beginPath(); g.moveTo(-3 * k, 0); g.lineTo(-1.3 * k, -84 * k); g.lineTo(1.3 * k, -84 * k); g.lineTo(3 * k, 0); g.fill(); spinners.push(d); }
        else for (let j = -2; j <= 2; j++) { g.strokeStyle = "#4a9a60"; g.lineWidth = 1.5 * k; g.beginPath(); g.moveTo(j * 6 * k, 2); g.lineTo(j * 7 * k, -(13 + rnd(i + j, 5) * 11) * k); g.stroke(); g.save(); g.translate(j * 7 * k, -(15 + rnd(i + j, 5) * 11) * k); BLOOMS.daisy(g, 7 * k, pick(["#fff", "#f7a8c4", "#ffe07a", "#c3b5f7"], i + j, 6)); g.restore(); }
      });
    }
    g.save();
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.clip();
    const sea = g.createRadialGradient(0, 0, R * 0.5, 0, 0, R);
    sea.addColorStop(0, "#2f7fc0");
    sea.addColorStop(0.8, "#4a9ddb");
    sea.addColorStop(1, "#7cc3ee");
    g.fillStyle = sea;
    g.fillRect(-R, -R, R * 2, R * 2);
    g.strokeStyle = "rgba(255,255,255,.26)";
    g.lineWidth = 2;
    for (let j = 0; j < 90; j++) { const a = rnd(j, 11) * TAU; const r = R * (0.66 + rnd(j, 12) * 0.3); g.beginPath(); g.arc(0, 0, r, a, a + 0.02 + rnd(j, 13) * 0.05); g.stroke(); }
    // Continents hugging the rim, each with a shore, a shade and hills.
    for (let j = 0; j < 8; j++) {
      const a0 = (j / 8) * TAU + rnd(j, 14) * 0.25;
      const wide = 0.24 + rnd(j, 15) * 0.16;
      const deep = R * (0.15 + rnd(j, 16) * 0.2);
      const blob = (q, color) => {
        g.fillStyle = color;
        g.beginPath();
        for (let s = 0; s <= 26; s++) { const u = (s / 26) * 2 - 1; const a = a0 + u * wide * q; const r = R - Math.sqrt(Math.max(0, 1 - u * u)) * deep * q * (0.8 + 0.2 * Math.sin(u * 9 + j) + 0.12 * Math.sin(u * 21 + j * 2)); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        for (let s = 26; s >= 0; s--) { const a = a0 + ((s / 26) * 2 - 1) * wide * q; g.lineTo(Math.cos(a) * (R + 4), Math.sin(a) * (R + 4)); }
        g.fill();
      };
      blob(1.05, "#f3e2b0");
      blob(1, "#5fb56f");
      blob(0.7, "#7cc77f");
      blob(0.34, "#a5d98d");
    }
    g.strokeStyle = "#8fd08a";
    g.lineWidth = 9 * k;
    g.beginPath();
    g.arc(0, 0, R - 3 * k, 0, TAU);
    g.stroke();
    g.restore();
  });
  const cloud = (ctx, x, y, s) => {
    ctx.beginPath();
    [[-0.9, 0.1, 0.42], [-0.35, -0.16, 0.58], [0.3, -0.08, 0.5], [0.85, 0.12, 0.38]].forEach(([a, b, r]) => dot(ctx, x + a * s, y + b * s, r * s));
    ctx.rect(x - 0.9 * s, y + 0.06 * s, 1.75 * s, 0.45 * s);
    ctx.fill();
  };
  let spin = 0;
  return (ctx, t, dt, m) => {
    spin += dt * (0.035 + (m.in ? clamp(m.v, -40, 40) * 0.006 : 0));
    [[0.3, 66], [0.4, 40], [0.55, 18]].forEach(([a, w]) => { ctx.fillStyle = `rgba(150,205,240,${a * 0.5})`; ctx.beginPath(); dot(ctx, cx, cy, R + w * k); ctx.fill(); });
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(spin);
    ctx.drawImage(ball.cv, -S / 2, -S / 2, S, S);
    for (const d of spinners) {
      ctx.save();
      ctx.rotate((d * Math.PI) / 180);
      ctx.translate(0, -R - 82 * k);
      ctx.rotate(t * 2.2 + d);
      ctx.fillStyle = "#fff";
      for (let b = 0; b < 3; b++) { ctx.rotate(TAU / 3); ctx.beginPath(); ctx.moveTo(-1.6 * k, 0); ctx.lineTo(0, -32 * k); ctx.lineTo(2.6 * k, 0); ctx.fill(); }
      ctx.restore();
    }
    // Clouds and a small plane circling faster than the ground.
    for (let i = 0; i < 9; i++) {
      ctx.save();
      ctx.rotate((i / 9) * TAU - spin * 0.45 + t * 0.012);
      ctx.fillStyle = "rgba(255,255,255,.94)";
      cloud(ctx, 0, -R - (78 + rnd(i, 21) * 32) * k, (17 + rnd(i, 22) * 13) * k);
      ctx.restore();
    }
    ctx.rotate(-spin + ((t * 0.09) % TAU) - 0.7);
    ctx.translate(0, -R - 124 * k);
    ctx.scale(k, k);
    ctx.strokeStyle = "rgba(255,255,255,.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-20, 1);
    ctx.lineTo(-95, 7);
    ctx.stroke();
    ctx.fillStyle = "#e5735a";
    ctx.fill(new Path2D("M-18 -2 L-24 -11 L-18 -11 L-10 -3 L14 -3 Q22 0 14 3 L-16 3Z"));
    ctx.fillStyle = "#f7f9fb";
    ctx.fill(new Path2D("M-2 0 L-12 11 L-5 11 L8 0Z"));
    ctx.restore();
  };
}

// Father's Day: an evening's fishing off the end of a jetty.
function lake(W, H, k) {
  const wl = H * 0.58; // waterline
  const sx = W * 0.4;
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.3, "#fdeccd"], [0.58, "#fbbf86"], [0.581, "#f5b07d"], [0.8, "#8f8fb4"], [1, "#3d4f72"]]);
    g.fillStyle = "#fff5d6";
    g.beginPath();
    dot(g, sx, wl - 24 * k, 38 * k);
    g.fill();
    const scene = () => {
      peaks(g, W, wl, wl + 2, 124 * k, 135 * k, 4, "#c9a0ac", "#fdeee0");
      peaks(g, W, wl, wl + 2, 68 * k, 90 * k, 9, "#94789c");
      g.fillStyle = "#5d5579";
      for (let i = 0; i < W / 13; i++) { const x = -PAD + i * 14.5 + rnd(i, 1) * 9; const h = (12 + rnd(i, 2) * 26) * k * (0.5 + 0.7 * Math.abs(Math.sin(x / 260))); g.beginPath(); g.moveTo(x - h * 0.22, wl + 2); g.lineTo(x, wl - h); g.lineTo(x + h * 0.22, wl + 2); g.fill(); }
      g.fillRect(-PAD, wl - 4 * k, W + PAD * 2, 5 * k);
    };
    scene();
    // The same again, flipped and faint, for the reflection.
    g.save();
    g.beginPath();
    g.rect(-PAD, wl, W + PAD * 2, H);
    g.clip();
    g.globalAlpha = 0.33;
    g.translate(0, wl * 2);
    g.scale(1, -1);
    scene();
    g.restore();
  });
  const jx = W > 700 ? W * 0.66 : W * 0.6;
  const jy = H * 0.72;
  const jetty = layer(W, H, (g) => {
    g.fillStyle = "#2a2f42";
    g.beginPath();
    g.moveTo(jx - 40 * k, jy);
    g.lineTo(W + PAD, jy - 3 * k);
    g.lineTo(W + PAD, jy + 10 * k);
    g.lineTo(jx - 40 * k, jy + 8 * k);
    g.fill();
    for (let x = jx - 26 * k, i = 0; x < W + PAD; x += 74 * k, i++) { g.fillRect(x, jy - (i % 2 ? 14 : 0) * k, 7 * k, 64 * k); }
    g.strokeStyle = "rgba(255,200,140,.35)";
    g.lineWidth = 1;
    for (let x = jx - 30 * k; x < W + PAD; x += 15 * k) { g.beginPath(); g.moveTo(x, jy); g.lineTo(x, jy + 8 * k); g.stroke(); }
    // Tackle box, bucket, a lantern on a post, a boat tied up.
    g.fillRect(jx + 108 * k, jy - 15 * k, 27 * k, 15 * k);
    g.fillRect(jx + 116 * k, jy - 19 * k, 11 * k, 5 * k);
    g.beginPath();
    g.moveTo(jx + 148 * k, jy - 18 * k);
    g.lineTo(jx + 166 * k, jy - 18 * k);
    g.lineTo(jx + 163 * k, jy);
    g.lineTo(jx + 151 * k, jy);
    g.fill();
    g.fillRect(jx + 205 * k, jy - 74 * k, 4 * k, 76 * k);
    g.fillRect(jx + 190 * k, jy - 74 * k, 18 * k, 3 * k);
    g.fillStyle = "#ffd98a";
    g.fillRect(jx + 187 * k, jy - 68 * k, 9 * k, 13 * k);
  });
  const reeds = Array.from({ length: Math.round(W / 11) }, (_, i) => ({ x: (rnd(i, 1) < 0.62 ? rnd(i, 2) * 0.34 : 0.72 + rnd(i, 2) * 0.3) * W, h: (36 + rnd(i, 3) * 88) * k, ph: rnd(i, 4) * 6, tail: rnd(i, 5) < 0.3, push: 0 }));
  const glow = glowSprite(60, "255,205,120", 0.5);
  const ripples = [];
  let leap = 0;
  return (ctx, t, dt, m) => {
    back(ctx, -m.p * 6);
    // The sun's path on the water, and passing glints.
    for (let i = 0; i < 26; i++) {
      const u = i / 26;
      const y = wl + 4 + u * (H - wl);
      const w = (26 + u * 86) * k * (0.6 + 0.4 * Math.sin(t * 1.7 + i * 1.9));
      ctx.fillStyle = `rgba(255,232,180,${0.62 * (1 - u)})`;
      ctx.fillRect(sx - m.p * 6 - w / 2 + Math.sin(t * 1.1 + i) * 9 * k, y, w, (1 + u * 2.4) * k);
    }
    ctx.fillStyle = "rgba(255,240,215,.3)";
    for (let i = 0; i < W / 16; i++) {
      const u = rnd(i, 7) ** 0.7;
      ctx.fillRect(((rnd(i, 8) * W + t * 7 * (0.3 + u)) % (W + 80)) - 40, wl + 5 + u * (H - wl), (10 + u * 40) * k * (0.5 + 0.5 * Math.sin(t + i * 2)), 1 + u);
    }
    const fx = jx - 168 * k;
    const fy = H * 0.845 + Math.sin(t * 1.5) * 1.5;
    if (Math.floor(t / 2.4) !== Math.floor((t - dt) / 2.4)) ripples.push([fx, fy, 0]);
    if (m.in && m.y > wl && Math.abs(m.v) > 5 && ripples.length < 26) ripples.push([m.x, m.y, 0]);
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r[2] += dt;
      if (r[2] > 2.4) { ripples.splice(i, 1); continue; }
      ctx.strokeStyle = `rgba(255,245,225,${0.55 * (1 - r[2] / 2.4)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(r[0], r[1], 4 + r[2] * 32 * k, 1.4 + r[2] * 8 * k, 0, 0, TAU);
      ctx.stroke();
    }
    // Every so often a fish jumps.
    leap = (t % 9) - 6.5;
    if (leap > 0 && leap < 1) {
      const px = W * 0.24 + leap * 64 * k;
      const py = H * 0.78 - Math.sin(leap * Math.PI) * 48 * k;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-0.9 + leap * 1.9);
      ctx.fillStyle = "#3a4a6c";
      ctx.beginPath();
      ctx.ellipse(0, 0, 15 * k, 6 * k, 0, 0, TAU);
      ctx.moveTo(-12 * k, 0);
      ctx.lineTo(-24 * k, -8 * k);
      ctx.lineTo(-24 * k, 8 * k);
      ctx.fill();
      ctx.restore();
      if (leap > 0.96 || leap < dt) ripples.push([px, H * 0.78, 0]);
    }
    const dx = -m.p * 12;
    jetty(ctx, dx);
    put(ctx, glow, jx + 191 * k + dx, jy - 62 * k);
    // Dad and child, legs over the edge.
    ctx.fillStyle = ctx.strokeStyle = "#2a2f42";
    person(ctx, jx + 2 * k + dx, jy + 1, 124 * k, { sit: true, arms: [[2.4, 3.3], [1.9, 2.9]] });
    person(ctx, jx + 58 * k + dx, jy + 1, 84 * k, { sit: true, arms: [[2.3, 3.5], [1.9, 3]] });
    const hx = jx - 40 * k + dx;
    const hy = jy - 46 * k;
    ctx.lineWidth = 2.4 * k;
    ctx.beginPath();
    ctx.moveTo(hx + 20 * k, hy + 8 * k);
    ctx.quadraticCurveTo(hx - 52 * k, hy - 46 * k, hx - 108 * k, hy - 54 * k + Math.sin(t * 1.5) * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(60,60,80,.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hx - 108 * k, hy - 54 * k + Math.sin(t * 1.5) * 2);
    ctx.quadraticCurveTo(hx - 118 * k, hy, fx, fy - 4);
    ctx.stroke();
    ctx.fillStyle = "#e5533d";
    ctx.beginPath();
    dot(ctx, fx, fy - 3, 3.6 * k);
    ctx.fill();
    // Reeds.
    ctx.fillStyle = INK;
    for (const r of reeds) {
      const d = r.x - m.x;
      const want = m.in && Math.abs(d) < 80 ? Math.sign(d || 1) * (1 - Math.abs(d) / 80) * 34 * k : 0;
      r.push += (want - r.push) * Math.min(1, dt * 6);
      const b = Math.sin(t * 1.1 + r.ph + r.x * 0.01) * r.h * 0.07 + r.push + 6;
      const tx = r.x + b;
      const ty = H - r.h;
      ctx.beginPath();
      ctx.moveTo(r.x - 2.4 * k, H + 2);
      ctx.quadraticCurveTo(r.x - k, H - r.h * 0.6, tx, ty);
      ctx.quadraticCurveTo(r.x + 2 * k, H - r.h * 0.5, r.x + 2.4 * k, H + 2);
      if (r.tail) ctx.ellipse(tx - b * 0.07, ty + 9 * k, 3.6 * k, 12 * k, b * 0.006, 0, TAU);
      ctx.fill();
    }
    ctx.fillRect(0, H - 4 * k, W, 6);
  };
}

// Africa Day: an Afrofuturist city. Towers take their shapes and patterns from
// Great Zimbabwe's stonework, Ndebele walls, calabashes and woven cloth.
const AF = { gold: "#ffc94d", teal: "#35d6c3", pink: "#ff5f9e", blue: "#5b7cff", cream: "#fff1d6", dark: "#21164a" };
function afroCity(W, H, k) {
  const base = H * 0.9;
  const wide = W > 700;
  // Patterns, drawn across the current clip.
  const zig = (g, w, y, h, n, color) => {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i * w) / n;
      g.moveTo(x, y);
      g.lineTo(x + w / n / 2, y - h);
      g.lineTo(x + w / n, y);
    }
    g.fill();
  };
  const gems = (g, w, y, h, n, color) => {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + ((i + 0.5) * w) / n;
      const r = (w / n) * 0.4;
      g.moveTo(x, y - h);
      g.lineTo(x + r, y - h / 2);
      g.lineTo(x, y);
      g.lineTo(x - r, y - h / 2);
    }
    g.fill();
  };
  const slots = (g, w, y0, y1, gap, seed) => {
    for (let y = y0, j = 0; y > y1; y -= gap, j++)
      for (let x = -w / 2 + 5, i = 0; x < w / 2 - 4; x += 8, i++) {
        const q = rnd(i + j * 17, seed);
        if (q < 0.34) continue;
        g.fillStyle = q > 0.88 ? AF.teal : q > 0.62 ? AF.gold : "rgba(255,201,77,.45)";
        g.fillRect(x, y, 3.6, 4.6);
      }
  };
  const shade = (g, w, h) => { g.fillStyle = "rgba(20,8,60,.28)"; g.fillRect(w * 0.08, -h - 60, w, h + 62); };
  const spire = (g, y, h) => { g.fillStyle = AF.gold; g.beginPath(); g.moveTo(-2.4, y); g.lineTo(0, y - h); g.lineTo(2.4, y); g.fill(); };
  const TOWERS = {
    // Tapering stone tower with a chevron crown.
    cone(g, h, w, c) {
      spire(g, -h, 24);
      g.beginPath();
      g.moveTo(-w / 2, 4);
      g.quadraticCurveTo(-w * 0.27, -h * 0.5, -w * 0.21, -h);
      g.quadraticCurveTo(0, -h - 11, w * 0.21, -h);
      g.quadraticCurveTo(w * 0.27, -h * 0.5, w / 2, 4);
      g.clip();
      g.fillStyle = c;
      g.fillRect(-w, -h - 20, w * 2, h + 30);
      slots(g, w, -40, -h * 0.66, 11, h);
      g.fillStyle = AF.dark;
      g.fillRect(-w, -h * 0.92, w * 2, h * 0.2);
      zig(g, w * 0.66, -h * 0.82, h * 0.07, 7, AF.gold);
      zig(g, w * 0.66, -h * 0.74, h * 0.07, 7, AF.pink);
      g.fillStyle = AF.teal;
      g.fillRect(-w, -h * 0.925, w * 2, 2.5);
      g.fillRect(-w, -h * 0.72, w * 2, 2.5);
      shade(g, w, h);
    },
    // A calabash on a slim neck.
    gourd(g, h, w, c) {
      const r = w * 0.56;
      spire(g, -h + 2, 34);
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(-w * 0.34, 4);
      g.quadraticCurveTo(-w * 0.07, -h * 0.35, -w * 0.13, -h + r);
      g.lineTo(w * 0.13, -h + r);
      g.quadraticCurveTo(w * 0.07, -h * 0.35, w * 0.34, 4);
      g.fill();
      g.fillStyle = AF.teal;
      for (let y = -24; y > -h + r * 2.1; y -= 13) g.fillRect(-2, y, 4, 7);
      g.beginPath();
      g.moveTo(0, -h);
      g.bezierCurveTo(r * 0.5, -h + r * 0.2, r, -h + r * 0.5, r, -h + r * 1.05);
      g.bezierCurveTo(r, -h + r * 1.7, r * 0.45, -h + r * 1.9, 0, -h + r * 1.9);
      g.bezierCurveTo(-r * 0.45, -h + r * 1.9, -r, -h + r * 1.7, -r, -h + r * 1.05);
      g.bezierCurveTo(-r, -h + r * 0.5, -r * 0.5, -h + r * 0.2, 0, -h);
      g.clip();
      g.fillStyle = c;
      g.fillRect(-r, -h, r * 2, r * 2);
      g.fillStyle = AF.dark;
      g.fillRect(-r, -h + r * 0.82, r * 2, r * 0.56);
      gems(g, r * 2, -h + r * 1.34, r * 0.48, 7, AF.gold);
      g.fillStyle = AF.pink;
      g.fillRect(-r, -h + r * 0.76, r * 2, 3);
      g.fillRect(-r, -h + r * 1.38, r * 2, 3);
      shade(g, r * 2, h);
    },
    // Stepped tower with painted-wall blocks.
    steps(g, h, w, c) {
      spire(g, -h, 20);
      [[1, 0, 0.42], [0.74, 0.42, 0.74], [0.46, 0.74, 1]].forEach(([s, a, b], i) => {
        const tw = w * s;
        const y0 = -h * a + (i ? 0 : 4);
        const y1 = -h * b;
        g.fillStyle = c;
        g.fillRect(-tw / 2, y1, tw, y0 - y1);
        g.fillStyle = AF.cream;
        g.fillRect(-tw / 2, y1, tw, 20);
        // Ink-edged steps, as on a painted wall.
        const n = 3 - (i === 2 ? 1 : 0);
        for (let j = 0; j < n; j++) {
          const cw = tw / n;
          const x = -tw / 2 + j * cw;
          const col = [AF.pink, AF.blue, AF.teal, AF.gold][(i + j) % 4];
          g.fillStyle = AF.dark;
          g.fillRect(x + cw * 0.1, y1 + 11, cw * 0.8, 9);
          g.fillRect(x + cw * 0.28, y1 + 3, cw * 0.44, 10);
          g.fillStyle = col;
          g.fillRect(x + cw * 0.18, y1 + 13, cw * 0.64, 5);
          g.fillRect(x + cw * 0.36, y1 + 5, cw * 0.28, 9);
        }
        slots(g, tw, y0 - 9, y1 + 24, 10, h + i);
        g.fillStyle = "rgba(20,8,60,.28)";
        g.fillRect(tw * 0.14, y1, tw * 0.36, y0 - y1);
      });
    },
    // A woven shell, wide at the waist.
    weave(g, h, w, c) {
      spire(g, -h + 6, 30);
      g.beginPath();
      g.moveTo(-w * 0.3, 4);
      g.bezierCurveTo(-w * 0.62, -h * 0.3, -w * 0.5, -h * 0.72, 0, -h);
      g.bezierCurveTo(w * 0.5, -h * 0.72, w * 0.62, -h * 0.3, w * 0.3, 4);
      g.clip();
      g.fillStyle = c;
      g.fillRect(-w, -h, w * 2, h + 6);
      for (let y = 0, j = 0; y > -h; y -= 15, j++) gems(g, w * 1.2, y, 12, 8, j % 3 === 1 ? AF.pink : j % 3 === 2 ? "rgba(255,201,77,.5)" : AF.gold);
      g.strokeStyle = AF.dark;
      g.lineWidth = 2;
      g.beginPath();
      for (let i = -14; i < 15; i++) { g.moveTo(i * 15, 4); g.lineTo(i * 15 + h * 0.5, -h); g.moveTo(i * 15, 4); g.lineTo(i * 15 - h * 0.5, -h); }
      g.stroke();
      shade(g, w, h);
    },
  };
  // A solar tree: a ribbed trunk holding up a dish of panels.
  const solar = (g, x, y, h, c) => {
    const r = h * 0.44;
    g.save();
    g.translate(x, y);
    g.scale(k, k);
    g.strokeStyle = c;
    g.lineCap = "round";
    for (let i = -4; i <= 4; i++) {
      g.lineWidth = 3.4;
      g.beginPath();
      g.moveTo(i * 2, 4);
      g.bezierCurveTo(i * 0.8, -h * 0.5, i * r * 0.06, -h * 0.7, (i / 4) * r * 0.92, -h);
      g.stroke();
    }
    g.fillStyle = AF.dark;
    g.beginPath();
    g.ellipse(0, -h, r, r * 0.16, 0, 0, TAU);
    g.fill();
    g.fillStyle = AF.teal;
    for (let i = -4; i <= 4; i++) g.fillRect((i / 4.9) * r - r * 0.075, -h - 2, r * 0.15, 3.5);
    g.restore();
  };
  // Low glass gardens.
  const garden = (g, x, r) => {
    g.save();
    g.translate(x, base + 4);
    g.scale(k, k);
    g.beginPath();
    g.arc(0, 0, r, Math.PI, 0);
    g.fillStyle = "#3b6f8f";
    g.fill();
    g.save();
    g.clip();
    for (let i = 0; i < 7; i++) leafTree(g, (i - 3) * r * 0.27, 2, r * (0.45 + rnd(i, r) * 0.35), ["#2fa58a", "#48c79c"], "#215c5c", i);
    g.restore();
    g.strokeStyle = "rgba(205,255,246,.75)";
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(0, 0, r, Math.PI, 0);
    [0.36, 0.72].forEach((s) => { g.moveTo(r * s, 0); g.ellipse(0, 0, r * s, r, 0, 0, Math.PI, true); });
    g.moveTo(0, 0);
    g.lineTo(0, -r);
    g.stroke();
    g.restore();
  };

  const sx = W * (wide ? 0.5 : 0.56);
  const sy = H * 0.5;
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.2, "#e2d6f3"], [0.45, "#b79be6"], [0.7, "#ec8fb4"], [0.92, "#ffc28a"]]);
    // A ringed sun, its bands like a beaded collar.
    const ring = (from, to) => {
      [[1.62, AF.gold, 5], [1.48, AF.cream, 3], [1.36, AF.pink, 4]].forEach(([s, c, w]) => {
        g.strokeStyle = c;
        g.lineWidth = w * k;
        g.beginPath();
        g.ellipse(sx, sy, 84 * s * k, 22 * s * k, -0.2, from, to);
        g.stroke();
      });
    };
    ring(Math.PI, TAU);
    [["#ffe9b0", 84], ["#ffd27a", 66], ["#ffb95e", 47], ["#ff9a62", 28]].forEach(([c, r]) => { g.fillStyle = c; g.beginPath(); dot(g, sx, sy, r * k); g.fill(); });
    ring(0, Math.PI);
    g.fillStyle = "#cdb5ee";
    g.beginPath();
    dot(g, W * 0.83, H * 0.2, 15 * k);
    g.fill();
  });
  const far = layer(W, H, (g) => {
    for (let pass = 0; pass < 2; pass++) {
      g.fillStyle = ["#b382cf", "#8a5cb8"][pass];
      for (let i = 0; i < W / (40 * k) + 4; i++) {
        const x = -PAD + i * 40 * k + rnd(i, pass + 1) * 22 * k;
        const w = (20 + rnd(i, pass + 3) * 20) * k;
        const h = ((pass ? 46 : 78) + rnd(i, pass + 5) * (pass ? 50 : 66)) * k;
        const kind = Math.floor(rnd(i, pass + 7) * 4);
        g.beginPath();
        if (kind === 0) { g.moveTo(x - w * 0.5, base); g.quadraticCurveTo(x - w * 0.2, base - h * 0.5, x - w * 0.14, base - h); g.lineTo(x + w * 0.14, base - h); g.quadraticCurveTo(x + w * 0.2, base - h * 0.5, x + w * 0.5, base); }
        else if (kind === 1) { g.rect(x - w * 0.5, base - h * 0.5, w, h * 0.5); g.rect(x - w * 0.32, base - h * 0.78, w * 0.64, h * 0.3); g.rect(x - w * 0.14, base - h, w * 0.28, h * 0.3); }
        else if (kind === 2) { g.rect(x - 3 * k, base - h, 6 * k, h); g.ellipse(x, base - h, w * 0.46, w * 0.5, 0, 0, TAU); }
        else { g.moveTo(x - w * 0.3, base); g.bezierCurveTo(x - w * 0.7, base - h * 0.4, x - w * 0.4, base - h * 0.8, x, base - h); g.bezierCurveTo(x + w * 0.4, base - h * 0.8, x + w * 0.7, base - h * 0.4, x + w * 0.3, base); }
        g.fill();
      }
    }
  });
  const plan = wide
    ? [[0.05, "steps", 148, 82], [0.15, "gourd", 196, 76], [0.245, "cone", 168, 86], [0.345, "weave", 132, 74], [0.655, "cone", 214, 100], [0.76, "steps", 176, 90], [0.86, "weave", 190, 88], [0.955, "gourd", 158, 68]]
    : [[0.12, "cone", 190, 86], [0.33, "steps", 138, 70], [0.72, "gourd", 158, 62], [0.92, "weave", 196, 84]];
  const colors = ["#4b2f9a", "#5a3aae", "#3f2a8c", "#6a3fae"];
  const mid = layer(W, H, (g) => {
    (wide ? [[0.1, 96], [0.295, 84], [0.44, 104], [0.56, 88], [0.71, 92], [0.905, 84]] : [[0.53, 96]]).forEach(([f, h]) => solar(g, W * f, base + 4, h, "#43288a"));
    plan.forEach(([f, kind, h, w], i) => {
      g.save();
      g.translate(W * f, base);
      g.scale(k, k);
      TOWERS[kind](g, h, w, colors[i % 4]);
      g.restore();
    });
    (wide ? [[0.2, 30], [0.4, 40], [0.5, 54], [0.6, 38], [0.81, 30]] : [[0.5, 42]]).forEach(([f, r]) => garden(g, W * f, r));
  });
  // The maglev line and the promenade in front of it.
  const rail = base - 30 * k;
  const front = layer(W, H, (g) => {
    g.fillStyle = AF.dark;
    for (let x = -PAD; x < W + PAD; x += 132 * k) {
      g.beginPath();
      g.moveTo(x - 13 * k, rail + 4 * k);
      g.quadraticCurveTo(x - 3 * k, rail + 9 * k, x - 3 * k, base + 8 * k);
      g.lineTo(x + 3 * k, base + 8 * k);
      g.quadraticCurveTo(x + 3 * k, rail + 9 * k, x + 13 * k, rail + 4 * k);
      g.fill();
    }
    g.fillRect(-PAD, rail, W + PAD * 2, 5 * k);
    g.fillStyle = AF.teal;
    g.fillRect(-PAD, rail + 1.5 * k, W + PAD * 2, 1.5 * k);
    g.fillStyle = AF.dark;
    g.fillRect(-PAD, base, W + PAD * 2, H);
    g.fillStyle = INK;
    g.fillRect(-PAD, H - 6 * k, W + PAD * 2, 12 * k);
  });
  const car = (ctx, x, first, last) => {
    const w = 62 * k;
    const h = 15 * k;
    const y = rail - 1.5 * k;
    ctx.fillStyle = AF.cream;
    ctx.beginPath();
    ctx.moveTo(x + (last ? 16 * k : 0), y - h);
    ctx.lineTo(x + w - (first ? 24 * k : 0), y - h);
    if (first) ctx.quadraticCurveTo(x + w - 4 * k, y - h * 0.8, x + w, y);
    else ctx.lineTo(x + w, y);
    ctx.lineTo(x, y);
    if (last) ctx.quadraticCurveTo(x + 2 * k, y - h * 0.9, x + 16 * k, y - h);
    ctx.fill();
    ctx.fillStyle = "#3a2a86";
    for (let i = 0; i < 4; i++) ctx.fillRect(x + (11 + i * 10.5) * k, y - h + 3.5 * k, 7.5 * k, 4.5 * k);
    ctx.fillStyle = AF.pink;
    ctx.fillRect(x + 1 * k, y - 4.5 * k, w - 3 * k, 2 * k);
  };
  const pods = Array.from({ length: wide ? 9 : 5 }, (_, i) => ({ v: (i % 2 ? -1 : 1) * (34 + rnd(i, 1) * 46), y: H * (0.13 + rnd(i, 2) * 0.38), s: (0.65 + rnd(i, 3) * 0.55) * k, at: rnd(i, 4), c: [AF.teal, AF.pink, AF.gold][i % 3], lift: 0 }));
  const cell = 26 * k;
  return (ctx, t, dt, m) => {
    back(ctx, -m.p * 5);
    far(ctx, -m.p * 10);
    for (const p of pods) {
      const span = W + 240;
      const x = ((((p.at * span + t * p.v) % span) + span) % span) - 120;
      const near = m.in && Math.abs(m.x - x) < 90;
      p.lift += ((near ? 1 : 0) - p.lift) * Math.min(1, dt * 5);
      ctx.save();
      ctx.translate(x, p.y + Math.sin(t * 1.3 + p.at * 9) * 4 - p.lift * 16 * k);
      ctx.scale(Math.sign(p.v) * p.s, p.s);
      ctx.rotate(-p.lift * 0.25);
      ctx.fillStyle = p.c;
      [[-16, 46, 0.28], [-16, 26, 0.6]].forEach(([a, l, o]) => {
        ctx.globalAlpha = o;
        ctx.beginPath();
        ctx.moveTo(a, -2.5);
        ctx.lineTo(a - l, 0.5);
        ctx.lineTo(a, 3);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#33217a";
      ctx.beginPath();
      ctx.moveTo(-20, -1);
      ctx.quadraticCurveTo(-4, -9, 22, 1);
      ctx.quadraticCurveTo(-2, 8, -20, 3);
      ctx.fill();
      ctx.fillStyle = "#bdf7ee";
      ctx.beginPath();
      ctx.ellipse(3, -3.4, 7, 3.6, 0.14, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = p.c;
      ctx.fillRect(-15, 0.4, 27, 1.7);
      ctx.restore();
    }
    mid(ctx, -m.p * 18);
    // Beacons on the spires.
    plan.forEach(([f, , h], i) => {
      const a = 0.5 + 0.5 * Math.sin(t * 2 + i * 1.7);
      ctx.fillStyle = `rgba(255,241,214,${0.25 + a * 0.75})`;
      ctx.beginPath();
      dot(ctx, W * f - m.p * 18, base - (h + 24) * k, (1.6 + a * 1.4) * k);
      ctx.fill();
    });
    front(ctx, -m.p * 26);
    const len = 4 * 64 * k;
    const tx = ((t * 120) % (W + len * 3)) - len * 1.5;
    for (let i = 0; i < 4; i++) car(ctx, tx + i * 64 * k, i === 3, i === 0);
    // Light running along the promenade in a woven pattern, brighter by the mouse.
    const y = base + 11 * k;
    for (let i = -3; i * cell < W + 90; i++) {
      const x = i * cell - m.p * 26;
      const near = m.in ? Math.max(0, 1 - Math.abs(x - m.x) / 170) : 0;
      ctx.globalAlpha = Math.min(1, 0.45 + 0.4 * Math.max(0, Math.sin(i * 0.32 - t * 1.6)) + near * 0.5);
      const g = ((i % 6) + 6) % 6;
      ctx.fillStyle = [AF.gold, AF.pink, AF.gold, AF.teal, AF.gold, AF.blue][g];
      ctx.beginPath();
      if (g % 2) {
        ctx.moveTo(x, y - 7 * k);
        ctx.lineTo(x + 9 * k, y);
        ctx.lineTo(x, y + 7 * k);
        ctx.lineTo(x - 9 * k, y);
      } else {
        ctx.moveTo(x - 10 * k, y - 7 * k);
        ctx.lineTo(x + 10 * k, y - 7 * k);
        ctx.lineTo(x, y - 1 * k);
        ctx.moveTo(x - 10 * k, y + 7 * k);
        ctx.lineTo(x + 10 * k, y + 7 * k);
        ctx.lineTo(x, y + 1 * k);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
}

// World Art Day: where painting meets 3D. A night sky of moving brush strokes,
// in the spirit of Van Gogh, over a village, cypresses and wheat fields built
// from cubes. The mouse stirs the paint and raises the cubes.
function paintedNight(W, H, k) {
  const wide = W > 700;
  const A = 2 * Math.max(8, Math.round(12 * k)); // half a cube's width
  const B = A * 0.5;
  const mix = (p, q, f) => p.map((v, i) => Math.round(v + (q[i] - v) * f));
  const css = (c, o = 1) => `rgba(${c.join()},${o})`;
  // Lit from the upper left; the far side falls into cool shade, not grey.
  const COOL = [38, 62, 132];
  const disc = (g, x, y, r, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  };
  const WHITE = [255, 255, 255];
  // Darker and richer, the way a painter would: never towards grey.
  const deep = (c, f) => {
    const avg = (c[0] + c[1] + c[2]) / 3;
    return c.map((v) => Math.round(clamp(avg * f + (v - avg) * 1.15, 0, 255)));
  };
  const tones = (c) => [mix(c, WHITE, 0.14), deep(c, 0.86), mix(deep(c, 0.72), COOL, 0.22)];
  // A face filled with brush dabs running along (ux, uy), in shades around c.
  const face = (g, pts, [ux, uy], c, seed, w) => {
    const l = Math.hypot(ux, uy);
    ux /= l;
    uy /= l;
    const shades = [c, c, mix(c, WHITE, 0.16), mix(c, WHITE, 0.32), deep(c, 0.93), deep(c, 0.85), mix(c, [255, 222, 110], 0.22), mix(deep(c, 0.95), [60, 180, 170], 0.16)].map((v) => css(v));
    g.save();
    g.beginPath();
    pts.forEach(([x, y]) => g.lineTo(x, y));
    g.closePath();
    g.clip();
    g.fillStyle = shades[0];
    g.fill();
    const cx = pts.reduce((t, q) => t + q[0], 0) / pts.length;
    const cy = pts.reduce((t, q) => t + q[1], 0) / pts.length;
    const R = Math.max(...pts.map(([x, y]) => Math.hypot(x - cx, y - cy))) + w;
    g.lineCap = "round";
    g.lineWidth = w;
    const xs = pts.map((q) => q[0]);
    const ys = pts.map((q) => q[1]);
    const box = [Math.min(...xs) - w, Math.min(...ys) - w, Math.max(...xs) + w, Math.max(...ys) + w];
    // One path per shade: far quicker than a stroke per dab.
    const dabs = shades.map(() => []);
    let n = 0;
    for (let v = -R; v <= R; v += w * 0.82)
      for (let u = -R - rnd(n, seed) * w * 4; u < R; n++) {
        const len = w * (1.6 + rnd(n, seed + 1) * 3);
        const lean = (rnd(n, seed + 2) - 0.5) * w * 0.9;
        const x1 = cx + ux * u - uy * v;
        const y1 = cy + uy * u + ux * v;
        const x2 = cx + ux * (u + len) - uy * (v + lean);
        const y2 = cy + uy * (u + len) + ux * (v + lean);
        if (Math.max(x1, x2) > box[0] && Math.min(x1, x2) < box[2] && Math.max(y1, y2) > box[1] && Math.min(y1, y2) < box[3]) pick(dabs, n, seed + 3).push(x1, y1, x2, y2);
        u += len + w * 0.7;
      }
    dabs.forEach((d, i) => {
      if (!d.length) return;
      g.strokeStyle = shades[i];
      g.beginPath();
      for (let j = 0; j < d.length; j += 4) {
        g.moveTo(d[j], d[j + 1]);
        g.lineTo(d[j + 2], d[j + 3]);
      }
      g.stroke();
    });
    g.restore();
  };
  // A painted cube on a column, drawn once per colour and brushwork. The cubes
  // in front hide whatever part of the column isn't needed.
  const DEEP = 62 * k;
  const E = 0.6; // overlaps its neighbours, so no gaps show between cubes
  const DAB = Math.max(3.4, 5 * k);
  const cube = (c, seed) =>
    cut(A * 2 + 4, DEEP + B * 2 + 4, (g) => {
      g.translate(A + 2, B + 2);
      const a = A + E;
      const b = a * 0.5;
      const [top, left, right] = tones(c);
      face(g, [[-a, 0], [0, b], [0, DEEP + b], [-a, DEEP]], [2, 1], left, seed + 20, DAB);
      face(g, [[a, 0], [0, b], [0, DEEP + b], [a, DEEP]], [0.25, 1], right, seed + 40, DAB);
      face(g, [[0, -b], [a, 0], [0, b], [-a, 0]], [2, 0.9 - (seed % 4) * 0.28], top, seed, DAB);
      // Two loose strokes of light along the front edges.
      g.lineCap = "round";
      g.lineWidth = Math.max(1.2, 1.9 * k);
      g.strokeStyle = css(mix(c, [255, 250, 220], 0.62), 0.85);
      g.beginPath();
      g.moveTo(-a * (0.9 - rnd(seed, 7) * 0.2), -b * 0.1 + b * rnd(seed, 7) * 0.2 + 0.5);
      g.lineTo(-a * 0.12, b * 0.84);
      g.moveTo(a * (0.2 + rnd(seed, 8) * 0.2), b * (0.76 - rnd(seed, 8) * 0.2));
      g.lineTo(a * 0.84, b * 0.12);
      g.stroke();
    });
  // n colours blended from a list of stops, each in three kinds of brushwork.
  // The brushwork stays put as a cube changes colour.
  const LOOKS = 3;
  const cubes = (stops, n) =>
    Array.from({ length: n * LOOKS }, (_, i) => {
      const f = (Math.floor(i / LOOKS) / (n - 1)) * (stops.length - 1);
      const j = Math.min(stops.length - 2, Math.floor(f));
      return cube(mix(stops[j], stops[j + 1], f - j), 1 + (i % LOOKS));
    });
  const HILL = 8;
  const FIELD = 28;
  const hillCubes = cubes([[70, 92, 186], [66, 116, 196], [64, 146, 190], [58, 158, 158]], HILL);
  const fieldCubes = cubes([[34, 138, 126], [76, 176, 132], [152, 200, 98], [244, 200, 80], [248, 168, 90], [244, 138, 146]], FIELD);
  sheet([...hillCubes, ...fieldCubes]);
  const put3 = (g, c, x, y) => blit(g, c, x - A - 2, y - B - 2);
  // An upright painted block: (x, y) is the middle of its base, `a` half its width.
  const block = (g, x, y, a, h, [top, left, right], seed = 1, w = 3.8 * k) => {
    const b = a * 0.5;
    face(g, [[x - a, y - h], [x, y - h + b], [x, y + b], [x - a, y]], [0.15, 1], left, seed, w);
    face(g, [[x + a, y - h], [x, y - h + b], [x, y + b], [x + a, y]], [-0.15, 1], right, seed + 5, w);
    face(g, [[x, y - h - b], [x + a, y - h], [x, y - h + b], [x - a, y - h]], [2, 1], top, seed + 9, w);
  };

  /* The sky: each stroke lies along a field of swirls and slides along it. */
  const swirls = (wide ? [[0.3, 0.4, 92, 1], [0.545, 0.3, 62, -1], [0.7, 0.5, 44, 1]] : [[0.5, 0.42, 74, 1]]).map(([x, y, r, s]) => ({ x: x * W, y: y * H, r: r * k, s }));
  const lamps = (wide ? [[0.875, 0.3, 40], [0.05, 0.3, 17], [0.155, 0.2, 13], [0.42, 0.2, 15], [0.63, 0.2, 12], [0.755, 0.19, 17]] : [[0.84, 0.28, 27], [0.12, 0.27, 13], [0.33, 0.2, 10]]).map(([x, y, r]) => ({ x: x * W, y: y * H, r: r * k }));
  const BLUES = ["#1d3b87", "#27509f", "#3568b8", "#4b86cc", "#74a8dd", "#a5caea", "#d5e6f4", "#3aa79c", "#7fd3c6"];
  const GOLDS = ["#fff6cf", "#ffe692", "#f9cb55", "#f2a93b"];
  const PALE = ["#d3e0f0", "#c3d5ec", "#dce4f4", "#cfe9e6"];
  // colour -> its strokes, so each is one path. Most are a still underpainting,
  // drawn once; the rest move on top of it.
  const buckets = new Map();
  const base0 = new Map();
  const skyH = H * 0.76;
  const cw = 17 * k;
  const ch = 8.5 * k;
  let n = 0;
  for (let gy = 0; gy < skyH / ch; gy++)
    for (let gx = -1; gx < W / cw + 1; gx++) {
      const i = n++;
      const x = (gx + rnd(i, 1)) * cw;
      const y = (gy + rnd(i, 2)) * ch;
      // Loose dabs at the top, where the painting meets the page.
      const f = clamp((y / H - 0.03) / 0.24, 0, 1);
      if (rnd(i, 3) > f * 1.25) continue;
      let vx = 1;
      let vy = 0.32 * Math.cos(x / (120 * k) + y / (70 * k)) + 0.14 * Math.sin(x / (47 * k));
      let color = null;
      let bend = 0; // how tightly the stroke curves
      let cap = 99;
      for (const s of swirls) {
        const dx = x - s.x;
        const dy = (y - s.y) * 1.25;
        const d = Math.hypot(dx, dy) || 1;
        if (d > s.r * 1.25) continue;
        const pull = clamp((s.r * 1.25 - d) / (s.r * 0.35), 0, 1);
        vx = vx * (1 - pull) + ((-dy * s.s) / d - (dx / d) * 0.25) * pull;
        vy = vy * (1 - pull) + ((dx * s.s) / d - (dy / d) * 0.25) * pull;
        bend = (pull * s.s) / Math.max(d, 12 * k);
        cap = d * 1.1 + 5 * k;
        const arm = Math.sin(Math.log(d / (6 * k) + 1) * 5.2 - Math.atan2(dy, dx) * s.s * 2);
        if (d < s.r * 0.16) color = GOLDS[i % 2];
        else if (pull > 0.4) color = arm > 0.35 ? pick(["#d5e6f4", "#a5caea", pull > 0.95 ? "#ffe692" : "#a5caea"], i, 5) : arm > -0.35 ? pick(["#74a8dd", "#4b86cc", "#7fd3c6"], i, 5) : pick(BLUES.slice(0, 3), i, 5);
      }
      for (const l of lamps) {
        const dx = x - l.x;
        const dy = y - l.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d > l.r * 2.3) continue;
        vx = -dy / d;
        vy = dx / d;
        bend = 1 / Math.max(d, 7 * k);
        cap = d * 1.1 + 4 * k;
        const q = d / l.r;
        color = q < 0.95 ? GOLDS[q < 0.5 ? 0 : 1] : q < 1.45 ? GOLDS[1 + (i % 3)] : q < 1.9 && i % 3 ? "#ffe692" : pick(["#a5caea", "#d5e6f4", "#74a8dd"], i, 5);
      }
      if (!color) color = f < 0.45 ? pick(PALE, i, 6) : BLUES[clamp(Math.floor(6.4 - (y / skyH) * 5.6 + (rnd(i, 7) - 0.5) * 3.4), 0, 6)];
      if (color && f >= 0.45 && rnd(i, 8) > 0.965) color = BLUES[7 + (i % 2)];
      const l = Math.hypot(vx, vy) || 1;
      const to = rnd(i, 12) < 0.62 ? base0 : buckets;
      if (!to.has(color)) to.set(color, []);
      to.get(color).push({ x, y, vx: vx / l, vy: vy / l, u: rnd(i, 9), v: 0.07 + rnd(i, 10) * 0.06, bend, len: Math.min(cap, (20 + rnd(i, 11) * 17) * k) });
    }
  const overCv = sprite(W, skyH, () => {});
  const over = overCv.cv.getContext("2d");
  const strokes = (sg, all, t, m) => {
    sg.lineCap = "round";
    sg.lineWidth = 5.6 * k;
    for (const [color, list] of all) {
      sg.strokeStyle = color;
      sg.beginPath();
      for (const s of list) {
        const u = all === base0 ? 0.3 + s.u * 0.4 : (s.u + t * s.v) % 1;
        const grow = Math.sin(u * Math.PI);
        if (grow < 0.12) continue;
        let { x, y, vx, vy } = s;
        // Stirred: strokes near the mouse turn to circle it.
        const dx = x - m.x;
        const dy = y - m.y;
        const d2 = dx * dx + dy * dy;
        if (m.in && d2 < 9500 * k * k) {
          const q = Math.sqrt(d2) || 1;
          const w = 1 - q / (97.5 * k);
          vx += (-dy / q - vx) * w;
          vy += (dx / q - vy) * w;
          x += (dx / q) * w * 16 * k;
          y += (dy / q) * w * 16 * k;
        }
        // Slide along the curve, then draw the piece of arc around that point.
        const go = (u - 0.5) * 20 * k;
        const half = (s.len * grow) / 2;
        const turn = go * s.bend;
        x += vx * go - (vy * go * turn) / 2;
        y += vy * go + (vx * go * turn) / 2;
        const ax = vx - vy * turn;
        const ay = vy + vx * turn;
        const sag = (half * half * s.bend) / 2;
        sg.moveTo(x - ax * half - ay * sag, y - ay * half + ax * sag);
        sg.quadraticCurveTo(x + ay * sag, y - ax * sag, x + ax * half - ay * sag, y + ay * half + ax * sag);
      }
      sg.stroke();
    }
  };
  const under = strip(W, H, 0, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.1, "rgba(195,213,236,.25)"], [0.3, "#8db4de"], [0.52, "#3f72bc"], [0.76, "#264c98"]]);
    lamps.forEach((l) => {
      disc(g, l.x, l.y, l.r * 1.5, "rgba(255,230,146,.35)");
      disc(g, l.x, l.y, l.r * 0.95, "#fbd873");
    });
    strokes(g, base0, 0, { in: false });
  });

  /* Hills, village and cypresses: cubes that stay put, painted once. */
  const landTop = H * 0.5;
  const scene = strip(W, H, 0, (g) => {
    const hill = ridge(0, 1, 170 * k, 2.2);
    const rows = 10;
    const townX = W * (wide ? 0.645 : 0.64);
    for (let r = 0; r < rows; r++)
      for (let q = Math.floor(-PAD / (A * 2)) - 1; q < (W + PAD) / (A * 2) + 1; q++) {
        const x = q * A * 2 + (r % 2 ? A : 0);
        // The ground levels out under the village.
        const flat = clamp(1.6 - Math.abs(x - townX) / (wide ? 190 * k : 110 * k), 0, 1);
        const h = ((34 - r * 2.8) * (0.8 - hill(x + r * 24)) * (1 - flat) + 22 * flat + rnd(q * 7 + r, 3) * (9 - flat * 6)) * k;
        const green = flat > 0.55 && r > 2 && r < 9;
        put3(g, green ? fieldCubes[(4 + Math.floor(rnd(q + r * 5, 8) * 4)) * LOOKS + Math.floor(rnd(q * 3 + r, 9) * LOOKS)] : hillCubes[clamp(Math.round((r / rows) * (HILL - 2) + rnd(q + r * 13, 4) * 2), 0, HILL - 1) * LOOKS + Math.floor(rnd(q * 3 + r, 9) * LOOKS)], x, landTop + 40 * k + r * B - h);
      }
    /* The village. A house stands on its front corner (x, y); its walls run
       back wl to the left and wr to the right. `turn` swings the ridge round. */
    const WALLS = [[252, 228, 190], [246, 206, 168], [214, 222, 240]];
    const ROOFS = { red: [226, 98, 76], plum: [136, 106, 208], teal: [48, 158, 148], gold: [232, 158, 70] };
    const DW = 3.6 * k;
    // A point on a wall: u along it from the front corner, z up. Side -1 is left.
    const on = (x, y, side, u, z) => [x + side * u, y - u / 2 - z];
    const quad = (pts, fill) => {
      g.fillStyle = fill;
      g.beginPath();
      pts.forEach(([a, b]) => g.lineTo(a, b));
      g.fill();
    };
    const pane = (x, y, side, u, z, w, h, arch = 0) => {
      const box = (m, fill) => {
        g.fillStyle = fill;
        g.beginPath();
        g.moveTo(...on(x, y, side, u - m, z - m));
        g.lineTo(...on(x, y, side, u - m, z + h + m));
        if (arch) g.quadraticCurveTo(...on(x, y, side, u + w / 2, z + h + m + w * 1.1), ...on(x, y, side, u + w + m, z + h + m));
        else g.lineTo(...on(x, y, side, u + w + m, z + h + m));
        g.lineTo(...on(x, y, side, u + w + m, z - m));
        g.fill();
      };
      box(2.6 * k, "rgba(255,214,98,.3)");
      box(1.1 * k, side < 0 ? "#9a5a3c" : "#6d4250");
      box(0, side < 0 ? "#ffe07a" : "#ffc94d");
      g.strokeStyle = side < 0 ? "#9a5a3c" : "#6d4250";
      g.lineWidth = 0.9 * k;
      g.beginPath();
      g.moveTo(...on(x, y, side, u + w / 2, z));
      g.lineTo(...on(x, y, side, u + w / 2, z + h));
      g.moveTo(...on(x, y, side, u, z + h * 0.5));
      g.lineTo(...on(x, y, side, u + w, z + h * 0.5));
      g.stroke();
    };
    const walls = (x, y, wl, wr, h, c, seed) => {
      const shade = mix(deep(c, 0.74), [120, 96, 168], 0.3);
      face(g, [[x, y], on(x, y, -1, wl, 0), on(x, y, -1, wl, h), [x, y - h]], [-2, -1], c, seed, DW);
      face(g, [[x, y], on(x, y, 1, wr, 0), on(x, y, 1, wr, h), [x, y - h]], [2, -1], shade, seed + 3, DW);
      return shade;
    };
    const smoke = (x, y, seed) => {
      g.lineCap = "round";
      for (let i = 0; i < 6; i++) {
        const u = i / 5;
        const px = x + (Math.sin(u * 5 + seed) * 5 + u * 13) * k;
        const py = y - (4 + i * 6.5) * k;
        g.strokeStyle = `rgba(${i % 2 ? "236,242,250" : "196,214,240"},${0.9 - u * 0.5})`;
        g.lineWidth = (2.6 + u * 2.2) * k;
        g.beginPath();
        g.moveTo(px - 3 * k, py + 2 * k);
        g.quadraticCurveTo(px + 1 * k, py + 2.5 * k, px + 4 * k, py - 2 * k);
        g.stroke();
      }
    };
    const house = ([dx, dy, wl, wr, h, rh, roof, wall, turn, chimney], i) => {
      const x = townX + dx * k;
      const y = H * 0.5 + dy * k;
      [wl, wr, h, rh] = [wl, wr, h, rh].map((v) => v * k);
      const c = ROOFS[roof];
      const shade = walls(x, y, wl, wr, h, WALLS[wall], i * 11 + 2);
      // The gable (a wall's triangle) is on one side, the roof slopes over the other.
      const side = turn ? -1 : 1;
      const [gw, rw] = turn ? [wl, wr] : [wr, wl];
      const top = y - h;
      const tip = on(x, top, side, gw / 2, rh);
      face(g, [[x, top + 0.5], on(x, top + 0.5, side, gw, 0), tip], [side * 2, -1], turn ? WALLS[wall] : shade, i * 11 + 5, DW);
      const out = 3 * k; // the eaves
      const lift = (p, n) => [p[0] - side * n, p[1] - n / 2];
      const eave = [x - side * 0 + side * -out * 0.3, top + out * 0.9];
      const ridge1 = [tip[0] + side * out * 0.7, tip[1] - out * 0.2];
      const near = [eave[0] + side * out * 0.7, eave[1] - out * 0.1];
      if (chimney) {
        const q = lift(tip, rw * 0.62);
        block(g, q[0], q[1] + 5 * k, 3.6 * k, 14 * k, tones([206, 112, 88]), i, 2.4 * k);
        smoke(q[0], q[1] - 11 * k, i);
      }
      const slope = [near, ridge1, lift(ridge1, rw + out * 1.5), lift(near, rw + out * 1.5)];
      face(g, slope, [-side * 2, -1], turn ? deep(c, 0.84) : mix(c, WHITE, 0.06), i * 11 + 7, 4.4 * k);
      // Ridge and eave catch the moon; the far verge is a thin edge of roof.
      g.lineCap = "round";
      g.lineWidth = 2 * k;
      g.strokeStyle = css(mix(c, [255, 240, 200], 0.5));
      g.beginPath();
      g.moveTo(...ridge1);
      g.lineTo(...slope[2]);
      g.stroke();
      g.strokeStyle = css(deep(c, 0.68));
      g.beginPath();
      g.moveTo(...near);
      g.lineTo(...ridge1);
      g.lineTo(...on(x, top + out * 0.9, side, gw + out * 0.8, 0));
      g.stroke();
      // Windows along the long wall, a door and an attic window on the gable.
      const n = Math.max(1, Math.round(rw / (11 * k)));
      for (let j = 0; j < n; j++) pane(x, y, -side, (rw / n) * (j + 0.5) - 2.6 * k, h * 0.42, 5.2 * k, h * 0.3);
      const mid = gw / 2;
      pane(x, y, side, mid - 2 * k, h * 1.02, 4 * k, 4.5 * k);
      quad([on(x, y, side, mid - 3.4 * k, 0), on(x, y, side, mid - 3.4 * k, h * 0.5), on(x, y, side, mid + 3.4 * k, h * 0.5), on(x, y, side, mid + 3.4 * k, 0)], turn ? "#8a4b3a" : "#5c3550");
      disc(g, ...on(x, y, side, mid + 1.8 * k, h * 0.24), 0.9 * k, "#ffe07a");
    };
    const church = (dx, dy) => {
      house([dx, dy, 44, 26, 30, 25, "plum", 0, 0, 0], 40);
      const x = townX + (dx + 24) * k;
      const y = H * 0.5 + (dy + 7) * k;
      const w = 15 * k;
      const h = 62 * k;
      walls(x, y, w, w, h, WALLS[0], 61);
      [-1, 1].forEach((side) => {
        pane(x, y, side, w / 2 - 2.6 * k, h * 0.68, 5.2 * k, 8 * k, 1);
        pane(x, y, side, w / 2 - 2 * k, h * 0.38, 4 * k, 7 * k, 1);
        // A stone band under the belfry.
        g.strokeStyle = side < 0 ? "#fff3d4" : "#b9a2c8";
        g.lineWidth = 2 * k;
        g.beginPath();
        g.moveTo(...on(x, y, side, 0, h * 0.6));
        g.lineTo(...on(x, y, side, w, h * 0.6));
        g.stroke();
      });
      quad([on(x, y, -1, w / 2 - 3.4 * k, 0), on(x, y, -1, w / 2 - 3.4 * k, h * 0.2), on(x, y, -1, w / 2 + 3.4 * k, h * 0.2), on(x, y, -1, w / 2 + 3.4 * k, 0)], "#8a4b3a");
      const tip = [x, y - h - w / 2 - 50 * k];
      const o = w + 2.5 * k;
      const low = [x, y - h + 2.5 * k];
      face(g, [low, on(...low, -1, o, 0), tip], [0.16, -1], mix(ROOFS.plum, WHITE, 0.08), 71, 4.2 * k);
      face(g, [low, on(...low, 1, o, 0), tip], [-0.16, -1], deep(ROOFS.plum, 0.74), 76, 4.2 * k);
      disc(g, tip[0], tip[1] - 1 * k, 2.4 * k, "#ffe07a");
    };
    const bush = (dx, dy, r, i) => {
      const x = townX + dx * k;
      const y = H * 0.5 + dy * k;
      block(g, x, y, r * k, r * 1.1 * k, tones([52, 134, 104]), i);
      block(g, x + r * 0.15 * k, y - r * 1.1 * k, r * 0.62 * k, r * 0.8 * k, tones([72, 158, 110]), i + 3);
    };
    // Back to front. Wide screens get the whole village, phones its middle.
    const row1 = [[-222, 38, 20, 26, 18, 16, "gold", 1, 1, 0], [-150, 33, 28, 20, 24, 18, "red", 0, 0, 1], [-86, 31, 22, 27, 28, 18, "teal", 2, 1, 0], [-30, 29, 26, 20, 27, 18, "gold", 1, 0, 0], [92, 30, 26, 22, 28, 19, "red", 1, 0, 1], [150, 33, 22, 27, 23, 17, "plum", 2, 1, 0], [212, 38, 27, 20, 20, 16, "teal", 0, 0, 0]];
    const row2 = [[-184, 54, 25, 30, 22, 19, "plum", 0, 1, 0], [-116, 57, 32, 23, 24, 20, "red", 1, 0, 1], [-52, 58, 24, 30, 23, 19, "teal", 0, 1, 0], [108, 58, 31, 24, 23, 20, "teal", 0, 0, 0], [172, 55, 24, 31, 21, 19, "red", 1, 1, 1]];
    const shown = (o) => wide || Math.abs(o[0] + 4) < 122;
    g.save();
    if (W > 1000) {
      g.translate(townX, H * 0.5 + 62 * k);
      g.scale(1.14, 1.14);
      g.translate(-townX, -H * 0.5 - 62 * k);
    }
    // Window light falling on the green.
    g.lineCap = "round";
    for (let i = 0; i < (wide ? 70 : 34); i++) {
      const x = townX + (rnd(i, 31) - 0.5) * (wide ? 440 : 210) * k;
      const y = H * 0.5 + (50 + rnd(i, 32) * 22) * k;
      const l = (4 + rnd(i, 33) * 8) * k;
      g.strokeStyle = pick(["rgba(255,224,122,.75)", "rgba(255,201,77,.6)", "rgba(214,232,130,.7)"], i, 34);
      g.lineWidth = 2.6 * k;
      g.beginPath();
      g.moveTo(x - l, y - l * 0.3);
      g.lineTo(x + l, y + l * 0.3);
      g.stroke();
    }
    row1.filter(shown).forEach(house);
    [[-196, 47, 7], [-62, 42, 6], [66, 40, 7], [182, 43, 6]].filter(shown).forEach(([x, y, r], i) => bush(x, y, r, i));
    church(20, 47);
    row2.filter(shown).forEach((o, i) => house(o, i + 10));
    [[-148, 62, 7], [-14, 63, 8], [66, 64, 7], [138, 63, 8], [212, 56, 7]].filter(shown).forEach(([x, y, r], i) => bush(x, y, r, i + 5));
    g.restore();
    // Cypresses: stacked blocks, narrowing like a flame.
    const green = [[30, 92, 88], [22, 74, 76], [44, 116, 96]].map(tones);
    const cypress = (x, y, h, w, seed) => {
      const step = 9 * k;
      const many = Math.round(h / step);
      for (let j = 0; j < many; j++) {
        const u = j / many;
        const a = w * Math.pow(Math.sin(Math.PI * Math.min(1, 0.26 + u * 0.74)), 0.8) * (0.9 + rnd(j, seed) * 0.28) + 2 * k;
        block(g, x + Math.sin(u * 5 + seed) * w * 0.16, y - j * step, a, step + 1, green[Math.floor(rnd(j, seed + 2) * 3)], j + seed, 3.6 * k);
      }
    };
    (wide ? [[0.118, 224, 27, 3], [0.083, 150, 19, 6], [0.935, 176, 21, 9]] : [[0.13, 168, 23, 3], [0.25, 98, 14, 6]]).forEach(([f, h, w, s]) => cypress(W * f, H * 0.93, h * k, w * k, s));
  });

  /* The wheat: cubes that roll in the wind. */
  const cells = [];
  const first = H * 0.825;
  // Enough rows that the last ones are cut off by the footer's edge.
  for (let r = 0; r < Math.ceil((H - first + 104 * k) / B) + 1; r++) for (let q = -1; q < W / (A * 2) + 1; q++) cells.push({ x: q * A * 2 + (r % 2 ? A : 0), y: first + r * B, lift: 0, n: rnd(r * 31 + q, 5), look: Math.floor(rnd(r * 17 + q, 6) * LOOKS) });
  let stale = 9;
  return (ctx, t, dt, m) => {
    under(ctx);
    // Paint moves slowly: fifteen new skies a second look the same as sixty.
    stale += dt;
    if (stale > 0.06) {
      stale = 0;
      over.clearRect(0, 0, W, skyH);
      strokes(over, buckets, t, m);
    }
    ctx.drawImage(overCv.cv, 0, 0, W, skyH);
    scene(ctx, -m.p * 14);
    for (const c of cells) {
      const dx = c.x - m.x;
      const dy = (c.y - 24 * k - m.y) * 1.7;
      const d2 = m.in ? Math.hypot(dx, dy) : 999;
      const want = d2 < 200 ? 0.5 + 0.5 * Math.cos((d2 / 200) * Math.PI) : 0;
      c.lift += (want - c.lift) * Math.min(1, dt * (want > c.lift ? 8 : 2.4));
      const w = Math.sin(c.x * 0.0085 + t * 0.7) + Math.sin(c.y * 0.026 - t * 0.5 + c.x * 0.0042) + 0.7 * Math.sin((c.x - c.y * 2) * 0.015 + t * 0.4);
      const raw = clamp((w + 2.7) / 5.4, 0, 1);
      const y = c.y - (raw * raw * (3 - 2 * raw) * 36 + c.n * 9 + c.lift * 44) * k;
      if (y - B < H) put3(ctx, fieldCubes[clamp(Math.round((raw * 0.62 + c.n * 0.08 + c.lift * 0.5) * (FIELD - 1)), 0, FIELD - 1) * LOOKS + c.look], c.x, y);
    }
  };
}

// Diwali: lamps set afloat past the temple steps.
function riverLamps(W, H, k) {
  const wl = H * 0.5;
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.25, "#ecd9e6"], [0.5, "#c58fb4"], [0.501, "#7d4a86"], [0.75, "#3f2c5c"], [1, INK]]);
    const temple = (x, s, c) => {
      // A curved, ribbed tower with tiers and a finial.
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x - s * 0.3, wl);
      g.lineTo(x - s * 0.3, wl - s * 0.35);
      g.bezierCurveTo(x - s * 0.27, wl - s * 0.8, x - s * 0.12, wl - s * 1.12, x - s * 0.06, wl - s * 1.24);
      g.lineTo(x + s * 0.06, wl - s * 1.24);
      g.bezierCurveTo(x + s * 0.12, wl - s * 1.12, x + s * 0.27, wl - s * 0.8, x + s * 0.3, wl - s * 0.35);
      g.lineTo(x + s * 0.3, wl);
      g.fill();
      g.beginPath();
      g.ellipse(x, wl - s * 1.26, s * 0.1, s * 0.04, 0, 0, TAU);
      g.fill();
      dome(g, x, wl - s * 1.28, s * 0.09, false);
      g.fillRect(x - s * 0.008, wl - s * 1.5, s * 0.016, s * 0.2);
      g.beginPath();
      g.moveTo(x, wl - s * 1.5);
      g.lineTo(x + s * 0.16, wl - s * 1.45);
      g.lineTo(x, wl - s * 1.4);
      g.fill();
      g.fillStyle = "rgba(255,255,255,.1)";
      for (let i = 1; i < 7; i++) { const u = i / 7; const w = s * (0.3 - 0.22 * u ** 1.7); g.fillRect(x - w, wl - s * (0.35 + u * 0.86), w * 2, s * 0.016); }
      g.fillStyle = "#ffcf73";
      g.beginPath();
      arch(g, x, wl, s * 0.14, s * 0.26);
      g.fill();
    };
    const town = [];
    for (let x = -PAD, i = 0; x < W + PAD; i++) { const w = (30 + rnd(i, 2) * 52) * k; town.push([x, w, (18 + rnd(i, 3) * 40) * k, i]); x += w; }
    town.forEach(([x, w, h, i]) => {
      g.fillStyle = i % 2 ? "#8d5990" : "#9a669b";
      g.fillRect(x, wl - h, w + 1, h);
      if (rnd(i, 4) < 0.4) dome(g, x + w / 2, wl - h + 1, w * 0.4, false);
      g.fillStyle = "#ffd588";
      g.beginPath();
      for (let j = 0; j < 4; j++) if (rnd(i * 5 + j, 5) < 0.5) arch(g, x + w * (0.18 + j * 0.21), wl - h * 0.35, 4.5 * k, 9 * k);
      g.fill();
    });
    [[0.2, 84], [0.27, 58], [0.62, 98], [0.7, 66], [0.91, 78]].forEach(([f, s], i) => { if (W > 700 || i % 2 === 0) temple(W * f, s * k, "#6a3f75"); });
    // Steps down to the water.
    ["#7f4f86", "#6f447a", "#5d396b"].forEach((c, i) => { g.fillStyle = c; g.fillRect(-PAD, wl - (9 - i * 4) * k, W + PAD * 2, 5 * k); });
  });
  const glow = glowSprite(46, "255,186,84", 0.85);
  const lamps = Array.from({ length: Math.round(W / 15) }, (_, i) => {
    const z = rnd(i, 1) ** 1.15;
    return { x: rnd(i, 2) * W, z, y: wl + 8 * k + z * (H * 0.96 - wl), vx: 0, i };
  }).sort((a, b) => a.z - b.z);
  const shore = Array.from({ length: Math.round(W / 19) }, (_, i) => i * 19 + 6);
  const ripples = [];
  return (ctx, t, dt, m) => {
    back(ctx, -m.p * 7);
    shore.forEach((x, i) => {
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 5 + i * 2.3);
      put(ctx, glow, x - m.p * 7, wl - 9 * k, 0.2 * k);
      ctx.fillStyle = "#fff0b8";
      ctx.fillRect(x - m.p * 7 - 1, wl - 11 * k, 2, 3 * k);
    });
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(255,214,150,.16)";
    for (let i = 0; i < W / 14; i++) {
      const u = rnd(i, 7) ** 0.8;
      ctx.fillRect(((rnd(i, 8) * W + t * 9 * (0.3 + u)) % (W + 80)) - 40, wl + 5 + u * (H - wl), (8 + u * 46) * k * (0.5 + 0.5 * Math.sin(t * 1.2 + i * 2)), 1 + u * 0.8);
    }
    if (m.in && m.y > wl && Math.abs(m.v) > 4 && ripples.length < 24) ripples.push([m.x, m.y, 0]);
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r[2] += dt;
      if (r[2] > 2) { ripples.splice(i, 1); continue; }
      ctx.strokeStyle = `rgba(255,220,170,${0.5 * (1 - r[2] / 2)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(r[0], r[1], 5 + r[2] * 44 * k, 2 + r[2] * 12 * k, 0, 0, TAU);
      ctx.stroke();
    }
    for (const l of lamps) {
      const s = (5 + l.z * 27) * k;
      const d = l.x - m.x;
      if (m.in && Math.hypot(d, (l.y - m.y) * 2) < 90) l.vx += Math.sign(d || 1) * 130 * dt;
      l.vx *= Math.pow(0.35, dt);
      l.x += (5 + l.z * 13 + l.vx) * dt;
      if (l.x > W + 40) l.x = -40;
      if (l.x < -41) l.x = W + 39;
      const y = l.y + Math.sin(t * 1.3 + l.i) * 1.6 * k;
      const f = 0.82 + 0.18 * Math.sin(t * 8 + l.i * 3) * Math.sin(t * 5.1 + l.i);
      // Reflection: broken bars of light below the lamp.
      for (let j = 0; j < 5; j++) {
        ctx.fillStyle = `rgba(255,178,84,${0.34 * f * (1 - j / 5)})`;
        const w = s * (0.75 - j * 0.11) * (0.8 + 0.3 * Math.sin(t * 3 + j * 2 + l.i));
        ctx.fillRect(l.x - w / 2 + Math.sin(t * 2.2 + j + l.i) * s * 0.06, y + s * (0.16 + j * 0.2), w, s * 0.09 + 0.6);
      }
      ctx.globalAlpha = f;
      put(ctx, glow, l.x, y - s * 0.55, (s / 46) * 1.7);
      ctx.globalAlpha = 1;
      // Petals round the bowl, the bowl, then the flame.
      if (l.z > 0.25) {
        ctx.fillStyle = ["#e0558f", "#f08a3c", "#f3b73f"][l.i % 3];
        ctx.beginPath();
        for (let j = -3; j <= 3; j++) ctx.ellipse(l.x + j * s * 0.17, y + s * 0.02 + Math.abs(j) * -s * 0.02, s * 0.11, s * 0.17, j * 0.22, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = "#a1432c";
      ctx.beginPath();
      ctx.moveTo(l.x - s * 0.46, y - s * 0.14);
      ctx.quadraticCurveTo(l.x, y + s * 0.5, l.x + s * 0.46, y - s * 0.14);
      ctx.fill();
      ctx.fillStyle = "#d9744a";
      ctx.beginPath();
      ctx.ellipse(l.x, y - s * 0.14, s * 0.46, s * 0.1, 0, 0, TAU);
      ctx.fill();
      const fl = Math.sin(t * 9 + l.i) * s * 0.04;
      [["#ff9a2e", 1], ["#fff1b0", 0.55]].forEach(([c, q]) => {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.moveTo(l.x, y - s * 0.12);
        ctx.quadraticCurveTo(l.x - s * 0.2 * q, y - s * 0.34, l.x + fl, y - s * (0.14 + 0.62 * q * f));
        ctx.quadraticCurveTo(l.x + s * 0.2 * q, y - s * 0.34, l.x, y - s * 0.12);
        ctx.fill();
      });
    }
  };
}

const FOOTERS = {
  valentines: hearts,
  eidfitr: domes,
  eidadha: flock,
  easter: easterMeadow,
  halloween: graveyard,
  madaraka: savannah,
  jamhuri: nairobi,
  mashujaa: crowd,
  labour: beam,
  mazingira: forest,
  earthday: planet,
  womensday: lavender,
  mothersday: garden,
  fathersday: lake,
  africaday: afroCity,
  artday: paintedNight,
  diwali: riverLamps,
};

export function start(canvas, season, { still }) {
  if (season === "paint") return paintPage(canvas);
  const scene = FOOTERS[season];
  const ctx = canvas.getContext("2d");
  let W = 0;
  let H = 0;
  let frame = null;
  let raf = 0;
  let seen = false;
  let last = 0;
  let painted = false; // did the previous frame draw?
  let then = 0; // when it last drew
  let lag = 16; // how long a drawn frame takes
  let time = 20; // start mid-motion, so nothing begins bunched up
  const mouse = { x: -999, y: -999, in: false, p: 0, want: 0, v: 0 };

  const paint = (dt) => {
    if (!frame) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    frame(ctx, time, dt, mouse);
  };
  const tick = (now) => {
    if (painted) lag += (Math.min(200, now - last) - lag) * 0.15;
    last = now;
    raf = seen ? requestAnimationFrame(tick) : 0;
    // On a slow machine, draw less often and leave it room for the page.
    painted = lag < 24 || now - then > lag * 2;
    if (!painted) return;
    const gone = Math.min(0.15, (now - then) / 1000);
    then = now;
    const dt = Math.min(0.05, gone);
    time += gone;
    mouse.p += (mouse.want - mouse.p) * Math.min(1, dt * 3);
    paint(dt);
    mouse.v *= 0.8;
  };
  // Painted straight away, so it is ready before it scrolls into view.
  const build = () => {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    frame = scene(W, H, H / 300, still);
    paint(0.016);
  };
  // If the browser drops the canvas (low memory, graphics reset), draw it again.
  canvas.addEventListener("contextrestored", build);
  return {
    size(w, h, d) {
      const next = Math.min(2, d);
      if (w === W && h === H && next === dpr && frame) return;
      W = w;
      H = h;
      dpr = next;
      build();
    },
    show(on) {
      seen = on;
      if (!on || still || raf) return;
      last = then = performance.now();
      painted = false;
      raf = requestAnimationFrame(tick);
    },
    move(x, y, real) {
      mouse.v = mouse.x < -900 ? 0 : x - mouse.x;
      mouse.x = x;
      mouse.y = y;
      mouse.in = y > 0 && y < H + 20;
      if (real) mouse.want = (x / W) * 2 - 1;
    },
    leave() {
      mouse.in = false;
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
      seen = false;
    },
  };
}
