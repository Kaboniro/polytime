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
// Quick shapes: a stroked line, a filled polygon, a filled circle.
const line = (g, color, w, ...pts) => {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.beginPath();
  pts.forEach(([x, y]) => g.lineTo(x, y));
  g.stroke();
};
const poly = (g, color, ...pts) => {
  g.fillStyle = color;
  g.beginPath();
  pts.forEach(([x, y]) => g.lineTo(x, y));
  g.fill();
};
const disc = (g, color, x, y, r) => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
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

// Eid al-Adha: the morning of the feast. A mosque and its garden pool among
// green hills, and a flock grazing under the olive tree.
function flock(W, H, k) {
  const wide = W > 700;
  const roomy = W > 1000 * k; // tablets get fewer sheep and trees
  const cx = W * (wide ? 0.6 : 0.63); // the mosque
  const ms = k * (wide ? 1 : 0.8);
  const gy = H * 0.755; // the ground it stands on
  const WALL = "#fdf3df";
  const SHADE = "#e6cfab";
  const DEEP = "#b98f6c";
  const TEAL = "#2c9a90";
  const GOLD = "#e7b040";
  const rect = (g, c, x, y, w, h) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  const finial = (g, x, y, s) => {
    rect(g, GOLD, x - 0.7 * s, y - 11 * s, 1.4 * s, 12 * s);
    disc(g, GOLD, x, y - 2.5 * s, 2 * s);
    disc(g, GOLD, x, y - 7 * s, 1.4 * s);
    g.beginPath();
    g.arc(x, y - 15 * s, 4 * s, 0.9 - Math.PI / 2, TAU - 0.9 - Math.PI / 2);
    g.arc(x, y - 16.8 * s, 3.1 * s, TAU - 0.75 - Math.PI / 2, 0.75 - Math.PI / 2, true);
    g.fill();
  };
  // A ribbed, glazed dome: lit on the left, shaded to the right.
  const tiled = (g, x, y, w) => {
    g.save();
    g.fillStyle = TEAL;
    dome(g, x, y, w, false);
    g.clip();
    const gr = g.createLinearGradient(x - w * 0.6, 0, x + w * 0.6, 0);
    gr.addColorStop(0, "rgba(190,242,225,.75)");
    gr.addColorStop(0.35, "rgba(90,200,185,.25)");
    gr.addColorStop(0.62, "rgba(12,84,92,.12)");
    gr.addColorStop(1, "rgba(10,62,76,.72)");
    g.fillStyle = gr;
    g.fillRect(x - w, y - w, w * 2, w);
    g.strokeStyle = "rgba(255,255,255,.24)";
    g.lineWidth = Math.max(0.7, w * 0.012);
    for (const u of [-0.78, -0.5, -0.24, 0, 0.24, 0.5, 0.78]) {
      g.beginPath();
      g.moveTo(x + u * w * 0.5, y);
      g.bezierCurveTo(x + u * w * 0.76, y - w * 0.42, x + u * w * 0.22, y - w * 0.6, x, y - w * 0.95);
      g.stroke();
    }
    g.restore();
    rect(g, GOLD, x - w * 0.5, y - w * 0.035, w, w * 0.045);
    finial(g, x, y - w * 0.92, w * 0.017 + 0.35 * ms);
  };
  const opening = (g, c, x, y, w, h) => {
    g.fillStyle = c;
    g.beginPath();
    arch(g, x, y, w, h);
    g.fill();
  };

  const mosqueAt = (g, x0, y0) => {
    const s = ms;
    const X = (a) => x0 + a * s;
    const Y = (b) => y0 - b * s;
    const box = (c, a, b, w, h) => rect(g, c, X(a), Y(b + h), w * s, h * s);
    const tower = (a, h, r) => {
      const level = (b0, b1, w0, w1) => {
        poly(g, WALL, [X(a - w0), Y(b0)], [X(a - w1), Y(b1)], [X(a + w1), Y(b1)], [X(a + w0), Y(b0)]);
        poly(g, SHADE, [X(a + w0 * 0.15), Y(b0)], [X(a + w1 * 0.15), Y(b1)], [X(a + w1), Y(b1)], [X(a + w0), Y(b0)]);
        poly(g, "#cfae86", [X(a + w0 * 0.68), Y(b0)], [X(a + w1 * 0.68), Y(b1)], [X(a + w1), Y(b1)], [X(a + w0), Y(b0)]);
      };
      const balcony = (b, w) => {
        poly(g, SHADE, [X(a - w), Y(b - 7)], [X(a - w * 1.75), Y(b)], [X(a + w * 1.75), Y(b)], [X(a + w), Y(b - 7)]);
        poly(g, DEEP, [X(a + w * 0.3), Y(b - 7)], [X(a + w * 0.5), Y(b)], [X(a + w * 1.75), Y(b)], [X(a + w), Y(b - 7)]);
        box(WALL, a - w * 1.85, b, w * 3.7, 2);
        for (let i = 0; i <= 6; i++) box(SHADE, a - w * 1.75 + (i * w * 3.5) / 6 - 0.4, b + 2, 0.9, 4);
        box(GOLD, a - w * 1.85, b + 5.6, w * 3.7, 1.2);
      };
      level(0, h * 0.5, r, r * 0.86);
      box(TEAL, a - r * 0.9, h * 0.42, r * 1.8, 3.4);
      for (let i = 0; i < 4; i++) opening(g, "#9c7659", X(a), Y(h * (0.08 + i * 0.09)), r * 0.42 * s, 6 * s);
      balcony(h * 0.5, r * 0.84);
      level(h * 0.5 + 7, h * 0.76, r * 0.72, r * 0.64);
      box(TEAL, a - r * 0.68, h * 0.7, r * 1.36, 2.6);
      balcony(h * 0.77, r * 0.62);
      level(h * 0.77 + 7, h * 0.9, r * 0.5, r * 0.48);
      opening(g, "#a77f5f", X(a), Y(h * 0.77 + 7), r * 0.44 * s, h * 0.085 * s);
      tiled(g, X(a), Y(h * 0.9), r * 1.3 * s);
    };
    const merlons = (a, b, w) => {
      for (let i = 0; i < w / 6; i++) poly(g, i % 2 ? "#f6e6c8" : WALL, [X(a + i * 6), Y(b)], [X(a + i * 6), Y(b + 3)], [X(a + i * 6 + 2.4), Y(b + 6)], [X(a + i * 6 + 4.8), Y(b + 3)], [X(a + i * 6 + 4.8), Y(b)]);
    };
    tower(-116, 150, 7.5);
    tower(116, 150, 7.5);
    // Domes over the prayer hall, behind the facade.
    [[-88, 40], [88, 40]].forEach(([a, w]) => {
      box(SHADE, a - w * 0.46, 46, w * 0.92, 11);
      box(DEEP, a + w * 0.2, 46, w * 0.26, 11);
      for (let i = -2; i < 3; i++) opening(g, "#8f6c58", X(a + i * 7), Y(47.5), 3.4 * s, 7.5 * s);
      tiled(g, X(a), Y(56.5), w * s);
    });
    box(SHADE, -40, 82, 80, 17);
    box(DEEP, 16, 82, 24, 17);
    for (let i = -4; i < 5; i++) opening(g, i % 2 ? "#ffd98e" : "#8f6c58", X(i * 8.2), Y(84), 4.4 * s, 12 * s);
    tiled(g, X(0), Y(98), 84 * s);
    [[-45, 20], [45, 20]].forEach(([a, w]) => {
      box(SHADE, a - w * 0.42, 82, w * 0.84, 5);
      tiled(g, X(a), Y(86.5), w * s);
    });
    // Arcades on both sides.
    [-1, 1].forEach((d) => {
      const a = d < 0 ? -158 : 54;
      box(WALL, a, 0, 104, 46);
      box(d < 0 ? "rgba(230,207,171,.35)" : "rgba(214,180,138,.5)", a, 0, 104, 46);
      box(TEAL, a, 38.5, 104, 3.4);
      for (let i = 0; i < 17; i++) poly(g, GOLD, [X(a + 3 + i * 6.1), Y(40.2)], [X(a + 4.4 + i * 6.1), Y(41.5)], [X(a + 5.8 + i * 6.1), Y(40.2)], [X(a + 4.4 + i * 6.1), Y(38.9)]);
      box("#fffaf0", a - 1.5, 44.5, 107, 2.4);
      merlons(a, 46.5, 104);
      for (let i = 0; i < 6; i++) {
        const q = a + 9.5 + i * 17;
        opening(g, "#fffaf0", X(q), Y(0), 14.6 * s, 35 * s);
        opening(g, "#a07a62", X(q), Y(0), 11.6 * s, 32 * s);
        opening(g, "#7b5c55", X(q + 1.3), Y(0), 8.6 * s, 27 * s);
        // A lamp hanging in each bay.
        rect(g, "#e9cfa0", X(q) - 0.4 * s, Y(30), 0.8 * s, 9 * s);
        disc(g, "#ffe49a", X(q), Y(19.5), 1.9 * s);
      }
    });
    // The great portal.
    box(WALL, -52, 0, 104, 78);
    box(SHADE, 30, 0, 22, 78);
    box("#fffaf0", -53.5, 76, 107, 3);
    merlons(-51, 78.5, 102);
    [[-41, 6], [-41, 40], [41, 6], [41, 40]].forEach(([a, b]) => {
      opening(g, a < 0 ? "#fffaf0" : "#f3e2c3", X(a), Y(b - 1), 14 * s, 31 * s);
      opening(g, a < 0 ? "#b58e6e" : "#9c7659", X(a), Y(b), 10.6 * s, 27 * s);
      opening(g, "#7b5c55", X(a + 1), Y(b), 7.6 * s, 22 * s);
    });
    box(TEAL, -31, 0, 62, 82);
    box("#1f7f7c", 25, 0, 6, 82);
    // Tilework: stars down the frame and across the top.
    const star = (a, b, r, c) => {
      const pts = Array.from({ length: 16 }, (_, i) => [X(a + Math.cos((i / 16) * TAU) * r * (i % 2 ? 0.6 : 1)), Y(b + Math.sin((i / 16) * TAU) * r * (i % 2 ? 0.6 : 1))]);
      poly(g, c, ...pts);
    };
    for (let i = 0; i < 9; i++) [-28, 28].forEach((a) => star(a, 5 + i * 8, 2.3, i % 2 ? "#bfeee2" : GOLD));
    for (let i = -3; i < 4; i++) star(i * 8, 77.5, 2.6, i % 2 ? GOLD : "#bfeee2");
    line(g, GOLD, 1 * s, [X(-24.5), Y(0)], [X(-24.5), Y(73)], [X(24.5), Y(73)], [X(24.5), Y(0)]);
    box("#fbeccd", -23.5, 0, 47, 72);
    opening(g, GOLD, X(0), Y(0), 43 * s, 70 * s);
    opening(g, "#c79d77", X(0), Y(0), 40 * s, 67 * s);
    // Honeycomb vaulting stepping down into the arch.
    g.save();
    g.beginPath();
    arch(g, X(0), Y(0), 40 * s, 67 * s);
    g.clip();
    for (let r = 0; r < 4; r++) for (let i = -5; i <= 5; i++) opening(g, ["#f3dcb4", "#e2c193", "#cfa77c", "#b98d69"][r], X(i * 7 + (r % 2 ? 3.5 : 0)), Y(36 + (3 - r) * 6.5), 7 * s, 11 * s);
    rect(g, "#a67e63", X(-22), Y(36), 44 * s, 40 * s);
    rect(g, "#8d6858", X(8), Y(36), 14 * s, 40 * s);
    g.restore();
    opening(g, GOLD, X(0), Y(0), 20 * s, 33 * s);
    const inside = g.createLinearGradient(0, Y(30), 0, Y(0));
    inside.addColorStop(0, "#ffe9ad");
    inside.addColorStop(1, "#f5b35e");
    opening(g, inside, X(0), Y(0), 17 * s, 30 * s);
    line(g, "rgba(140,80,50,.6)", 1 * s, [X(0), Y(0)], [X(0), Y(29)]);
    tower(-168, 176, 9);
    tower(168, 176, 9);
    // Steps.
    [[180, 0], [184, -3], [188, -6]].forEach(([a, b], i) => box(["#fffaf0", "#f1e0c2", "#dcc19a"][i], -a, b - 3, a * 2, 3.2));
  };

  /* Trees. */
  const cypress = (g, x, y, h) => {
    const w = h * 0.13;
    const side = (d, c) => {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x, y - h);
      g.bezierCurveTo(x + d * w * 0.5, y - h * 0.78, x + d * w * 1.25, y - h * 0.34, x + d * w * 0.55, y - h * 0.04);
      g.lineTo(x, y - h * 0.02);
      g.fill();
    };
    rect(g, "#6b4a3a", x - h * 0.014, y - h * 0.06, h * 0.028, h * 0.07);
    side(-1, "#5fae79");
    side(1, "#2f7f62");
    g.fillStyle = "#47976c";
    g.beginPath();
    g.moveTo(x, y - h);
    g.bezierCurveTo(x - w * 0.5, y - h * 0.6, x - w * 0.5, y - h * 0.3, x - w * 0.1, y - h * 0.03);
    g.bezierCurveTo(x + w * 0.5, y - h * 0.3, x + w * 0.3, y - h * 0.6, x, y - h);
    g.fill();
  };
  const palm = (g, x, y, h, lean, seed) => {
    const tx = x + lean * h;
    const ty = y - h;
    for (let i = 0; i < 14; i++) {
      const u = i / 14;
      const at = (v) => [x + (tx - x) * v * v, y - h * v];
      const [a, b] = at(u);
      const [c, d] = at(u + 1 / 14);
      const w = h * (0.042 - u * 0.016);
      poly(g, i % 2 ? "#8b6248" : "#a47753", [a - w, b], [c - w * 1.15, d], [c + w * 1.15, d], [a + w, b]);
    }
    const frond = (ang, len, c) => {
      const ex = tx + Math.cos(ang) * len;
      const ey = ty - Math.sin(ang) * len * 0.72 + len * 0.3;
      const mx = tx + Math.cos(ang) * len * 0.5;
      const my = ty - Math.sin(ang) * len * 0.72 - len * 0.16;
      const q = (t) => [(1 - t) ** 2 * tx + 2 * (1 - t) * t * mx + t * t * ex, (1 - t) ** 2 * ty + 2 * (1 - t) * t * my + t * t * ey];
      g.strokeStyle = c;
      g.lineCap = "round";
      g.lineWidth = Math.max(0.9, h * 0.011);
      g.beginPath();
      for (let i = 1; i < 15; i++) {
        const [px, py] = q(i / 15);
        const l = len * 0.27 * Math.sin((i / 15) * Math.PI * 0.86 + 0.3);
        const away = Math.cos(ang) >= 0 ? 1 : -1;
        g.moveTo(px, py);
        g.lineTo(px + away * l * 0.55, py + l);
        g.moveTo(px, py);
        g.lineTo(px + away * l * 0.85, py + l * 0.35);
      }
      g.stroke();
      g.lineWidth = Math.max(1, h * 0.014);
      g.beginPath();
      g.moveTo(tx, ty);
      g.quadraticCurveTo(mx, my, ex, ey);
      g.stroke();
    };
    const angs = [-0.35, 0.05, 0.45, 0.9, 1.35, 1.8, 2.25, 2.7, 3.1, 3.5];
    angs.forEach((a, i) => frond(a + (rnd(i, seed) - 0.5) * 0.2, h * (0.4 + rnd(i, seed + 1) * 0.1), i % 2 ? "#2f7f62" : "#3d9169"));
    angs.slice(1, -1).forEach((a, i) => frond(a + 0.2, h * 0.33, i % 2 ? "#66b47b" : "#4da171"));
    for (let i = 0; i < 9; i++) disc(g, i % 2 ? "#d98a3d" : "#b9652f", tx + (rnd(i, seed + 2) - 0.5) * h * 0.16, ty + h * (0.03 + rnd(i, seed + 3) * 0.07), h * 0.016);
  };

  const sunX = W * (wide ? 0.34 : 0.24);
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.2, "rgba(208,234,232,.8)"], [0.4, "#dff0e2"], [0.56, "#fdefc8"], [0.74, "#fdd79b"], [1, "#f9c988"]]);
    const r = 150 * k;
    const sy = H * 0.5;
    // Broad, soft rays from the rising sun.
    g.save();
    g.beginPath();
    g.rect(-PAD, 0, W + PAD * 2, sy + 30 * k);
    g.clip();
    const beams = g.createRadialGradient(sunX, sy, 20 * k, sunX, sy, 330 * k);
    beams.addColorStop(0, "rgba(255,250,222,.6)");
    beams.addColorStop(0.42, "rgba(255,250,222,.2)");
    beams.addColorStop(1, "rgba(255,250,222,0)");
    g.fillStyle = beams;
    for (let i = 0; i < 13; i++) {
      const a = Math.PI + (i / 12) * Math.PI;
      g.beginPath();
      g.moveTo(sunX, sy);
      g.lineTo(sunX + Math.cos(a - 0.05) * 340 * k, sy + Math.sin(a - 0.05) * 340 * k * 0.42);
      g.lineTo(sunX + Math.cos(a + 0.05) * 340 * k, sy + Math.sin(a + 0.05) * 340 * k * 0.42);
      g.fill();
    }
    g.restore();
    const halo = g.createRadialGradient(sunX, sy, 10 * k, sunX, sy, Math.min(r, sy));
    halo.addColorStop(0, "rgba(255,252,232,.95)");
    halo.addColorStop(1, "rgba(255,244,205,0)");
    g.fillStyle = halo;
    g.fillRect(-PAD, 0, W + PAD * 2, H);
    disc(g, "#fffdf0", sunX, sy, 30 * k);
    for (let i = 0; i < (wide ? 9 : 4); i++) {
      const x = rnd(i, 41) * W;
      const y = H * (0.16 + rnd(i, 42) * 0.2);
      const w = (44 + rnd(i, 43) * 70) * k;
      g.fillStyle = "rgba(255,255,255,.66)";
      g.beginPath();
      [[0, 0, 1, 3.4], [-0.3, -3, 0.45, 4.4], [0.25, -5, 0.4, 5.4]].forEach(([a, b, rx, ry]) => {
        g.moveTo(x + (a + rx) * w, y + b * k);
        g.ellipse(x + a * w, y + b * k, rx * w, ry * k, 0, 0, TAU);
      });
      g.fill();
    }
    // Hills: each catches the light along its crest.
    [[0.5, 30, 190, 1, "#a9d5c6", "#cfe9d4"], [0.585, 26, 240, 4, "#84c2a8", "#b4dcb6"], [0.655, 22, 200, 7.5, "#66b08e", "#98cf9c"]].forEach(([y, amp, len, seed, c, hi], j) => {
      const f = ridge(H * y, amp * k, len * k, seed);
      land(g, W, H, f, hi);
      land(g, W, H, (x) => f(x) + (3 + 2.4 * Math.sin(x / 70 + seed)) * k, c);
      // Groves and terraces.
      if (j) {
        g.strokeStyle = "rgba(235,250,215,.3)";
        g.lineWidth = 1.2 * k;
        for (let n = 1; n < 6; n++) {
          g.beginPath();
          for (let x = -PAD; x < W + PAD; x += 8) g.lineTo(x, f(x) + (n * 7 + Math.sin(x / 60 + n + seed) * 2) * k);
          g.stroke();
        }
      }
      for (let i = 0; i < W / (j ? 26 : 34); i++) {
        const x = -PAD + rnd(i, seed + 20) * (W + PAD * 2);
        if (rnd(Math.floor(x / (110 * k)), seed + 22) < 0.45) continue;
        const t = (4 + j * 1.6 + rnd(i, seed + 21) * 3) * k;
        const y0 = f(x) + (2 + rnd(i, seed + 23) * 15) * k;
        disc(g, ["#8dc4b2", "#5fa88b", "#468f72"][j], x, y0 - t * 0.7, t);
        disc(g, ["#b5dcc4", "#8cc99c", "#74b884"][j], x - t * 0.25, y0 - t * 0.95, t * 0.6);
      }
    });
    // A village on the slope.
    const vx = W * (wide ? 0.86 : 0.95);
    for (let i = 0; i < 15; i++) {
      const x = vx + (rnd(i, 51) - 0.5) * 250 * k;
      const w = (13 + rnd(i, 52) * 12) * k;
      const h = (9 + rnd(i, 53) * 11) * k;
      const y = H * 0.66 + (i * 1.7 - 6) * k;
      rect(g, "#fdf0d8", x, y - h, w, h);
      rect(g, "#e3c59c", x + w * 0.62, y - h, w * 0.38, h);
      rect(g, "#fffaf0", x - 0.6 * k, y - h - 1.4 * k, w + 1.2 * k, 1.8 * k);
      opening(g, "#a98268", x + w * 0.3, y - h * 0.3, 2.8 * k, 5 * k);
      if (i % 4 === 1) {
        g.fillStyle = "#58b3a6";
        dome(g, x + w * 0.32, y - h - 1 * k, w * 0.5, false);
      }
    }
  });

  const meadow = ridge(H * 0.765, 7 * k, 200 * k, 2.4);
  const level = (x) => {
    // Flat under the mosque, rolling either side.
    const u = clamp((Math.abs(x - cx) - 190 * ms) / (90 * k), 0, 1);
    return gy + (meadow(x) - gy) * u * u * (3 - 2 * u);
  };
  const poolTop = gy + 11 * ms;
  const poolW = (y) => (17 + ((y - poolTop) / (H - poolTop)) * 64) * ms;
  const lampsAt = [0.05, 0.3, 0.72].flatMap((u) => [-1, 1].map((d) => {
    const y = poolTop + u * (H - poolTop);
    return { x: cx + d * (poolW(y) + (11 + u * 17) * ms), y, s: (0.5 + u * 0.62) * ms };
  }));
  const treeX = W * (wide ? 0.13 : 0.1);
  const mid = layer(W, H, (g) => {
    land(g, W, H, level, "#a8d684");
    land(g, W, H, (x) => level(x) + 2.6 * k, "#6dbb78");
    land(g, W, H, (x) => level(x) + (21 + 4 * Math.sin(x / 110)) * k, "#55a86e");
    land(g, W, H, (x) => level(x) + (41 + 4 * Math.sin(x / 90 + 2)) * k, "#3f9263");
    (wide ? [[-262, 92], [-236, 112], [-212, 84], [212, 86], [238, 114], [264, 90]].filter(([a]) => roomy || Math.abs(a) < 240) : [[-196, 84], [196, 84]]).forEach(([a, h]) => cypress(g, cx + a * ms, level(cx + a * ms) + 4 * k, h * k));
    mosqueAt(g, cx, gy);
    // The garden: paved walk, pool, low hedges.
    const B = H + 4;
    const wB = poolW(B);
    poly(g, "#ecd9b4", [cx - 30 * ms, poolTop - 4 * ms], [cx + 30 * ms, poolTop - 4 * ms], [cx + wB + 34 * ms, B], [cx - wB - 34 * ms, B]);
    for (let i = 1; i < 7; i++) {
      const y = poolTop + (i / 7) ** 1.5 * (B - poolTop);
      const w = poolW(y);
      const o = (13 + ((y - poolTop) / (B - poolTop)) * 21) * ms;
      line(g, "rgba(170,130,90,.4)", 1, [cx - w - o, y], [cx - w, y]);
      line(g, "rgba(170,130,90,.4)", 1, [cx + w, y], [cx + w + o, y]);
    }
    poly(g, "#fffaf0", [cx - 19 * ms, poolTop - 1.5 * ms], [cx + 19 * ms, poolTop - 1.5 * ms], [cx + wB + 4 * ms, B], [cx - wB - 4 * ms, B]);
    g.save();
    g.beginPath();
    [[-17 * ms, poolTop], [17 * ms, poolTop], [wB, B], [-wB, B]].forEach(([a, y]) => g.lineTo(cx + a, y));
    g.clip();
    const water = g.createLinearGradient(0, poolTop, 0, B);
    water.addColorStop(0, "#cfeee2");
    water.addColorStop(0.5, "#7cc9c2");
    water.addColorStop(1, "#2f8f97");
    g.fillStyle = water;
    g.fillRect(cx - wB, poolTop, wB * 2, B - poolTop);
    g.globalAlpha = 0.5;
    g.translate(0, gy + poolTop - 2 * ms);
    g.scale(1, -1);
    g.translate(0, gy * 0.62 - 2 * ms);
    g.scale(1, 0.38);
    mosqueAt(g, cx, gy);
    g.restore();
    [-1, 1].forEach((d) => {
      for (let i = 0; i < 7; i++) {
        const u = (i + 0.4) / 7;
        const y = poolTop + u ** 1.4 * (B - poolTop) + 1 * ms;
        const r = (4 + u * 7.5) * ms;
        const x = cx + d * (poolW(y) + (22 + u * 30) * ms);
        disc(g, "#2c7a59", x, y - r * 0.7, r);
        disc(g, "#54a672", x - r * 0.22, y - r * 0.98, r * 0.72);
        [[-0.3, -1.3], [0.35, -1], [-0.1, -0.6], [-0.65, -0.8]].forEach(([a, b], n) => disc(g, (i + n) % 2 ? "#fff6e0" : "#ff9a8a", x + a * r, y + b * r, r * 0.13));
      }
    });
    // Lamps along the water.
    lampsAt.forEach(({ x, y, s }) => {
      rect(g, "#7a5a3c", x - 1 * s, y - 34 * s, 2 * s, 34 * s);
      rect(g, "#7a5a3c", x - 4 * s, y - 2 * s, 8 * s, 2.4 * s);
      poly(g, GOLD, [x - 6 * s, y - 50 * s], [x, y - 58 * s], [x + 6 * s, y - 50 * s]);
      poly(g, "#ffe9a8", [x - 5 * s, y - 50 * s], [x + 5 * s, y - 50 * s], [x + 6.4 * s, y - 42 * s], [x + 3 * s, y - 34 * s], [x - 3 * s, y - 34 * s], [x - 6.4 * s, y - 42 * s]);
      line(g, "#b57f2c", 0.9 * s, [x - 1.8 * s, y - 50 * s], [x - 2.3 * s, y - 42 * s], [x - 1 * s, y - 34 * s]);
      line(g, "#b57f2c", 0.9 * s, [x + 1.8 * s, y - 50 * s], [x + 2.3 * s, y - 42 * s], [x + 1 * s, y - 34 * s]);
      rect(g, GOLD, x - 4 * s, y - 35 * s, 8 * s, 2 * s);
    });
    // Date palms, and the olive tree the flock shelters under.
    (wide ? [[0.795, 128, 0.07, 3], [0.826, 96, -0.1, 7], [0.955, 142, -0.08, 11], [0.985, 104, 0.06, 15]] : [[0.965, 104, -0.1, 3]]).filter(([f]) => roomy || f > 0.94).forEach(([f, h, l, s]) => palm(g, W * f, level(W * f) + 5 * k, h * k, l, s));
    const ty = level(treeX) + 12 * k;
    g.fillStyle = "rgba(24,84,66,.3)";
    g.beginPath();
    g.ellipse(treeX + 16 * k, ty + 2 * k, 92 * k, 9 * k, 0, 0, TAU);
    g.fill();
    leafTree(g, treeX, ty, 176 * k, ["#4f8a62", "#79ad74", "#a9cd88"], "#7a5a48", 5);
    // A dry-stone wall running off to the left and right.
    const wall = (x0, x1) => {
      for (let r = 0; r < 3; r++)
        for (let x = x0 - (r % 2) * 7 * k, i = 0; x < x1; i++) {
          const w = (11 + rnd(i, r + 91) * 8) * k;
          g.fillStyle = pick(["#e0cba6", "#cfb58e", "#ecdbb9", "#c2a680"], i * 3 + r, 95);
          g.beginPath();
          g.roundRect(x, level(x) + (1 - r * 6.4) * k, w - 1.2 * k, 6 * k, 2 * k);
          g.fill();
          x += w;
        }
    };
    if (wide) {
      wall(-PAD, W * 0.07);
      wall(W * 0.872, W * 0.94);
    }
  });

  /* The flock. Bodies are drawn once; heads move. */
  const wool = (g, r) => {
    const puffs = (c, dx, dy, q) => {
      g.fillStyle = c;
      g.beginPath();
      for (let j = 0; j < 13; j++) {
        const a = (j / 13) * TAU;
        dot(g, dx + Math.cos(a) * 23 * q, dy + Math.sin(a) * 12.5 * q, (7.4 + rnd(j, r) * 2.4) * q);
      }
      g.ellipse(dx, dy, 25 * q, 15 * q, 0, 0, TAU);
      g.fill();
    };
    puffs("#cdbb9f", 1, 2, 1);
    puffs("#f3e8d3", -0.6, -1, 0.95);
    puffs("#fffcf3", -3, -4.4, 0.76);
    g.strokeStyle = "#e4d5ba";
    g.lineWidth = 1.5;
    g.lineCap = "round";
    for (let i = 0; i < 11; i++) {
      const x = -20 + rnd(i, r + 1) * 40;
      const y = -11 + rnd(i, r + 2) * 21;
      g.beginPath();
      g.arc(x, y, 3, rnd(i, r + 3) * 3, rnd(i, r + 3) * 3 + 2.9);
      g.stroke();
    }
  };
  const Q = k;
  const body = (lying, r) =>
    sprite(84 * Q, 66 * Q, (g) => {
      g.scale(Q, Q);
      g.translate(42, 62);
      g.fillStyle = "rgba(24,84,66,.3)";
      g.beginPath();
      g.ellipse(3, 0, 31, 4, 0, 0, TAU);
      g.fill();
      if (!lying) {
        [[-11, "#3d3539"], [19, "#3d3539"], [-18, "#5b4d4f"], [12, "#5b4d4f"]].forEach(([x, c]) => {
          poly(g, c, [x - 2.6, -19], [x + 2.6, -19], [x + 1.9, -1], [x - 1.9, -1]);
          rect(g, "#2a2428", x - 2.3, -3, 4.6, 3.4);
        });
      } else [-14, 8].forEach((x) => poly(g, "#5b4d4f", [x - 9, -4], [x + 6, -4], [x + 6, 0], [x - 9, 0]));
      g.translate(0, lying ? -17 : -32);
      // Tail.
      disc(g, "#f3e8d3", 29, 1, 5.5);
      wool(g, r);
    });
  const head = (ram) =>
    sprite(56 * Q, 56 * Q, (g) => {
      g.scale(Q, Q);
      g.translate(36, 24);
      disc(g, "#f3e8d3", -1, 1, 9.5);
      // Far ear, face, near ear.
      const ell = (c, x, y, a, b, rot) => {
        g.fillStyle = c;
        g.beginPath();
        g.ellipse(x, y, a, b, rot, 0, TAU);
        g.fill();
      };
      ell("#3d3539", -14, -2, 6, 2.6, 0.5);
      ell("#5b4d4f", -10, 7, 6.8, 11.5, 0.5);
      ell("#75646a", -12.5, 6, 3.6, 8.5, 0.5);
      ell("#8d7b7d", -14.4, 14.4, 4.2, 3.6, 0.5);
      disc(g, "#2a2428", -16.2, 14, 0.9);
      disc(g, "#fff", -9.6, 3.6, 2);
      disc(g, "#2a2428", -10.1, 3.8, 1.3);
      ell("#4b3f43", 1.5, 2.2, 7, 2.9, 0.35);
      disc(g, "#fffcf3", -5, -5, 6);
      disc(g, "#fffcf3", -10, -3.6, 4);
      disc(g, "#fffcf3", 0, -4.6, 4.6);
      if (!ram) return;
      // A curled horn.
      g.lineCap = "round";
      [["#a9855a", 5.4], ["#d8b683", 3.4]].forEach(([c, w]) => {
        g.strokeStyle = c;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(-5, -5);
        g.bezierCurveTo(4, -15, 15, -4, 9, 4);
        g.bezierCurveTo(5, 9, -1, 6, 1, 1.5);
        g.stroke();
      });
    });
  const bodies = [body(false, 11), body(false, 23), body(true, 37)];
  const heads = [head(false), head(true)];
  // [x, depth, size, facing, body, ram]
  const sheep = (wide
    ? [[0.045, 20, 0.94, -1, 1, 0], [0.108, 27, 1.1, 1, 2, 0], [0.175, 17, 0.9, 1, 0, 0], [0.232, 32, 1.22, 1, 0, 1], [0.282, 21, 0.62, -1, 1, 0], [0.318, 27, 1.05, -1, 1, 0], [0.392, 14, 0.8, 1, 0, 0], [0.842, 31, 1.15, -1, 0, 0], [0.905, 22, 0.98, 1, 2, 0], [0.945, 29, 0.64, 1, 1, 0]]
    : [[0.09, 22, 1, 1, 2, 0], [0.24, 30, 1.15, -1, 0, 1], [0.35, 24, 0.62, -1, 1, 0], [0.9, 27, 0.95, 1, 0, 0]]
  )
    .filter((_, i) => roomy || !wide || [1, 3, 4, 9].includes(i))
    .map(([f, d, s, dir, b, ram], i) => ({ x: W * f, y: level(W * f) + d * k, s, dir, b, ram, up: 0, i }))
    .sort((a, b) => a.y - b.y);

  const fy = ridge(H * 0.975, 5 * k, 150, 7);
  const front = strip(W, H, H - 62 * k, (g) => {
    // Kept clear of the pool.
    g.save();
    g.beginPath();
    g.rect(-PAD, 0, cx - 116 * ms + PAD, H);
    g.rect(cx + 116 * ms, 0, W, H);
    g.clip();
    tufts(g, W, fy, W / 3, 8 * k, 26 * k, "#2f7f5c", 12);
    tufts(g, W, fy, W / 4, 7 * k, 21 * k, "#225f4b", 15);
    for (let i = 0; i < W / 17; i++) {
      const x = -PAD + rnd(i, 101) * (W + PAD * 2);
      if (Math.abs(x - cx) < 126 * ms) continue;
      const h = (12 + rnd(i, 102) * 24) * k;
      const y = fy(x) - h;
      line(g, "#2f7f5c", 1.2 * k, [x, fy(x) + 2], [x + 2 * k, y]);
      const c = pick(["#fff6e0", "#ffd25e", "#ff8f78", "#f7b7d0"], i, 103);
      for (let p = 0; p < 5; p++) disc(g, c, x + 2 * k + Math.cos((p / 5) * TAU) * 2.4 * k, y + Math.sin((p / 5) * TAU) * 2.4 * k, 1.8 * k);
      disc(g, c === "#ffd25e" ? "#e0822c" : "#f2b632", x + 2 * k, y, 1.5 * k);
    }
    g.restore();
    poly(g, INK, [-PAD, H - 2.5 * k], [W + PAD, H - 2.5 * k], [W + PAD, H + 2], [-PAD, H + 2]);
  });
  const glow = glowSprite(40, "255,222,140", 0.7);
  return (ctx, t, dt, m) => {
    back(ctx, -m.p * 5);
    birds(ctx, W, t + 30, H * 0.25, 7, "#ffffff");
    const dx = -m.p * 12;
    mid(ctx, dx);
    put(ctx, glow, cx + dx, gy - 13 * ms, 1.1 * ms);
    lampsAt.forEach(({ x, y, s }, i) => {
      ctx.globalAlpha = 0.72 + 0.14 * Math.sin(t * 2 + i * 1.9);
      put(ctx, glow, x + dx, y - 42 * s, 0.85 * s);
    });
    ctx.globalAlpha = 1;
    // Light moving on the pool.
    ctx.fillStyle = "rgba(255,255,255,.5)";
    ctx.beginPath();
    for (let i = 0; i < 17; i++) {
      const u = (i + 0.5) / 17;
      const y = poolTop + u ** 1.3 * (H - poolTop);
      const w = poolW(y);
      const rx = w * (0.14 + 0.16 * rnd(i, 111)) * (0.55 + 0.45 * Math.sin(t * 1.4 + i * 2.2));
      const x = cx + dx + Math.sin(i * 2.7 + t * 0.35) * (w - rx - 2) * 0.86;
      ctx.moveTo(x + rx, y);
      ctx.ellipse(x, y, rx, (0.5 + u * 0.8) * ms, 0, 0, TAU);
    }
    ctx.fill();
    for (const a of sheep) {
      // They look up when you come close, and go back to grazing when you leave.
      const near = m.in && Math.hypot(a.x + dx - m.x, a.y - 30 * k - m.y) < 95 * k;
      const idle = a.b === 2 || Math.sin(t * 0.32 + a.i * 2.3) > 0.25;
      a.up += ((near || idle ? 1 : 0) - a.up) * Math.min(1, dt * (near ? 7 : 2.2));
      const chew = Math.sin(t * 7 + a.i) * 0.03 * (1 - a.up);
      ctx.save();
      ctx.translate(a.x + dx, a.y);
      ctx.scale(-a.dir * a.s, a.s);
      const breath = 1 + Math.sin(t * 1.7 + a.i) * 0.009;
      const b = bodies[a.b];
      ctx.drawImage(b.cv, -42 * Q, -62 * Q * breath, b.w, b.h * breath);
      const lie = a.b === 2 ? 15 : 0;
      ctx.translate((-25 - (1 - a.up) * 4) * Q, (-41 + lie + (1 - a.up) * 21) * Q);
      ctx.rotate((1 - a.up) * -0.35 + chew + Math.sin(t * 0.8 + a.i * 1.3) * 0.05 * a.up);
      const h = heads[a.ram];
      ctx.drawImage(h.cv, -36 * Q, -24 * Q, h.w, h.h);
      ctx.restore();
    }
    front(ctx, -m.p * 22);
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

// Jamhuri Day: Nairobi at nightfall across the lake in Uhuru Park, with a drone
// show over the city.
function nairobi(W, H, k) {
  const wide = W > 700;
  const roomy = W > 1000 * k;
  const wl = H * 0.845; // the water's edge
  const LIT = "#ffdc8c";
  const rect = (g, c, x, y, w, h) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  const across = (g, x0, x1, ...stops) => {
    const gr = g.createLinearGradient(x0, 0, x1, 0);
    stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
    return gr;
  };
  // Windows on a grid, some of them lit.
  const panes = (g, x, y, w, h, cw, ch, seed, p, lit = LIT, dark = "rgba(255,255,255,.09)") => {
    const nx = Math.max(1, Math.floor(w / (cw * k)));
    const gap = (w - nx * cw * k) / 2;
    for (let r = 0; r < Math.floor(h / (ch * k)); r++)
      for (let q = 0; q < nx; q++) rect(g, rnd(r * 31 + q * 7, seed) < p ? lit : dark, x + gap + (q + 0.18) * cw * k, y + (r + 0.2) * ch * k, cw * 0.64 * k, ch * 0.56 * k);
  };
  // Ordinary blocks; the sunset catches their right-hand sides.
  const row = (g, { lo, hi, step, seed, front, side, p, skip }) => {
    for (let x = -PAD, i = 0; x < W + PAD; i++) {
      const w = step * (0.65 + rnd(i, seed) * 0.8) * k;
      let h = (lo + rnd(i, seed + 1) ** 1.5 * (hi - lo)) * k;
      if (skip) h = Math.min(h, skip(x + w / 2));
      const top = wl - h;
      const s = w * 0.2;
      rect(g, front, x, top, w, h);
      rect(g, side, x + w - s, top, s, h);
      const q = rnd(i, seed + 2);
      if (q < 0.22) rect(g, front, x + w * 0.45, top - 20 * k, 1.8 * k, 21 * k);
      else if (q < 0.45) rect(g, front, x + w * 0.2, top - 7 * k, w * 0.5, 8 * k);
      else if (q < 0.6) {
        rect(g, front, x + w * 0.12, top - 5 * k, w * 0.7, 6 * k);
        rect(g, front, x + w * 0.26, top - 11 * k, w * 0.4, 7 * k);
      }
      if (p) panes(g, x + 2 * k, top + 5 * k, w - s - 3 * k, h - 8 * k, 6.4, 8, seed + i, p);
      x += w + (rnd(i, seed + 3) < 0.25 ? 6 * k : 0);
    }
  };

  /* Landmarks, each standing at x on the water's edge. */
  const kicc = (g, x, s) => {
    const X = (a) => x + a * s;
    const Y = (b) => wl - b * s;
    // The hall with its folded, lotus-like cone.
    g.fillStyle = across(g, X(38), X(112), "#5b4470", "#8a5b78", "#d98c78");
    g.beginPath();
    g.moveTo(X(34), Y(30));
    g.quadraticCurveTo(X(66), Y(46), X(74), Y(94));
    g.quadraticCurveTo(X(82), Y(46), X(114), Y(30));
    g.lineTo(X(106), Y(0));
    g.lineTo(X(42), Y(0));
    g.fill();
    [48, 58, 67, 81, 90, 100].forEach((a) => {
      g.strokeStyle = "rgba(40,28,70,.45)";
      g.lineWidth = 1.2 * s;
      g.beginPath();
      g.moveTo(X(74), Y(92));
      g.quadraticCurveTo(X(74 + (a - 74) * 0.3), Y(46), X(a), Y(a < 60 || a > 88 ? 34 : 40));
      g.lineTo(X(a), Y(0));
      g.stroke();
    });
    for (let i = 0; i < 9; i++) rect(g, LIT, X(45 + i * 6.6), Y(12), 3.4 * s, 9 * s);
    // The ribbed tower.
    g.fillStyle = across(g, X(-25), X(25), "#4a3766", "#8c5870", "#c97b6c", "#f0a983");
    g.fillRect(X(-25), Y(178), 50 * s, 178 * s);
    for (let f = 0; f < 23; f++) {
      rect(g, "rgba(45,30,72,.4)", X(-25), Y(172 - f * 7.4), 50 * s, 2.6 * s);
      for (let q = 0; q < 8; q++) if (rnd(f * 9 + q, 77) < 0.42) rect(g, LIT, X(-22.6 + q * 6), Y(172 - f * 7.4), 3.4 * s, 2.6 * s);
    }
    for (let q = 0; q <= 8; q++) {
      rect(g, "rgba(45,30,72,.5)", X(-25 + q * 6.1), Y(178), 1 * s, 178 * s);
      rect(g, "rgba(255,220,190,.34)", X(-24 + q * 6.1), Y(178), 0.9 * s, 178 * s);
    }
    // Its flared crown.
    g.fillStyle = across(g, X(-37), X(37), "#3f3060", "#8c5870", "#e39a7d");
    g.beginPath();
    [[-25, 176], [-37, 188], [-37, 201], [37, 201], [37, 188], [25, 176]].forEach(([a, b]) => g.lineTo(X(a), Y(b)));
    g.fill();
    for (let i = 0; i < 12; i++) rect(g, "#fff0bd", X(-34.4 + i * 5.9), Y(197.5), 4 * s, 5.4 * s);
    rect(g, "#ffd0a8", X(-38), Y(203), 76 * s, 2.4 * s);
    rect(g, "#4a3766", X(-18), Y(211), 36 * s, 8.4 * s);
    rect(g, "#c97b6c", X(4), Y(211), 14 * s, 8.4 * s);
    rect(g, "#4a3766", X(-1), Y(236), 2 * s, 26 * s);
  };
  const nation = (g, x, s) => {
    // Twin drums in bands of red and white.
    [0, 31].forEach((a, i) => {
      const h = 128 - i * 7;
      rect(g, across(g, x + a * s, x + (a + 27) * s, "#7c6a94", "#f4e3dd", "#fff3e4"), x + a * s, wl - h * s, 27 * s, h * s);
      for (let f = 0; f < 14; f++) {
        rect(g, across(g, x + a * s, x + (a + 27) * s, "#5a2b52", "#c5414c", "#e8735f"), x + a * s, wl - (h - 7 - f * 8.6) * s, 27 * s, 4.4 * s);
        for (let q = 0; q < 5; q++) if (rnd(f * 5 + q + i * 40, 83) < 0.35) rect(g, LIT, x + (a + 2 + q * 5) * s, wl - (h - 7.6 - f * 8.6) * s, 3 * s, 3 * s);
      }
      g.fillStyle = "#5a4a7c";
      g.beginPath();
      g.ellipse(x + (a + 13.5) * s, wl - h * s, 13.5 * s, 4 * s, 0, Math.PI, TAU);
      g.fill();
      rect(g, "#5a4a7c", x + (a + 12.6) * s, wl - (h + 24) * s, 1.8 * s, 24 * s);
      rect(g, "#c5414c", x + (a + 12.6) * s, wl - (h + 16) * s, 1.8 * s, 5 * s);
    });
    rect(g, "#5a4a7c", x + 26 * s, wl - 112 * s, 6 * s, 112 * s);
  };
  const times = (g, x, s) => {
    const body = new Path2D();
    [[0, 0], [0, 196]].forEach(([a, b]) => body.lineTo(x + a * s, wl - b * s));
    body.quadraticCurveTo(x + 6 * s, wl - 219 * s, x + 42 * s, wl - 224 * s);
    body.lineTo(x + 42 * s, wl);
    g.fillStyle = across(g, x, x + 42 * s, "#3f4a86", "#5f74ad", "#a3a5cb");
    g.fill(body);
    g.save();
    g.clip(body);
    panes(g, x + 2 * s, wl - 212 * s, 29 * s, 208 * s, 5.6, 7.4, 41, 0.34);
    rect(g, "#e9b6a4", x + 33 * s, wl - 230 * s, 9 * s, 230 * s);
    for (let f = 0; f < 30; f++) rect(g, "rgba(70,60,110,.4)", x + 33 * s, wl - (218 - f * 7.4) * s, 9 * s, 1.4 * s);
    g.restore();
    rect(g, across(g, x - 20 * s, x, "#383d76", "#4d5a97"), x - 20 * s, wl - 142 * s, 20 * s, 142 * s);
    panes(g, x - 19 * s, wl - 138 * s, 18 * s, 134 * s, 5.6, 7.4, 43, 0.34);
  };
  const britam = (g, x, s) => {
    const P = (a, b) => [x + a * s, wl - b * s];
    poly(g, across(g, x, x + 34 * s, "#2f3f7c", "#5577b2"), P(0, 0), P(7, 184), P(34, 214), P(34, 0));
    poly(g, across(g, x + 34 * s, x + 54 * s, "#c98d99", "#ffc9a3"), P(34, 0), P(34, 214), P(44, 229), P(54, 0));
    g.save();
    g.beginPath();
    [P(0, 0), P(7, 184), P(34, 214), P(34, 0)].forEach(([a, b]) => g.lineTo(a, b));
    g.clip();
    panes(g, x + 3 * s, wl - 206 * s, 30 * s, 202 * s, 5, 7, 91, 0.4, "#ffe7ab");
    g.restore();
    for (let f = 1; f < 30; f++) line(g, "rgba(110,60,100,.35)", 0.9 * s, P(34, f * 7), P(54 - f * 0.31, f * 7));
    [33, 38, 43].forEach((a, i) => {
      line(g, "#d9dcf2", 1.5 * s, P(a, 206 + i * 6), P(a + 0.6, 250 + i * 4));
    });
    line(g, "#fff0d2", 1.2 * s, P(34, 0), P(34, 214));
  };
  const uap = (g, x, s) => {
    const P = (a, b) => [x + a * s, wl - b * s];
    poly(g, across(g, x, x + 33 * s, "#2b4a86", "#4f8fc0"), P(0, 0), P(0, 168), P(33, 207), P(33, 0));
    poly(g, across(g, x + 33 * s, x + 47 * s, "#b98aa3", "#ffbf9c"), P(33, 0), P(33, 207), P(47, 166), P(47, 0));
    panes(g, x + 1 * s, wl - 164 * s, 31 * s, 160 * s, 5.2, 7.2, 47, 0.36);
    for (let f = 1; f < 23; f++) line(g, "rgba(100,60,100,.35)", 0.9 * s, P(33, f * 7.3), P(47, f * 7.1));
    line(g, "#bfe8ff", 1.6 * s, P(0, 168), P(33, 207), P(47, 166));
    line(g, "#d9dcf2", 1.6 * s, P(32, 205), P(32, 234));
  };
  const gtc = (g, x, s) => {
    const P = (a, b) => [x + a * s, wl - b * s];
    [[-34, 104], [40, 88]].forEach(([a, h], i) => {
      poly(g, "#3c4583", P(a, 0), P(a, h), P(a + 27, h + 8), P(a + 27, 0));
      poly(g, "#b0839d", P(a + 20, 0), P(a + 20, h + 6), P(a + 27, h + 8), P(a + 27, 0));
      panes(g, x + (a + 1) * s, wl - (h - 3) * s, 18 * s, (h - 6) * s, 5.6, 7.4, 53 + i, 0.4);
    });
    poly(g, across(g, x, x + 24 * s, "#34407e", "#6382ba"), P(0, 0), P(0, 172), P(12, 196), P(24, 184), P(24, 0));
    poly(g, across(g, x + 24 * s, x + 36 * s, "#c08ba0", "#ffc3a0"), P(24, 0), P(24, 184), P(36, 164), P(36, 0));
    panes(g, x + 1 * s, wl - 170 * s, 22 * s, 166 * s, 5.2, 7.2, 59, 0.42);
    for (let f = 1; f < 22; f++) line(g, "rgba(100,60,100,.35)", 0.9 * s, P(24, f * 7.3), P(36, f * 7.2));
  };

  // Where the drones perform: keep the roofs low there.
  const showX = W * (wide ? 0.215 : 0.27);
  const showY = H * 0.35;
  const showR = (wide ? 62 : 54) * k;
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.13, "rgba(184,186,222,.62)"], [0.22, "#a9a8d4"], [0.34, "#7674b4"], [0.5, "#5d579c"], [0.66, "#8a5b9c"], [0.78, "#dd7f8b"], [0.845, "#ffb07f"], [1, "#ffb07f"]]);
    for (let i = 0; i < W / 22; i++) {
      const y = (0.14 + rnd(i, 32) * 0.4) * H;
      disc(g, `rgba(255,255,255,${0.35 + rnd(i, 33) * 0.5})`, rnd(i, 31) * W, y, (0.6 + rnd(i, 34) * 0.8) * k);
    }
    // Strips of cloud, glowing underneath.
    for (let i = 0; i < (wide ? 11 : 5); i++) {
      const x = rnd(i, 35) * W;
      const y = H * (0.46 + rnd(i, 36) * 0.2);
      const w = (70 + rnd(i, 37) * 120) * k;
      [["rgba(255,160,140,.5)", 1.6, 1], ["rgba(96,74,150,.75)", -0.8, 0.94]].forEach(([c, dy, f]) => {
        g.fillStyle = c;
        g.beginPath();
        g.ellipse(x, y + dy * k, w * f, 4.4 * k, 0, 0, TAU);
        g.ellipse(x - w * 0.3, y + (dy - 3.6) * k, w * 0.5 * f, 3.8 * k, 0, 0, TAU);
        g.fill();
      });
    }
  });
  const city = (g) => {
    const low = (x) => (Math.abs(x - showX) < showR * 1.5 ? 76 * k : 1e4);
    // The Ngong Hills: four knuckles on the horizon.
    land(g, W, wl, (x) => wl - (30 + 17 * Math.abs(Math.sin(x / (96 * k))) + 11 * Math.sin(x / (330 * k))) * k, "#a3689d");
    row(g, { lo: 34, hi: 112, step: 38, seed: 2, front: "#77619f", side: "#b5799e", p: 0.12, skip: low });
    row(g, { lo: 26, hi: 104, step: 42, seed: 8, front: "#564d8a", side: "#a06b95", p: 0.34, skip: low });
    if (wide) {
      times(g, W * 0.375, 0.9 * k);
      nation(g, W * (roomy ? 0.428 : 0.47), 0.9 * k);
      britam(g, W * 0.655, 0.9 * k);
      uap(g, W * (roomy ? 0.765 : 0.8), 0.9 * k);
      if (roomy) gtc(g, W * 0.865, 0.9 * k);
      kicc(g, W * (roomy ? 0.545 : 0.57), 0.9 * k);
    } else {
      times(g, W * 0.48, 0.86 * k);
      britam(g, W * 0.86, 0.86 * k);
      kicc(g, W * 0.68, 0.86 * k);
    }
    row(g, { lo: 10, hi: 44, step: 46, seed: 60, front: "#322f5f", side: "#7d5580", p: 0.44 });
    // The expressway, on its piers.
    for (let x = -PAD; x < W + PAD; x += 46 * k) poly(g, "#4c4677", [x, wl], [x, wl - 12 * k], [x - 5 * k, wl - 18 * k], [x + 11 * k, wl - 18 * k], [x + 6 * k, wl - 12 * k], [x + 6 * k, wl]);
    rect(g, "#6d6395", -PAD, wl - 22 * k, W + PAD * 2, 5.4 * k);
    rect(g, "#c98fa4", -PAD, wl - 22 * k, W + PAD * 2, 1.3 * k);
    // Trees along the park.
    for (let i = 0; i < W / (15 * k); i++) {
      const x = -PAD + (i * 16 + rnd(i, 71) * 12) * k;
      const r = (5 + rnd(i, 72) * 6) * k;
      const c = pick([["#2c3a5e", "#3f5573"], ["#2a4358", "#3d6470"], ["#6a4b9a", "#9a73c4"]], i, 73);
      disc(g, c[0], x, wl - r * 0.75, r);
      disc(g, c[1], x + r * 0.24, wl - r * 1.05, r * 0.6);
    }
    rect(g, "#2a2850", -PAD, wl - 2.4 * k, W + PAD * 2, 3 * k);
  };
  const skyline = layer(W, H, (g) => {
    city(g);
    // The same lights, upside down in the lake.
    g.save();
    g.beginPath();
    g.rect(-PAD, wl, W + PAD * 2, H);
    g.clip();
    const water = g.createLinearGradient(0, wl, 0, H);
    water.addColorStop(0, "#e58a86");
    water.addColorStop(0.45, "#8a5b9c");
    water.addColorStop(1, "#3d3a72");
    g.fillStyle = water;
    g.fillRect(-PAD, wl, W + PAD * 2, H);
    g.globalAlpha = 0.62;
    g.translate(0, wl * 1.3);
    g.scale(1, -0.3);
    city(g);
    g.restore();
    rect(g, "rgba(255,220,190,.6)", -PAD, wl, W + PAD * 2, 1 * k);
  });

  /* The near bank: jacarandas, lamps and flags. */
  const poles = (wide ? [0.085, 0.305, 0.335, 0.72, 0.94] : [0.46, 0.94]).filter((f) => roomy || !wide || f !== 0.335);
  const bank = ridge(H * 0.978, 3 * k, 140, 3);
  const near = layer(W, H, (g) => {
    const tree = (x, h, seed) => leafTree(g, x, H + 2 * k, h * k, ["#5d3f93", "#8a62c4", "#bd97e6"], "#2b2440", seed);
    (wide ? [[0.022, 138, 3], [0.137, 84, 9], [0.872, 78, 14], [0.985, 146, 21]] : [[0.02, 104, 3], [0.995, 88, 21]]).forEach(([f, h, s]) => tree(W * f, h, s));
    land(g, W, H, bank, "#2b3350");
    land(g, W, H, (x) => bank(x) + 2.4 * k, INK);
    tufts(g, W, bank, W / 6, 2 * k, 7 * k, "#2b3350", 6);
    // Fallen blossom.
    for (let i = 0; i < W / 9; i++) {
      const x = rnd(i, 81) * W;
      const u = x / W;
      if (u > 0.24 && u < 0.78) continue;
      disc(g, i % 2 ? "#a67bd8" : "#cfb0f0", x, bank(x) + (0.5 + rnd(i, 82) * 3) * k, (0.8 + rnd(i, 83) * 0.7) * k);
    }
    poles.forEach((f) => {
      const x = W * f;
      rect(g, "#d9dcf2", x - 1 * k, H - 88 * k, 2 * k, 88 * k);
      rect(g, "#8f8bb8", x + 0.2 * k, H - 88 * k, 0.9 * k, 88 * k);
      disc(g, "#ffd877", x, H - 89.5 * k, 2.4 * k);
    });
  });

  /* The drone show: one swarm, three pictures. */
  const N = 78;
  const WHITE = 0;
  const RED = 1;
  const GREEN = 2;
  const AMBER = 3;
  const along = (pts, n) => {
    // n points spaced evenly along a path.
    const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
    const total = seg.reduce((a, b) => a + b, 0);
    return Array.from({ length: n }, (_, i) => {
      let d = (i / n) * total;
      let j = 0;
      while (j < seg.length - 1 && d > seg[j]) d -= seg[j++];
      const u = d / seg[j];
      return [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * u, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * u];
    });
  };
  const lens = (w, h, n) => Array.from({ length: n + 1 }, (_, i) => [Math.sin((i / n) * TAU) * w * Math.abs(Math.sin((i / n) * TAU)) ** 0.15, -Math.cos((i / n) * TAU) * h]);
  const shield = [
    ...along(lens(0.42, 0.98, 40), 34).map((p) => [...p, WHITE]),
    ...along(lens(0.2, 0.62, 40), 22).map((p) => [...p, RED]),
    ...[-1, 1].flatMap((d) => [[-0.92, -0.86], [-0.84, -0.94], [-0.98, -0.98], [-0.78, -0.72], [-0.64, -0.58], [-0.5, -0.44], [0.5, 0.46], [0.62, 0.6], [0.74, 0.74], [0.86, 0.88], [0.97, 0.99]].map(([x, y]) => [x * d * 0.86, y * 0.98, AMBER])),
  ];
  const GLYPH = { 1: ["010", "110", "010", "010", "111"], 2: ["111", "001", "111", "100", "111"] };
  const date = [];
  [["1", -1.36], ["2", -0.72], ["1", 0.32], ["2", 0.96]].forEach(([d, x]) => GLYPH[d].forEach((r, y) => [...r].forEach((on, q) => on === "1" && date.push([x + q * 0.2, -0.6 + y * 0.22, WHITE]))));
  date.push([0, -0.16, WHITE]);
  // Whatever drones are left draw a red line and a green one underneath.
  const underline = (pts, half) => {
    const rest = N - pts.length;
    const top = Math.ceil(rest / 2);
    for (let i = 0; i < rest; i++) {
      const second = i >= top;
      const u = second ? (i - top) / (rest - top - 1) : i / (top - 1);
      pts.push([(u * 2 - 1) * half, (second ? 0.78 : 0.56) + Math.sin(u * 7) * 0.05, second ? GREEN : RED]);
    }
  };
  underline(date, 1.36);
  // The name, over two waving lines.
  const word = [];
  const LETTERS = [["101", "101", "110", "101", "101"], ["111", "100", "110", "100", "111"], ["1001", "1101", "1011", "1001", "1001"], ["101", "101", "010", "010", "010"], ["010", "101", "111", "101", "101"]];
  let at = -1.72;
  for (const rows of LETTERS) {
    rows.forEach((r, y) => [...r].forEach((on, q) => on === "1" && word.push([at + q * 0.19, -0.6 + y * 0.22, WHITE])));
    at += (rows[0].length - 1) * 0.19 + 0.34;
  }
  underline(word, 1.72);
  const shows = [shield, date, word].map((s) => Array.from({ length: N }, (_, i) => s[i % s.length]));
  const light = ["255,255,255", "255,74,84", "70,232,140", "255,206,96"].map((rgb) =>
    sprite(16 * k, 16 * k, (g) => {
      const r = 8 * k;
      const gr = g.createRadialGradient(r, r, 0, r, r, r);
      gr.addColorStop(0, "#fff");
      gr.addColorStop(0.17, `rgba(${rgb},1)`);
      gr.addColorStop(0.27, `rgba(${rgb},.3)`);
      gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr;
      g.fillRect(0, 0, r * 2, r * 2);
    })
  );
  const drones = Array.from({ length: N }, () => ({ px: 0, py: 0 }));

  const beams = (wide ? [[0.36, "255,120,128"], [0.52, "255,255,255"], [0.7, "120,240,170"], [0.9, "255,120,128"]] : [[0.5, "255,120,128"], [0.85, "120,240,170"]]).map(([f, rgb]) => ({
    f,
    s: sprite(70 * k, H * 0.95, (g) => {
      const L = H * 0.95;
      const gr = g.createLinearGradient(0, L, 0, 0);
      gr.addColorStop(0, `rgba(${rgb},.5)`);
      gr.addColorStop(0.62, `rgba(${rgb},.16)`);
      gr.addColorStop(0.9, `rgba(${rgb},0)`);
      poly(g, gr, [31 * k, L], [5 * k, 0], [65 * k, 0], [39 * k, L]);
    }),
  }));
  const red = glowSprite(9, "255,70,60", 1);
  const masts = (wide ? [[W * (roomy ? 0.545 : 0.57), wl - 213 * k], [W * 0.655 + 39.5 * k, wl - 232 * k], [W * (roomy ? 0.765 : 0.8) + 29 * k, wl - 211 * k]] : [[W * 0.68, wl - 203 * k], [W * 0.86 + 37 * k, wl - 222 * k]]);
  const HOLD = 9;
  return (ctx, t, dt, m) => {
    back(ctx, -m.p * 5);
    const dx = -m.p * 12;
    beams.forEach(({ f, s }, i) => {
      ctx.save();
      ctx.translate(W * f + dx, wl);
      ctx.rotate(Math.sin(t * 0.3 + i * 1.8) * 0.36 + m.p * 0.16);
      ctx.drawImage(s.cv, -s.w / 2, -s.h, s.w, s.h);
      ctx.restore();
    });
    skyline(ctx, dx);
    masts.forEach(([x, y], i) => {
      ctx.globalAlpha = Math.max(0, Math.sin(t * 2.4 + i));
      put(ctx, red, x + dx, y, k);
    });
    ctx.globalAlpha = 1;
    // Traffic on the expressway: white coming, red going.
    for (let i = 0; i < W / 42; i++) {
      const way = i % 2 ? 1 : -1;
      const span = W + 60;
      const x = ((((rnd(i, 91) * span + way * t * (24 + rnd(i, 92) * 14) * k) % span) + span) % span) - 30 + dx;
      ctx.fillStyle = way > 0 ? "#ff6a62" : "#fff3cf";
      ctx.fillRect(x, wl - (way > 0 ? 24.4 : 25.8) * k, 4.5 * k, 1.5 * k);
    }
    // Lights breaking up on the water.
    ctx.fillStyle = "rgba(255,226,170,.55)";
    ctx.beginPath();
    for (let i = 0; i < W / 17; i++) {
      const u = rnd(i, 95);
      const y = wl + (2 + u * 32) * k;
      const rx = (3 + u * 13) * k * (0.45 + 0.55 * Math.sin(t * 1.5 + i * 2.3));
      const x = rnd(i, 96) * W + Math.sin(t * 0.5 + i) * 5 * k + dx;
      ctx.moveTo(x + Math.abs(rx), y);
      ctx.ellipse(x, y, Math.abs(rx), (0.5 + u * 0.5) * k, 0, 0, TAU);
    }
    ctx.fill();

    // Drones hold a picture, then fly to their places in the next one.
    const n = Math.floor(t / HOLD);
    const a = shows[n % 3];
    const b = shows[(n + 1) % 3];
    const u = (t % HOLD) - (HOLD - 2.6);
    for (let i = 0; i < N; i++) {
      const v = clamp((u - rnd(i, 99) * 0.7) / 1.8, 0, 1);
      const e = v * v * (3 - 2 * v);
      const arc = Math.sin(v * Math.PI) * 0.22 * (i % 2 ? 1 : -1);
      const x = showX + dx * 0.6 + (a[i][0] + (b[i][0] - a[i][0]) * e + arc) * showR + Math.sin(t * 1.3 + i * 1.7) * 0.8 * k;
      const y = showY + (a[i][1] + (b[i][1] - a[i][1]) * e - Math.abs(arc) * 0.6) * showR + Math.cos(t * 1.1 + i * 2.1) * 0.8 * k;
      const d = drones[i];
      const q = m.in ? Math.hypot(x - m.x, y - m.y) : 999;
      const push = q < 46 * k ? (1 - q / (46 * k)) * 24 * k : 0;
      d.px += (((x - m.x) / (q || 1)) * push - d.px) * Math.min(1, dt * 6);
      d.py += (((y - m.y) / (q || 1)) * push - d.py) * Math.min(1, dt * 6);
      put(ctx, light[(e < 0.5 ? a : b)[i][2]], x + d.px, y + d.py);
    }

    const nx = -m.p * 24;
    near(ctx, nx);
    poles.forEach((f, i) => kenyaFlag(ctx, W * f + nx + 1 * k, H - 86 * k, 40 * k, t + i * 0.8));
  };
}

// Mashujaa Day: a crowd with flags against the sunrise. People are drawn from
// the chest up around the base of the neck (0, 0), in units of about a 24th of
// a head, as silhouettes with the sun catching their edges.
const LIMB = [30, 28];
// A tapered arm from the shoulder; returns where the hand is.
function arm(g, side, a, b, cloth, skin, hand) {
  const sx = side * 21;
  const ex = sx + Math.cos(a) * LIMB[0];
  const ey = 13 + Math.sin(a) * LIMB[0];
  const hx = ex + Math.cos(b) * LIMB[1];
  const hy = ey + Math.sin(b) * LIMB[1];
  const taper = (color, x1, y1, r1, x2, y2, r2) => {
    const d = Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2;
    const [c, s] = [Math.cos(d), Math.sin(d)];
    poly(g, color, [x1 + c * r1, y1 + s * r1], [x2 + c * r2, y2 + s * r2], [x2 - c * r2, y2 - s * r2], [x1 - c * r1, y1 - s * r1]);
    disc(g, color, x1, y1, r1);
    disc(g, color, x2, y2, r2);
  };
  taper(skin, ex, ey, 4.6, hx, hy, 3);
  taper(cloth, sx, 13, 7.6, ex, ey, 5.2);
  g.save();
  g.translate(hx, hy);
  g.rotate(b + Math.PI / 2);
  if (hand === "open") {
    g.fillStyle = skin;
    g.beginPath();
    g.ellipse(0, -4, 4, 5, 0, 0, TAU);
    g.fill();
    [[-3, -0.3], [-1, -0.1], [1, 0.1], [3, 0.3]].forEach(([x, r]) => line(g, skin, 1.9, [x, -6], [x + Math.sin(r) * 8, -7 - Math.cos(r) * 7]));
    line(g, skin, 2.1, [-side * 3, -2], [-side * 7.5, -6]);
  } else {
    g.fillStyle = skin;
    g.beginPath();
    g.roundRect(-4.6, -8.4, 9.2, 10, 3.4);
    g.fill();
    line(g, skin, 2.6, [-side * 4, -3], [-side * 5, -6.4]);
  }
  g.restore();
  return [hx, hy];
}
const HEADS = {
  short: (g, c) => {
    g.beginPath();
    g.ellipse(0, -26.5, 10, 8.6, 0, 0, TAU);
    g.fill();
  },
  bald: () => {},
  afro: (g, c) => {
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (0.9 + (i / 10) * 1.2);
      disc(g, c, Math.cos(a) * 10.5, -28 + Math.sin(a) * 9.5, 6.4);
    }
    disc(g, c, 0, -29, 11);
  },
  bun: (g, c) => {
    HEADS.short(g, c);
    disc(g, c, 1, -39.5, 6.4);
  },
  puffs: (g, c) => {
    HEADS.short(g, c);
    disc(g, c, -10.5, -34, 6.6);
    disc(g, c, 10.5, -34, 6.6);
  },
  locs: (g, c) => {
    HEADS.short(g, c);
    for (let i = -4; i <= 4; i++) line(g, c, 3.4, [i * 2.5, -30], [i * 3.1, -22], [i * 3.4, -1 - Math.abs(i % 2) * 3 + (4 - Math.abs(i)) * 0.5]);
  },
  braids: (g, c) => {
    HEADS.short(g, c);
    line(g, c, 4.4, [-9, -24], [-12, -10], [-13, 12]);
    line(g, c, 4.4, [9, -24], [12, -10], [13, 12]);
  },
  wrap: (g, c) => {
    g.beginPath();
    g.ellipse(0, -31, 12.6, 9.6, 0.08, 0, TAU);
    g.fill();
    g.beginPath();
    g.ellipse(4, -41, 8, 5, -0.5, 0, TAU);
    g.ellipse(-4, -41, 6.4, 4.2, 0.6, 0, TAU);
    g.fill();
  },
  hijab: (g) => {
    g.beginPath();
    g.moveTo(0, -37);
    g.bezierCurveTo(-15, -37, -13, -18, -14, -8);
    g.quadraticCurveTo(-15, 3, -22, 9);
    g.quadraticCurveTo(0, 26, 22, 9);
    g.quadraticCurveTo(15, 3, 14, -8);
    g.bezierCurveTo(13, -18, 15, -37, 0, -37);
    g.fill();
  },
  cap: (g) => {
    g.beginPath();
    g.ellipse(0, -27, 10.8, 9.6, 0, Math.PI, 0);
    g.lineTo(20, -25.6);
    g.quadraticCurveTo(20, -23.4, 10, -24);
    g.lineTo(-10.8, -24);
    g.fill();
  },
  hat: (g) => {
    g.beginPath();
    g.ellipse(0, -28, 20, 3.6, -0.06, 0, TAU);
    g.fill();
    g.beginPath();
    g.moveTo(-10.6, -28);
    g.bezierCurveTo(-10, -43, -5, -41, 0, -39.5);
    g.bezierCurveTo(5, -41, 10, -43, 10.6, -28);
    g.fill();
  },
  beret: (g) => {
    g.beginPath();
    g.ellipse(3, -32, 13.4, 6, 0.24, 0, TAU);
    g.fill();
    g.fillRect(-9.8, -30, 19.6, 4.4);
  },
};
// Arm poses: [upper, fore, hand] for left and right, in radians (up is -PI/2).
const DOWN = [1.5, 1.35, "fist"];
const POSES = {
  fist: [[1.65, 1.8, "fist"], [-1.15, -1.62, "fist"]],
  wave: [[-2.05, -1.35, "open"], [1.5, 1.35, "fist"]],
  both: [[-2.1, -1.68, "open"], [-1.04, -1.46, "open"]],
  cheer: [[-2.3, -1.5, "fist"], [-0.85, -1.62, "fist"]],
  clap: [[-1.95, -1.1, "open"], [-1.19, -2.04, "open"]],
  phone: [[1.65, 1.8, "fist"], [-1.25, -1.75, "fist"]],
  flag: [[1.65, 1.8, "fist"], [-1.0, -1.42, "fist"]],
  pole: [[0.9, -0.75, "fist"], [-0.3, -1.75, "fist"]],
  still: [[1.65, 1.8, "fist"], DOWN],
};
const reach = (pose) => {
  const [a, b] = POSES[pose][1];
  return [21 + Math.cos(a) * LIMB[0] + Math.cos(b) * (LIMB[1] + 3), 13 + Math.sin(a) * LIMB[0] + Math.sin(b) * (LIMB[1] + 3)];
};
function body(g, { pose, head, tilt = 0, slim }, [skin, cloth, hair, screen]) {
  const w = slim ? 0.86 : 1;
  const hands = POSES[pose].map(([a, b, h], i) => arm(g, i ? 1 : -1, a, b, cloth, skin, h));
  if (pose === "phone") {
    // We stand behind the crowd, so we see the lit screen.
    const [x, y] = hands[1];
    g.fillStyle = hair;
    g.beginPath();
    g.roundRect(x - 7, y - 23, 14, 22, 2.4);
    g.fill();
    g.fillStyle = screen || hair;
    g.fillRect(x - 5.2, y - 20.6, 10.4, 16);
  }
  g.fillStyle = skin;
  g.fillRect(-5.4, -14, 10.8, 20);
  // Shoulders, chest, waist.
  g.fillStyle = cloth;
  g.beginPath();
  g.moveTo(-6, -2);
  g.quadraticCurveTo(-9, 3, -17 * w, 4.5);
  g.quadraticCurveTo(-27 * w, 6, -28 * w, 18);
  g.quadraticCurveTo(-22 * w, 36, -18 * w, 62);
  g.quadraticCurveTo(-22, 84, -24, 170);
  g.lineTo(24, 170);
  g.quadraticCurveTo(22, 84, 18 * w, 62);
  g.quadraticCurveTo(22 * w, 36, 28 * w, 18);
  g.quadraticCurveTo(27 * w, 6, 17 * w, 4.5);
  g.quadraticCurveTo(9, 3, 6, -2);
  g.quadraticCurveTo(0, 5, -6, -2);
  g.fill();
  g.save();
  g.translate(0, -8);
  g.rotate(tilt);
  g.translate(0, 8);
  // Skull and jaw.
  g.fillStyle = skin;
  g.beginPath();
  g.moveTo(0, -35);
  g.bezierCurveTo(-9, -35, -10.4, -28, -9.4, -20);
  g.bezierCurveTo(-8.6, -13, -4.6, -9.6, 0, -9.6);
  g.bezierCurveTo(4.6, -9.6, 8.6, -13, 9.4, -20);
  g.bezierCurveTo(10.4, -28, 9, -35, 0, -35);
  g.ellipse(-9.7, -20.5, 1.9, 3.1, 0, 0, TAU);
  g.ellipse(9.7, -20.5, 1.9, 3.1, 0, 0, TAU);
  g.fill("nonzero");
  g.fillStyle = hair;
  HEADS[head](g, hair);
  g.restore();
}
function crowd(W, H, k, still) {
  const wide = W > 700;
  const sx = W * 0.5;
  const sy = H * 0.66;
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.3, "#fdeedd"], [0.52, "#fccfa4"], [0.72, "#f59f7e"], [1, "#d96a62"]]);
  });
  // Mount Kenya and the hills below it, hazy in the morning light.
  const hills = strip(W, H, H * 0.34, (g) => {
    const fade = (top, a, b) => {
      const gr = g.createLinearGradient(0, top, 0, H * 0.72);
      gr.addColorStop(0, a);
      gr.addColorStop(1, b);
      return gr;
    };
    const mx = W * (wide ? 0.2 : 0.14);
    const u = 1.5 * k;
    const at = (x, y) => [mx + x * u, H * 0.66 + y * u];
    poly(g, fade(H * 0.38, "#e0937f", "#f5b190"), at(-210, 0), at(-130, -18), at(-82, -29), at(-50, -40), at(-32, -46), at(-22, -58), at(-15, -55), at(-8, -66), at(-2, -60), at(5, -63), at(14, -49), at(26, -45), at(44, -36), at(84, -25), at(140, -14), at(220, 0));
    poly(g, "#fbd3b0", at(-8, -66), at(-2, -60), at(5, -63), at(14, -49), at(26, -45), at(44, -36), at(20, -39), at(8, -45), at(3, -52), at(-4, -53));
    poly(g, "rgba(255,246,232,.85)", at(-8, -66), at(-2, -60), at(5, -63), at(11, -54), at(5, -56), at(2, -51), at(-3, -56), at(-7, -53), at(-10, -58));
    land(g, W, H, ridge(H * 0.585, 15 * k, 190 * k, 4.2), fade(H * 0.52, "#e9a086", "#f2ab8b"));
    land(g, W, H, ridge(H * 0.625, 11 * k, 120 * k, 1.4), "#dc8b76");
  });
  const clouds = strip(W, H * 0.6, H * 0.1, (g) => {
    [[0.08, 0.37, 130], [0.3, 0.27, 100], [0.39, 0.43, 120], [0.63, 0.4, 130], [0.73, 0.25, 110], [0.9, 0.36, 150]].forEach(([f, y, w], i) => {
      if (!wide && i % 2) return;
      const long = w * k;
      [["rgba(244,160,128,.5)", 3.4, 1], ["rgba(255,241,220,.95)", 0, 0.94]].forEach(([c, dy, s]) => {
        g.fillStyle = c;
        g.beginPath();
        [[0, 0, 1], [0.13, -5, 0.56], [-0.16, 5, 0.6]].forEach(([ox, oy, l]) => g.roundRect(W * f + (ox - (l * s) / 2) * long, H * y + (oy + dy) * k, long * l * s, 5.4 * k, 2.7 * k));
        g.fill();
      });
    });
  });

  // ---- The people ----
  const ROWS = [
    { s: 0.6, y: 108, gap: 29, jit: 9, pal: ["#cf7c6c", "#d68674", "#c06a5d", "#ca7566"], rim: "#ffd9a8", seed: 3 },
    { s: 0.8, y: 86, gap: 39, jit: 10, pal: ["#7c3848", "#8e4653", "#632a39", "#73323f"], rim: "#ffbd8a", seed: 17 },
    { s: 1.06, y: 52, gap: 53, jit: 11, pal: ["#1f2835", "#2a3646", "#141b26", "#222c3a"], rim: "#ff9f6e", seed: 31 },
  ];
  // The big flags: how far across, and how high the pole reaches.
  const BIG = wide
    ? [[[0.08, 168], [0.285, 178], [0.56, 164], [0.775, 176], [0.945, 166]], [[0.17, 206], [0.43, 194], [0.7, 210], [0.885, 198]], [[0.04, 250], [0.325, 262], [0.61, 248]]]
    : [[[0.16, 168], [0.72, 172]], [[0.36, 200], [0.86, 190]], [[0.07, 248], [0.56, 254]]];
  const LOOKS = ["short", "afro", "cap", "bun", "hijab", "short", "locs", "hat", "wrap", "bald", "braids", "beret", "puffs", "short"];
  const WAYS = ["fist", "still", "both", "flag", "wave", "still", "clap", "fist", "cheer", "phone", "flag", "still", "both", "wave"];
  const cuts = [];
  const rows = ROWS.map((R, ri) => {
    const n = Math.ceil((W + 70 * k) / (R.gap * k));
    const step = (W + 70 * k) / n;
    const folk = [];
    for (let i = 0; i < n; i++) {
      // Walk both lists in different strides, so neighbours always differ.
      folk.push({
        x: -35 * k + (i + 0.5 + (rnd(i, R.seed) - 0.5) * 0.34) * step,
        y: H - (R.y + (rnd(i, R.seed + 1) - 0.5) * 2 * R.jit) * k,
        head: LOOKS[(i * 5 + ri * 3) % LOOKS.length],
        pose: WAYS[(i * 3 + ri * 5 + (i >> 3)) % WAYS.length],
      });
    }
    // Whoever stands nearest each big flag holds it.
    const taken = new Set();
    const poles = BIG[ri].map(([f, top]) => {
      const who = folk.filter((p) => !taken.has(p)).sort((a, b) => Math.abs(a.x - W * f) - Math.abs(b.x - W * f))[0];
      taken.add(who);
      Object.assign(who, { pose: "pole", y: H - (R.y + R.jit * 0.9) * k });
      return { who, top: H - top * k };
    });
    // Two parents in the front rows carry a child.
    if (ri) folk.filter((p, i) => !taken.has(p) && i % 11 === (ri === 1 ? 7 : 4)).forEach((p, i) => {
      Object.assign(p, { pose: "still", head: "short", y: p.y + 8 * k, child: { pose: i % 2 ? "cheer" : "both", head: i % 2 ? "puffs" : "short", slim: true } });
    });
    folk.forEach((p, i) => {
      p.ri = ri;
      p.s = R.s * k * (0.95 + rnd(i, R.seed + 2) * 0.1);
      p.ph = rnd(i, R.seed + 3) * TAU;
      p.hop = 0;
      p.flip = p.pose !== "pole" && rnd(i, R.seed + 4) < 0.5;
      const sun = clamp((sx - p.x) / (W * 0.18), -1, 1) * (p.flip ? -1 : 1);
      const look = { pose: p.pose, head: p.head, tilt: (rnd(i, R.seed + 5) - 0.5) * 0.24, slim: rnd(i, R.seed + 6) < 0.45 };
      const [a, b, c, d] = R.pal;
      const pal = rnd(i, R.seed + 7) < 0.5 ? [a, b, c, "#ffe3b8"] : [a, d, c, "#ffe3b8"];
      const up = p.child ? 138 : 62;
      p.up = up;
      p.cut = cut(124 * p.s, (up + (ri === 1 ? R.y - 34 : R.y) / R.s + (ri === 1 ? 14 : 26)) * p.s, (g) => {
        g.translate(62 * p.s, up * p.s);
        g.scale(p.flip ? -p.s : p.s, p.s);
        const rim = [R.rim, R.rim, R.rim];
        // Twice over: the sunlit edge, then the person a touch further from the sun.
        const lit = (draw, by = 1.5) => {
          draw(rim);
          g.save();
          g.translate(-sun * by, by);
          draw(pal);
          g.restore();
        };
        if (p.child)
          lit((c) => {
            g.save();
            g.translate(0, -56);
            g.scale(0.64, 0.64);
            body(g, p.child, [c[0], c[1] === b ? d : b, c[2]].map((v) => (c === rim ? R.rim : v)));
            g.restore();
          });
        lit((c) => body(g, look, c));
        // The child's legs, over the shoulders.
        if (p.child) lit((c) => [-1, 1].forEach((v) => line(g, c[2], 7, [v * 12, -4], [v * 14.5, 5], [v * 13, 27], [v * 15.5, 30])), 1);
      });
      cuts.push(p.cut);
      if (p.pose === "flag") {
        const [hx, hy] = reach("flag");
        p.hand = [(p.flip ? -hx : hx) * p.s, hy * p.s];
      }
    });
    folk.sort((a, b) => a.y - b.y);
    return { R, folk, poles, flags: folk.filter((p) => p.hand) };
  });
  // Light and shade on the folds of a big flag, moving with the ripple.
  const folds = (ctx, x, y, w, t, a) => {
    const h = w * 0.66;
    const n = 36;
    const off = (u) => Math.sin(u * 7 - t * 5) * w * 0.05 * u;
    // Three thin coats, each narrower than the last, so the shade is soft.
    for (const sign of [1, -1]) {
      ctx.fillStyle = sign > 0 ? `rgba(10,14,24,${0.1 * a})` : `rgba(255,255,255,${0.07 * a})`;
      for (const from of [0.15, 0.5, 0.8]) {
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          if (Math.cos(((i + 0.5) / n) * 7 - t * 5) * sign < from) continue;
          const [u, v] = [i / n, (i + 1) / n];
          ctx.moveTo(x + u * w, y + off(u));
          ctx.lineTo(x + v * w, y + off(v));
          ctx.lineTo(x + v * w, y + h + off(v));
          ctx.lineTo(x + u * w, y + h + off(u));
        }
        ctx.fill();
      }
    }
  };
  // One whole ripple of each size of flag, drawn up front: painting this many
  // flags afresh every frame is the slowest thing in the scene.
  const ripple = (w, n, a, shade) => {
    const loop = TAU / 5;
    const list = Array.from({ length: n }, (_, i) =>
      cut(w * 1.02 + 2, w * 0.8 + 2, (g) => {
        const t = (i / n) * loop;
        kenyaFlag(g, 0, w * 0.06 + 1, w, t, a);
        if (shade) folds(g, 0, w * 0.06 + 1, w, t, a);
      }));
    cuts.push(...list);
    return (ctx, x, y, t) => blit(ctx, list[Math.floor((((t / loop) % 1) + 1) * n) % n], x, y - w * 0.06 - 1);
  };
  const TONE = [0.62, 0.9, 1];
  const bigFlag = [42, 62, wide ? 95 : 86].map((w, ri) => ripple(w * k, [20, 28, 40][ri], TONE[ri], ri));
  const handFlag = ROWS.map((R, ri) => ripple(29 * R.s * k, 16, TONE[ri]));
  sheet(cuts);
  // The far row never moves on its own, so it is one picture.
  const far = strip(W, H, H - 190 * k, (g) => {
    rows[0].folk.forEach((p) => blit(g, p.cut, p.x - 62 * p.s, p.y - p.up * p.s));
    g.fillStyle = ROWS[0].pal[0];
    g.fillRect(-PAD, H - 78 * k, W + PAD * 2, H);
  });
  const floor = [
    null,
    strip(W, H, H - 62 * k, (g) => {
      g.fillStyle = ROWS[1].pal[2];
      g.fillRect(-PAD, H - 50 * k, W + PAD * 2, H);
    }),
    strip(W, H, H - 46 * k, (g) => {
      const gr = g.createLinearGradient(0, H - 46 * k, 0, H - 6 * k);
      gr.addColorStop(0, "rgba(27,36,48,0)");
      gr.addColorStop(1, INK);
      g.fillStyle = gr;
      g.fillRect(-PAD, H - 46 * k, W + PAD * 2, 48 * k);
    }),
  ];

  const drawPole = (ctx, { who, top }, ri, t, dx) => {
    const [hx, hy] = reach("pole");
    const px = who.x + dx + hx * who.s;
    const py = who.y + who.dy + hy * who.s;
    const long = py - top;
    const lean = Math.sin(t * 1.1 + who.ph) * 0.035;
    const tx = px + Math.sin(lean) * long;
    const ty = py - Math.cos(lean) * long;
    line(ctx, ROWS[ri].pal[0], (1.7 + ri * 0.75) * k, [px - Math.sin(lean) * 46 * who.s, py + 46 * who.s], [tx, ty]);
    disc(ctx, "#f4c04d", tx, ty - 1.5 * k, (1.8 + ri * 0.7) * k);
    bigFlag[ri](ctx, tx, ty + 2 * k, t + who.ph);
  };

  // A flypast trailing smoke in the flag's colours.
  const PASS = 24; // seconds from one to the next
  const jets = (ctx, t) => {
    const p = ((t + 17) % PASS) / 9;
    if (p > 1.55) return;
    const at = (q, lane) => [-60 * k + q * (W + 120 * k), H * (0.2 - 0.12 * Math.sin(clamp(q, -0.2, 1.4) * 2.2)) + lane * 9 * k];
    const fade = clamp((1.55 - p) / 0.5, 0, 1);
    [["46,50,60", -1, 0.03], ["206,50,58", 0, 0], ["38,134,76", 1, 0.03]].forEach(([rgb, lane, lag]) => {
      const head = p - lag;
      const tail = Math.max(-0.05, head - 0.62);
      const end = Math.min(head, 1.1);
      if (end <= tail) return;
      const [x0] = at(tail, 0);
      const [x1] = at(head, 0);
      const gr = ctx.createLinearGradient(x0, 0, x1, 0);
      gr.addColorStop(0, `rgba(${rgb},0)`);
      gr.addColorStop(0.5, `rgba(${rgb},${0.34 * fade})`);
      gr.addColorStop(1, `rgba(${rgb},${0.72 * fade})`);
      ctx.fillStyle = gr;
      ctx.beginPath();
      const n = 22;
      const thick = (q) => (0.9 + (head - q) * 9) * k;
      for (let i = 0; i <= n; i++) {
        const q = tail + ((end - tail) * i) / n;
        const [x, y] = at(q, lane * (1 + (head - q) * 0.5));
        ctx.lineTo(x, y - thick(q));
      }
      for (let i = n; i >= 0; i--) {
        const q = tail + ((end - tail) * i) / n;
        const [x, y] = at(q, lane * (1 + (head - q) * 0.5));
        ctx.lineTo(x, y + thick(q));
      }
      ctx.fill();
      if (head > 1.1) return;
      const [x, y] = at(head, lane);
      const [x2, y2] = at(head + 0.01, lane);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(y2 - y, x2 - x));
      ctx.scale(k, k);
      poly(ctx, "#3a4150", [13, 0], [5, -1.7], [1, -1.9], [-5, -7.6], [-7.4, -7.6], [-5, -1.7], [-8, -1.6], [-10.6, -4.4], [-12, -4.4], [-11, 0], [-12, 4.4], [-10.6, 4.4], [-8, 1.6], [-5, 1.7], [-7.4, 7.6], [-5, 7.6], [1, 1.9], [5, 1.7]);
      ctx.restore();
    });
  };

  const bits = ["#20242b", "#c8202f", "#1f7a3d", "#ffffff"].map((c, ci) =>
    [c, Array.from({ length: wide ? 9 : 4 }, (_, i) => ({ x: rnd(i, 60 + ci), y: rnd(i, 70 + ci), v: 0.045 + rnd(i, 80 + ci) * 0.04, r: rnd(i, 90 + ci) * TAU }))]);

  const reachR = Math.max(H * 1.1, W * 0.42);
  let rays;
  const paintSky = (ctx, t) => {
    back(ctx);
    // Slow rays behind the crowd.
    if (!rays) {
      rays = ctx.createRadialGradient(0, 0, 40 * k, 0, 0, reachR);
      rays.addColorStop(0, "rgba(255,246,214,.9)");
      rays.addColorStop(1, "rgba(255,246,214,0)");
    }
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(t * 0.02);
    ctx.fillStyle = rays;
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * reachR, Math.sin(a) * reachR);
      ctx.lineTo(Math.cos(a + 0.12) * reachR, Math.sin(a + 0.12) * reachR);
    }
    ctx.globalCompositeOperation = "source-atop";
    ctx.fill();
    ctx.restore();
    disc(ctx, "rgba(255,240,205,.45)", sx, sy, 92 * k);
    disc(ctx, "#fff6dc", sx, sy, 78 * k);
    clouds(ctx, Math.sin(t * 0.03) * 26 * k);
    hills(ctx);
  };
  let skyAt = -1;
  const view = sprite(W, H, () => {});
  const near = 120 * k;
  return (ctx, t, dt, m) => {
    // The sky turns so slowly that six times a second is plenty.
    if (t - skyAt > 0.16 || t < skyAt) {
      skyAt = t;
      const g = view.cv.getContext("2d");
      g.clearRect(0, 0, W, H);
      paintSky(g, t);
    }
    ctx.drawImage(view.cv, 0, 0, W, H);
    jets(ctx, t);

    // A cheer runs along the crowd now and then, and follows the mouse.
    const front = ((t % 15) / 5) * (W + 400 * k) - 200 * k;
    rows.forEach(({ R, folk, poles, flags }, ri) => {
      const dx = -m.p * (8 + ri * 9);
      for (const p of folk) {
        if (!ri) {
          p.dy = 0;
          continue;
        }
        const d = (p.x - front) / (110 * k);
        const mine = m.in && Math.abs(p.x + dx - m.x) < near ? 1 - Math.abs(p.x + dx - m.x) / near : 0;
        p.hop += (mine - p.hop) * Math.min(1, dt * 5);
        p.dy = still ? 0 : Math.sin(t * 1.7 + p.ph) * 1.5 * k - Math.exp(-d * d) * 9 * k - p.hop * Math.abs(Math.sin(t * 5.5 + p.ph)) * 11 * k;
      }
      poles.forEach((f) => drawPole(ctx, f, ri, t, dx));
      for (const p of flags) {
        const x = p.x + dx + p.hand[0];
        const y = p.y + p.dy + p.hand[1];
        const lean = Math.sin(t * 2.6 + p.ph) * 4 * p.s;
        line(ctx, R.pal[0], 1.5 * p.s, [x, y + 9 * p.s], [x + lean, y - 30 * p.s]);
        handFlag[ri](ctx, x + lean, y - 30 * p.s, t * 1.2 + p.ph);
      }
      if (!ri) return far(ctx, dx);
      if (ri === 1) floor[1](ctx, dx);
      for (const p of folk) blit(ctx, p.cut, p.x + dx - 62 * p.s, p.y + p.dy - p.up * p.s);
    });
    floor[2](ctx);

    for (const [c, list] of bits) {
      ctx.fillStyle = c;
      ctx.beginPath();
      for (const b of list) {
        const y = ((b.y + t * b.v) % 1) * 0.72 + 0.16;
        const x = b.x * W + Math.sin(t * 0.9 + b.r) * 14 * k;
        const a = t * 1.6 + b.r;
        const [c1, s1] = [Math.cos(a) * 3.2 * k, Math.sin(a) * 3.2 * k];
        const f = Math.cos(t * 3 + b.r) * 0.55;
        ctx.moveTo(x - c1 + s1 * f, y * H - s1 - c1 * f);
        ctx.lineTo(x + c1 + s1 * f, y * H + s1 - c1 * f);
        ctx.lineTo(x + c1 - s1 * f, y * H + s1 + c1 * f);
        ctx.lineTo(x - c1 - s1 * f, y * H - s1 + c1 * f);
      }
      ctx.fill();
    }
    ctx.fillStyle = INK;
    ctx.fillRect(0, H - 5 * k, W, 6 * k);
  };
}

// Labour Day: tools down. The site is empty and the crew's hard hats, boots and
// lunch are sitting on the beam that the crane was about to lift.
function beam(W, H, k) {
  const wide = W > 700;
  const gy = H - 20 * k; // the ground
  const cols = wide ? clamp(Math.round((W * 0.125) / (36 * k)), 3, 5) : 2;
  const mid = W * (wide ? 0.5 : 0.58);
  const mast = W * (wide ? 0.34 : 0.08);
  const jib = 40 * k; // height of the main crane's arm
  const rect = (g, c, x, y, w, h) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  const round = (g, c, x, y, w, h, r) => {
    g.fillStyle = c;
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  };

  /* The city: blocks with a face towards the evening sun and lit windows. */
  const city = (g, { step, lo, hi, seed, front, side, pane, lit, glow }) => {
    for (let x = -PAD, i = 0; x < W + PAD; i++) {
      const w = step * (0.7 + rnd(i, seed) * 0.8) * k;
      const h = (lo + rnd(i, seed + 1) ** 1.4 * (hi - lo)) * k;
      const top = gy - h;
      const s = w * 0.24;
      const kind = Math.floor(rnd(i, seed + 2) * 5);
      rect(g, front, x, top, w, h);
      rect(g, side, x, top, s, h);
      if (kind === 0) {
        // Stepped top with a mast.
        rect(g, front, x + w * 0.2, top - 14 * k, w * 0.6, 15 * k);
        rect(g, side, x + w * 0.2, top - 14 * k, w * 0.14, 15 * k);
        rect(g, front, x + w * 0.49, top - 42 * k, 2 * k, 30 * k);
      } else if (kind === 1) {
        // Slanted roof.
        poly(g, front, [x, top + 1], [x + w, top + 1], [x + w, top - 20 * k]);
      } else if (kind === 2) {
        // Water tank.
        rect(g, front, x + w * 0.55, top - 7 * k, 1.5 * k, 8 * k);
        rect(g, front, x + w * 0.55 + 10 * k, top - 7 * k, 1.5 * k, 8 * k);
        round(g, front, x + w * 0.55 - 1 * k, top - 18 * k, 13.5 * k, 12 * k, 2 * k);
      } else if (kind === 3) {
        g.fillStyle = front;
        g.beginPath();
        g.ellipse(x + w / 2, top + 1, w / 2, 11 * k, 0, Math.PI, TAU);
        g.fill();
      }
      const cw = 7.5 * k;
      const ch = 10 * k;
      for (let r = 0; r < (h - 12 * k) / ch; r++)
        for (let q = 0; q < Math.floor((w - s - 5 * k) / cw); q++) {
          const on = rnd(r * 17 + q * 5 + i * 3, seed + 4);
          rect(g, on < glow ? lit : pane, x + s + 4 * k + q * cw, top + 8 * k + r * ch, 4 * k, 5.6 * k);
        }
      x += w + (rnd(i, seed + 5) < 0.25 ? 5 * k : 0);
    }
  };
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.2, "rgba(214,232,238,.85)"], [0.42, "#f6ecd8"], [0.64, "#fcdcab"], [0.86, "#f9b27c"], [1, "#f19a6d"]]);
    const sx = W * (wide ? 0.6 : 0.66);
    const halo = g.createRadialGradient(sx, H * 0.56, 8 * k, sx, H * 0.56, 130 * k);
    halo.addColorStop(0, "rgba(255,250,224,.9)");
    halo.addColorStop(1, "rgba(255,240,195,0)");
    g.fillStyle = halo;
    g.fillRect(-PAD, 0, W + PAD * 2, H);
    disc(g, "#fffbe8", sx, H * 0.56, 31 * k);
    for (let i = 0; i < (wide ? 10 : 4); i++) {
      const x = rnd(i, 61) * W;
      const y = H * (0.13 + rnd(i, 62) * 0.27);
      const s = (0.6 + rnd(i, 63) * 0.8) * k;
      g.fillStyle = "rgba(255,255,255,.62)";
      g.beginPath();
      [[0, 0, 44, 5], [-14, -5, 19, 7], [10, -8, 17, 9], [30, -3, 15, 5]].forEach(([a, b, rx, ry]) => {
        g.moveTo(x + (a + rx) * s, y + b * s);
        g.ellipse(x + a * s, y + b * s, rx * s, ry * s, 0, 0, TAU);
      });
      g.fill();
    }
    city(g, { step: 42, lo: 70, hi: 178, seed: 2, front: "#c3ccd0", side: "#e9d5bd", pane: "rgba(255,255,255,.22)", lit: "#fff0c9", glow: 0.1 });
    city(g, { step: 50, lo: 40, hi: 138, seed: 9, front: "#8aa3b1", side: "#d3b59f", pane: "rgba(255,255,255,.16)", lit: "#ffe5a4", glow: 0.22 });
    const haze = g.createLinearGradient(0, H * 0.5, 0, gy);
    haze.addColorStop(0, "rgba(255,206,150,0)");
    haze.addColorStop(1, "rgba(255,206,150,.55)");
    g.fillStyle = haze;
    g.fillRect(-PAD, H * 0.5, W + PAD * 2, gy - H * 0.5);
    city(g, { step: 56, lo: 18, hi: 76, seed: 15, front: "#557487", side: "#a98d85", pane: "rgba(20,40,60,.25)", lit: "#ffdc86", glow: 0.34 });
  });

  /* Cranes: a lattice with a lit edge and a shaded one. */
  const lattice = (g, x1, y1, x2, y2, w, step, lit, dark) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    g.save();
    g.translate(x1, y1);
    g.rotate(Math.atan2(y2 - y1, x2 - x1));
    const n = Math.round(len / step);
    const zig = Array.from({ length: n + 1 }, (_, i) => [(i / n) * len, (i % 2 ? 1 : -1) * (w / 2)]);
    line(g, dark, 1.3 * k, ...zig.map(([a, b]) => [a, -b]));
    line(g, lit, 1.5 * k, ...zig);
    line(g, dark, 2.6 * k, [0, w / 2], [len, w / 2]);
    line(g, lit, 2.6 * k, [0, -w / 2], [len, -w / 2]);
    g.restore();
  };
  const crane = (g, x, y, dir, len, s, lit, dark, slate) => {
    lattice(g, x, gy + 4 * k, x, y, 15 * s * k, 14 * s * k, lit, dark);
    lattice(g, x - dir * 84 * s * k, y, x + dir * len, y, 10 * s * k, 11 * s * k, lit, dark);
    // Its peak and tie bars.
    const peak = [x, y - 36 * s * k];
    line(g, dark, 1.4 * s * k, peak, [x + dir * len * 0.72, y - 5 * s * k]);
    line(g, dark, 1.4 * s * k, peak, [x + dir * len * 0.36, y - 5 * s * k]);
    line(g, dark, 1.4 * s * k, peak, [x - dir * 76 * s * k, y - 5 * s * k]);
    poly(g, lit, [x - 7 * s * k, y - 4 * s * k], [peak[0] - 1.6 * s * k, peak[1]], [peak[0] + 1.6 * s * k, peak[1]], [x - 2 * s * k, y - 4 * s * k]);
    poly(g, dark, [x + 7 * s * k, y - 4 * s * k], [peak[0] + 1.6 * s * k, peak[1]], [peak[0] - 1 * s * k, peak[1]], [x + 2 * s * k, y - 4 * s * k]);
    // Counterweights, slewing ring, cab.
    for (let i = 0; i < 3; i++) round(g, i % 2 ? "#8b97a1" : "#a7b1b8", x - dir * (80 - i * 11) * s * k - 5 * s * k, y + 2 * s * k, 10 * s * k, 24 * s * k, 1.5 * k);
    rect(g, slate, x - 11 * s * k, y + 5 * s * k, 22 * s * k, 5 * s * k);
    const cx = dir > 0 ? x + 8 * s * k : x - 28 * s * k;
    round(g, "#f6f1e4", cx, y + 7 * s * k, 20 * s * k, 21 * s * k, 2.5 * s * k);
    round(g, "#4e7f98", cx + (dir > 0 ? 7 : 2.5) * s * k, y + 10 * s * k, 10.5 * s * k, 10.5 * s * k, 1.5 * s * k);
    poly(g, "rgba(255,255,255,.4)", [cx + 9 * s * k, y + 20 * s * k], [cx + 13 * s * k, y + 10.5 * s * k], [cx + 15.5 * s * k, y + 10.5 * s * k], [cx + 11.5 * s * k, y + 20 * s * k]);
  };
  const far = { x: W * 0.865, y: H * 0.27, len: 205 * k };
  const ax = W * 0.165;
  const bxs = W * (wide ? 0.665 : 0.8);
  const floorH = 29 * k;
  const bay = 36 * k;
  const lamps = [];
  const site = layer(W, H, (g) => {
    if (wide) crane(g, far.x, far.y, -1, far.len, 0.8, "#f0a070", "#b96d54", "#5d6f7c");

    // A concrete tower, floor by floor.
    const floors = wide ? 5 : 4;
    const wA = cols * bay;
    for (let f = 0; f < floors; f++) {
      const y = gy - (f + 1) * floorH;
      const n = f === floors - 1 ? cols - 1 : cols;
      for (let c = 0; c < n; c++) {
        const x = ax + c * bay;
        const kind = f < 2 ? 0 : Math.floor(rnd(f * 7 + c, 71) * 4);
        rect(g, f < 2 ? "#6f95a8" : "#5c5560", x, y, bay, floorH);
        if (f < 2) {
          // The lower floors are glazed already.
          rect(g, "#9cc0cc", x + 4 * k, y + 7 * k, bay - 6 * k, floorH - 9 * k);
          poly(g, "rgba(255,255,255,.45)", [x + 8 * k, y + floorH - 2 * k], [x + 17 * k, y + 7 * k], [x + 24 * k, y + 7 * k], [x + 15 * k, y + floorH - 2 * k]);
          rect(g, "#4b6878", x + bay / 2, y + 7 * k, 1.4 * k, floorH - 9 * k);
        } else if (kind === 0) {
          const wg = g.createLinearGradient(0, y, 0, y + floorH);
          wg.addColorStop(0, "#ffe7a6");
          wg.addColorStop(1, "#d98f58");
          g.fillStyle = wg;
          g.fillRect(x, y, bay, floorH);
          lamps.push([x + bay / 2, y + 10 * k]);
          disc(g, "#fffbe3", x + bay / 2, y + 10 * k, 2.6 * k);
          line(g, "#7a5a50", 1 * k, [x + bay / 2, y + 2 * k], [x + bay / 2, y + 8 * k]);
        } else if (kind === 1) {
          rect(g, "#4d9d8b", x, y + 5 * k, bay, floorH - 5 * k);
          for (let q = 1; q < 9; q++) line(g, "rgba(255,255,255,.2)", 0.8 * k, [x + q * 4 * k, y + 5 * k], [x + q * 4 * k, y + floorH]);
          for (let q = 1; q < 5; q++) line(g, "rgba(255,255,255,.2)", 0.8 * k, [x, y + (5 + q * 5) * k], [x + bay, y + (5 + q * 5) * k]);
        } else {
          // Propped formwork.
          [0.3, 0.55, 0.8].forEach((u) => line(g, "#c98a55", 1.3 * k, [x + u * bay, y + 4 * k], [x + u * bay, y + floorH]));
        }
      }
      for (let c = 0; c <= n; c++) {
        rect(g, "#c6c0b6", ax + c * bay - 3 * k, y, 6.5 * k, floorH);
        rect(g, "#f1dfc4", ax + c * bay - 3 * k, y, 2.2 * k, floorH);
      }
      rect(g, "#d8d1c4", ax - 7 * k, y - 1 * k, n * bay + 14 * k, 5.5 * k);
      rect(g, "#fbeed6", ax - 7 * k, y - 1 * k, n * bay + 14 * k, 1.8 * k);
      if (f === floors - 1)
        for (let c = 0; c <= n; c++)
          for (let q = -1; q < 2; q++) line(g, "#9a5b48", 1.1 * k, [ax + c * bay + q * 2.2 * k, y], [ax + c * bay + q * 2.2 * k, y - (12 + rnd(c + q, 73) * 5) * k]);
    }
    // Scaffolding up its right side.
    const scaffold = (x, n, levels, lift) => {
      for (let l = 0; l < levels; l++) {
        const y = gy - (l + 1) * lift;
        line(g, "#7b8790", 1.1 * k, [x + (l % n) * 22 * k, y + lift], [x + ((l % n) + 1) * 22 * k, y]);
        rect(g, "#d39a5b", x - 3 * k, y, n * 22 * k + 6 * k, 3 * k);
        rect(g, "#f3c88d", x - 3 * k, y, n * 22 * k + 6 * k, 1.1 * k);
        line(g, "#96a2aa", 1.1 * k, [x, y - 11 * k], [x + n * 22 * k, y - 11 * k]);
      }
      for (let c = 0; c <= n; c++) {
        rect(g, "#7b8790", x + c * 22 * k - 1.1 * k, gy - levels * lift - 13 * k, 2.4 * k, levels * lift + 14 * k);
        rect(g, "#dfe5e6", x + c * 22 * k - 1.1 * k, gy - levels * lift - 13 * k, 0.9 * k, levels * lift + 14 * k);
      }
    };
    if (wide) scaffold(ax + wA + 6 * k, 1, floors - 1, floorH);

    // A steel frame, its columns still standing proud of the last floor.
    if (wide) {
      const nB = cols + 1;
      const tops = Array.from({ length: nB + 1 }, (_, c) => (c < 2 ? 3 : c < nB - 1 ? 4 : 2));
      const X = (c) => bxs + c * bay;
      for (let f = 0; f < 4; f++)
        for (let c = 0; c < nB; c++) {
          if (Math.min(tops[c], tops[c + 1]) <= f) continue;
          const y = gy - (f + 1) * floorH;
          if ((c + f) % 3 === 1) {
            line(g, "#a3483b", 1.6 * k, [X(c), y], [X(c + 1), y + floorH]);
            line(g, "#a3483b", 1.6 * k, [X(c + 1), y], [X(c), y + floorH]);
          }
          if (f < 2) rect(g, "rgba(70,62,76,.5)", X(c), y + 5 * k, bay, floorH - 5 * k);
          rect(g, "#a3483b", X(c), y, bay, 6 * k);
          rect(g, "#f08a5f", X(c), y, bay, 2 * k);
        }
      tops.forEach((n, c) => {
        const h = (n + 0.4) * floorH;
        rect(g, "#b9503f", X(c) - 3 * k, gy - h, 6 * k, h);
        rect(g, "#f08a5f", X(c) - 3 * k, gy - h, 2 * k, h);
        for (let f = 1; f <= n; f++) rect(g, "#8c3a33", X(c) - 4.5 * k, gy - f * floorH - 1.5 * k, 9 * k, 9 * k);
      });
      scaffold(X(nB) + 8 * k, 2, 2, floorH);
    }
    crane(g, mast, jib, 1, mid - mast + (wide ? 190 : 84) * k, 1, "#ffcf4a", "#d08a1e", "#4e6070");
  });

  /* On the ground. */
  const digger = (g, x, y, s, flip) => {
    g.save();
    g.translate(x, y);
    g.scale(flip ? -s : s, s);
    // Arm, stick and bucket, resting on the ground.
    poly(g, "#c98516", [14, -30], [46, -84], [60, -84], [92, -58], [88, -50], [56, -71], [28, -26]);
    poly(g, "#ffc83d", [14, -33], [45, -88], [59, -88], [93, -61], [90, -55], [56, -78], [26, -28]);
    line(g, "#dfe6e8", 3, [34, -38], [62, -72]);
    poly(g, "#ffc83d", [86, -62], [95, -62], [103, -22], [95, -20]);
    poly(g, "#c98516", [86, -62], [89, -62], [98, -20], [95, -20]);
    poly(g, "#4b5661", [90, -24], [108, -22], [112, -4], [99, 0], [84, -3]);
    poly(g, "#77838d", [90, -24], [108, -22], [109, -17], [89, -18]);
    [86, 92, 98].forEach((a) => poly(g, "#2e3944", [a, -3], [a + 4, -2], [a + 1, 4]));
    disc(g, "#8a5a12", 90, -60, 3);
    disc(g, "#8a5a12", 52, -84, 3.2);
    // Tracks.
    round(g, "#2e3944", -40, -19, 78, 19, 9.5);
    round(g, "#55626d", -36, -15.5, 70, 12, 6);
    [-27, -13, 1, 15, 26].forEach((a) => {
      disc(g, "#2e3944", a, -9.5, 5);
      disc(g, "#8d99a2", a, -9.5, 2);
    });
    // Body and cab.
    rect(g, "#4b5661", -14, -25, 26, 7);
    round(g, "#e0a021", -42, -50, 66, 27, 5);
    round(g, "#ffc83d", -42, -50, 66, 20, 5);
    poly(g, "#8d5e14", [-36, -44], [-20, -44], [-20, -41.5], [-36, -41.5]);
    poly(g, "#8d5e14", [-36, -39], [-20, -39], [-20, -36.5], [-36, -36.5]);
    round(g, "#39454f", -37, -58, 5, 10, 1.5);
    poly(g, "#ffc83d", [-8, -49], [-8, -78], [20, -78], [27, -54], [27, -36], [-8, -36]);
    poly(g, "#5d8ea5", [-4, -52], [-4, -74], [17, -74], [23, -53]);
    poly(g, "rgba(255,255,255,.45)", [1, -52], [8, -74], [13, -74], [6, -52]);
    line(g, "#d08a1e", 2, [7, -74], [7, -37]);
    poly(g, "#d08a1e", [-10, -78], [22, -78], [22, -81], [-10, -81]);
    g.restore();
  };
  const mixer = (g, x, y, s) => {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    rect(g, "#39454f", -62, -19, 118, 6);
    // The drum.
    g.save();
    g.translate(-16, -44);
    g.rotate(-0.16);
    const drum = new Path2D("M-44 -7 L-30 -24 Q0 -33 26 -18 L30 -8 L30 9 L26 18 Q0 29 -30 20 L-44 7Z");
    g.fillStyle = "#f4efe2";
    g.fill(drum);
    g.clip(drum);
    for (let i = -4; i < 5; i++) poly(g, "#e5674a", [i * 19 - 4, -36], [i * 19 + 4, -36], [i * 19 + 20, 34], [i * 19 + 12, 34]);
    rect(g, "rgba(60,50,70,.22)", -50, 6, 90, 30);
    rect(g, "rgba(255,255,255,.35)", -50, -24, 90, 6);
    g.restore();
    poly(g, "#55626d", [-62, -19], [-56, -46], [-51, -46], [-50, -19]);
    poly(g, "#8d99a2", [-60, -50], [-50, -46], [-70, -22], [-75, -25]);
    poly(g, "#55626d", [12, -19], [14, -44], [19, -44], [22, -19]);
    // Cab.
    poly(g, "#2f9c93", [26, -12], [26, -56], [50, -56], [61, -34], [64, -30], [64, -12]);
    poly(g, "#54bfb3", [26, -56], [50, -56], [51.5, -53], [26, -53]);
    poly(g, "#dff0f2", [32, -35], [32, -50], [47, -50], [55, -35]);
    poly(g, "#fff", [36, -35], [41, -50], [45, -50], [40, -35]);
    rect(g, "#ffe08a", 60, -25, 4, 5);
    rect(g, "#237a75", 26, -17, 38, 5);
    [-46, -24, 46].forEach((a) => {
      disc(g, "#2b3540", a, -9, 10.5);
      disc(g, "#9aa6ae", a, -9, 5);
      disc(g, "#55626d", a, -9, 2);
    });
    g.restore();
  };
  const ground = strip(W, H, gy - 96 * k, (g) => {
    const rough = ridge(gy, 3 * k, 90 * k, 4);
    land(g, W, H, (x) => rough(x) - 2.4 * k, "#d79a66");
    land(g, W, H, rough, "#8a5d4c");
    land(g, W, H, (x) => rough(x) + 9 * k, "#4b3d45");
    const at = (f) => [W * f, rough(W * f) + 3 * k];
    // Sand, with a shovel left in it.
    const [hx, hy] = at(wide ? 0.415 : 0.38);
    poly(g, "#c98d55", [hx - 44 * k, hy], [hx - 12 * k, hy - 27 * k], [hx + 4 * k, hy - 29 * k], [hx + 46 * k, hy]);
    poly(g, "#f0c080", [hx - 44 * k, hy], [hx - 12 * k, hy - 27 * k], [hx + 4 * k, hy - 29 * k], [hx - 2 * k, hy - 14 * k], [hx + 6 * k, hy]);
    line(g, "#8a5a34", 2.8 * k, [hx + 6 * k, hy - 22 * k], [hx + 20 * k, hy - 62 * k]);
    line(g, "#4b5661", 3.4 * k, [hx + 15.5 * k, hy - 64 * k], [hx + 25 * k, hy - 60.5 * k]);
    // Pipes, stacked.
    const [px, py] = at(wide ? 0.545 : 0.9);
    [[0, 0], [1, 0], [2, 0], [0.5, 1], [1.5, 1], [1, 2]].forEach(([a, b]) => {
      const x = px + (a - 1) * 17 * k;
      const y = py - (8.5 + b * 14.7) * k;
      disc(g, "#78909c", x, y, 8.5 * k);
      disc(g, "#c8d6da", x - 0.8 * k, y - 0.8 * k, 7 * k);
      disc(g, "#3b4753", x, y, 5.2 * k);
    });
    // Barriers and cones.
    const barrier = (x, y) => {
      [-20, 17].forEach((a) => rect(g, "#55626d", x + a * k, y - 25 * k, 3.4 * k, 25 * k));
      g.save();
      g.beginPath();
      g.roundRect(x - 27 * k, y - 27 * k, 54 * k, 12 * k, 2 * k);
      g.clip();
      rect(g, "#fff5e2", x - 27 * k, y - 27 * k, 54 * k, 12 * k);
      for (let i = -3; i < 4; i++) poly(g, "#e5533d", [x + i * 16 * k, y - 27 * k], [x + (i * 16 + 8) * k, y - 27 * k], [x + (i * 16 + 1) * k, y - 15 * k], [x + (i * 16 - 7) * k, y - 15 * k]);
      g.restore();
      disc(g, "#ffb52e", x - 18 * k, y - 30 * k, 3.4 * k);
      disc(g, "#ffb52e", x + 19 * k, y - 30 * k, 3.4 * k);
    };
    const cone = (x, y) => {
      poly(g, "#f0713f", [x - 7 * k, y - 2 * k], [x - 1.6 * k, y - 23 * k], [x + 1.6 * k, y - 23 * k], [x + 7 * k, y - 2 * k]);
      poly(g, "#fff5e2", [x - 4.9 * k, y - 10 * k], [x - 3.4 * k, y - 16 * k], [x + 3.4 * k, y - 16 * k], [x + 4.9 * k, y - 10 * k]);
      round(g, "#c9522c", x - 10 * k, y - 3 * k, 20 * k, 3.6 * k, 1.5 * k);
    };
    if (wide) {
      barrier(...at(0.475));
      [0.3, 0.505, 0.6, 0.79].forEach((f) => cone(...at(f)));
      // Bricks on a pallet.
      const [qx, qy] = at(0.625);
      rect(g, "#a8744a", qx - 21 * k, qy - 4 * k, 42 * k, 4 * k);
      for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) if (r < 4 || c < 2) rect(g, pick(["#c9583f", "#b64a37", "#d96c4d"], r * 4 + c, 81), qx + (-20 + c * 10 + (r % 2 ? 1 : 0)) * k, qy - (10 + r * 6) * k, 9.2 * k, 5.2 * k);
      digger(g, ...at(0.065), 0.98 * k, false);
      mixer(g, ...at(0.925), 1.02 * k);
    } else {
      barrier(...at(0.62));
      cone(...at(0.5));
    }
  });

  /* The beam, and what was left on it. Drawn in units of S. */
  const S = Math.min(k, (W * 0.36) / 150);
  const load = sprite(320 * S, 84 * S, (g) => {
    g.scale(S, S);
    g.translate(160, 52);
    rect(g, "#7f3029", -150, 5, 300, 17);
    rect(g, "#b94b3a", -150, 0, 300, 6);
    rect(g, "#f2906a", -150, 0, 300, 2);
    rect(g, "#b94b3a", -150, 20, 300, 6);
    rect(g, "#dc6f52", -150, 20, 300, 1.6);
    for (let x = -144; x < 146; x += 12) if (Math.abs(x) > 34) disc(g, "#a8433a", x, 13, 1.5);
    g.fillStyle = "#ffd9b5";
    g.font = "700 11px sans-serif";
    g.textAlign = "center";
    g.fillText("1 MAY", 0, 17);
    const hat = (x, c, hi, lo) => {
      poly(g, lo, [x - 15, -1], [x - 13, -4], [x + 14, -4], [x + 19, -1.2], [x + 19, 0], [x - 15, 0]);
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x - 12, -3.4);
      g.bezierCurveTo(x - 13, -22, x + 13, -22, x + 12, -3.4);
      g.fill();
      g.fillStyle = hi;
      g.beginPath();
      g.moveTo(x - 9, -6);
      g.quadraticCurveTo(x - 9, -14, x - 4, -16);
      g.quadraticCurveTo(x - 6.5, -12, x - 6, -6);
      g.fill();
      round(g, lo, x - 2, -19.4, 4, 15, 2);
    };
    const boot = (x) => {
      poly(g, "#a4672f", [x, 0], [x, -19], [x + 9, -19], [x + 9.6, -9], [x + 17, -6], [x + 18, 0]);
      rect(g, "#5d3a24", x - 0.5, -2.4, 19, 2.6);
      rect(g, "#d9a05c", x, -19, 9, 3);
      [-14, -11, -8].forEach((y) => line(g, "#ffe7c0", 1, [x + 5.5, y], [x + 9.8, y + 1]));
    };
    hat(-128, "#ffc83d", "#fff0b8", "#d08a1e");
    hat(-94, "#eb6a4a", "#ffc0a5", "#ad4233");
    // Lunch: a tin, a flask with its cup poured, a sandwich.
    round(g, "#3f86a8", -72, -15, 30, 15, 2);
    poly(g, "#5fa9c8", [-72, -14], [-69, -19], [-45, -19], [-42, -14]);
    rect(g, "#f6e6c4", -60, -14, 6, 4);
    line(g, "#2c5f7a", 1.8, [-63, -19], [-63, -23], [-51, -23], [-51, -19]);
    round(g, "#d8433a", -34, -25, 10, 25, 2);
    round(g, "#e9eef0", -33.4, -31, 8.8, 7, 1.5);
    rect(g, "rgba(255,255,255,.35)", -32, -23, 2, 21);
    round(g, "#e9eef0", -20, -8, 8, 8, 1);
    line(g, "#e9eef0", 1.4, [-12, -6], [-9.6, -6], [-9.6, -2.6], [-12, -2.6]);
    poly(g, "#f4d59b", [-4, 0], [14, 0], [5, -12]);
    poly(g, "#7dbb5a", [-1.8, -3], [11.8, -3], [10.6, -5], [-0.4, -5]);
    hat(40, "#fff8ea", "#ffffff", "#c9c2b4");
    boot(64);
    boot(76);
    hat(116, "#49a5c9", "#c3e8f4", "#2c7799");
    // A pair of gloves over the edge.
    poly(g, "#f0b53c", [132, -3], [146, -3], [147, 13], [143, 14], [142, 8], [140, 16], [136, 16], [135, 8], [132, 10]);
    poly(g, "#c98516", [132, -4], [146, -4], [146, 0], [132, 0]);
  });
  const drop = 62 * k; // hook below the arm
  const sling = 62 * S;
  const glow = glowSprite(40, "255,214,130", 0.75);
  const beacon = glowSprite(14, "255,80,60", 0.9);
  let swing = 0;
  let sv = 0;
  return (ctx, t, dt, m) => {
    back(ctx, -m.p * 6);
    const sx = -m.p * 12;
    if (wide) {
      // The far crane inches its load along.
      const u = 0.5 + 0.34 * Math.sin(t * 0.16);
      const x = far.x + sx - far.len * (0.2 + u * 0.7);
      const y = far.y + (38 + 10 * Math.sin(t * 0.21)) * k;
      line(ctx, "#8d6a63", 1.1 * k, [x, far.y], [x, y]);
      line(ctx, "#8d6a63", 1.1 * k, [x - 13 * k, y + 11 * k], [x, y], [x + 13 * k, y + 11 * k]);
      for (let i = 0; i < 3; i++) rect(ctx, i % 2 ? "#d9a36c" : "#bd8350", x - (17 - i) * k, y + (11 + i * 4) * k, (34 - i * 2) * k, 3.4 * k);
    }
    site(ctx, sx);
    lamps.forEach(([x, y], i) => {
      ctx.globalAlpha = 0.6 + 0.12 * Math.sin(t * 2 + i * 2.4);
      put(ctx, glow, x + sx, y, 0.85 * k);
    });
    // Warning lights on the cranes.
    const blink = Math.max(0, Math.sin(t * 2.1)) ** 2;
    [[mast, jib - 37 * k], ...(wide ? [[far.x, far.y - 30 * k]] : [])].forEach(([x, y]) => {
      ctx.globalAlpha = 0.25 + 0.75 * blink;
      put(ctx, beacon, x + sx, y, k);
      ctx.globalAlpha = 1;
      disc(ctx, "#ff6a4d", x + sx, y, 2.1 * k);
    });
    // A flag on the tower's newest floor.
    const fx = ax + sx + (cols - 1) * bay;
    const fy = gy - (wide ? 5 : 4) * floorH - 48 * k;
    line(ctx, "#6d7982", 2 * k, [fx, fy + 48 * k], [fx, fy - 2 * k]);
    kenyaFlag(ctx, fx, fy, 31 * k, t);
    ground(ctx, -m.p * 20);

    // The beam swings if you brush it.
    if (m.in && Math.abs(m.x - mid) < 150 * S) sv += clamp(m.v, -40, 40) * 0.00016;
    sv += (-swing * 2.6 - sv * 0.7) * dt;
    swing = clamp(swing + sv * dt * 3, -0.2, 0.2);
    ctx.save();
    ctx.translate(mid + sx, jib + 6 * k);
    rect(ctx, "#4e6070", -11 * k, -2 * k, 22 * k, 6 * k);
    ctx.rotate(swing + Math.sin(t * 0.6) * 0.012);
    line(ctx, "#4e6070", 1.3 * k, [-3.5 * k, 0], [-3.5 * k, drop - 12 * k]);
    line(ctx, "#4e6070", 1.3 * k, [3.5 * k, 0], [3.5 * k, drop - 12 * k]);
    line(ctx, "#4e6070", 1.5 * k, [-104 * S, drop + sling], [0, drop], [104 * S, drop + sling]);
    round(ctx, "#ffcf4a", -7 * k, drop - 16 * k, 14 * k, 13 * k, 3 * k);
    rect(ctx, "#4e6070", -7 * k, drop - 11 * k, 14 * k, 3 * k);
    disc(ctx, "#4e6070", 0, drop, 3.4 * k);
    ctx.drawImage(load.cv, -160 * S, drop + sling - 52 * S, load.w, load.h);
    [-104, 104].forEach((a) => round(ctx, "#4e6070", (a - 3) * S, drop + sling - 2 * S, 6 * S, 29 * S, 1.5 * S));
    // Steam off the poured cup.
    ctx.lineCap = "round";
    for (let i = 0; i < 2; i++) {
      const s = Math.sin(t * 1.8 + i * 2) * 2;
      ctx.strokeStyle = "rgba(255,255,255,.75)";
      ctx.lineWidth = 1.3 * S;
      ctx.beginPath();
      ctx.moveTo((-17.5 + i * 3.4) * S, drop + sling - 11 * S);
      ctx.quadraticCurveTo((-17.5 + i * 3.4 + s) * S, drop + sling - 16 * S, (-17.5 + i * 3.4 - s) * S, drop + sling - 22 * S);
      ctx.stroke();
    }
    ctx.restore();
    birds(ctx, W, t + 40, H * 0.2, 5, "#7f8f9a");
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

// Father's Day: an evening at the lake. Nobody in sight, but there is a big
// chair beside a small one, two rods in the water and a light on in the cabin.
function lake(W, H, k) {
  const wide = W > 700;
  const wl = H * 0.58; // waterline
  const sx = W * (wide ? 0.4 : 0.5);
  const cabinX = W * (wide ? 0.82 : 0.17);
  // Mountains with a sunlit side and a shaded one, split down a broken ridge.
  const range = (g, amp, step, seed, lit, dark, snow, snowDark) => {
    const base = wl + 2;
    for (let x = -PAD - step, i = 0; x < W + PAD + step; x += step * (0.62 + rnd(i, seed) * 0.5), i++) {
      // A gap in the range where the sun goes down.
      const h = amp * (0.55 + rnd(i, seed + 1) * 0.45) * (1 - 0.62 * Math.exp(-(((x - sx) / (150 * k)) ** 2)));
      const l = step * (0.75 + rnd(i, seed + 2) * 0.3);
      const r = step * (0.75 + rnd(i, seed + 3) * 0.3);
      const top = base - h;
      const sun = x < sx ? 1 : -1; // which side faces the sun
      const spine = [[0, 0], [0.1, 0.18], [-0.05, 0.36], [0.12, 0.6], [0.02, 1]].map(([u, v]) => [x + u * step * 0.55, top + v * h]);
      poly(g, sun < 0 ? lit : dark, [x, top], [x - l * 0.34, top + h * 0.4], [x - l * 0.52, top + h * 0.5], [x - l, base], ...[...spine].reverse());
      poly(g, sun < 0 ? dark : lit, [x, top], [x + r * 0.3, top + h * 0.34], [x + r * 0.5, top + h * 0.53], [x + r, base], ...[...spine].reverse());
      if (!snow) continue;
      poly(g, sun < 0 ? snow : snowDark, [x, top], [x - l * 0.24, top + h * 0.28], [x - l * 0.15, top + h * 0.25], [x - l * 0.09, top + h * 0.37], spine[1]);
      poly(g, sun < 0 ? snowDark : snow, [x, top], [x + r * 0.21, top + h * 0.24], [x + r * 0.15, top + h * 0.25], [x + r * 0.12, top + h * 0.34], [x + r * 0.06, top + h * 0.26], spine[1]);
    }
  };
  // A fir in ragged tiers.
  const fir = (g, x, y, h, color, seed) => {
    g.fillStyle = color;
    g.fillRect(x - h * 0.02, y - h * 0.16, h * 0.04, h * 0.16);
    const n = 6;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const top = y - h + (i / n) * h * 0.82;
      const low = top + h * 0.27;
      const w = h * (0.07 + (i / n) * 0.19) * (0.88 + rnd(i, seed) * 0.24);
      g.moveTo(x, top);
      g.quadraticCurveTo(x + w * 0.3, low - h * 0.07, x + w, low);
      g.lineTo(x + w * 0.45, low - h * 0.025);
      g.lineTo(x, low + h * 0.01);
      g.lineTo(x - w * 0.45, low - h * 0.025);
      g.lineTo(x - w, low);
      g.quadraticCurveTo(x - w * 0.3, low - h * 0.07, x, top);
    }
    g.fill();
  };
  const cabin = (g, x, y) => {
    const s = k * (wide ? 1 : 0.86);
    const at = (...pts) => pts.map(([a, b]) => [x + a * s, y - b * s]);
    poly(g, "#5b3b46", ...at([34, 74], [34, 46], [45, 46], [45, 74]));
    poly(g, "#73505a", ...at([32, 77], [32, 73], [47, 73], [47, 77]));
    // Gable end, long wall, roof.
    poly(g, "#9c6048", ...at([-50, 0], [-50, 30], [-27, 56], [-4, 30], [-4, 0]));
    poly(g, "#7d4b43", ...at([-4, 0], [-4, 30], [58, 30], [58, 0]));
    for (let b = 5; b < 30; b += 5) line(g, "rgba(58,32,44,.38)", 1, ...at([-50, b], [-4, b], [58, b]));
    poly(g, "#4b3550", ...at([-28, 61], [40, 61], [66, 27], [0, 27]));
    for (let i = 1; i < 4; i++) line(g, "rgba(255,210,170,.13)", 1, ...at([-28 + i * 7, 61 - i * 8.5], [40 + i * 6.5, 61 - i * 8.5]));
    line(g, "#e9a07a", 2.4 * s, ...at([-56, 27], [-28, 61], [0, 27]));
    line(g, "#7a5570", 1.6 * s, ...at([-28, 61], [40, 61]));
    // Lit windows and the door.
    const pane = (a, b, w, h) => {
      poly(g, "rgba(255,208,120,.25)", ...at([a - 3, b - 3], [a - 3, b + h + 3], [a + w + 3, b + h + 3], [a + w + 3, b - 3]));
      poly(g, "#ffd983", ...at([a, b], [a, b + h], [a + w, b + h], [a + w, b]));
      line(g, "#5b3040", 1.2 * s, ...at([a + w / 2, b], [a + w / 2, b + h]));
      line(g, "#5b3040", 1.2 * s, ...at([a, b + h / 2], [a + w, b + h / 2]));
    };
    pane(8, 9, 12, 12);
    pane(36, 9, 12, 12);
    pane(-31, 36, 8, 8);
    poly(g, "#4c2c3c", ...at([-34, 0], [-34, 22], [-20, 22], [-20, 0]));
    disc(g, "#ffd983", ...at([-23, 11])[0], 1.2 * s);
  };

  const shore = (x) => {
    // Land rises at both ends and at the cabin.
    const edge = Math.max(0, 1 - x / (W * 0.24), 1 - (W - x) / (W * 0.2));
    const spit = Math.exp(-(((x - cabinX) / (120 * k)) ** 4));
    return wl - (1.5 + edge * 15 + spit * 9 + Math.sin(x / 23) * 1.2) * k;
  };
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.16, "rgba(253,236,205,.75)"], [0.34, "#fdd9a2"], [0.5, "#fbab7c"], [0.58, "#f48d78"], [0.581, "#f0977c"], [0.72, "#b5809c"], [0.86, "#66699a"], [1, "#2f4068"]]);
    const sun = g.createRadialGradient(sx, wl - 62 * k, 10 * k, sx, wl - 62 * k, Math.min(wl - 62 * k, 118 * k));
    sun.addColorStop(0, "rgba(255,250,222,.95)");
    sun.addColorStop(0.4, "rgba(255,232,170,.5)");
    sun.addColorStop(1, "rgba(255,225,160,0)");
    g.fillStyle = sun;
    g.fillRect(-PAD, 0, W + PAD * 2, wl);
    disc(g, "#fffbe6", sx, wl - 62 * k, 36 * k);
    // Long evening clouds, lit from below.
    for (let i = 0; i < (wide ? 13 : 6); i++) {
      const x = rnd(i, 41) * W;
      const y = H * (0.15 + rnd(i, 42) * 0.22);
      const w = (60 + rnd(i, 43) * 130) * k;
      [["rgba(244,160,140,.55)", 0, 1], ["rgba(255,240,210,.8)", 2.6 * k, 0.72]].forEach(([c, dy, f]) => {
        g.fillStyle = c;
        g.beginPath();
        g.ellipse(x, y + dy, w * f, 4.2 * k * f, 0, 0, TAU);
        g.ellipse(x + w * 0.35, y - 4 * k + dy, w * 0.5 * f, 3.4 * k * f, 0, 0, TAU);
        g.fill();
      });
    }
    const scene = () => {
      range(g, 138 * k, 150 * k, 4, "#eda894", "#b9839f", "#fff3df", "#dcb4c0");
      range(g, 84 * k, 104 * k, 9, "#b97c94", "#8b6491");
      // Mist pooling under the peaks.
      const mist = g.createLinearGradient(0, wl - 58 * k, 0, wl);
      mist.addColorStop(0, "rgba(255,206,164,0)");
      mist.addColorStop(1, "rgba(255,206,164,.72)");
      g.fillStyle = mist;
      g.fillRect(-PAD, wl - 58 * k, W + PAD * 2, 58 * k);
      for (let i = 0, x = -PAD; x < W + PAD; x += (7 + rnd(i, 21) * 8) * k, i++) fir(g, x, wl, (17 + rnd(i, 22) * 20) * k * (0.6 + 0.5 * Math.abs(Math.sin(x / 210))), "#8a6290", i);
      for (let i = 0, x = -PAD; x < W + PAD; x += (9 + rnd(i, 31) * 13) * k, i++) {
        const up = (wl - shore(x)) / (16 * k);
        if (up > 0.3 && Math.abs(x - cabinX - 4 * k) > 66 * k) fir(g, x, shore(x) + 4 * k, (34 + rnd(i, 32) * 42) * k * Math.min(1, 0.45 + up * 0.7), i % 3 ? "#473d68" : "#564474", i);
      }
      land(g, W, wl + 1, shore, "#3b3459");
      cabin(g, cabinX, shore(cabinX) + 2 * k);
    };
    scene();
    g.save();
    g.beginPath();
    g.rect(-PAD, wl, W + PAD * 2, H);
    g.clip();
    g.globalAlpha = 0.42;
    g.translate(0, wl * 2);
    g.scale(1, -1);
    scene();
    g.restore();
    // The reflection sinks into deep water.
    const deep = g.createLinearGradient(0, wl, 0, H);
    deep.addColorStop(0, "rgba(60,62,110,.06)");
    deep.addColorStop(1, "rgba(34,48,84,.82)");
    g.fillStyle = deep;
    g.fillRect(-PAD, wl, W + PAD * 2, H - wl);
    line(g, "rgba(255,236,205,.55)", 1.2, [-PAD, wl + 0.5], [W + PAD, wl + 0.5]);
  });

  /* The jetty and what was left on it. */
  const jx = W * (wide ? 0.545 : 0.47);
  const jy = H * 0.745;
  const X = (a) => jx + a * k;
  const Y = (b) => jy - b * k;
  const poles = wide ? [-36, 232, 500, 768] : [-36, 232];
  const sag = (a, b, u) => [a + (b - a) * u, 104 - 26 * 4 * u * (1 - u)];
  const bulbs = [];
  poles.slice(1).forEach((b, i) => [0.12, 0.27, 0.42, 0.58, 0.73, 0.88].forEach((u) => bulbs.push(sag(poles[i], b, u))));
  // A wooden garden chair from the side, looking out over the water.
  const chair = (g, x, s, lit, mid, dark) => {
    const p = (a, b) => [X(x + a * s), Y(6 + b * s)];
    line(g, dark, 0.1 * s * k, p(0.26, 0), p(0.1, 0.42));
    line(g, dark, 0.13 * s * k, p(0.2, 0.2), p(0.5, 0.98));
    line(g, mid, 0.13 * s * k, p(0.14, 0.18), p(0.44, 1));
    line(g, lit, 0.03 * s * k, p(0.09, 0.2), p(0.39, 1.01));
    line(g, mid, 0.12 * s * k, p(-0.42, 0.4), p(0.46, 0.07));
    line(g, lit, 0.03 * s * k, p(-0.42, 0.45), p(0.14, 0.215));
    line(g, mid, 0.1 * s * k, p(-0.36, 0), p(-0.36, 0.56));
    line(g, lit, 0.03 * s * k, p(-0.395, 0), p(-0.395, 0.56));
    line(g, mid, 0.09 * s * k, p(-0.5, 0.6), p(0.36, 0.6));
    line(g, lit, 0.03 * s * k, p(-0.5, 0.64), p(0.36, 0.64));
  };
  const jetty = strip(W, H, Y(112), (g) => {
    g.lineCap = "butt";
    // Its reflection, then the far posts, the deck and the near posts.
    const under = g.createLinearGradient(0, jy, 0, jy + 52 * k);
    under.addColorStop(0, "rgba(38,30,62,.62)");
    under.addColorStop(1, "rgba(38,30,62,0)");
    g.fillStyle = under;
    g.fillRect(X(-42), jy, W + PAD - X(-42), 52 * k);
    for (let a = -8; X(a) < W + PAD; a += 67) poly(g, "#3a2c48", [X(a), jy], [X(a + 6), jy], [X(a + 6), jy + 34 * k], [X(a), jy + 34 * k]);
    poly(g, "#d59a6c", [X(-44), Y(6)], [W + PAD, Y(6)], [W + PAD, Y(-1)], [X(-48), Y(-1)]);
    poly(g, "#f3c48d", [X(-44), Y(6)], [W + PAD, Y(6)], [W + PAD, Y(4.4)], [X(-45), Y(4.4)]);
    poly(g, "#74495a", [X(-48), Y(-1)], [W + PAD, Y(-1)], [W + PAD, Y(-10)], [X(-48), Y(-10)]);
    g.fillStyle = "rgba(66,38,58,.55)";
    for (let a = -36; X(a) < W + PAD; a += 13) g.fillRect(X(a), Y(6), 1.1 * k, 7 * k);
    for (let a = -40; X(a) < W + PAD; a += 67) {
      poly(g, "#5a3a50", [X(a), Y(13)], [X(a + 9), Y(13)], [X(a + 9), H], [X(a), H]);
      poly(g, "#c98a68", [X(a), Y(13)], [X(a + 2.4), Y(13)], [X(a + 2.4), Y(-34)], [X(a), Y(-34)]);
      poly(g, "#e3ab7c", [X(a - 1), Y(15)], [X(a + 10), Y(15)], [X(a + 10), Y(12)], [X(a - 1), Y(12)]);
    }
    // Poles and their string of lights.
    poles.forEach((a) => {
      poly(g, "#5a3a50", [X(a - 2), Y(0)], [X(a - 2), Y(108)], [X(a + 2.4), Y(108)], [X(a + 2.4), Y(0)]);
      line(g, "#e3ab7c", 1.1 * k, [X(a - 1.6), Y(6)], [X(a - 1.6), Y(108)]);
    });
    poles.slice(1).forEach((b, i) => line(g, "#4b3550", 1.2 * k, ...Array.from({ length: 21 }, (_, j) => sag(poles[i], b, j / 20)).map(([a, c]) => [X(a), Y(c)])));
    // The big chair with a straw hat on it; the small one with a cap.
    chair(g, 38, 62, "#9fe5d8", "#2f9c93", "#1d6a70");
    chair(g, 118, 43, "#ffc2a8", "#e8664f", "#a83f4c");
    g.save();
    g.translate(X(67), Y(70));
    g.rotate(0.32);
    g.fillStyle = "#c98f45";
    g.beginPath();
    g.ellipse(0, 0, 17 * k, 4.2 * k, 0, 0, TAU);
    g.fill();
    g.fillStyle = "#f2cb7a";
    g.beginPath();
    g.ellipse(0, -1.2 * k, 17 * k, 3.6 * k, 0, 0, TAU);
    g.fill();
    g.beginPath();
    g.moveTo(-9 * k, -1 * k);
    g.bezierCurveTo(-8 * k, -14 * k, 8 * k, -14 * k, 9 * k, -1 * k);
    g.fill();
    g.fillStyle = "#b8463f";
    g.fillRect(-9 * k, -4.4 * k, 18 * k, 3 * k);
    g.restore();
    g.save();
    g.translate(X(138), Y(50));
    g.rotate(0.3);
    g.fillStyle = "#3f78c9";
    g.beginPath();
    g.arc(0, 0, 7.5 * k, Math.PI, TAU);
    g.fill();
    g.fillStyle = "#2c5596";
    g.fillRect(-15 * k, -1.6 * k, 16 * k, 2.6 * k);
    g.fillStyle = "#8fb8f0";
    g.fillRect(-1 * k, -8.6 * k, 2 * k, 1.8 * k);
    g.restore();
    // A crate between them with two mugs, one of each size.
    poly(g, "#a06a4c", [X(77), Y(6)], [X(77), Y(24)], [X(97), Y(24)], [X(97), Y(6)]);
    [11.5, 17.5].forEach((b) => line(g, "#6f4440", 1.2 * k, [X(77), Y(b)], [X(97), Y(b)]));
    line(g, "#e9b380", 1.6 * k, [X(76), Y(24)], [X(98), Y(24)]);
    [[80, 8, 9, "#fff3dc"], [90.5, 5.4, 6, "#ffd05e"]].forEach(([a, w, h, c]) => {
      g.fillStyle = c;
      g.fillRect(X(a), Y(24.6 + h), w * k, h * k);
      g.strokeStyle = c;
      g.lineWidth = 1.4 * k;
      g.beginPath();
      g.arc(X(a + w), Y(24.6 + h / 2), h * 0.28 * k, -Math.PI / 2, Math.PI / 2);
      g.stroke();
    });
    // Tackle box, open to show its trays.
    poly(g, "#c4453f", [X(152), Y(6)], [X(152), Y(20)], [X(184), Y(20)], [X(184), Y(6)]);
    poly(g, "#e86a55", [X(150), Y(22)], [X(150), Y(18.5)], [X(186), Y(18.5)], [X(186), Y(22)]);
    poly(g, "#8f2f3c", [X(155), Y(22)], [X(160), Y(35)], [X(188), Y(35)], [X(184), Y(22)]);
    poly(g, "#ffd98a", [X(165), Y(16)], [X(165), Y(12)], [X(171), Y(12)], [X(171), Y(16)]);
    ["#ffe38a", "#7fe0d0", "#ffffff", "#ff9f7f"].forEach((c, i) => disc(g, c, X(160 + i * 6.4), Y(23.5), 1.9 * k));
    // Wellingtons: a large pair and a little pair.
    const boot = (x, s, c, hi) => {
      poly(g, c, [X(x), Y(6)], [X(x), Y(6 + 24 * s)], [X(x + 10 * s), Y(6 + 24 * s)], [X(x + 10 * s), Y(6)]);
      g.beginPath();
      g.ellipse(X(x - 1 * s), Y(6 + 4 * s), 8 * s * k, 4.6 * s * k, 0, Math.PI, TAU);
      g.fill();
      g.fillRect(X(x - 9 * s), Y(6 + 4.2 * s), 19 * s * k, 4.2 * s * k);
      poly(g, hi, [X(x), Y(6 + 24 * s)], [X(x), Y(6 + 20.5 * s)], [X(x + 10 * s), Y(6 + 20.5 * s)], [X(x + 10 * s), Y(6 + 24 * s)]);
    };
    boot(208, 1, "#2f6b58", "#7cc6a2");
    boot(217, 1, "#3a8069", "#9adbb9");
    boot(243, 0.64, "#d99b2b", "#ffe08a");
    boot(249, 0.64, "#f0b53c", "#fff0b5");
    // Rod rests at the end of the deck.
    line(g, "#4b3550", 2 * k, [X(-28), Y(4)], [X(-28), Y(20)]);
    line(g, "#4b3550", 2 * k, [X(-14), Y(4)], [X(-14), Y(16)]);
  });

  /* The rowing boat, with its reflection. */
  const bw = (wide ? 150 : 104) * k;
  const boat = sprite(bw + 24 * k, bw * 0.5, (g) => {
    const s = bw / 150;
    g.translate(12 * k + bw / 2, bw * 0.3);
    const hull = (top, c) => {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(-75 * s, (-14 + top) * s);
      g.quadraticCurveTo(0, (4 + top * 0.6) * s, 75 * s, (-17 + top) * s);
      g.quadraticCurveTo(66 * s, 16 * s, 48 * s, 19 * s);
      g.lineTo(-52 * s, 19 * s);
      g.quadraticCurveTo(-68 * s, 12 * s, -75 * s, (-14 + top) * s);
      g.fill();
    };
    // Far side, oars, then the near side.
    g.fillStyle = "#5c3546";
    g.beginPath();
    g.moveTo(-75 * s, -14 * s);
    g.quadraticCurveTo(0, -12 * s, 75 * s, -17 * s);
    g.quadraticCurveTo(0, 8 * s, -75 * s, -14 * s);
    g.fill();
    g.lineCap = "round";
    line(g, "#e9b380", 3 * s, [-46 * s, -4 * s], [54 * s, -25 * s]);
    line(g, "#fbe0b4", 6.5 * s, [56 * s, -25.4 * s], [70 * s, -28.5 * s]);
    hull(0, "#f7e3c2");
    hull(5, "#2f9c93");
    hull(13, "#1f6f74");
    g.fillStyle = "#fff6e0";
    g.font = `700 ${Math.round(11 * s)}px sans-serif`;
    g.textAlign = "center";
    g.fillText("DAD", 48 * s, 8.5 * s);
  });
  const bx = wide ? jx - 250 * k : W * 0.24;
  const by = wl + (wide ? 50 : 46) * k;

  // Reeds frame the corners and leave the middle open.
  const reeds = Array.from({ length: Math.round(W / 15) }, (_, i) => {
    const u = rnd(i, 2);
    const left = rnd(i, 1) < 0.6;
    const f = left ? u ** 1.5 * (wide ? 0.27 : 0.3) : 1 - u ** 1.5 * 0.13;
    return { x: f * W, h: (30 + rnd(i, 3) * 74) * k * (1.1 - u * 0.5), ph: rnd(i, 4) * 6, tail: rnd(i, 5) < 0.34, push: 0, near: rnd(i, 6) < 0.55 };
  }).sort((a, b) => a.near - b.near);
  const glow = glowSprite(40, "255,205,120", 0.62);
  const puff = glowSprite(16, "255,238,226", 0.62);
  const ripples = [];
  return (ctx, t, dt, m) => {
    const far = -m.p * 6;
    back(ctx, far);
    // Chimney smoke and the windows' glow.
    const s = wide ? 1 : 0.86;
    const top = shore(cabinX) + 2 * k - 78 * s * k;
    for (let i = 0; i < 7; i++) {
      const u = (t * 0.07 + i / 7) % 1;
      ctx.globalAlpha = Math.min(1, u * 6) * (1 - u) * 0.9;
      put(ctx, puff, cabinX + far + (39 * s + Math.sin(u * 5 + t * 0.3) * 6 + u * 34) * k, top - u * 62 * k, (0.35 + u * 1.15) * k);
    }
    ctx.globalAlpha = 0.5 + 0.08 * Math.sin(t * 2.3);
    put(ctx, glow, cabinX + far + 28 * s * k, top + 63 * s * k, 1.3 * k);
    ctx.globalAlpha = 1;
    // The sun's path on the water, and passing glints.
    for (let i = 0; i < 30; i++) {
      const u = i / 30;
      const w = (22 + u * 96) * k * (0.6 + 0.4 * Math.sin(t * 1.7 + i * 1.9));
      ctx.fillStyle = `rgba(255,238,190,${0.72 * (1 - u)})`;
      ctx.beginPath();
      ctx.ellipse(sx + far + Math.sin(t * 1.1 + i * 1.3) * 9 * k, wl + 3 + u * (H - wl), w / 2, (0.7 + u * 1.5) * k, 0, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255,226,205,.26)";
    ctx.beginPath();
    for (let i = 0; i < W / 16; i++) {
      const u = rnd(i, 7) ** 0.7;
      const x = ((rnd(i, 8) * W + t * 7 * (0.3 + u)) % (W + 80)) - 40;
      const rx = (6 + u * 22) * k * (0.5 + 0.5 * Math.sin(t + i * 2));
      const y = wl + 5 + u * (H - wl);
      ctx.moveTo(x + rx, y);
      ctx.ellipse(x, y, rx, 0.5 + u * 0.7, 0, 0, TAU);
    }
    ctx.fill();

    const dx = -m.p * 12;
    // Floats: a red one on Dad's line, a small yellow one on the other.
    const floats = [[jx - (wide ? 196 : 168) * k + dx, H * 0.875 + Math.sin(t * 1.5) * 1.5, 1, "#e5533d"], [jx - 104 * k + dx, H * 0.925 + Math.sin(t * 1.8 + 2) * 1.3, 0.78, "#ffce4f"]];
    floats.forEach(([x, y], i) => {
      if (Math.floor(t / 2.8 + i / 2) !== Math.floor((t - dt) / 2.8 + i / 2)) ripples.push([x, y, 0]);
    });
    if (m.in && m.y > wl && Math.abs(m.v) > 5 && ripples.length < 26) ripples.push([m.x, m.y, 0]);
    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r[2] += dt;
      if (r[2] > 2.4) {
        ripples.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = `rgba(255,236,215,${0.5 * (1 - r[2] / 2.4)})`;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(r[0], r[1], 4 + r[2] * 28 * k, 1.4 + r[2] * 7 * k, 0, 0, TAU);
      ctx.stroke();
    }
    // Every so often a fish jumps.
    const leap = (t % 9) - 6.5;
    if (leap > 0 && leap < 1) {
      const px = W * (wide ? 0.3 : 0.66) + leap * 58 * k;
      const wy = H * (wide ? 0.86 : 0.68);
      const py = wy - Math.sin(leap * Math.PI) * 44 * k;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-0.9 + leap * 1.9);
      ctx.fillStyle = "#4b5f94";
      ctx.beginPath();
      ctx.ellipse(0, 0, 13 * k, 5 * k, 0, 0, TAU);
      ctx.moveTo(-10 * k, 0);
      ctx.lineTo(-21 * k, -7 * k);
      ctx.lineTo(-18 * k, 0);
      ctx.lineTo(-21 * k, 7 * k);
      ctx.fill();
      ctx.fillStyle = "#ffd9b8";
      ctx.beginPath();
      ctx.ellipse(1 * k, 1.8 * k, 10 * k, 2.4 * k, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
      if (leap > 0.96 || leap < dt) ripples.push([px, wy, 0]);
    }

    // The boat rocks at its mooring.
    const rock = Math.sin(t * 0.9) * 0.018;
    const bob = Math.sin(t * 1.2) * 1.6 * k;
    const wet = bw * 0.1; // hull below the water
    ctx.save();
    ctx.translate(bx + dx * 0.7, by + bw * 0.1);
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.scale(1, -0.7);
    ctx.rotate(-rock);
    ctx.drawImage(boat.cv, 0, 0, boat.cv.width, boat.cv.height * 0.84, -boat.w / 2, -boat.h * 0.84 - bob * 0.5, boat.w, boat.h * 0.84);
    ctx.restore();
    ctx.rotate(rock);
    ctx.drawImage(boat.cv, 0, 0, boat.cv.width, boat.cv.height * 0.84, -boat.w / 2, -boat.h * 0.84 + bob * 0.4, boat.w, boat.h * 0.84);
    ctx.restore();
    ctx.strokeStyle = "#e6c39c";
    ctx.lineWidth = 1.3 * k;
    ctx.beginPath();
    ctx.moveTo(bx + dx * 0.7 + bw * 0.48, by - wet * 1.6 + bob * 0.4);
    ctx.quadraticCurveTo((bx + bw / 2 + jx) / 2, by + 34 * k, jx - 40 * k + dx, jy - 8 * k);
    ctx.stroke();

    jetty(ctx, dx);
    bulbs.forEach(([a, b], i) => {
      const x = X(a) + dx;
      const y = Y(b - 4);
      ctx.globalAlpha = 0.72 + 0.28 * Math.sin(t * 1.6 + i * 2.1);
      put(ctx, glow, x, y, 0.55 * k);
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#fff0bd";
      ctx.beginPath();
      dot(ctx, x, y, 2.5 * k);
      ctx.fill();
    });
    // Two rods, tips nodding.
    floats.forEach(([fx, fy, z, color], i) => {
      const nod = Math.sin(t * 1.5 + i * 2) * 1.6;
      const ax = X(i ? -2 : -8) + dx;
      const ay = Y(i ? 9 : 10);
      const tx = X(i ? -74 : -142) + dx;
      const ty = Y(i ? 66 : 84) + nod;
      const cx = ax + (tx - ax) * 0.55;
      const cy = ay + (ty - ay) * 0.78;
      ctx.lineCap = "round";
      ctx.strokeStyle = i ? "#a83f4c" : "#3b2c4a";
      ctx.lineWidth = 2.3 * z * k;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(cx, cy, tx, ty);
      ctx.stroke();
      ctx.strokeStyle = "#e3ab7c";
      ctx.lineWidth = 4 * z * k;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax + (cx - ax) * 0.2, ay + (cy - ay) * 0.2);
      ctx.stroke();
      ctx.fillStyle = "#f3d9b0";
      ctx.beginPath();
      dot(ctx, ax + (cx - ax) * 0.3, ay + (cy - ay) * 0.3 + 4 * k, 3.8 * z * k);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,240,222,.6)";
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.quadraticCurveTo(tx - 6 * k, (ty + fy) / 2, fx, fy - 5 * k);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      dot(ctx, fx, fy - 3 * k, 4.2 * z * k);
      ctx.fill();
      ctx.fillStyle = "#fff6e6";
      ctx.beginPath();
      ctx.arc(fx, fy - 3 * k, 4.2 * z * k, 0, Math.PI);
      ctx.fill();
    });

    // Reeds: the far ones, then the near, each a single path for stems and tails.
    for (const near of [false, true]) {
      const tails = new Path2D();
      ctx.fillStyle = near ? INK : "#35365c";
      ctx.beginPath();
      for (const r of reeds) {
        if (r.near !== near) continue;
        const d = r.x - m.x;
        const want = m.in && Math.abs(d) < 80 ? Math.sign(d || 1) * (1 - Math.abs(d) / 80) * 34 * k : 0;
        r.push += (want - r.push) * Math.min(1, dt * 6);
        const b = Math.sin(t * 1.1 + r.ph + r.x * 0.01) * r.h * 0.07 + r.push + 6;
        const tx = r.x + b;
        const ty = H - r.h;
        ctx.moveTo(r.x + 2.2 * k, H + 2);
        ctx.quadraticCurveTo(r.x + 2 * k, H - r.h * 0.5, tx, ty);
        ctx.quadraticCurveTo(r.x - k, H - r.h * 0.6, r.x - 2.2 * k, H + 2);
        // A long leaf folding over.
        ctx.moveTo(r.x + 1.6 * k, H + 2);
        ctx.quadraticCurveTo(r.x - 3 * k, H - r.h * 0.4, r.x - 15 * k + b, H - r.h * 0.56);
        ctx.quadraticCurveTo(r.x - 5 * k, H - r.h * 0.5, r.x - 1.6 * k, H + 2);
        if (!r.tail) continue;
        const cx = tx - b * 0.07;
        tails.moveTo(cx + 3.1 * k, ty + 9 * k);
        tails.ellipse(cx, ty + 9 * k, 3.1 * k, 11 * k, b * 0.006, 0, TAU);
      }
      ctx.fill();
      ctx.fillStyle = near ? "#5b3546" : "#6d4a68";
      ctx.fill(tails);
    }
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
