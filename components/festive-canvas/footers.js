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
      const h = (row.lo + rnd(i, ri + 30) * (row.hi - row.lo)) * k * (row.shape ? row.shape(x) : 1);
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
  const drawRow = (ctx, row, ri, t, dt, m) => {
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
  };
  // Each row's own picture, for `turns`.
  const top = Math.floor(H - 160 * k);
  const views = extras.turns ? built.map(() => sprite(W, H - top, (g) => g.translate(0, -top))) : [];
  const since = built.map(() => 0);
  let turn = -1;
  let shown = false;
  return (ctx, t, dt, m) => {
    back?.(ctx, -m.p * 8);
    if (extras.turns) {
      // One row is redrawn each frame, in turn; the others are shown as they were.
      turn = (turn + 1) % built.length;
      built.forEach((row, ri) => {
        since[ri] += dt;
        if (!shown || ri === turn) {
          const g = views[ri].cv.getContext("2d");
          g.clearRect(0, 0, W, H);
          drawRow(g, row, ri, t, since[ri], m);
          since[ri] = 0;
        }
        ctx.drawImage(views[ri].cv, 0, top, W, H - top);
      });
      shown = true;
    } else
      built.forEach((row, ri) => {
        drawRow(ctx, row, ri, t, dt, m);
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

// Easter: the bunnies' egg works. A burrow in the hill, one giant egg half
// painted, and a tree hung with the finished ones.
const EGG_PAL = [["#c9c6f7", "#7d74e0", "#ffffff"], ["#fbeb9a", "#e0882b", "#ffffff"], ["#fbd0e0", "#dd4f86", "#fff3c0"], ["#b6f0e0", "#16927f", "#ffffff"], ["#fbd3b4", "#d9603c", "#ffffff"], ["#cfe6fb", "#3d7fc0", "#ffe58a"]];
const eggPath = (g, w, h) => {
  g.beginPath();
  g.moveTo(w / 2, 1);
  g.bezierCurveTo(w * 0.86, 1, w - 1, h * 0.45, w - 1, h * 0.63);
  g.bezierCurveTo(w - 1, h * 0.9, w * 0.72, h - 1, w / 2, h - 1);
  g.bezierCurveTo(w * 0.28, h - 1, 1, h * 0.9, 1, h * 0.63);
  g.bezierCurveTo(1, h * 0.45, w * 0.14, 1, w / 2, 1);
};
// A painted egg, its top left corner at (0, 0), w wide and 1.3 w tall.
function egg(g, w, [c, d, e], kind, part) {
  const h = w * 1.3;
  g.save();
  eggPath(g, w, h);
  g.clip();
  g.fillStyle = part ? "#fffaf0" : c;
  g.fillRect(0, 0, w, h);
  g.save();
  if (part) part();
  g.fillStyle = c;
  g.fillRect(0, 0, w, h);
  const bow = (x) => Math.sin(x * Math.PI) * h * 0.045;
  const band = (y, th, col) => { g.strokeStyle = col; g.lineWidth = th; g.beginPath(); g.moveTo(-2, y); g.quadraticCurveTo(w / 2, y + h * 0.09, w + 2, y); g.stroke(); };
  const zig = (y, amp, col) => { g.strokeStyle = col; g.lineWidth = h * 0.03; g.lineJoin = "round"; g.beginPath(); for (let i = 0; i <= 10; i++) g.lineTo((i / 10) * w, y + (i % 2 ? amp : -amp) + bow(i / 10)); g.stroke(); };
  const dots = (y, r, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 7; i++) dot(g, w * (0.06 + i * 0.147), y + bow(i / 6), r); g.fill(); };
  const buds = (y, s) => { for (let i = 0; i < 5; i++) { g.save(); g.translate(w * (0.1 + i * 0.2), y + bow(i / 4)); g.fillStyle = e; petals(g, 5, w * 0.032 * s, w * 0.042 * s, w * 0.045 * s); disc(g, d, 0, 0, w * 0.026 * s); g.restore(); } };
  if (kind === 0) { band(h * 0.3, h * 0.05, d); zig(h * 0.46, h * 0.045, d); dots(h * 0.59, h * 0.026, e); band(h * 0.7, h * 0.07, d); dots(h * 0.82, h * 0.022, d); }
  if (kind === 1) { dots(h * 0.24, h * 0.028, d); band(h * 0.37, h * 0.12, e); zig(h * 0.37, h * 0.032, d); dots(h * 0.53, h * 0.035, d); band(h * 0.68, h * 0.12, e); zig(h * 0.68, h * 0.032, d); }
  if (kind === 2) { buds(h * 0.28, 1.25); band(h * 0.43, h * 0.03, d); buds(h * 0.55, 1.4); band(h * 0.7, h * 0.03, d); buds(h * 0.82, 1.1); }
  if (kind === 3) { dots(h * 0.15, h * 0.018, d); band(h * 0.24, h * 0.05, d); band(h * 0.28, h * 0.016, e); buds(h * 0.37, 1.2); band(h * 0.47, h * 0.014, d); zig(h * 0.54, h * 0.028, "#2aa79b"); dots(h * 0.605, h * 0.016, "#f6c445"); band(h * 0.68, h * 0.07, "#8d82e6"); dots(h * 0.68, h * 0.016, "#ffffff"); band(h * 0.74, h * 0.016, "#f6c445"); buds(h * 0.84, 1); }
  g.restore();
  g.fillStyle = "rgba(60,20,80,.13)";
  g.beginPath();
  g.rect(0, 0, w, h);
  g.ellipse(w * 0.4, h * 0.44, w * 0.52, h * 0.52, 0, 0, TAU, true);
  g.fill("evenodd");
  g.fillStyle = "rgba(255,255,255,.5)";
  g.beginPath();
  g.ellipse(w * 0.3, h * 0.27, w * 0.07, h * 0.1, 0.4, 0, TAU);
  g.fill();
  g.restore();
}
// A bunny, feet at (0, 0), about 92 tall with its ears, facing right.
// arms: where each paw reaches, from the shoulder.
function bunny(g, s, { fur = "#f3e6da", dark = "#dcc8b8", cloth = "#4fb3a8", trim = "#2f8f86", flip, arms = [[13, 6], [-9, 9]], hold, ear = 0.1, headOnly }) {
  const oval = (c, x, y, rx, ry, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, TAU); g.fill(); };
  g.save();
  g.scale(flip ? -s : s, s);
  const limb = (c, [x, y], from) => { line(g, c, 6.4, from, [from[0] + x * 0.5 + 1, from[1] + y * 0.5 + 3], [from[0] + x, from[1] + y]); disc(g, c, from[0] + x, from[1] + y, 3.9); };
  if (!headOnly) {
    disc(g, "#ffffff", -13, -11, 6.4);
    limb(dark, arms[1], [-5, -31]);
    oval(dark, -6, -2.4, 9.4, 3.8);
    oval(fur, 0, -19, 14, 18.5);
    // Dungarees.
    g.save();
    g.beginPath();
    g.ellipse(0, -19, 14.2, 18.7, 0, 0, TAU);
    g.clip();
    g.fillStyle = cloth;
    g.fillRect(-16, -21, 32, 24);
    g.fillStyle = trim;
    g.fillRect(-16, -22, 32, 2.6);
    poly(g, cloth, [-4, -21], [11, -21], [10, -33], [-2, -33]);
    line(g, cloth, 3, [-1, -32], [-6, -40]);
    line(g, cloth, 3, [9, -32], [9, -40]);
    oval("rgba(0,0,0,.09)", -10, -12, 8, 18);
    g.restore();
    disc(g, "#ffd873", 0, -30.6, 1.3);
    disc(g, "#ffd873", 8, -30.6, 1.3);
    oval(fur, 7, -2.6, 10, 4);
    oval("#f6bccb", 12.6, -2, 3, 1.8);
  }
  // Ears, then the head.
  [[-5, -0.14 - ear, dark], [4, 0.16 + ear * 0.5, fur]].forEach(([x, a, c]) => {
    g.save();
    g.translate(x, -58);
    g.rotate(a);
    oval(c, 0, -17, 5.2, 18.5);
    oval("#f6b3c6", 0.3, -15.6, 2.7, 13.8);
    g.restore();
  });
  oval(fur, 0, -48, 15, 13.4);
  oval("#fffaf4", 5, -43, 8.4, 6.2);
  oval("rgba(244,140,165,.5)", -5, -43.6, 3.4, 2.4);
  oval("rgba(244,140,165,.5)", 13, -44, 2.6, 2.2);
  [-0.4, 9].forEach((x) => { oval("#2b2a33", x, -50, 2, 2.7); disc(g, "#ffffff", x + 0.7, -51.1, 0.8); });
  oval("#e87f9c", 5, -45.8, 2.1, 1.5);
  g.strokeStyle = "#a9788a";
  g.lineWidth = 0.9;
  g.beginPath();
  g.arc(3.2, -43.6, 1.9, 0.1, 2.6);
  g.moveTo(8.7, -43.4);
  g.arc(6.8, -43.6, 1.9, 0.5, 3);
  g.stroke();
  if (!headOnly) {
    hold?.(g, [5 + arms[0][0], -31 + arms[0][1]]);
    limb(fur, arms[0], [5, -31]);
  }
  g.restore();
}
function chick(g, x, y, s, flip) {
  g.save();
  g.translate(x, y);
  g.scale(flip ? -s : s, s);
  line(g, "#e8912d", 1.5, [-2, -3], [-2, 1], [1, 1]);
  line(g, "#e8912d", 1.5, [3, -3], [3, 1], [6, 1]);
  disc(g, "#fbd84f", 0, -9, 8);
  disc(g, "#fde47e", 4, -18, 6);
  g.fillStyle = "#f0bd32";
  g.beginPath();
  g.ellipse(-3, -9, 4.6, 3.2, 0.5, 0, TAU);
  g.fill();
  poly(g, "#f08a2c", [9.4, -19.6], [13.6, -17.6], [9.4, -16]);
  disc(g, "#2b2a33", 6, -19.4, 1.1);
  line(g, "#f0bd32", 1.3, [3, -24], [2, -27]);
  g.restore();
}
// A wicker basket of eggs, its foot at (0, 0).
function basket(g, s) {
  g.save();
  g.scale(s, s);
  g.strokeStyle = "#a9713d";
  g.lineWidth = 3.4;
  g.beginPath();
  g.ellipse(0, -27, 25, 31, 0, Math.PI, 0);
  g.stroke();
  [[-18, -38, 0, 0], [-4, -43, 2, 2], [10, -40, 3, 1], [-11, -35, 5, 1], [4, -35, 4, 0], [-26, -34, 1, 2], [17, -34, 0, 2]].forEach(([x, y, p, q]) => { g.save(); g.translate(x, y); egg(g, 15, EGG_PAL[p], q); g.restore(); });
  poly(g, "#d39a5a", [-29, -25], [29, -25], [22, 0], [-22, 0]);
  for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) { g.fillStyle = (r + i) % 2 ? "#b97d42" : "#e6b577"; const w = 52 - r * 3.6; g.beginPath(); g.roundRect(-w / 2 + (i * w) / 8 + 0.5, -23 + r * 5.9, w / 8 - 1, 4.8, 1.6); g.fill(); }
  g.fillStyle = "#a9713d";
  g.beginPath();
  g.roundRect(-31, -28, 62, 5, 2.5);
  g.fill();
  g.restore();
}

function easterMeadow(W, H, k, still) {
  const wide = W > 700;
  const roomy = W > 1000 * k; // tablets skip a few things
  const gy = H * 0.76;
  const bx = W * (wide ? 0.17 : -0.3); // the burrow
  const ex = W * (wide ? 0.475 : 0.34); // the giant egg
  const tx = W * (wide ? 0.82 : 0.88); // the egg tree
  const big = 104 * k;
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.28, "#e2f1fb"], [0.55, "#f6f3e4"], [0.78, "#fde6dc"]]);
    // A faint rainbow behind the hills.
    g.globalAlpha = 0.5;
    ["#f7b0bd", "#fbd0a0", "#fbeb9a", "#bfe8bd", "#b5daf5", "#cfc4f5"].forEach((c, i) => { g.strokeStyle = c; g.lineWidth = 7.4 * k; g.beginPath(); g.arc(W * (wide ? 0.655 : 0.6), H * 0.86, (196 - i * 7.2) * k, Math.PI, 0); g.stroke(); });
    g.globalAlpha = 1;
    [[0.06, 0.24, 84], [0.35, 0.2, 100], [0.6, 0.3, 64], [0.93, 0.19, 92]].forEach(([f, y, w]) => {
      for (const [c, dy] of [["#d5e6f3", 3], ["#ffffff", 0]]) { g.fillStyle = c; g.beginPath(); [[0, 0, 0.17], [-0.24, 0.05, 0.11], [0.24, 0.04, 0.13]].forEach(([ox, oy, r]) => dot(g, W * f + ox * w * k, H * y + (oy * w + dy) * k, r * w * k)); g.roundRect(W * f - w * 0.44 * k, H * y + (w * 0.03 + dy) * k, w * 0.88 * k, w * 0.13 * k, w * 0.065 * k); g.fill(); }
    });
    const far = ridge(H * 0.56, 22 * k, 190 * k, 3.4);
    land(g, W, H, far, "#d5ecc6");
    for (let x = -PAD, i = 0; x < W + PAD; i++, x += (30 + rnd(i, 1) * 70) * k) { const r = (7 + rnd(i, 2) * 8) * k; disc(g, "#b3daa6", x, far(x) - r * 0.5, r); disc(g, "#c9e7b9", x - r * 0.25, far(x) - r * 0.75, r * 0.62); }
    // Tulip fields run down the next hill to the lawn, split up by hedges.
    const mid = ridge(H * 0.615, 18 * k, 165 * k, 0.6);
    const slope = g.createLinearGradient(0, H * 0.56, 0, H * 0.75);
    slope.addColorStop(0, "#c3e6ac");
    slope.addColorStop(1, "#86cb7a");
    land(g, W, H, mid, slope);
    const colors = ["#f4a3bf", "#f9d465", "#b9a5ee", "#f58e77", "#ffffff", "#f27ba3"];
    const plot = 150 * k; // one field
    const hedge = (i, v) => i * plot + Math.sin(i * 2.1) * 26 * k + (v - 0.5) * Math.sin(i * 1.7) * 70 * k;
    const fields = Math.ceil((W + PAD * 2) / plot) + 1;
    for (let i = -1; i < fields; i++) for (let r = 0; r < 8; r++) {
      const v = r / 7;
      if (i % 4 === 2) continue; // left as meadow
      for (let x = hedge(i, v) + 9 * k; x < hedge(i + 1, v) - 5 * k; x += (4 + v * 3.4) * k) {
        const top = mid(x);
        const y = top + 5 * k + (H * 0.755 - top) * (v ** 1.35);
        disc(g, "#63b069", x, y + (1.6 + v * 1.8) * k, (1.7 + v * 1.9) * k);
        disc(g, colors[(i * 2 + 9 + (r >> 2)) % 6], x, y, (1.3 + v * 1.7) * k);
      }
    }
    const LEAF = ["#4d9f5f", "#66b56d", "#8ccd80", "#b8e29a"];
    for (let i = 0; i < fields; i++) canopy(g, Array.from({ length: 9 }, (_, j) => { const v = j / 8; const x = hedge(i, v); const top = mid(x); return [x, top + (H * 0.755 - top) * v, (4.5 + v * 5.5 + rnd(i * 9 + j, 4) * 2) * k]; }), ["#5aa968", "#74bd78", "#98d28a"], i, 0);
    const lawn = g.createLinearGradient(0, H * 0.72, 0, H);
    lawn.addColorStop(0, "#9ad982");
    lawn.addColorStop(0.5, "#6fc070");
    lawn.addColorStop(1, "#3b9159");
    land(g, W, H, ridge(H * 0.752, 4 * k, 200 * k, 2), lawn);
    // Shrubs and blossom trees where the fields meet the lawn.
    const shrub = (x, y, w, i) => {
      canopy(g, [[x - w * 0.34, y, w * 0.24], [x + w * 0.32, y + 1, w * 0.22], [x, y - w * 0.14, w * 0.31]], LEAF, i, 1.9 * k);
      for (let j = 0; j < 9; j++) { const a = rnd(j, i + 5) * TAU; disc(g, pick(["#ffffff", "#f7b3cb", "#fbe08a"], i, 6), x + Math.cos(a) * w * 0.42, y - w * 0.1 + Math.sin(a) * w * 0.2, 1.9 * k); }
    };
    const blossom = (x, y, h, tones, i) => { bigTree(g, x, y, h, tones, ["#83604f", "#a98470"], i, 1.9 * k); };
    const PINK = ["#e58fae", "#f3adc5", "#fac9d9", "#fde4ec"];
    const LIME = ["#5fae66", "#7dc479", "#a3d98f", "#c8ecab"];
    const WHITE = ["#d9c9dc", "#eee3ee", "#faf5f8", "#ffffff"];
    (wide ? [[0.015, 92, PINK], [0.05, 70, LIME], [0.325, 88, LIME], [0.36, 72, WHITE], [0.395, 92, PINK], [0.575, 78, LIME], [0.605, 92, WHITE], [0.735, 82, LIME], [0.905, 86, WHITE], [0.945, 98, PINK], [0.985, 74, LIME]] : [[0.02, 76, PINK], [0.58, 84, LIME], [0.66, 70, WHITE]]).forEach(([f, h, c], i) => blossom(W * f, H * 0.765 + (i % 3) * 2 * k, h * k, c, i + 3));
    for (let x = -20 * k, i = 0; x < W + 30 * k; i++, x += (54 + rnd(i, 7) * 46) * k) shrub(x, H * 0.763 + (i % 2) * 3 * k, (34 + rnd(i, 8) * 20) * k, i);
    for (let i = 0; i < W / (6 * k); i++) { const x = -PAD + rnd(i, 21) * (W + PAD * 2); const y = H * (0.77 + rnd(i, 22) * 0.17); [-1, 0, 1].forEach((d) => line(g, i % 2 ? "#57ad62" : "#b0e394", 1.2 * k, [x, y], [x + d * 3 * k, y - (5 + rnd(i, 23) * 4) * k])); }

    const at = (x, y, s, fn) => { g.save(); g.translate(x, y); g.scale(s * k, s * k); fn(); g.restore(); };
    // A neighbour's burrow, further off.
    const nx = W * (wide ? 0.668 : 0.74);
    const ny = H * 0.775;
    at(nx, ny, 0.5, () => {
      const hill = g.createLinearGradient(-60, -110, 90, 0);
      hill.addColorStop(0, "#b4e596");
      hill.addColorStop(1, "#62b46c");
      poly(g, "#8b97a3", [-52, -118], [-42, -118], [-42, -70], [-52, -70]);
      poly(g, "#6d7985", [-56, -123], [-38, -123], [-40, -117], [-54, -117]);
      g.fillStyle = hill;
      g.beginPath();
      g.moveTo(-130, 4);
      g.bezierCurveTo(-106, -14, -96, -100, 0, -104);
      g.bezierCurveTo(96, -100, 106, -14, 130, 4);
      g.fill();
      for (let i = 0; i < 15; i++) { const a = Math.PI * (0.94 + (i / 14) * 1.12); disc(g, i % 2 ? "#d9c8b6" : "#bfab98", Math.cos(a) * 31, -27 + Math.sin(a) * 31, 5.4); }
      disc(g, "#4fb3a8", 0, -27, 27);
      [-14, 0, 14].forEach((x) => line(g, "#3a958b", 1.8, [x, -50], [x, -2]));
      disc(g, "#ffd873", 16, -25, 3);
      [-68, 68].forEach((x) => { disc(g, "#c7b3a0", x, -38, 14); disc(g, "#ffd98c", x, -38, 10); line(g, "#8a5a3a", 2, [x - 10, -38], [x + 10, -38]); line(g, "#8a5a3a", 2, [x, -48], [x, -28]); });
      for (let i = 0; i < 16; i++) disc(g, ["#ffffff", "#f6c445", "#f4a3bf"][i % 3], Math.cos(3.5 + i * 0.16) * 88 * (0.7 + rnd(i, 9) * 0.3), -18 + Math.sin(3.5 + i * 0.16) * 74, 3);
    });
    // One path joins them all: out of the burrow, past the egg, on to the tree.
    const track = (pts, c, grow) => {
      g.fillStyle = c;
      g.beginPath();
      const edge2 = (d) => pts.map(([x, y, w]) => [x, y + d * (w + grow) * k]);
      const run = (p) => p.forEach(([x, y], i) => { if (!i) return g.lineTo(x, y); const [a, b] = p[i - 1]; g.bezierCurveTo((a + x) / 2, b, (a + x) / 2, y, x, y); });
      run(edge2(-1));
      run(edge2(1).reverse());
      g.fill();
    };
    const lane = wide
      ? [[bx - 20 * k, gy + 15 * k, 5], [bx + 70 * k, gy + 31 * k, 7], [(bx + ex) / 2 + 20 * k, gy + 24 * k, 6], [ex, gy + 33 * k, 8], [(ex + tx) / 2, gy + 23 * k, 6], [tx - 40 * k, gy + 31 * k, 7], [W + PAD, gy + 20 * k, 6]]
      : [[-PAD, gy + 22 * k, 6], [ex, gy + 32 * k, 7], [tx - 40 * k, gy + 27 * k, 6], [W + PAD, gy + 31 * k, 6]];
    const spur = (c, q) => { g.fillStyle = c; g.beginPath(); g.moveTo(nx - (9 + q) * k, ny); g.bezierCurveTo(nx - (14 + q) * k, ny + 15 * k, nx - (62 + q) * k, ny + 12 * k, nx - (64 + q) * k, gy + 28 * k); g.lineTo(nx - (34 - q) * k, gy + 28 * k); g.bezierCurveTo(nx - (34 - q) * k, ny + 18 * k, nx + (12 + q) * k, ny + 16 * k, nx + (9 + q) * k, ny); g.fill(); };
    track(lane, "#5dab60", 2.4);
    spur("#5dab60", 2);
    track(lane, "#eadcb8", 0);
    spur("#eadcb8", 0);
    track(lane.map(([x, y, w]) => [x, y - w * 0.3 * k, w * 0.42]), "#f6ecd0", 0);
    for (let i = 0; i < W / (16 * k); i++) { const x = rnd(i, 71) * W; const j = lane.findIndex(([q]) => q > x); if (j < 1) continue; const [a, b] = [lane[j - 1], lane[j]]; const u = (x - a[0]) / (b[0] - a[0]); const e = u * u * (3 - 2 * u); g.fillStyle = i % 2 ? "#d3c196" : "#fffaf0"; g.beginPath(); g.ellipse(x, a[1] + (b[1] - a[1]) * e + (rnd(i, 72) - 0.5) * 8 * k, (1.6 + rnd(i, 73) * 2) * k, 1.1 * k, 0, 0, TAU); g.fill(); }
    // The carrot patch.
    if (roomy) at((bx + ex) / 2 + 30 * k, gy + 6 * k, 1, () => {
      g.fillStyle = "#8f6344";
      g.beginPath();
      g.moveTo(-58, -14);
      g.lineTo(44, -14);
      g.lineTo(58, 10);
      g.lineTo(-74, 10);
      g.fill();
      for (let r = 0; r < 3; r++) {
        const y = -9 + r * 8;
        line(g, "#a97a56", 3.4, [-57 - r * 5, y + 1.6], [44 + r * 5, y + 1.6]);
        for (let i = 0; i < 9; i++) { const x = -54 - r * 4 + i * (12.2 + r); g.fillStyle = "#f58a3c"; g.beginPath(); g.ellipse(x, y, 3.2, 2.6, 0, 0, TAU); g.fill(); [-0.5, 0, 0.5].forEach((d) => line(g, d ? "#3f9a5c" : "#66bb6a", 1.7, [x, y - 1], [x + d * 9, y - 10])); }
      }
      for (let i = 0; i < 9; i++) poly(g, "#ffffff", [-74 + i * 16, -13], [-74 + i * 16, -28], [-71.5 + i * 16, -32], [-69 + i * 16, -28], [-69 + i * 16, -13]);
      g.fillStyle = "#e6ecee";
      g.fillRect(-76, -24, 138, 2.6);
      g.fillRect(-76, -18, 138, 2.6);
    });
    // A barrow of eggs on its way.
    if (roomy) at(W * 0.612, gy + 16 * k, 1, () => {
      g.fillStyle = "rgba(30,90,50,.22)";
      g.beginPath();
      g.ellipse(0, 1, 36, 4, 0, 0, TAU);
      g.fill();
      [[-15, -38, 0, 0], [0, -41, 4, 1], [12, -37, 5, 2], [-7, -33, 1, 2]].forEach(([x, y, p, q]) => { g.save(); g.translate(x, y); egg(g, 15, EGG_PAL[p], q); g.restore(); });
      line(g, "#8a5a34", 3.4, [-44, -24], [-18, -12], [18, -8]);
      line(g, "#8a5a34", 3.4, [-20, -12], [-22, 0]);
      poly(g, "#ec7d6d", [-24, -27], [29, -27], [20, -9], [-17, -9]);
      poly(g, "#cf5f55", [-24, -27], [29, -27], [28, -23], [-22.6, -23]);
      disc(g, "#5b4a3a", 24, -8, 8);
      disc(g, "#d7c3a4", 24, -8, 4.6);
      disc(g, "#5b4a3a", 24, -8, 1.6);
    });
    // The burrow.
    at(bx, gy + 6 * k, 1, () => {
      const hill = g.createLinearGradient(-60, -150, 80, 0);
      hill.addColorStop(0, "#a9e08a");
      hill.addColorStop(0.55, "#79c873");
      hill.addColorStop(1, "#4ea463");
      // Stove pipe.
      poly(g, "#8b97a3", [58, -165], [70, -165], [70, -110], [58, -110]);
      poly(g, "#6d7985", [65, -165], [70, -165], [70, -110], [65, -110]);
      poly(g, "#6d7985", [54, -171], [74, -171], [72, -164], [56, -164]);
      g.fillStyle = hill;
      g.beginPath();
      g.moveTo(-196, 6);
      g.bezierCurveTo(-160, -20, -146, -140, 0, -146);
      g.bezierCurveTo(140, -142, 158, -24, 200, 6);
      g.fill();
      for (let i = 0; i < 70; i++) { const a = Math.PI * (1.06 + rnd(i, 31) * 0.88); const q = 0.45 + rnd(i, 32) * 0.5; const [x, y] = [Math.cos(a) * 150 * q, -4 + Math.sin(a) * 138 * q]; if (Math.abs(x) < 50 && y > -90) continue; [-1, 1].forEach((d) => line(g, i % 2 ? "#c3ec9f" : "#4fa763", 1.4, [x, y], [x + d * 3, y - 7])); if (i % 4 === 0) disc(g, pick(["#ffffff", "#f6c445", "#f4a3bf", "#b9a5ee"], i, 33), x + 5, y - 5, 2.6); }
      const round = (x, y, r) => {
        disc(g, "#b6a08c", x, y, r + 5);
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; disc(g, i % 2 ? "#d9c8b6" : "#c7b3a0", x + Math.cos(a) * (r + 2.6), y + Math.sin(a) * (r + 2.6), 4.6); }
        disc(g, "#ffd98c", x, y, r - 1);
        poly(g, "rgba(255,255,255,.5)", [x - r * 0.6, y - r * 0.3], [x, y - r * 0.75], [x - r * 0.1, y - r * 0.1]);
        line(g, "#8a5a3a", 2.2, [x - r, y], [x + r, y]);
        line(g, "#8a5a3a", 2.2, [x, y - r], [x, y + r]);
      };
      round(-88, -50, 15);
      round(86, -50, 15);
      round(0, -112, 10);
      // Round door, standing open a little, and its step.
      for (let i = 0; i < 17; i++) { const a = Math.PI * (0.94 + (i / 16) * 1.12); disc(g, i % 2 ? "#d9c8b6" : "#bfab98", Math.cos(a) * 41, -36 + Math.sin(a) * 41, 6.6); }
      disc(g, "#5a3a2c", 0, -36, 37);
      g.save();
      g.beginPath();
      dot(g, 0, -36, 35);
      g.clip();
      g.fillStyle = "#ec7d6d";
      g.fillRect(-35, -72, 70, 74);
      for (let x = -28; x < 35; x += 12) line(g, "#cf5f55", 1.6, [x, -72], [x, 2]);
      g.fillStyle = "rgba(255,255,255,.18)";
      g.fillRect(-35, -72, 24, 74);
      g.restore();
      disc(g, "#ffd873", 23, -33, 3.4);
      disc(g, "#fff3d0", 0, -48, 10);
      g.save();
      g.translate(-5.5, -55.6);
      egg(g, 11, EGG_PAL[2], 0);
      g.restore();
      g.fillStyle = "#cdbba9";
      g.beginPath();
      g.ellipse(0, 3, 48, 7, 0, 0, TAU);
      g.fill();
      if (!roomy) return;
      // The sign.
      line(g, "#9a6b43", 5, [142, 14], [142, -42]);
      poly(g, "#e0b07a", [112, -48], [170, -48], [182, -36], [170, -24], [112, -24]);
      poly(g, "#c7935c", [112, -28], [173, -28], [170, -24], [112, -24]);
      g.fillStyle = "#7a4a2a";
      g.font = "800 15px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("EGGS", 142, -37);
    });
    if (wide) [[-188, 34], [-160, 46], [176, 40], [200, 28]].forEach(([x, w], i) => shrub(bx + x * k, gy + 7 * k, w * k, i + 40));
    // The giant egg on its stand: painted from the bottom up, and not done yet.
    const ey = gy + 6 * k - big * 1.3 - 9 * k;
    g.fillStyle = "rgba(30,90,50,.25)";
    g.beginPath();
    g.ellipse(ex, gy + 9 * k, 84 * k, 7 * k, 0, 0, TAU);
    g.fill();
    g.save();
    g.translate(ex - big / 2, ey);
    egg(g, big, ["#fbc4d6", "#e0558b", "#fff7d6"], 3, () => {
      // Fresh paint ends in a wavy edge near the top.
      g.beginPath();
      g.moveTo(-5, big * 1.4);
      g.lineTo(-5, big * 0.5);
      for (let i = 0; i < 8; i++) g.quadraticCurveTo(big * (i + 0.5) * 0.14 - 5, big * (0.5 - i * 0.036 + (i % 2 ? 0.09 : -0.05)), big * (i + 1) * 0.14 - 5, big * (0.48 - i * 0.036));
      g.lineTo(big + 5, big * 1.4);
      g.clip();
    });
    g.restore();
    at(ex, gy + 8 * k, 1, () => {
      poly(g, "#a9713d", [-46, -26], [-36, -28], [-28, 0], [-40, 0]);
      poly(g, "#a9713d", [46, -26], [36, -28], [28, 0], [40, 0]);
      g.fillStyle = "#c98f56";
      g.beginPath();
      g.roundRect(-48, -17, 96, 9, 4);
      g.fill();
      // Ladder, with a painter at the top of it.
      [[-96, 2, -52, -112], [-76, 2, -36, -116]].forEach(([a, b, c, d]) => line(g, "#c98f56", 4, [a, b], [c, d]));
      for (let i = 1; i < 8; i++) { const u = i / 8; line(g, "#a9713d", 3, [-96 + 44 * u, 2 - 114 * u], [-76 + 40 * u, 2 - 118 * u]); }
    });
    at(ex - 62 * k, gy - 66 * k, 0.86, () => bunny(g, 1, { cloth: "#6aa9e0", trim: "#3d7fc0", arms: [[17, -12], [-4, 12]], hold: (q, [x, y]) => { line(q, "#a9713d", 2.6, [x - 5, y + 6], [x + 8, y - 9]); poly(q, "#c5ced5", [x + 6, y - 9], [x + 10, y - 6], [x + 13, y - 11], [x + 10, y - 14]); poly(q, "#e0558b", [x + 10, y - 14], [x + 13, y - 11], [x + 20, y - 21]); } }));
    // Another with a roller, and the pots.
    at(ex + 92 * k, gy + 10 * k, 0.98, () => bunny(g, 1, { flip: true, fur: "#d9b596", dark: "#bd9678", cloth: "#f6c445", trim: "#d99a2e", arms: [[18, -9], [-10, 7]], hold: (q, [x, y]) => { line(q, "#8b97a3", 2.4, [x - 4, y + 9], [x + 4, y - 12], [x + 15, y - 15], [x + 15, y - 22]); q.fillStyle = "#8d82e6"; q.beginPath(); q.roundRect(x + 11, y - 38, 8, 20, 3); q.fill(); } }));
    [[126, "#e0558b", 0], [146, "#2aa79b", 6], [-122, "#8d82e6", 4]].forEach(([x, c, y]) => at(ex + x * k, gy + (10 + y) * k, 1, () => { poly(g, "#cdd6dc", [-9, -17], [9, -17], [8, 0], [-8, 0]); poly(g, "#aab6be", [3, -17], [9, -17], [8, 0], [3, 0]); g.fillStyle = c; g.beginPath(); g.ellipse(0, -17, 9, 3, 0, 0, TAU); g.fill(); poly(g, c, [-8, -17], [-3, -17], [-4, -8], [-6, -6], [-7.4, -9]); g.strokeStyle = "#8b97a3"; g.lineWidth = 1.2; g.beginPath(); g.arc(0, -17, 9, Math.PI, 0); g.stroke(); }));
  });
  // The egg tree: bare twigs just coming into leaf.
  const twigs = [];
  const tree = strip(W, H, H * 0.06, (g) => {
    const s = (wide ? 1 : 0.86) * k;
    const T = (x, y) => [tx + x * s, gy + 10 * k + y * s];
    g.fillStyle = "rgba(30,90,50,.22)";
    g.beginPath();
    g.ellipse(...T(0, 0), 60 * s, 6 * s, 0, 0, TAU);
    g.fill();
    const tips = [];
    const grow = (x, y, a, len, w, n, seed) => {
      const [x2, y2] = [x + Math.cos(a) * len, y + Math.sin(a) * len];
      const bend = (rnd(seed, 41) - 0.5) * len * 0.3;
      for (const [c, o, q] of [["#8a6656", 0, 1], ["#b48d78", -0.2, 0.42]]) { g.strokeStyle = c; g.lineWidth = w * q * s; g.lineCap = "round"; g.beginPath(); g.moveTo(...T(x + o * w, y)); g.quadraticCurveTo(...T((x + x2) / 2 + bend + o * w, (y + y2) / 2), ...T(x2 + o * w * 0.6, y2)); g.stroke(); }
      if (n < 4) tips.push([x2, y2, n]);
      if (!n) return;
      const kids = n > 3 ? [-0.62, 0.02, 0.6] : [-0.42, 0.46];
      kids.forEach((d, i) => grow(x2, y2, a + d + (rnd(seed + i, 42) - 0.5) * 0.22 + (a > -1.57 ? 0.07 : -0.07), len * (0.7 + rnd(seed + i, 43) * 0.14), w * 0.62, n - 1, seed * 3 + i + 1));
    };
    grow(0, 2, -Math.PI / 2, 62, 15, 4, 5);
    tips.forEach(([x, y, n], i) => {
      for (let j = 0; j < 5; j++) { const a = rnd(i * 5 + j, 44) * TAU; const [lx, ly] = T(x + Math.cos(a) * 7, y + Math.sin(a) * 6); g.fillStyle = ["#8fd07c", "#6cbd70", "#b9e6a0"][j % 3]; g.beginPath(); g.ellipse(lx, ly, 4.6 * s, 2.3 * s, a, 0, TAU); g.fill(); }
      if (i % 2) { const [fx, fy] = T(x - 4, y - 4); g.save(); g.translate(fx, fy); g.fillStyle = "#ffffff"; petals(g, 5, 2 * s, 2.7 * s, 2.7 * s); disc(g, "#f6a8bf", 0, 0, 1.4 * s); g.restore(); }
      if (n < 3) twigs.push(T(x, y));
    });
    const at = (x, y, q, fn) => { g.save(); g.translate(x, y); g.scale(q * k, q * k); fn(); g.restore(); };
    at(tx - 76 * k, gy + 17 * k, 1.02, () => basket(g, 1));
    at(tx + 60 * k, gy + 18 * k, 1, () => { bunny(g, 1.02, { flip: true, cloth: "#f08bb4", trim: "#dd4f86", arms: [[15, 2], [-6, 9]], hold: (q, [x, y]) => { q.save(); q.translate(x - 2, y - 15); egg(q, 15, EGG_PAL[3], 1); q.restore(); } }); });
    [[-118, 20, 0.95, false], [-36, 22, 0.8, true], [98, 22, 0.85, true]].forEach(([x, y, q, f]) => chick(g, tx + x * k, gy + y * k, q * k, f));
  });
  // Eggs hanging from the twigs, well apart.
  const hung = [];
  twigs.sort((a, b) => a[0] - b[0]).forEach(([x, y], i) => { if (x > 8 * k && x < W - 8 * k && hung.every((h) => Math.hypot(h.x - x, (h.y - y) * 0.8) > 30 * k) && hung.length < 12) hung.push({ x, y, w: (15 + rnd(i, 51) * 4) * k, p: i, ph: rnd(i, 52) * TAU, push: 0 }); });
  hung.forEach((h, i) => { h.art = cut(h.w + 2, h.w * 1.3 + 15 * k, (g) => { line(g, EGG_PAL[(i + 2) % 6][1], 1.2 * k, [h.w / 2, 0], [h.w / 2, 13 * k]); g.translate(0, 12 * k); egg(g, h.w, EGG_PAL[i % 6], i % 3); }); });
  // Eggs hidden in the grass, and a bunny off on a delivery.
  const laid = (wide ? [0.03, 0.3, 0.355, 0.61, 0.655, 0.7, 0.955, 0.985] : [0.08, 0.56, 0.66]).map((f, i) => ({ x: W * f, y: H * (0.885 + (i % 3) * 0.03), a: (rnd(i, 61) - 0.5) * 0.6, w: (27 + rnd(i, 62) * 9) * k, i }));
  laid.forEach((e) => { e.art = cut(e.w, e.w * 1.3, (g) => egg(g, e.w, EGG_PAL[(e.i * 5 + 1) % 6], e.i % 3)); });
  const runner = cut(110 * k, 104 * k, (g) => { g.translate(48 * k, 100 * k); bunny(g, 1.02 * k, { fur: "#ffffff", dark: "#e3dce2", cloth: "#b9a5ee", trim: "#7d74e0", ear: 0.34, arms: [[19, 7], [-10, 4]], hold: (q, [x, y]) => { q.save(); q.translate(x + 7, y + 25); basket(q, 0.5); q.restore(); } }); });
  const peep = cut(40 * k, 64 * k, (g) => { g.translate(18 * k, 96 * k); bunny(g, k, { headOnly: true, fur: "#e8cfb8", dark: "#cfae92" }); });
  sheet([...hung, ...laid].map((e) => e.art).concat(runner, peep));
  const spy = { x: W * (wide ? 0.735 : 0.62), up: 1 };
  const puff = glowSprite(12 * k, "255,255,255", 0.8);

  const spring = [["daisy", "#ffffff"], ["tulip", "#f08bb4"], ["tulip", "#f6c445"], ["daisy", "#fbeb9a"], ["tulip", "#a79bf0"], ["tulip", "#f58a6c"]];
  const grass = meadow(W, H, k, [
    { y: 1.0, n: 300, lo: 20, hi: 50, greens: ["#4aa564", "#3b9159"], blooms: spring, share: 0.2, size: 9 },
    { y: 1.035, n: 400, lo: 12, hi: 30, greens: [INK, "#20493c"] },
  ], { turns: true, flies: wide ? 5 : 3, wing: ["#f6c445", "#a79bf0", "#f08bb4"] });

  return (ctx, t, dt, m) => {
    const dx = -m.p * 6;
    back(ctx, dx);
    if (wide && !still) for (let i = 0; i < 3; i++) { const q = (t * 0.13 + i / 3) % 1; ctx.globalAlpha = Math.sin(q * Math.PI) * 0.85; put(ctx, puff, bx + dx + (64 + Math.sin(q * 5) * 7 + q * 14) * k, gy - (168 + q * 40) * k, 0.55 + q); }
    ctx.globalAlpha = 1;
    tree(ctx, dx);
    for (const h of hung) {
      const d = h.x + dx - m.x;
      const want = m.in && Math.hypot(d, h.y + 20 * k - m.y) < 60 * k ? Math.sign(d || 1) * 0.5 : 0;
      h.push += (want - h.push) * Math.min(1, dt * 4);
      ctx.save();
      ctx.translate(h.x + dx, h.y);
      ctx.rotate(Math.sin(t * 1.4 + h.ph) * 0.09 + h.push);
      blit(ctx, h.art, -h.w / 2, 0);
      ctx.restore();
    }
    // The spy in the grass ducks when the mouse comes near.
    const near = m.in && Math.abs(m.x - spy.x) < 110 * k;
    spy.up += ((near ? 0 : 1) - spy.up) * Math.min(1, dt * 7);
    blit(ctx, peep, spy.x + dx - 18 * k, H * 0.9 - 52 * k + (1 - spy.up) * 62 * k);
    for (const e of laid) {
      ctx.save();
      ctx.translate(e.x + dx, e.y + e.w * 0.5);
      ctx.rotate(e.a + (m.in && Math.abs(m.x - e.x) < 46 * k ? Math.sin(t * 16) * 0.1 : 0));
      blit(ctx, e.art, -e.w / 2, -e.w * 1.3);
      ctx.restore();
    }
    // Hop, hop, across the lawn.
    const run = ((t + 2) % 26) / 15;
    if (run < 1) {
      const hop = Math.abs(Math.sin(run * 34));
      ctx.save();
      ctx.translate(-70 * k + run * (W + 140 * k), H * 0.935 - hop * 15 * k);
      ctx.rotate(Math.cos(run * 34) * Math.sign(Math.sin(run * 34)) * 0.07);
      blit(ctx, runner, -48 * k, -100 * k);
      ctx.restore();
    }
    grass(ctx, t, dt, m);
  };
}

// Mother's Day: a cottage garden set for tea, and every drawing she ever kept
// pegged out on a line between the house and the blossom tree.
const shade = (g, r, rgb, a) => {
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
  gr.addColorStop(0, `rgba(${rgb},${a})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.beginPath();
  dot(g, 0, 0, r);
  g.fill();
};
Object.assign(BLOOMS, {
  // A full peony: three rings of petals, each lighter and deeper set.
  bigPeony: (g, r, c) => {
    [[9, 0.34, 0.42, 0.58, 0], [8, 0.3, 0.34, 0.4, 0.2], [6, 0.24, 0.26, 0.22, 0.38]].forEach(([n, rx, ry, off, w], i) => {
      g.save();
      g.rotate(i * 0.35);
      for (const f of [c, `rgba(255,255,255,${w})`]) {
        g.fillStyle = f;
        petals(g, n, r * rx, r * ry, r * off);
      }
      g.fillStyle = "rgba(255,255,255,.2)";
      petals(g, n, r * rx * 0.6, r * ry * 0.45, r * (off + ry * 0.45));
      g.restore();
      shade(g, r * [0.72, 0.5, 0.26][i], "140,20,70", [0.42, 0.36, 0.5][i]);
    });
    g.fillStyle = "#ffdf86";
    g.beginPath();
    for (let i = 0; i < 7; i++) dot(g, Math.cos(i * 0.9) * r * 0.1, Math.sin(i * 0.9) * r * 0.1, r * 0.045);
    g.fill();
  },
  rose: (g, r, c) => {
    g.fillStyle = c;
    petals(g, 5, r * 0.5, r * 0.44, r * 0.46);
    shade(g, r * 0.86, "120,10,50", 0.4);
    [[0.62, 0, 0.16], [0.48, 1.9, 0.3], [0.34, 3.6, 0.16], [0.2, 5.2, 0.36]].forEach(([q, a, w]) => {
      const [x, y] = [Math.cos(a) * r * 0.07, Math.sin(a) * r * 0.07];
      disc(g, c, x, y, r * q);
      disc(g, `rgba(255,255,255,${w})`, x, y, r * q);
      g.strokeStyle = "rgba(120,10,50,.3)";
      g.lineWidth = r * 0.05;
      g.beginPath();
      g.arc(x, y, r * q * 0.94, a, a + 3.7);
      g.stroke();
    });
  },
});
// A mop of hydrangea florets.
function hydrangea(g, x, y, r, tones, seed) {
  disc(g, tones[0], x, y, r * 0.92);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4;
    const d = Math.sqrt(i / 46) * r * 0.94;
    const [fx, fy] = [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.92];
    const s = r * 0.13;
    g.fillStyle = tones[fy < y - r * 0.15 ? 2 : rnd(i, seed) < 0.5 ? 1 : 2];
    if (fy > y + r * 0.4) g.fillStyle = tones[1];
    g.beginPath();
    for (const [ox, oy] of [[-s, 0], [s, 0], [0, -s], [0, s]]) dot(g, fx + ox * 0.75, fy + oy * 0.75, s * 0.78);
    g.fill();
  }
}
function bush(g, x, y, w, h, tones, seed, heads) {
  tones.forEach((c, j) => {
    g.fillStyle = c;
    g.beginPath();
    for (let i = 0; i < 15; i++) {
      const a = Math.PI * (1 + rnd(i, seed + j));
      const q = 0.35 + rnd(i, seed + j + 9) * 0.5;
      dot(g, x + Math.cos(a) * w * 0.5 * q - j * w * 0.04, y + Math.sin(a) * h * q * 0.86 - j * h * 0.07, h * (0.3 - j * 0.07));
    }
    g.fill();
  });
  heads.forEach(([fx, fy, r, t], i) => hydrangea(g, x + fx * w, y - fy * h, r * h, t, seed + i));
}
const HYD = [["#7c86d8", "#98a3ea", "#bcc6f8"], ["#c978b4", "#e09ccb", "#f4c3e0"], ["#8d6fc9", "#ab8fe0", "#cdb8f3"]];

// The cottage, its floor at (0, 0), about 250 wide and 190 tall.
function cottage(g, k) {
  g.save();
  g.scale(k, k);
  // Chimney.
  poly(g, "#b9786a", [62, -196], [88, -196], [88, -130], [62, -130]);
  poly(g, "#9c6058", [78, -196], [88, -196], [88, -130], [78, -130]);
  poly(g, "#d9a08c", [59, -202], [91, -202], [91, -194], [59, -194]);
  // Walls, with the light from the right.
  const wall = g.createLinearGradient(-112, 0, 112, 0);
  wall.addColorStop(0, "#e5d2c1");
  wall.addColorStop(1, "#fff4e2");
  g.fillStyle = wall;
  g.fillRect(-112, -84, 224, 86);
  for (let i = 0; i < 34; i++) {
    g.fillStyle = `rgba(150,105,80,${0.1 + rnd(i, 3) * 0.12})`;
    g.beginPath();
    g.roundRect(-110 + rnd(i, 1) * 206, -78 + Math.floor(rnd(i, 2) * 9) * 9, 9 + rnd(i, 4) * 9, 5.4, 2);
    g.fill();
  }
  g.fillStyle = "#b59a8b";
  g.fillRect(-114, -6, 228, 8);
  // Windows with boxes of flowers.
  const window = (x, y, w, h, plain) => {
    g.fillStyle = "#fffaf0";
    g.beginPath();
    g.roundRect(x - w / 2 - 3, y - h - 3, w + 6, h + 6, 3);
    g.fill();
    const gl = g.createLinearGradient(0, y - h, 0, y);
    gl.addColorStop(0, "#ffdf9c");
    gl.addColorStop(1, "#ffc471");
    g.fillStyle = gl;
    g.fillRect(x - w / 2, y - h, w, h);
    poly(g, "rgba(255,255,255,.55)", [x - w / 2, y - h], [x - w * 0.1, y - h], [x - w / 2, y - h * 0.4]);
    line(g, "#fffaf0", 2, [x, y - h], [x, y]);
    line(g, "#fffaf0", 2, [x - w / 2, y - h * 0.55], [x + w / 2, y - h * 0.55]);
    if (!plain) [-1, 1].forEach((d) => {
      g.fillStyle = "#4f9c94";
      g.fillRect(d > 0 ? x + w / 2 + 3 : x - w / 2 - 12, y - h - 2, 9, h + 4);
      for (let i = 0; i < 4; i++) line(g, "#3c817b", 1, [x + d * (w / 2 + 4.6), y - h + 4 + i * 8], [x + d * (w / 2 + 10.4), y - h + 4 + i * 8]);
    });
  };
  const box = (x, y, w) => {
    g.fillStyle = "#a8684f";
    g.fillRect(x - w / 2, y, w, 7);
    for (let i = 0; i < 9; i++) disc(g, i % 2 ? "#4c9a60" : "#6cb676", x - w / 2 + 3 + (i / 8) * (w - 6), y - 1.5 - (i % 3), 4);
    for (let i = 0; i < 9; i++) disc(g, ["#ee6f9b", "#ffffff", "#f7b04e"][i % 3], x - w / 2 + 2 + (i / 8) * (w - 4), y - 4 - ((i * 5) % 4), 2.9);
  };
  window(-68, -28, 32, 34);
  box(-68, -25, 46);
  window(70, -28, 32, 34);
  box(70, -25, 46);
  // Door and step.
  g.fillStyle = "#fffaf0";
  g.beginPath();
  g.moveTo(-22, 0);
  g.lineTo(-22, -46);
  g.arc(0, -46, 22, Math.PI, 0);
  g.lineTo(22, 0);
  g.fill();
  g.fillStyle = "#2f8f86";
  g.beginPath();
  g.moveTo(-17, 0);
  g.lineTo(-17, -46);
  g.arc(0, -46, 17, Math.PI, 0);
  g.lineTo(17, 0);
  g.fill();
  [-8.5, 0, 8.5].forEach((x) => line(g, "#25766f", 1.2, [x, -60 + Math.abs(x) * 0.3], [x, 0]));
  disc(g, "#ffdf9c", 0, -44, 7);
  line(g, "#25766f", 1.2, [0, -51], [0, -37]);
  line(g, "#25766f", 1.2, [-7, -44], [7, -44]);
  disc(g, "#f4c04d", 11, -24, 2.1);
  g.fillStyle = "#cbb7a8";
  g.fillRect(-27, -2, 54, 6);
  // Thatch, in three courses.
  const roof = g.createLinearGradient(-130, 0, 130, 0);
  roof.addColorStop(0, "#b98849");
  roof.addColorStop(0.6, "#dfb26b");
  roof.addColorStop(1, "#f0ca86");
  const thatch = new Path2D("M-132 -74 C-120 -84 -104 -120 -84 -160 C-78 -171 -70 -174 -56 -174 H56 C70 -174 78 -171 84 -160 C104 -120 120 -84 132 -74 C118 -70 104 -74 92 -78 C62 -84 50 -82 34 -80 C20 -96 -20 -96 -34 -80 C-50 -82 -62 -84 -92 -78 C-104 -74 -118 -70 -132 -74Z");
  g.fillStyle = roof;
  g.fill(thatch);
  g.save();
  g.clip(thatch);
  for (let i = 0; i < 190; i++) {
    const y = -172 + rnd(i, 6) * 96;
    const x = (rnd(i, 7) - 0.5) * 262;
    line(g, rnd(i, 8) < 0.5 ? "rgba(122,78,34,.26)" : "rgba(255,240,200,.34)", 1.2, [x, y], [x * 1.05, y + 11]);
  }
  for (const y of [-142, -110]) {
    g.strokeStyle = "rgba(122,78,34,.34)";
    g.lineWidth = 2;
    g.beginPath();
    for (let x = -130; x < 130; x += 13) {
      g.moveTo(x, y);
      g.quadraticCurveTo(x + 6.5, y + 7, x + 13, y);
    }
    g.stroke();
  }
  g.restore();
  g.fillStyle = "#a87338";
  g.beginPath();
  g.moveTo(-86, -162);
  for (let x = -86; x < 86; x += 17.2) g.quadraticCurveTo(x + 8.6, -148, x + 17.2, -162);
  g.quadraticCurveTo(80, -181, 58, -180);
  g.lineTo(-58, -180);
  g.quadraticCurveTo(-80, -181, -86, -162);
  g.fill();
  // Dormer.
  window(0, -108, 24, 20, true);
  g.fillStyle = roof;
  g.beginPath();
  g.moveTo(-30, -112);
  g.quadraticCurveTo(-18, -142, 0, -143);
  g.quadraticCurveTo(18, -142, 30, -112);
  g.quadraticCurveTo(14, -130, 0, -131);
  g.quadraticCurveTo(-14, -130, -30, -112);
  g.fill();
  // Roses climbing round the door and up the corner.
  const climb = [];
  for (let i = 0; i <= 20; i++) {
    const a = Math.PI + (i / 20) * Math.PI;
    climb.push([Math.cos(a) * 27, -46 + Math.sin(a) * 27]);
  }
  for (let y = -44; y < 0; y += 6) climb.push([-27, y], [27, y]);
  for (let i = 0; i < 13; i++) climb.push([106 + Math.sin(i) * 4, -4 - i * 6.2], [-106 + Math.sin(i * 1.7) * 4, -4 - i * 6.2]);
  climb.forEach(([x, y], i) => {
    disc(g, i % 2 ? "#3f8f58" : "#62ad6b", x + (rnd(i, 11) - 0.5) * 7, y + (rnd(i, 12) - 0.5) * 7, 4.6);
  });
  climb.forEach(([x, y], i) => {
    if (rnd(i, 13) < 0.3) return;
    const [px, py] = [x + (rnd(i, 14) - 0.5) * 9, y + (rnd(i, 15) - 0.5) * 8];
    const c = ["#ee6f9b", "#f9a8c4", "#ffd9e4"][i % 3];
    disc(g, c, px, py, 3.7);
    disc(g, "rgba(150,20,70,.3)", px, py, 1.5);
  });
  g.restore();
}

// Tea for mum: a round table under the tree, its feet at (0, 0).
function teaTable(g, k) {
  g.save();
  g.scale(k, k);
  g.fillStyle = "rgba(30,80,50,.22)";
  g.beginPath();
  g.ellipse(0, 1, 92, 7, 0, 0, TAU);
  g.fill();
  // Two garden chairs, a big one and a small one.
  const chair = (x, d, s, c, dark) => {
    g.save();
    g.translate(x, 0);
    g.scale(d * s, s);
    line(g, dark, 3, [-13, -32], [-16, 0]);
    line(g, dark, 3, [13, -32], [16, 0]);
    line(g, c, 3.4, [-15, -32], [-20, -82]);
    g.strokeStyle = c;
    g.lineWidth = 3.2;
    g.beginPath();
    g.ellipse(-20, -66, 7, 21, -0.1, 0, TAU);
    g.stroke();
    line(g, c, 2, [-20, -86], [-19, -46]);
    line(g, c, 2, [-26, -66], [-14, -66]);
    g.fillStyle = "#f9a8c4";
    g.beginPath();
    g.roundRect(-17, -39, 33, 7, 3.5);
    g.fill();
    line(g, c, 3.2, [-17, -31.5], [17, -31.5]);
    g.restore();
  };
  chair(-62, 1, 1, "#ffffff", "#d5dde0");
  chair(60, -1, 0.74, "#ffffff", "#d5dde0");
  // Cloth.
  poly(g, "#dfe6ea", [-4, -40], [4, -40], [9, 0], [-9, 0]);
  const cloth = g.createLinearGradient(-46, 0, 46, 0);
  cloth.addColorStop(0, "#f3dce4");
  cloth.addColorStop(1, "#ffffff");
  g.fillStyle = cloth;
  g.beginPath();
  g.moveTo(-46, -54);
  g.lineTo(-50, -21);
  for (let i = 0; i < 8; i++) g.quadraticCurveTo(-50 + i * 12.5 + 6.2, -12, -50 + (i + 1) * 12.5, -21);
  g.lineTo(46, -54);
  g.fill();
  for (let i = 1; i < 8; i++) line(g, "rgba(200,120,150,.28)", 1.1, [-46 + i * 11.5, -50], [-50 + i * 12.5, -21]);
  for (let i = 0; i < 24; i++) disc(g, "#f29ab8", -43 + (i % 8) * 12.3 + (i > 7 && i < 16 ? 6 : 0), -44 + Math.floor(i / 8) * 9, 1.5);
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.ellipse(0, -54, 46.5, 6, 0, 0, TAU);
  g.fill();
  // Cake on a stand.
  const [cx, cy] = [-20, -55];
  poly(g, "#9fd6cd", [cx - 2, cy - 9], [cx + 2, cy - 9], [cx + 7, cy], [cx - 7, cy]);
  g.fillStyle = "#c6ebe4";
  g.beginPath();
  g.ellipse(cx, cy - 9, 18, 2.8, 0, 0, TAU);
  g.fill();
  g.fillStyle = "#c98a5b";
  g.fillRect(cx - 13, cy - 24, 26, 14);
  g.fillStyle = "#fff3e0";
  g.fillRect(cx - 13, cy - 18.6, 26, 2.6);
  g.fillStyle = "#f9a8c4";
  g.beginPath();
  g.moveTo(cx - 14, cy - 23);
  for (let i = 0; i < 5; i++) g.quadraticCurveTo(cx - 14 + i * 5.6 + 2.8, cy - 15 - (i % 2) * 3, cx - 14 + (i + 1) * 5.6, cy - 23);
  g.lineTo(cx + 13, cy - 27);
  g.lineTo(cx - 13, cy - 27);
  g.fill();
  [-8, 0, 8].forEach((x) => disc(g, "#e23b57", cx + x, cy - 28.6, 2.7));
  // Teapot and cups.
  const [tx, ty] = [25, -56];
  g.strokeStyle = "#4f9c94";
  g.lineWidth = 2.4;
  g.beginPath();
  g.arc(tx + 11, ty - 9, 6, -1.4, 1.5);
  g.stroke();
  poly(g, "#4f9c94", [tx - 9, ty - 5], [tx - 21, ty - 16], [tx - 18, ty - 17], [tx - 8, ty - 12]);
  g.fillStyle = "#62b3aa";
  g.beginPath();
  g.ellipse(tx, ty - 8.6, 12, 9, 0, 0, TAU);
  g.fill();
  g.fillStyle = "rgba(255,255,255,.35)";
  g.beginPath();
  g.ellipse(tx + 3.4, ty - 11.6, 5, 3, -0.3, 0, TAU);
  g.fill();
  g.fillStyle = "#4f9c94";
  g.fillRect(tx - 6, ty - 18.4, 12, 2.4);
  disc(g, "#f4c04d", tx, ty - 20, 2);
  disc(g, "#fff", tx - 1, ty - 7, 2.4);
  disc(g, "#f4c04d", tx - 1, ty - 7, 1);
  [[-40, 1], [41, 0.8]].forEach(([x, s]) => {
    g.fillStyle = "#f29ab8";
    g.beginPath();
    g.moveTo(x - 5 * s, -61 - 2 * s);
    g.lineTo(x + 5 * s, -61 - 2 * s);
    g.quadraticCurveTo(x + 4 * s, -55, x, -55);
    g.quadraticCurveTo(x - 4 * s, -55, x - 5 * s, -61 - 2 * s);
    g.fill();
  });
  // A jug of flowers, and a card.
  g.fillStyle = "#eef3f6";
  g.beginPath();
  g.roundRect(-2, -72, 12, 17, 3.5);
  g.fill();
  [[-5, -84], [13, -85], [4, -92], [-1, -78], [10, -77]].forEach(([x, y]) => line(g, "#4c9a60", 1.5, [4, -70], [x, y]));
  [[-6, -85, 6, "bigPeony", "#ee6f9b"], [14, -86, 6, "bigPeony", "#f7a884"], [4, -94, 6, "daisy", "#ffffff"], [-2, -77, 5, "rose", "#f9a8c4"], [10, -77, 5, "rose", "#e9567f"]].forEach(([x, y, r, b, c]) => {
    g.save();
    g.translate(x, y);
    BLOOMS[b](g, r, c);
    g.restore();
  });
  g.restore();
}

// What is on each sheet of paper, drawn in crayon, 46 x 36.
const DRAWINGS = [
  (g, p) => { p("#f2a33c", 2, [33, 8], [41, 8]); disc(g, "#f9c846", 37, 9, 4); p("#d9534f", 2.4, [9, 19], [18, 10], [27, 19]); p("#4a7fd0", 2.2, [11, 19], [11, 30], [25, 30], [25, 19], [11, 19]); p("#8a5a34", 2.4, [18, 30], [18, 24]); p("#3f9a5c", 2.4, [4, 31], [42, 31]); },
  (g) => { disc(g, "#e8486f", 18, 14, 7); disc(g, "#e8486f", 28, 14, 7); poly(g, "#e8486f", [12, 18], [34, 18], [23, 31]); },
  (g, p) => ["#e8486f", "#f2a33c", "#f9d84a", "#4fae6a", "#4a7fd0"].forEach((c, i) => { g.strokeStyle = c; g.lineWidth = 2.5; g.beginPath(); g.arc(23, 30, 19 - i * 2.7, Math.PI, 0); g.stroke(); }),
  (g, p) => { p("#3f9a5c", 2.2, [23, 32], [23, 18]); p("#3f9a5c", 2.2, [23, 27], [30, 22]); for (let i = 0; i < 6; i++) disc(g, "#a77be0", 23 + Math.cos(i * 1.047) * 6, 13 + Math.sin(i * 1.047) * 6, 3.8); disc(g, "#f9c846", 23, 13, 3.6); },
  (g, p) => { p("#e8486f", 3, [6, 27], [6, 10], [11, 19], [16, 10], [16, 27]); p("#4a7fd0", 3, [20, 10], [20, 23], [23, 27], [26, 23], [26, 10]); p("#3f9a5c", 3, [30, 27], [30, 10], [35, 19], [40, 10], [40, 27]); },
  (g, p) => { disc(g, "#f2a33c", 23, 21, 8.5); poly(g, "#f2a33c", [15, 18], [16, 7], [22, 13]); poly(g, "#f2a33c", [31, 18], [30, 7], [24, 13]); disc(g, INK, 20, 20, 1.3); disc(g, INK, 26, 20, 1.3); p("#8a4a1e", 1.2, [9, 21], [16, 23]); p("#8a4a1e", 1.2, [37, 21], [30, 23]); },
  (g, p) => { p("#4a7fd0", 2, [4, 29], [12, 26], [20, 29], [28, 26], [36, 29], [42, 27]); poly(g, "#d9534f", [10, 20], [36, 20], [31, 27], [15, 27]); p("#8a5a34", 2, [23, 20], [23, 6]); poly(g, "#f9c846", [24, 6], [34, 17], [24, 17]); },
];

function garden(W, H, k, still) {
  const wide = W > 700;
  const gy = H * 0.72; // where the house and the table stand
  const hx = wide ? Math.max(W * 0.16, 130 * k) : -300 * k;
  const tx = wide ? W * 0.83 : W * 0.86;
  const px = wide ? W * 0.655 : W * 0.4;
  const scenery = (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.28, "#eaf4f3"], [0.55, "#fdf0e0"], [0.75, "#fddfd0"]]);
    const s = 150 * k;
    g.save();
    g.translate(W * 0.5, H * 0.52);
    g.scale(1.9, 1);
    shade(g, s, "255,236,180", 0.75);
    g.restore();
    [[0.33, 0.2, 92], [0.52, 0.32, 70], [0.66, 0.16, 104], [0.95, 0.25, 80], [0.05, 0.22, 70]].forEach(([f, y, w]) => {
      g.fillStyle = "rgba(255,255,255,.9)";
      g.beginPath();
      [[0, 0, 0.16], [-0.24, 0.05, 0.11], [0.24, 0.04, 0.12], [0.1, -0.05, 0.13]].forEach(([ox, oy, r]) => dot(g, W * f + ox * w * k, H * y + oy * w * k, r * w * k));
      g.roundRect(W * f - w * 0.42 * k, H * y + w * 0.04 * k, w * 0.84 * k, w * 0.12 * k, w * 0.06 * k);
      g.fill();
    });
    land(g, W, H, ridge(H * 0.53, 17 * k, 210 * k, 2), "#cfe6d3");
    land(g, W, H, ridge(H * 0.585, 12 * k, 150 * k, 5), "#b3dabb");
    // A hedge of far trees.
    for (let i = 0; i < W / (24 * k); i++) disc(g, i % 3 ? "#9ccfa6" : "#a9d8b0", i * 24 * k + rnd(i, 2) * 12 * k, H * 0.635 - rnd(i, 3) * 7 * k, (11 + rnd(i, 4) * 9) * k);
  };
  const yard = layer(W, H, (g) => {
    scenery(g);
    const lawn = ridge(H * 0.655, 3 * k, 180 * k, 1);
    const gr = g.createLinearGradient(0, H * 0.64, 0, H);
    gr.addColorStop(0, "#a5d79b");
    gr.addColorStop(0.5, "#7cc07f");
    gr.addColorStop(1, "#3f8f5d");
    land(g, W, H, lawn, gr);
    // Picket fence, with the gap hidden by the house.
    for (let x = -PAD; x < W + PAD; x += 11 * k) poly(g, "#ffffff", [x, H * 0.682], [x, H * 0.6], [x + 3 * k, H * 0.585], [x + 6 * k, H * 0.6], [x + 6 * k, H * 0.682]);
    g.fillStyle = "#e9eef0";
    g.fillRect(-PAD, H * 0.622, W + PAD * 2, 3.4 * k);
    g.fillRect(-PAD, H * 0.657, W + PAD * 2, 3.4 * k);
    for (let i = 0; i < W / (9 * k); i++) {
      const x = -PAD + rnd(i, 21) * (W + PAD * 2);
      disc(g, i % 2 ? "#5fb070" : "#7cc486", x, H * 0.69 - rnd(i, 22) * 8 * k, (4 + rnd(i, 23) * 4) * k);
      if (i % 3 === 0) disc(g, pick(["#f29ab8", "#fff", "#b9a5ee", "#f7c65e"], i, 24), x, H * 0.675 - rnd(i, 25) * 10 * k, 2.6 * k);
    }
    // Mown stripes and stepping stones from the door to the table.
    for (let i = 0; i < 9; i++) poly(g, "rgba(255,255,255,.07)", [W * (i * 0.13 - 0.05), H * 0.67], [W * (i * 0.13 + 0.01), H * 0.67], [W * (i * 0.15 - 0.03), H], [W * (i * 0.15 - 0.13), H]);
    if (wide) {
      const n = Math.round((px - hx) / (46 * k));
      for (let i = 1; i < n; i++) {
        const u = i / n;
        const [x, y] = [hx + (px - 60 * k - hx) * u, gy + (8 + Math.sin(u * Math.PI) * 24) * k];
        for (const [c, dy] of [["#9fae9a", 2.4], ["#e6e0d6", 0]]) {
          g.fillStyle = c;
          g.beginPath();
          g.ellipse(x, y + dy * k, (15 + rnd(i, 5) * 5) * k, (4.6 + rnd(i, 6) * 1.5) * k, 0, 0, TAU);
          g.fill();
        }
      }
      g.save();
      g.translate(hx, gy + 6 * k);
      cottage(g, k);
      g.restore();
      bush(g, hx - 92 * k, gy + 12 * k, 70 * k, 44 * k, ["#37845a", "#4f9f69", "#74ba80"], 4, [[-0.28, 0.5, 0.27, HYD[0]], [0.06, 0.8, 0.29, HYD[2]], [0.34, 0.42, 0.25, HYD[0]]]);
      bush(g, hx + 100 * k, gy + 12 * k, 76 * k, 42 * k, ["#37845a", "#4f9f69", "#74ba80"], 8, [[-0.3, 0.46, 0.27, HYD[1]], [0.02, 0.78, 0.29, HYD[1]], [0.32, 0.44, 0.26, HYD[2]]]);
    }
    // The blossom tree.
    const T = (x, y) => [tx + x * k, gy + 10 * k + y * k];
    g.fillStyle = "rgba(30,80,50,.2)";
    g.beginPath();
    g.ellipse(...T(0, 0), 74 * k, 7 * k, 0, 0, TAU);
    g.fill();
    const limb = (c, ...p) => {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(...T(p[0], p[1]));
      for (let i = 2; i < p.length; i += 4) g.quadraticCurveTo(...T(p[i], p[i + 1]), ...T(p[i + 2], p[i + 3]));
      g.fill();
    };
    limb("#7a4f4c", -19, 2, -9, -30, -12, -62, -14, -90, -52, -116, -18, -104, -4, -88, 4, -112, 30, -132, 14, -100, 12, -64, 9, -28, 22, 2);
    limb("#9a6a60", 2, 0, 6, -40, 4, -70, 8, -94, 26, -126, 14, -100, 12, -64, 9, -28, 22, 2);
    limb("#7a4f4c", -12, -66, -40, -92, -124, -100, -70, -104, -10, -82);
    const blobs = [[-112, -112, 30], [-78, -134, 38], [-34, -152, 44], [18, -160, 44], [66, -142, 42], [104, -114, 34], [60, -106, 32], [-52, -112, 30], [10, -120, 36], [126, -94, 22], [-134, -96, 19]];
    [["#dd7fa3", 0, 7, 1], ["#f09cba", 0, 0, 0.96], ["#f9bdd1", 6, -7, 0.76], ["#fddbe6", 11, -13, 0.48]].forEach(([c, ox, oy, s], j) => {
      g.fillStyle = c;
      g.beginPath();
      for (const [x, y, r] of blobs) {
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * TAU + x + j;
          dot(g, ...T(x + ox + Math.cos(a) * r * 0.62 * s, y + oy + Math.sin(a) * r * 0.55 * s), r * 0.42 * s * k);
        }
        dot(g, ...T(x + ox, y + oy), r * 0.68 * s * k);
      }
      g.fill();
    });
    // Single blossoms picked out on it.
    for (let i = 0; i < 90; i++) {
      const [x, y, r] = blobs[i % blobs.length];
      const a = rnd(i, 31) * TAU;
      const [bx, by] = T(x + Math.cos(a) * r * 0.85 * rnd(i, 32), y + Math.sin(a) * r * 0.8 * rnd(i, 33));
      g.save();
      g.translate(bx, by);
      g.rotate(a);
      g.fillStyle = i % 3 ? "#ffffff" : "#e8739b";
      petals(g, 5, 1.5 * k, 1.9 * k, 2 * k);
      g.restore();
      disc(g, "#f4c04d", bx, by, 0.9 * k);
    }
    for (let i = 0; i < 46; i++) {
      g.fillStyle = i % 2 ? "#fbd0de" : "#f4a9c2";
      g.beginPath();
      g.ellipse(...T((rnd(i, 41) - 0.5) * 250, -2 + rnd(i, 42) * 22), 2.6 * k, 1.3 * k, rnd(i, 43), 0, TAU);
      g.fill();
    }
    bush(g, tx + 118 * k, gy + 16 * k, 96 * k, 48 * k, ["#37845a", "#4f9f69", "#74ba80"], 15, [[-0.3, 0.46, 0.27, HYD[0]], [-0.02, 0.8, 0.3, HYD[1]], [0.3, 0.5, 0.27, HYD[2]]]);
    g.save();
    g.translate(px, gy + 16 * k);
    if (wide) g.scale(1.12, 1.12);
    teaTable(g, k);
    g.restore();
  });

  // The line of drawings, from the eaves to the tree.
  const x0 = wide ? hx + 124 * k : -12 * k;
  const y0 = wide ? gy - 76 * k : gy - 172 * k;
  const x1 = tx - 92 * k;
  const y1 = gy - 152 * k;
  const pw = 46 * 1.06 * k;
  const count = clamp(Math.floor((x1 - x0 - 20 * k) / (wide ? 74 * k : 58 * k)), 2, 9);
  const sag = (wide ? 13 : 9) * k;
  const at = (u) => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + Math.sin(Math.PI * u) * sag];
  const papers = Array.from({ length: count }, (_, i) => {
    const art = cut(50 * 1.06 * k, 48 * 1.06 * k, (g) => {
      g.scale(1.06 * k, 1.06 * k);
      g.translate(2, 6);
      g.fillStyle = "rgba(60,60,80,.16)";
      g.fillRect(1.4, 1.6, 46, 36);
      g.fillStyle = ["#ffffff", "#fff9e6", "#f3fbff"][i % 3];
      g.fillRect(0, 0, 46, 36);
      g.lineCap = g.lineJoin = "round";
      DRAWINGS[(i * 3 + (wide ? 4 : 1)) % DRAWINGS.length](g, (c, w, ...p) => line(g, c, w, ...p));
      [7, 39].forEach((x) => {
        g.fillStyle = ["#e9567f", "#4f9c94", "#f4b53f"][(i + x) % 3];
        g.beginPath();
        g.roundRect(x - 1.7, -6, 3.4, 10, 1.2);
        g.fill();
      });
    });
    return { art, u: (i + 0.5) / count, push: 0, ph: rnd(i, 51) * TAU };
    // None in front of the table or in among the blossom.
  }).filter((p) => !wide || (Math.abs(at(p.u)[0] - px) > 74 * k && at(p.u)[0] < x1 - 50 * k));
  sheet(papers.map((p) => p.art));

  const fall = Array.from({ length: wide ? 18 : 9 }, (_, i) => ({ x: rnd(i, 61), v: 0.05 + rnd(i, 62) * 0.05, y: rnd(i, 63), r: rnd(i, 64) * TAU }));
  const puff = glowSprite(13 * k, "255,255,255", 0.75);

  const edge = (x) => {
    const u = x / W;
    return wide ? 0.6 + 0.4 * clamp(Math.abs(u - 0.47) * 2.5 - 0.35, 0, 1) : 0.72;
  };
  const soft = [["bigPeony", "#f29ab8"], ["spire", "#a892ea"], ["daisy", "#ffffff"], ["rose", "#f7a884"], ["spire", "#ee8fb2"], ["tulip", "#f6c445"]];
  const full = [["bigPeony", "#ea5d8c"], ["daisy", "#ffffff"], ["rose", "#f58a6c"], ["bigPeony", "#f7a7bf"], ["tulip", "#f6c445"], ["rose", "#e0436f"], ["spire", "#8f7be0"]];
  const flowers = meadow(W, H, k, [
    { y: 0.985, n: 170, lo: 46, hi: 92, greens: ["#6db878", "#5caa6c"], blooms: soft, share: 0.42, size: 12, shape: edge },
    { y: 1.015, n: 250, lo: 24, hi: 66, greens: ["#3f8f5d", "#347c50"], blooms: full, share: 0.3, size: 15, shape: edge },
    { y: 1.04, n: 380, lo: 12, hi: 30, greens: [INK, "#21483b"] },
  ], { turns: true, flies: wide ? 5 : 3, wing: ["#f6c445", "#f08bb4", "#7db6ee"] });

  return (ctx, t, dt, m) => {
    const dx = -m.p * 8;
    yard(ctx, dx);
    if (wide && !still)
      for (let i = 0; i < 4; i++) {
        const q = (t * 0.11 + i / 4) % 1;
        ctx.globalAlpha = Math.sin(q * Math.PI) * 0.8;
        put(ctx, puff, hx + dx + 75 * k + Math.sin(q * 4 + 1) * 9 * k + q * 16 * k, gy - 200 * k - q * 46 * k, 0.6 + q);
      }
    ctx.globalAlpha = 1;
    // String, then the papers swinging from it.
    ctx.strokeStyle = "#a98d76";
    ctx.lineWidth = 1.3 * k;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const [x, y] = at(i / 24);
      ctx.lineTo(x + dx, y);
    }
    ctx.stroke();
    for (const p of papers) {
      const [x, y] = at(p.u);
      const d = x + dx - m.x;
      const want = m.in && Math.abs(d) < 90 * k ? Math.sign(d || 1) * (1 - Math.abs(d) / (90 * k)) * 0.5 : 0;
      p.push += (want - p.push) * Math.min(1, dt * 5);
      ctx.save();
      ctx.translate(x + dx, y);
      ctx.rotate(Math.sin(t * 1.3 + p.ph) * 0.05 + p.push);
      blit(ctx, p.art, -pw / 2 - 2 * k, -6.4 * k);
      ctx.restore();
    }
    // Petals drifting off the tree.
    ctx.fillStyle = "#f7b3ca";
    ctx.beginPath();
    for (const f of fall) {
      const q = (f.y + t * f.v) % 1;
      const x = tx + dx + (f.x * 260 - 120) * k - q * 130 * k + Math.sin(t * 1.1 + f.r) * 12 * k;
      const y = gy + (-120 + q * 150) * k;
      const a = t * 1.4 + f.r;
      ctx.moveTo(x + Math.cos(a) * 3 * k, y + Math.sin(a) * 3 * k);
      ctx.ellipse(x, y, 3 * k, 1.6 * k * (0.4 + 0.6 * Math.abs(Math.cos(t * 2 + f.r))), a, 0, TAU);
    }
    ctx.fill();
    flowers(ctx, t, dt, m);
  };
}

// Women's Day: lavender at golden hour. A path runs through the rows to a stone
// farmhouse, past a mimosa in flower (the day's own flower), a bicycle and a
// flower cart. All of it is one picture, except the nearest plants, which sway.
function farmhouse(g) {
  const stone = (x, y, w, h, seed) => {
    const wall = g.createLinearGradient(x, 0, x + w, 0);
    wall.addColorStop(0, "#d9b9a6");
    wall.addColorStop(1, "#ffe9cf");
    g.fillStyle = wall;
    g.fillRect(x, y, w, h);
    for (let i = 0; i < (w * h) / 55; i++) {
      g.fillStyle = i % 3 ? "rgba(150,100,90,.17)" : "rgba(255,255,255,.4)";
      g.beginPath();
      g.roundRect(x + 1 + rnd(i, seed) * (w - 8), y + 2 + Math.floor(rnd(i, seed + 1) * (h / 5)) * 5, 4 + rnd(i, seed + 2) * 4, 3.2, 1.2);
      g.fill();
    }
  };
  const roof = (x, y, w, h, hip) => {
    const gr = g.createLinearGradient(x, 0, x + w, 0);
    gr.addColorStop(0, "#b9604f");
    gr.addColorStop(1, "#ef9a70");
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(x - 5, y);
    g.lineTo(x + hip, y - h);
    g.lineTo(x + w - hip, y - h);
    g.lineTo(x + w + 5, y);
    g.fill();
    g.save();
    g.clip();
    for (let r = 0; r < h / 4; r++) for (let i = 0; i < w / 5 + 3; i++) {
      g.fillStyle = (i * 7 + r * 3) % 5 ? "rgba(120,45,50,.2)" : "rgba(255,225,180,.35)";
      g.beginPath();
      g.arc(x - 6 + i * 5 + (r % 2) * 2.5, y - h + r * 4 + 2, 2.1, 0, Math.PI);
      g.fill();
    }
    g.restore();
    line(g, "#96493f", 1.6, [x - 5, y], [x + w + 5, y]);
  };
  const window = (x, y, w, h) => {
    g.fillStyle = "#8a6fc0";
    g.fillRect(x - w * 0.5 - 4.6, y - h, 4, h);
    g.fillRect(x + w * 0.5 + 0.6, y - h, 4, h);
    g.fillStyle = "#ffd98a";
    g.fillRect(x - w / 2, y - h, w, h);
    line(g, "#fff6e6", 1, [x, y - h], [x, y]);
    line(g, "#fff6e6", 1, [x - w / 2, y - h * 0.5], [x + w / 2, y - h * 0.5]);
    line(g, "#a98474", 1.6, [x - w / 2 - 1, y + 0.8], [x + w / 2 + 1, y + 0.8]);
  };
  // Chimneys, the main house, and a lower wing on each side.
  [[-24, -74], [30, -74]].forEach(([x, y]) => { g.fillStyle = "#d3a892"; g.fillRect(x, y, 9, 22); g.fillStyle = "#a9776a"; g.fillRect(x - 1.5, y - 2, 12, 3.4); });
  stone(-84, -26, 46, 28, 3);
  roof(-84, -26, 46, 13, 6);
  stone(40, -22, 40, 24, 7);
  roof(40, -22, 40, 12, 6);
  stone(-40, -46, 82, 48, 11);
  roof(-40, -46, 82, 19, 13);
  [-27, 1, 29].forEach((x) => window(x, -29, 7.4, 11));
  [-27, 29].forEach((x) => window(x, -6, 7.4, 12));
  [-71, -53].forEach((x) => window(x, -8, 6, 9));
  g.fillStyle = "#8a5f58";
  g.beginPath();
  g.moveTo(50, 2);
  g.lineTo(50, -8);
  g.arc(60, -8, 10, Math.PI, 0);
  g.lineTo(70, 2);
  g.fill();
  for (const [c, r] of [["#fff1dc", 8.6], ["#4f8f78", 6.6]]) { g.fillStyle = c; g.beginPath(); g.moveTo(1 - r, 2); g.lineTo(1 - r, -12); g.arc(1, -12, r, Math.PI, 0); g.lineTo(1 + r, 2); g.fill(); }
  line(g, "#3b7260", 0.9, [1, -18], [1, 2]);
  disc(g, "#ffe1a0", 3.4, -7, 1);
  // Wisteria over the door and along the wall.
  for (let i = 0; i < 64; i++) {
    const x = -38 + rnd(i, 21) * 78;
    if (Math.abs(x - 1) < 9) continue;
    const y = -25 + Math.sin(x * 0.12) * 2 + rnd(i, 22) * 7;
    disc(g, i % 3 ? pick(["#a98be0", "#c6aef0", "#8d6ccb"], i, 23) : "#7fa070", x, y, 2.1);
  }
}
function flowerCart(g) {
  const wheel = (x, y, r) => {
    g.strokeStyle = "#7a4a63";
    g.lineWidth = 3.4;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.stroke();
    for (let i = 0; i < 8; i++) line(g, "#9a6580", 1.7, [x, y], [x + Math.cos((i / 8) * TAU) * r, y + Math.sin((i / 8) * TAU) * r]);
    disc(g, "#f3c860", x, y, 3.4);
  };
  g.fillStyle = "rgba(60,30,90,.28)";
  g.beginPath();
  g.ellipse(0, 1, 74, 6, 0, 0, TAU);
  g.fill();
  [-48, 48].forEach((x) => { g.fillStyle = "#b98463"; g.fillRect(x - 2, -116, 4, 80); g.fillStyle = "#e5b48c"; g.fillRect(x, -116, 1.6, 80); });
  // Flowers, stacked on two shelves.
  const bunch = (x, y, kind, i) => {
    poly(g, "#dfe6ea", [x - 8, y - 15], [x + 8, y - 15], [x + 6, y], [x - 6, y]);
    poly(g, "#b6c2cb", [x + 2, y - 15], [x + 8, y - 15], [x + 6, y], [x + 2, y]);
    for (let j = 0; j < 15; j++) {
      const a = -Math.PI * (0.12 + rnd(j, i) * 0.76);
      const d = 7 + rnd(j, i + 1) * 12;
      const [fx, fy] = [x + Math.cos(a) * d, y - 14 + Math.sin(a) * d];
      line(g, "#5c9468", 1, [x, y - 14], [fx, fy]);
      if (kind === "lavender") for (let q = 0; q < 4; q++) disc(g, q % 2 ? "#8a63c9" : "#b694ea", fx + (q % 2) - 0.5, fy + q * 1.9 - 2, 1.5);
      else if (kind === "mimosa") [[0, 0], [2.6, 1.4], [-2.2, 1.8], [0.6, -2.6]].forEach(([ox, oy], q) => disc(g, q % 2 ? "#ffe47a" : "#f5c12f", fx + ox, fy + oy, 1.7));
      else { disc(g, kind, fx, fy, 3.5); disc(g, "rgba(255,255,255,.5)", fx - 0.9, fy - 0.9, 1.5); }
    }
  };
  ["mimosa", "#ffffff", "lavender", "#f28fb0", "mimosa"].forEach((c, i) => bunch(-38 + i * 19, -58, c, i + 3));
  g.fillStyle = "#9c6a4c";
  g.fillRect(-52, -58, 104, 5);
  ["lavender", "#f6a04f", "mimosa", "#ffffff", "lavender"].forEach((c, i) => bunch(-41 + i * 20.5, -36, c, i + 13));
  const body = g.createLinearGradient(-58, 0, 58, 0);
  body.addColorStop(0, "#5f8f6c");
  body.addColorStop(1, "#8fc492");
  g.fillStyle = body;
  g.beginPath();
  g.roundRect(-58, -38, 116, 25, 4);
  g.fill();
  line(g, "#4b7759", 2, [-56, -15], [56, -15]);
  line(g, "#c9ecc0", 1.6, [-54, -36], [56, -36]);
  g.fillStyle = "#fffaf0";
  g.beginPath();
  g.roundRect(-29, -35, 58, 17, 4);
  g.fill();
  g.fillStyle = "#6b41b0";
  g.font = "800 11.5px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("8 MARCH", 0, -26);
  line(g, "#8a5a45", 3.6, [56, -26], [82, -36]);
  line(g, "#8a5a45", 3, [62, -14], [68, 0]);
  wheel(-44, -13, 13);
  wheel(44, -13, 13);
  // Striped awning with a scalloped edge.
  const AW = ["#7a4fc0", "#ffffff", "#5fa777", "#ffffff"];
  for (let i = 0; i < 12; i++) {
    const [a, b] = [-62 + i * 10.34, -62 + (i + 1) * 10.34];
    g.fillStyle = AW[i % 4];
    g.beginPath();
    g.moveTo(a * 0.8, -134);
    g.lineTo(b * 0.8 + 0.4, -134);
    g.lineTo(b + 0.4, -108);
    g.arc((a + b) / 2, -108, 5.3, 0, Math.PI);
    g.fill();
  }
  poly(g, "rgba(70,30,110,.16)", [-62, -113], [62, -113], [62, -108], [-62, -108]);
  poly(g, "rgba(255,235,190,.35)", [10, -134], [50, -134], [62, -108], [16, -108]);
}
function bicycle(g) {
  const [A, B] = [[-31, -20], [33, -20]];
  g.fillStyle = "rgba(60,30,90,.25)";
  g.beginPath();
  g.ellipse(0, 1, 56, 4.5, 0, 0, TAU);
  g.fill();
  [A, B].forEach(([x, y]) => {
    for (let i = 0; i < 12; i++) line(g, "rgba(255,255,255,.75)", 0.8, [x, y], [x + Math.cos((i / 12) * TAU) * 18, y + Math.sin((i / 12) * TAU) * 18]);
    for (const [c, w, r] of [["#3b3350", 3.2, 19], ["#e9dfee", 1.2, 16.8]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); }
    g.strokeStyle = "#8a63c9";
    g.lineWidth = 2.6;
    g.beginPath();
    g.arc(x, y, 22.4, Math.PI * 1.05, Math.PI * 1.85);
    g.stroke();
  });
  g.lineJoin = "round";
  line(g, "#8a63c9", 3.8, A, [-3, -18], [-13, -47], A);
  line(g, "#8a63c9", 3.8, [-3, -18], [22, -48]);
  g.strokeStyle = "#8a63c9";
  g.beginPath();
  g.moveTo(-11, -40);
  g.quadraticCurveTo(4, -22, 23, -43);
  g.stroke();
  line(g, "#8a63c9", 3.4, B, [20, -58]);
  line(g, "#cfd6dc", 2.6, [20, -58], [18, -64], [8, -63]);
  line(g, "#6b4630", 4, [10, -63], [4, -62]);
  line(g, "#cfd6dc", 2.4, [-13, -47], [-15, -54]);
  g.fillStyle = "#6b4630";
  g.beginPath();
  g.ellipse(-16, -56, 10, 3.6, 0.08, 0, TAU);
  g.fill();
  disc(g, "#cfd6dc", -3, -18, 5);
  line(g, "#3b3350", 2.2, [-3, -18], [1, -9]);
  // A basket of mimosa on the handlebars.
  for (let i = 0; i < 46; i++) { const a = -Math.PI * rnd(i, 31); const d = 5 + rnd(i, 32) * 13; disc(g, ["#6f9a5d", "#f5c12f", "#ffe47a", "#f8d24c"][i % 4], 33 + Math.cos(a) * d, -59 + Math.sin(a) * d * 0.9, i % 4 ? 2.5 : 3); }
  poly(g, "#c99662", [20, -60], [46, -60], [42, -42], [24, -42]);
  for (let i = 0; i < 4; i++) line(g, "#9c6b3f", 1, [21 + i * 0.8, -56 + i * 4], [45 - i * 0.8, -56 + i * 4]);
  line(g, "#e9c08c", 2, [19, -60], [47, -60]);
}
function lavender(W, H, k, still) {
  const wide = W > 700;
  const hy = H * 0.5;
  const vx = W * (wide ? 0.53 : 0.44); // where the rows and the path meet
  const mx = W * (wide ? 0.13 : 0.03); // the mimosa
  const ground = (z) => hy + 6 * k + z * (H * 1.04 - hy);
  const gap = (r, z) => vx + (r + Math.sign(r) * 0.15) * 92 * k * (0.07 + z * 1.02);
  // Plants: a fan of stems, each with a flower spike, lit from the right.
  const TONES = [["#b79bdc", "#cbb3ea", "#e6cdf0"], ["#9673d2", "#b08fe2", "#dcb9ee"], ["#7443ba", "#9567d6", "#c79bea"]];
  const plant = (s, c, tone) => {
    const h = 66 * s * k;
    return cut(h * 1.6 + 6, h + 4, (g) => {
      const cx = h * 0.8 + 3;
      const u = h / 66;
      g.lineCap = "round";
      for (let i = 0; i < 11; i++) { const a = (rnd(i, c + 40) - 0.5) * 2; g.strokeStyle = ["#57806a", "#7ba07f", "#9dbb8e"][i % 3]; g.lineWidth = Math.max(0.6, 2.6 * u); g.beginPath(); g.moveTo(cx, h + 2); g.quadraticCurveTo(cx + a * 10 * u, h - 20 * u, cx + a * 27 * u, h - (16 + rnd(i, c) * 16) * u); g.stroke(); }
      const n = s < 0.3 ? 9 : 17;
      for (let e = 0; e < n; e++) {
        const j = (e * 7) % n;
        const q = (j / (n - 1)) * 2 - 1;
        const a = q * 0.78 + (rnd(j, c + 5) - 0.5) * 0.12;
        const len = h * (0.97 - q * q * 0.14 - rnd(j, c + 9) * 0.2);
        const tx = cx + Math.sin(a) * len;
        const ty = h + 2 - Math.cos(a) * len;
        line(g, "#6d9473", Math.max(0.5, 1.2 * u), [cx + q * 4 * u, h], [tx, ty + 14 * u]);
        for (let b = 7; b >= 0; b--) {
          const f = b / 8;
          g.fillStyle = TONES[tone][b < 2 || (b + e) % 3 === 0 ? 2 : (b + e) % 2];
          g.beginPath();
          g.ellipse(tx - Math.sin(a) * f * 25 * u + (b % 2 ? 1.5 : -1.5) * u, ty + Math.cos(a) * f * 25 * u + 2 * u, (1.5 + b * 0.24) * u + 0.25, 2.5 * u + 0.25, a, 0, TAU);
          g.fill();
        }
      }
    });
  };
  const sizes = [0.1, 0.16, 0.24, 0.34, 0.46, 0.6, 0.76];
  const arts = sizes.map((s, i) => [0, 1, 2].map((c) => plant(s, c, i < 2 ? 0 : i < 4 ? 1 : 2)));
  const live = [0.86, 1.06].map((s) => [0, 1, 2].map((c) => plant(s, c + 3, 2)));
  sheet([...arts, ...live].flat());

  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.2, "#f3e6f4"], [0.36, "#fddccb"], [0.5, "#ffe3a8"], [1, "#ffe3a8"]]);
    const sx = W * (wide ? 0.685 : 0.74);
    const glow = g.createRadialGradient(sx, hy - 44 * k, 0, sx, hy - 44 * k, 120 * k);
    glow.addColorStop(0, "rgba(255,246,205,.95)");
    glow.addColorStop(0.3, "rgba(255,226,160,.5)");
    glow.addColorStop(1, "rgba(255,226,160,0)");
    g.fillStyle = glow;
    g.fillRect(sx - 190 * k, 0, 380 * k, H);
    disc(g, "#fffbe6", sx, hy - 44 * k, 21 * k);
    [[0.3, 0.2, 120], [0.45, 0.28, 80], [0.87, 0.19, 130], [0.6, 0.15, 70]].forEach(([f, y, w], i) => {
      for (const [c, o] of [["rgba(214,178,222,.6)", 3], ["rgba(255,248,240,.95)", 0]]) { g.fillStyle = c; g.beginPath(); for (let j = 0; j < 6; j++) { const q = j / 5; const r = w * (0.06 + 0.1 * Math.sin(q * Math.PI)) * (0.8 + rnd(j, i) * 0.4) * k; dot(g, W * f + (q - 0.5) * w * 0.8 * k, H * y - r * 0.4 + o * k, r); } g.roundRect(W * f - w * 0.5 * k, H * y + o * k, w * k, 5 * k, 2.5 * k); g.fill(); }
    });
    // Hills, paler with distance, the nearest one farmed.
    land(g, W, H, ridge(hy - 34 * k, 26 * k, 210 * k, 2), "#dcc5e8");
    land(g, W, H, ridge(hy - 20 * k, 20 * k, 150 * k, 5.2), "#c5abdd");
    const near = ridge(hy - 8 * k, 13 * k, 175 * k, 0.8);
    const hill = g.createLinearGradient(0, hy - 24 * k, 0, hy + 14 * k);
    hill.addColorStop(0, "#d5d79c");
    hill.addColorStop(1, "#a3bd85");
    land(g, W, H, near, hill);
    for (let i = -2; i < W / (58 * k) + 2; i++) {
      if (i % 3 === 1) continue;
      for (let r = 0; r < 5; r++) for (let j = 0; j < 20; j++) { const x = (i * 58 + j * 2.7 + r * 4) * k; disc(g, i % 3 ? "#e9c968" : pick(["#a783d8", "#bd9de6"], j, r), x, near(x) + (3 + r * 3.1) * k, 1.45 * k); }
    }
    const OLIVE = ["#7d9468", "#98ad79", "#b9c78e", "#dbdda6"];
    for (let x = -PAD, i = 0; x < W + PAD; i++, x += (16 + rnd(i, 51) * 26) * k) { const r = (4 + rnd(i, 52) * 5) * k; canopy(g, [[x, hy + 2 * k - r * 0.3, r], [x + r, hy + 3 * k, r * 0.7]], OLIVE, i, 0); }
    // The fields, and the path through them.
    const soil = g.createLinearGradient(0, hy, 0, H);
    soil.addColorStop(0, "#c5cb95");
    soil.addColorStop(0.35, "#93aa78");
    soil.addColorStop(1, "#56775e");
    land(g, W, H, () => hy + 5 * k, soil);
    const path = (q, c) => poly(g, c, [vx - 7 * q * k, ground(0)], [vx + 7 * q * k, ground(0)], [vx + 56 * q * k, H + 2], [vx - 56 * q * k, H + 2]);
    path(1.12, "#a9a872");
    path(1, "#ecd2a4");
    path(0.5, "#f8e5bf");
    for (let i = 0; i < 90; i++) { const z = rnd(i, 61); g.fillStyle = i % 2 ? "rgba(150,105,85,.4)" : "rgba(255,255,255,.6)"; g.beginPath(); g.ellipse(vx + (rnd(i, 62) - 0.5) * (14 + 92 * z) * k, ground(z), (0.6 + z * 2.4) * k, (0.4 + z) * k, 0, 0, TAU); g.fill(); }
    // The farm: cypresses and olives round the house, and a low wall.
    const cypress = (x, h) => {
      for (const [c, o, q] of [["#4d6d58", 0, 1], ["#6c8b62", 0.16, 0.66], ["#a2b272", 0.34, 0.3]]) { g.fillStyle = c; g.beginPath(); g.moveTo(x + o * h * 0.1, hy + 5 * k - h * (1 - o * 0.16)); g.bezierCurveTo(x + h * (0.13 * q + o * 0.1), hy - h * 0.5, x + h * (0.12 * q + o * 0.1), hy, x + o * h * 0.1, hy + 6 * k); g.bezierCurveTo(x - h * (0.12 * q - o * 0.1), hy, x - h * (0.13 * q - o * 0.1), hy - h * 0.5, x + o * h * 0.1, hy + 5 * k - h * (1 - o * 0.16)); g.fill(); }
    };
    [[-128, 74], [-112, 92], [-98, 68], [98, 84], [114, 98], [130, 70]].forEach(([x, h]) => cypress(vx + x * k, h * k));
    (wide ? [0.04, 0.25, 0.31, 0.37, 0.68, 0.74, 0.87, 0.93, 0.985] : [0.84, 0.97]).forEach((f, i) => bigTree(g, W * f, hy + 8 * k, (44 + rnd(i, 54) * 20) * k, OLIVE, ["#86705f", "#b39a80"], i + 2, 1.4 * k));
    g.save();
    g.translate(vx, hy + 6 * k);
    g.scale(1.12 * k, 1.12 * k);
    farmhouse(g);
    g.restore();
    for (let x = -PAD, i = 0; x < W + PAD; i++, x += 7.4 * k) { if (Math.abs(x - vx) < 92 * k) continue; for (let r = 0; r < 2; r++) { g.fillStyle = pick(["#d8c0b2", "#c6aa9f", "#eddac6"], i, 55 + r); g.beginPath(); g.roundRect(x + r * 3 * k, hy + (9 - r * 4.4) * k, 6.9 * k, 4 * k, 1.6 * k); g.fill(); } }
    // Rows of lavender, far to near; each row has its own shadow on the soil.
    const rows = Math.ceil(W / (92 * k)) + 3;
    for (let d = 0; d < 32; d++) {
      const z = ((d + 0.6) / 32) ** 1.75 * 0.9;
      const s = 0.07 + z * 0.78;
      const q = sizes.findIndex((v) => v >= s - 0.05);
      const art = arts[q < 0 ? sizes.length - 1 : q];
      // The nearest rows leave room for the tree, the bicycle and the cart.
      for (let r = -rows * 3; r <= rows * 3; r++) {
        const x = gap(r, z) + (rnd(d * 31 + r, 1) - 0.5) * 9 * z * k;
        if (!r || x < -PAD - 30 || x > W + PAD + 30) continue;
        const y = ground(z) + (rnd(d * 17 + r, 2) - 0.5) * 3 * z * k;
        g.fillStyle = "rgba(58,38,96,.2)";
        g.beginPath();
        g.ellipse(x - 5 * s * k, y, 34 * s * k, 6 * s * k, 0, 0, TAU);
        g.fill();
        const a = art[Math.floor(rnd(d * 7 + r, 3) * 3)];
        blit(g, a, x - a.w / 2, y - a.h);
      }
    }
    // Warm light over the far rows joins them to the hills.
    const haze = g.createLinearGradient(0, hy, 0, H * 0.74);
    haze.addColorStop(0, "rgba(255,226,178,.4)");
    haze.addColorStop(1, "rgba(255,226,178,0)");
    g.fillStyle = haze;
    g.fillRect(-PAD, hy + 8 * k, W + PAD * 2, H * 0.25);
    const lawn = (x, y, w, h) => { const gr = g.createLinearGradient(0, y - h, 0, y + h); gr.addColorStop(0, "#b4c983"); gr.addColorStop(1, "#6f9a68"); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, TAU); g.fill(); for (let i = 0; i < w / (2.6 * k); i++) { const a = rnd(i, 71) * TAU; const e = Math.sqrt(rnd(i, 72)); const [gx, gy] = [x + Math.cos(a) * w * e, y + Math.sin(a) * h * e]; line(g, i % 2 ? "#8db572" : "#d3e0a0", 1.2 * k, [gx, gy], [gx + 2 * k, gy - 6 * k]); } };
    const at = (x, y, q, fn) => { g.save(); g.translate(x, y); g.scale(q * k, q * k); fn(g); g.restore(); };
    const cx = W * (wide ? 0.795 : 0.77);
    const by = H * 0.835;
    lawn(mx + (wide ? 50 : 10) * k, by + 2 * k, (wide ? 165 : 90) * k, 17 * k);
    lawn(cx + 4 * k, by + 2 * k, 112 * k, 15 * k);
    // The mimosa: feathery green under clouds of yellow pompoms.
    const th = 218 * k;
    g.fillStyle = "rgba(60,30,90,.2)";
    g.beginPath();
    g.ellipse(mx - 10 * k, by, 80 * k, 7 * k, 0, 0, TAU);
    g.fill();
    bigTree(g, mx, by, th, ["#6f8d55", "#9ba348", "#dcb336", "#f8d250"], ["#80604f", "#b08a6c"], 9, 2.6 * k);
    for (let i = 0; i < 620; i++) {
      const a = rnd(i, 81) * TAU;
      const d = Math.sqrt(rnd(i, 82));
      const [x, y] = [mx + Math.cos(a) * d * th * 0.42, by - th * 0.79 + Math.sin(a) * d * th * 0.24];
      disc(g, ["#f2bb2b", "#fbd54d", "#ffe884", "#fff3b4"][Math.min(3, Math.floor(rnd(i, 83) * 2.4 + (Math.cos(a) * d > 0.1 || Math.sin(a) * d < -0.3 ? 1.2 : 0)))], x, y, (1.6 + rnd(i, 84) * 2) * k);
    }
    for (let i = 0; i < 60; i++) disc(g, i % 2 ? "#fbd54d" : "#f2bb2b", mx + (rnd(i, 85) - 0.5) * 190 * k, by + (rnd(i, 86) - 0.4) * 18 * k, 1.6 * k);
    if (wide) at(mx + 92 * k, by + 6 * k, 1.12, bicycle);
    at(cx, by + 6 * k, wide ? 1.1 : 0.86, flowerCart);
  });
  // The nearest plants sway in two rows, each kept as a picture. They are
  // redrawn in turn, so a frame only ever draws one row.
  const near = [[1.01, 0, 47], [1.1, 1, 56]].map(([y, size, step], b) => {
    const list = [];
    for (let x = -PAD - 10, i = 0; x < W + PAD + 20; i++, x += step * k) {
      if (Math.abs(x - vx) < (60 + b * 6) * k) continue;
      list.push({ x: x + (rnd(i, b + 91) - 0.5) * 16 * k, a: live[size][Math.floor(rnd(i, b + 93) * 3)], ph: rnd(i, b + 95) * 2, push: 0 });
    }
    const h = 82 * k;
    const s = sprite(W + PAD * 2, h, () => {});
    return { list, s, h, y: H * y, g: s.cv.getContext("2d"), dx: -(10 + b * 8) };
  });
  const sway = (row, t, dt, m) => {
    const { g } = row;
    g.clearRect(0, 0, W + PAD * 2, row.h);
    for (const p of row.list) {
      const d = p.x + row.dx * m.p - m.x;
      const r = 120 * k;
      const want = m.in && Math.abs(d) < r && m.y > row.y - 110 * k ? Math.sign(d || 1) * (1 - Math.abs(d) / r) * 0.55 : 0;
      p.push += (want - p.push) * Math.min(1, dt * 6);
      g.save();
      g.translate(p.x + PAD, row.h);
      g.transform(1, 0, -(Math.sin(t * 1.2 + p.x * 0.011 + p.ph * 0.3) * 0.07 + p.push), 1, 0, 0);
      blit(g, p.a, -p.a.w / 2, -p.a.h);
      g.restore();
    }
  };
  const front = strip(W, H, H - 30 * k, (g) => tufts(g, W, () => H + 2, W / 3, 6 * k, 20 * k, INK, 4));
  const smoke = glowSprite(11 * k, "255,250,245", 0.7);
  const bee = sprite(16 * k, 12 * k, (g) => {
    g.scale(k, k);
    g.fillStyle = "rgba(255,255,255,.85)";
    g.beginPath();
    g.ellipse(6.5, 3.4, 2.4, 3.4, -0.4, 0, TAU);
    g.ellipse(10, 3.4, 2.2, 3.2, 0.4, 0, TAU);
    g.fill();
    g.fillStyle = "#f5c12f";
    g.beginPath();
    g.ellipse(8, 7.4, 5, 3.3, 0, 0, TAU);
    g.fill();
    line(g, INK, 1.4, [6.4, 4.6], [6.4, 10.2]);
    line(g, INK, 1.4, [9.2, 4.6], [9.2, 10.2]);
    disc(g, INK, 12.4, 7, 1.5);
  });
  let turn = -1;
  return (ctx, t, dt, m) => {
    const dx = -m.p * 6;
    back(ctx, dx);
    if (!still) for (let i = 0; i < 3; i++) { const q = (t * 0.1 + i / 3) % 1; ctx.globalAlpha = Math.sin(q * Math.PI) * 0.7; put(ctx, smoke, vx + dx + (39 + Math.sin(q * 5) * 4 + q * 16) * k, hy - (80 + q * 34) * k, 0.4 + q * 0.8); }
    ctx.globalAlpha = 1;
    // Mimosa pompoms on the breeze.
    ctx.fillStyle = "#f8cf45";
    ctx.beginPath();
    for (let i = 0; i < (wide ? 12 : 6); i++) {
      const q = (t * (0.035 + rnd(i, 101) * 0.02) + rnd(i, 102)) % 1;
      dot(ctx, mx + dx + (q * 420 - 60 + rnd(i, 103) * 90) * k, H * 0.28 + q * H * 0.62 + Math.sin(t * 1.3 + i * 2) * 8 * k, (1.5 + rnd(i, 104)) * k);
    }
    ctx.fill();
    if (turn < 0) near.forEach((row) => sway(row, t, dt, m));
    else sway(near[turn % 2], t, dt * 2, m);
    turn++;
    near.forEach((row, b) => {
      ctx.drawImage(row.s.cv, -PAD + clamp(row.dx * m.p, -PAD, PAD), row.y - row.h, row.s.w, row.h);
      if (b) return;
      for (let i = 0; i < (wide ? 4 : 2); i++) put(ctx, bee, W * ((i + 0.6) / (wide ? 4 : 2) - 0.02) + Math.sin(t * 0.5 + i * 2) * 46 * k + Math.sin(t * 2.3 + i) * 7 * k, H * 0.73 + Math.sin(t * 1.1 + i * 3) * 13 * k);
    });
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

// Foliage in clumps, lit from the upper left, with loose leaves over the edges.
function canopy(g, blobs, tones, seed, leaf) {
  tones.forEach((c, j) => {
    const s = [1, 0.84, 0.6, 0.34][j];
    g.fillStyle = c;
    g.beginPath();
    blobs.forEach(([x, y, r], b) => {
      dot(g, x - j * r * 0.09, y - j * r * 0.12, r * 0.7 * s);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + b + j * 0.7;
        dot(g, x - j * r * 0.09 + Math.cos(a) * r * 0.62 * s, y - j * r * 0.12 + Math.sin(a) * r * 0.54 * s, r * (0.36 + rnd(i + b * 9, seed) * 0.12) * s);
      }
    });
    g.fill();
  });
  if (!leaf) return;
  tones.forEach((c, j) => {
    g.fillStyle = c;
    g.beginPath();
    blobs.forEach(([x, y, r], b) => {
      const n = Math.round(r / leaf / 1.1);
      for (let i = 0; i < n; i++) {
        const q = b * 97 + i * 7 + j;
        const a = rnd(q, seed + 1) * TAU;
        const d = r * (0.3 + rnd(q, seed + 2) * 0.72);
        const [lx, ly] = [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.9];
        g.moveTo(lx + leaf, ly);
        g.ellipse(lx, ly, leaf, leaf * 0.5, rnd(q, seed + 3) * 3, 0, TAU);
      }
    });
    g.fill();
  });
}
// A tall tree with a flared foot and a wide crown. bark: [shade, light].
function bigTree(g, x, y, h, tones, bark, seed, leaf) {
  const w = h * 0.05;
  const lean = (rnd(seed, 1) - 0.5) * h * 0.08;
  const X = x + lean;
  const trunk = (c, l, r) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x + l * w * 2.3, y + 2);
    g.quadraticCurveTo(x + l * w, y - h * 0.1, X + l * w * 0.75, y - h * 0.6);
    g.lineTo(X + r * w * 0.75, y - h * 0.6);
    g.quadraticCurveTo(x + r * w, y - h * 0.1, x + r * w * 2.3, y + 2);
    g.quadraticCurveTo(x + r * w * 0.8, y - h * 0.03, x, y);
    g.quadraticCurveTo(x + l * w * 0.8, y - h * 0.03, x + l * w * 2.3, y + 2);
    g.fill();
  };
  g.lineCap = "round";
  [[-0.24, 0.5, 0.72], [0.25, 0.46, 0.74], [-0.1, 0.56, 0.84], [0.13, 0.55, 0.88]].forEach(([dx, a, b], i) => {
    g.strokeStyle = bark[i % 2];
    g.lineWidth = w * (i < 2 ? 0.75 : 0.9);
    g.beginPath();
    g.moveTo(X, y - h * a);
    g.quadraticCurveTo(X + dx * h * 0.3, y - h * (a + b) * 0.5, X + dx * h, y - h * b);
    g.stroke();
  });
  trunk(bark[0], -1, 1);
  trunk(bark[1], -1, 0.1);
  const blobs = [[-0.29, 0.69, 0.14], [0.3, 0.7, 0.14], [-0.17, 0.8, 0.17], [0.18, 0.81, 0.17], [0, 0.74, 0.16], [0.01, 0.88, 0.15]].map(([dx, dy, r], i) => [X + (dx + (rnd(i, seed + 2) - 0.5) * 0.05) * h, y - (dy + (rnd(i, seed + 3) - 0.5) * 0.04) * h, r * h * (0.9 + rnd(i, seed + 4) * 0.2)]);
  canopy(g, blobs, tones, seed, leaf);
}
// Facing left, feet at (0, 0), 150 wide at s = 1.
function elephant(g, s, flip) {
  g.save();
  g.scale(flip ? -s : s, s);
  g.translate(-80, -98);
  g.fillStyle = "rgba(20,60,45,.25)";
  g.beginPath();
  g.ellipse(88, 98, 66, 5, 0, 0, TAU);
  g.fill();
  poly(g, "#56656b", [87, 66], [105, 66], [103, 96], [90, 96]);
  poly(g, "#56656b", [105, 66], [124, 66], [119, 96], [107, 96]);
  const body = new Path2D(ELEPHANT);
  const gr = g.createLinearGradient(40, 8, 70, 98);
  gr.addColorStop(0, "#b4c1c4");
  gr.addColorStop(0.5, "#8f9ea3");
  gr.addColorStop(1, "#6a7a80");
  g.fillStyle = gr;
  g.fill(body);
  g.save();
  g.clip(body);
  g.fillStyle = "rgba(40,55,65,.2)";
  g.beginPath();
  g.ellipse(104, 82, 50, 17, 0, 0, TAU);
  g.fill();
  g.fillStyle = "rgba(255,255,255,.2)";
  g.beginPath();
  g.ellipse(92, 12, 44, 7, 0.06, 0, TAU);
  g.ellipse(36, 24, 9, 7, -0.6, 0, TAU);
  g.fill();
  for (let i = 0; i < 9; i++) line(g, "rgba(40,55,65,.26)", 0.9, [18, 50 + i * 4.6], [25, 51.6 + i * 4.6], [33, 50 + i * 4.6]);
  [[68, 0], [74, 0], [80, 0], [124, 0], [130, 0], [136, 0]].forEach(([x]) => { g.fillStyle = "#d5dcd8"; g.beginPath(); g.ellipse(x + 1, 97.5, 2.4, 2.6, 0, 0, TAU); g.fill(); });
  g.restore();
  g.fillStyle = "#fdf6e3";
  g.beginPath();
  g.moveTo(38, 55);
  g.quadraticCurveTo(33, 69, 19, 68);
  g.quadraticCurveTo(29, 64, 32, 53);
  g.fill();
  g.beginPath();
  g.moveTo(51, 17);
  g.bezierCurveTo(68, 10, 84, 22, 83, 40);
  g.bezierCurveTo(82, 56, 70, 66, 62, 59);
  g.bezierCurveTo(52, 50, 45, 33, 51, 17);
  g.fillStyle = "#7c8c92";
  g.fill();
  g.beginPath();
  g.moveTo(54, 21);
  g.bezierCurveTo(66, 16, 79, 25, 78, 39);
  g.bezierCurveTo(77, 51, 69, 58, 64, 54);
  g.bezierCurveTo(56, 47, 50, 34, 54, 21);
  g.fillStyle = "#a3aeb0";
  g.fill();
  disc(g, "#2b353b", 39, 37, 1.9);
  disc(g, "#fff", 38.4, 36.3, 0.6);
  line(g, "rgba(40,55,65,.35)", 0.9, [35, 33.6], [39, 32.4], [43, 34]);
  g.restore();
}
// A grey crowned crane, feet at (0, 0), about 70 tall, facing right.
function crane(g, s, flip, down) {
  g.save();
  g.scale(flip ? -s : s, s);
  line(g, "#3a4146", 1.5, [-2, -26], [-4, -12], [-3, 0], [2, 0]);
  line(g, "#3a4146", 1.5, [3, -26], [4, -12], [5, 0], [10, 0]);
  const fill = (c, d) => { g.fillStyle = c; g.fill(new Path2D(d)); };
  fill("#8c3f2c", "M-10 -36 C-20 -34 -27 -28 -30 -18 C-22 -21 -14 -24 -6 -26Z");
  fill("#9fb0ba", "M-13 -38 C-6 -46 8 -45 13 -37 C14 -28 4 -22 -6 -24 C-14 -26 -18 -32 -13 -38Z");
  fill("#ffffff", "M-12 -37 C-4 -42 6 -39 7 -33 C0 -28 -12 -28 -22 -24 C-20 -30 -17 -34 -12 -37Z");
  fill("#f0bd4a", "M-16 -32 C-8 -33 0 -32 5 -31 C-2 -27 -12 -28 -22 -24Z");
  g.save();
  if (down) { g.translate(10, -38); g.rotate(1.5); g.translate(-10, 38); }
  fill("#b7c5cd", "M6 -40 C14 -46 9 -56 13 -66 L18 -65 C17 -56 20 -44 13 -35Z");
  for (let i = -4; i <= 4; i++) line(g, "#f2c24c", 0.9, [13.5, -70], [11 + i * 2.1 - 2, -82 + Math.abs(i) * 1.1]);
  disc(g, "#20262b", 16, -68, 4.8);
  fill("#ffffff", "M14.4 -68.6 C17 -70 20 -68 19 -65 C17 -63.6 14.6 -65 14.4 -68.6Z");
  disc(g, "#d8353f", 17.4, -62.6, 1.5);
  fill("#4a5257", "M20 -69.4 L28 -66.6 L20 -66Z");
  disc(g, "#fff", 17.4, -69.6, 0.9);
  g.restore();
  g.restore();
}
// A colobus monkey on a branch, sitting at (0, 0), its white tail hanging.
function colobus(g, s) {
  g.save();
  g.scale(s, s);
  line(g, "#f6f8f6", 3, [2, -3], [5, 14], [3, 32]);
  g.fillStyle = "#f6f8f6";
  g.beginPath();
  g.ellipse(3, 36, 4.2, 9, 0.05, 0, TAU);
  g.fill();
  g.fillStyle = "#1f2528";
  g.beginPath();
  g.ellipse(0, -12, 9.6, 13, 0, 0, TAU);
  g.ellipse(-7, -1, 6, 4.4, 0, 0, TAU);
  g.ellipse(7, -1, 6, 4.4, 0, 0, TAU);
  g.fill();
  g.fillStyle = "#f6f8f6";
  g.fill(new Path2D("M-8 -22 C-15 -16 -16 -4 -12 5 C-10 0 -9 -8 -6 -14Z M8 -22 C15 -16 16 -4 12 5 C10 0 9 -8 6 -14Z"));
  disc(g, "#f6f8f6", 0, -28, 8.6);
  disc(g, "#1f2528", 0, -32, 6.6);
  g.fillStyle = "#4a4f52";
  g.beginPath();
  g.ellipse(0, -27, 5, 5.6, 0, 0, TAU);
  g.fill();
  disc(g, "#fff", -2, -28.6, 1.3);
  disc(g, "#fff", 2, -28.6, 1.3);
  disc(g, "#14181a", -2, -28.5, 0.8);
  disc(g, "#14181a", 2, -28.5, 0.8);
  g.restore();
}

// Mazingira Day: a waterfall in the forest, the wildlife that needs it, and a
// row of trees just planted.
function forest(W, H, k, still) {
  const wide = W > 700;
  const cx = W * (wide ? 0.5 : 0.56);
  const fallY = H * 0.3;
  const pool = H * 0.735;
  const fw = 30 * k; // half the width of the falls
  const bank = (x) => H * 0.79 + Math.sin(x / (90 * k)) * 4 * k;
  const shore = (y, d) => cx + d * (74 + ((y - pool) / (H - pool)) ** 1.4 * (wide ? 250 : 120)) * k; // the river's edges
  const back = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.3, "#e6f4ea"], [0.6, "#d8eecf"], [1, "#bfe3bd"]]);
    g.save();
    g.translate(cx, H * 0.34);
    g.scale(2.4, 1);
    shade(g, 100 * k, "255,250,205", 0.85);
    g.restore();
    const rough = (y, amp, len, seed, c) => {
      const r = ridge(y, amp, len, seed);
      land(g, W, H, r, c);
      g.beginPath();
      for (let x = -PAD, i = 0; x < W + PAD; x += 9 * k, i++) dot(g, x, r(x) + 2 * k, (5 + rnd(i, seed) * 6) * k);
      g.fill();
    };
    rough(H * 0.42, 26 * k, 210 * k, 1, "#cbe5d5");
    rough(H * 0.5, 20 * k, 150 * k, 4, "#b2d9bf");
    for (let x = -PAD, i = 0; x < W + PAD; i++) {
      if (Math.abs(x - cx) > 150 * k) bigTree(g, x, H * 0.78, (108 + rnd(i, 3) * 50) * k, ["#8fc6a0", "#a2d2ac", "#b8deb9"], ["#86ab92", "#9bbda3"], i, 2.6 * k);
      x += (40 + rnd(i, 5) * 30) * k;
    }
    // The wood thickens towards us: haze on its floor, a nearer rank of trees,
    // and wooded slopes coming down from the cliff.
    const floor = g.createLinearGradient(0, H * 0.58, 0, H * 0.78);
    floor.addColorStop(0, "rgba(140,200,150,0)");
    floor.addColorStop(1, "rgba(110,184,126,.95)");
    g.fillStyle = floor;
    g.fillRect(-PAD, H * 0.58, W + PAD * 2, H * 0.22);
    const SOFT = ["#63ab7c", "#7cbf8c", "#97d09c", "#b6e0ab"];
    for (let x = -PAD, i = 0; x < W + PAD; i++) {
      if (Math.abs(x - cx) > 205 * k) bigTree(g, x, H * 0.785, (86 + rnd(i, 13) * 52) * k, SOFT, ["#6f8f78", "#88a68c"], i + 60, 2.4 * k);
      x += (52 + rnd(i, 15) * 42) * k;
    }
    [-1, 1].forEach((d) => {
      const heap = [];
      for (let i = 0; i < 20; i++) { const u = i / 19; heap.push([cx + d * (150 + u * 190) * k, H * (0.5 + Math.sqrt(u) * 0.235) + rnd(i, 16) * 9 * k, (21 - u * 5 + rnd(i, 17) * 6) * k]); }
      for (let i = 0; i < 16; i++) heap.push([cx + d * (176 + rnd(i, 18) * 110) * k, H * (0.67 + rnd(i, 19) * 0.09), (15 + rnd(i, 20) * 7) * k]);
      canopy(g, heap, ["#4f9d6c", "#67b17b", "#85c58a", "#aadba0"], 12 + d, 2.3 * k);
    });
    // The cliff either side of the falls.
    [-1, 1].forEach((d) => {
      const at = (x, y) => [cx + d * x * k, y];
      poly(g, "#7f9488", at(22, fallY), at(96, fallY + 4 * k), at(140, fallY + 26 * k), at(172, H * 0.56), at(214, H * 0.8), at(22, H * 0.8));
      for (let i = 0; i < 17; i++) {
        const x = 26 + i * 10.4;
        const top = Math.max(fallY + 3 * k, x > 96 ? fallY + ((x - 96) ** 1.35) * 0.72 * k : 0);
        poly(g, (d < 0 ? i % 3 === 0 : i % 3 === 1) ? "#a4b6a6" : i % 3 === 2 ? "#6c8378" : "#8da194", at(x, top), at(x + 8, top + 4 * k), at(x + 10 + rnd(i, 7) * 5, H * 0.8), at(x + 1, H * 0.8));
        if (i % 2) line(g, "rgba(50,75,65,.3)", 1.1 * k, at(x + 1, top + (26 + rnd(i, 8) * 40) * k), at(x + 9, top + (31 + rnd(i, 8) * 40) * k));
      }
      // Green ledges and trailing plants.
      const clumps = [[36, fallY - 2 * k, 15], [62, fallY - 5 * k, 19], [92, fallY, 18], [122, fallY + 16 * k, 19], [148, fallY + 46 * k, 17], [168, H * 0.58, 18], [52, H * 0.52, 9], [104, H * 0.57, 11], [84, H * 0.44, 8], [196, H * 0.7, 20], [140, H * 0.72, 15]].map(([x, y, r]) => [...at(x, y), r * k]);
      canopy(g, clumps, ["#3f8d60", "#57a66f", "#79c07f", "#a2d78f"], 3 + d, 2.2 * k);
      for (let i = 0; i < 16; i++) {
        const x = 30 + i * 8;
        const y = fallY + (x > 96 ? (x - 96) * 0.7 : 4) * k;
        g.strokeStyle = i % 2 ? "#57a66f" : "#3f8d60";
        g.lineWidth = 1.5 * k;
        g.beginPath();
        g.moveTo(...at(x, y));
        g.quadraticCurveTo(...at(x + 3, y + 14 * k), ...at(x - 1, y + (18 + rnd(i, 9) * 30) * k));
        g.stroke();
      }
    });
    // The falls.
    const fall = g.createLinearGradient(cx - fw, 0, cx + fw, 0);
    [[0, "#a9dbe3"], [0.2, "#e9fbfc"], [0.5, "#c5ebf0"], [0.8, "#f3fdfd"], [1, "#a2d5de"]].forEach(([o, c]) => fall.addColorStop(o, c));
    g.fillStyle = fall;
    g.beginPath();
    g.moveTo(cx - fw * 0.86, fallY - 2 * k);
    g.quadraticCurveTo(cx, fallY - 8 * k, cx + fw * 0.86, fallY - 2 * k);
    g.lineTo(cx + fw * 1.25, pool + 6 * k);
    g.lineTo(cx - fw * 1.25, pool + 6 * k);
    g.fill();
    // Banks, then the river between them.
    const grass = g.createLinearGradient(0, H * 0.74, 0, H);
    grass.addColorStop(0, "#82c47f");
    grass.addColorStop(0.45, "#55a466");
    grass.addColorStop(1, "#2c6f4e");
    land(g, W, H, (x) => bank(x) - 10 * k, grass);
    const water = g.createLinearGradient(0, pool, 0, H);
    water.addColorStop(0, "#c9eeee");
    water.addColorStop(0.3, "#7fcdd0");
    water.addColorStop(1, "#2a7f8c");
    for (const [c, grow] of [["#c9b98e", 7], [water, 0]]) {
      g.fillStyle = c;
      g.beginPath();
      for (let i = 0; i <= 16; i++) { const y = pool + ((H - pool) * i) / 16; g.lineTo(shore(y, -1) - (grow + Math.sin(i * 1.3) * 5) * k, y); }
      for (let i = 16; i >= 0; i--) { const y = pool + ((H - pool) * i) / 16; g.lineTo(shore(y, 1) + (grow + Math.sin(i * 1.7 + 1) * 5) * k, y); }
      g.fill();
    }
    g.fillStyle = "rgba(255,255,255,.3)";
    poly(g, "rgba(255,255,255,.28)", [cx - 26 * k, pool + 8 * k], [cx + 26 * k, pool + 8 * k], [cx + 17 * k, H], [cx - 17 * k, H]);
    // Boulders where the water lands and along the edges.
    [[-52, 0.75, 15], [50, 0.755, 17], [-76, 0.775, 11], [78, 0.78, 12], [-118, 0.84, 13], [134, 0.86, 15], [-22, 0.86, 8], [36, 0.91, 10]].forEach(([x, y, r], i) => {
      const [bx, by] = [cx + x * k, H * y];
      g.fillStyle = "rgba(20,80,90,.22)";
      g.beginPath();
      g.ellipse(bx, by + r * 0.42 * k, r * 1.35 * k, r * 0.3 * k, 0, 0, TAU);
      g.fill();
      for (const [c, sx, sy, q] of [["#6c8078", 0, 0, 1], ["#93a69b", -0.14, -0.16, 0.76], ["#b9c8bb", -0.26, -0.3, 0.4]]) {
        g.fillStyle = c;
        g.beginPath();
        g.ellipse(bx + sx * r * k, by + sy * r * k, r * q * k, r * 0.66 * q * k, 0.1 * (i % 3), 0, TAU);
        g.fill();
      }
    });
    // Nearer trees, and light falling through them.
    const near = wide ? [[0.2, 176], [0.31, 138], [0.7, 146], [0.8, 182], [0.89, 150], [0.1, 150]] : [[0.16, 150], [0.95, 142]];
    near.forEach(([f, h], i) => bigTree(g, W * f, H * 0.8, h * k, ["#3a8a5d", "#4f9f68", "#6eb878", "#97d08a"], ["#5b5446", "#7f7560"], i + 30, 2.8 * k));
    g.globalCompositeOperation = "source-atop";
    for (let i = 0; i < 7; i++) {
      const x = W * (0.02 + i * 0.16);
      const gr = g.createLinearGradient(0, H * 0.12, 0, H * 0.9);
      gr.addColorStop(0, "rgba(255,252,215,.3)");
      gr.addColorStop(1, "rgba(255,252,215,0)");
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x + 30 * k, 0);
      g.lineTo(x + 140 * k, H);
      g.lineTo(x + 62 * k, H);
      g.fill();
    }
    g.globalCompositeOperation = "source-over";
    // Undergrowth where the wood meets the bank, so the two run together.
    const dry = (x, y, gap) => x < shore(y, -1) - gap * k || x > shore(y, 1) + gap * k;
    [[0.772, 19, 30, ["#3f9160", "#56a56d", "#78bd80", "#a0d692"]], [0.8, 14, 58, ["#2f7f55", "#479864", "#69b377", "#92cd88"]]].forEach(([y, r, gap, tones], row) => {
      for (let x = -PAD, i = 0; x < W + PAD; i++, x += gap * k * (0.7 + rnd(i, row + 23) * 0.8)) {
        if (!dry(x, H * y, 46)) continue;
        // Lower and darker behind the seedlings, so they stand out.
        const plot = wide && x > cx + 335 * k && x < cx + 600 * k;
        if (plot && row) continue;
        const q = r * (0.75 + rnd(i, row + 25) * 0.6) * (plot ? 0.85 : 1) * k;
        canopy(g, [[x - q * 0.9, H * y + 2 * k, q * 0.7], [x + q * 0.85, H * y + 2 * k, q * 0.66], [x, H * y - q * 0.4, q]], plot ? ["#24694c", "#2d7854", "#37875d", "#429466"] : tones, i + row * 30, 2.2 * k);
        if (i % 3 === 1 && !plot) for (let j = 0; j < 7; j++) disc(g, pick(["#ffffff", "#f08bb4", "#f6c445", "#ef7a55"], i, 26), x + (rnd(j, i) - 0.5) * q * 2.4, H * y - rnd(j, i + 3) * q * 1.1, 2 * k);
      }
    });
    // Sunlit and shaded ground, leading the eye to the water.
    for (let i = 0; i < W / (34 * k); i++) {
      const [x, y] = [-PAD + rnd(i, 27) * (W + PAD * 2), H * (0.84 + rnd(i, 28) * 0.1)];
      if (!dry(x, y, 60)) continue;
      g.fillStyle = i % 2 ? "rgba(190,232,140,.3)" : "rgba(20,80,55,.16)";
      g.beginPath();
      g.ellipse(x, y, (26 + rnd(i, 29) * 34) * k, (3 + rnd(i, 30) * 3) * k, 0, 0, TAU);
      g.fill();
    }
    // Reeds in the shallows.
    [-1, 1].forEach((d) => {
      for (let i = 0; i < 26; i++) {
        const y = pool + (16 + (i % 13) * 4.4) * k;
        const x = shore(y, d) + d * (rnd(i, 35) * 20 - 7) * k;
        const l = (17 + rnd(i, 36) * 17) * k;
        const a = (rnd(i, 37) - 0.5) * 9 * k;
        line(g, ["#3f8f5a", "#6fba70", "#2f7a55"][i % 3], 1.7 * k, [x, y], [x + a * 0.4, y - l * 0.6], [x + a, y - l]);
        if (i % 4 === 0) line(g, "#8a5a38", 3.6 * k, [x + a * 0.85, y - l * 0.86], [x + a * 1.1, y - l * 1.12]);
      }
    });
    // A mossy log with toadstools, and stones.
    if (wide) {
      g.save();
      g.translate(W * 0.118, H * 0.872);
      g.scale(k, k);
      g.fillStyle = "rgba(20,70,50,.25)";
      g.beginPath();
      g.ellipse(4, 9, 58, 5, 0, 0, TAU);
      g.fill();
      g.fillStyle = "#6b513c";
      g.beginPath();
      g.roundRect(-50, -11, 100, 20, 9);
      g.fill();
      for (let i = 0; i < 5; i++) line(g, "#543f2f", 1.2, [-38 + i * 7, -3 + (i % 3) * 4], [0 + i * 8, -3 + (i % 3) * 4]);
      g.fillStyle = "#e0c49a";
      g.beginPath();
      g.ellipse(46, -1, 6.5, 10, 0, 0, TAU);
      g.fill();
      g.strokeStyle = "#b08f63";
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(46, -1, 4, 6.4, 0, 0, TAU);
      g.moveTo(48, -1);
      g.ellipse(46, -1, 1.8, 3, 0, 0, TAU);
      g.stroke();
      for (const [c, dy, q] of [["#4f9f5c", 0, 1], ["#7cc477", -1.4, 0.8]]) { g.fillStyle = c; g.beginPath(); [[-36, 11, 4.4], [-22, 13, 5.6], [-5, 12, 4.6], [6, 7, 3.4]].forEach(([x, rx, ry]) => { g.moveTo(x + rx, -9 + dy); g.ellipse(x, -9 + dy, rx * q, ry * q, 0, 0, TAU); }); g.fill(); }
      [[16, -11, 1], [26, -10, 0.7], [-46, 8, 0.9]].forEach(([x, y, q]) => { line(g, "#fdf3e3", 3.4 * q, [x, y], [x, y - 9 * q]); g.fillStyle = "#e2574c"; g.beginPath(); g.ellipse(x, y - 9 * q, 7.5 * q, 6 * q, 0, Math.PI, 0); g.fill(); disc(g, "#fff", x - 2.6 * q, y - 11.4 * q, 1.2 * q); disc(g, "#fff", x + 2.4 * q, y - 12 * q, 1 * q); });
      g.restore();
    }
    // Grass and flowers on the banks.
    for (let i = 0; i < W / (5 * k); i++) {
      const x = -PAD + rnd(i, 61) * (W + PAD * 2);
      const y = H * (0.8 + rnd(i, 62) * 0.17);
      if (x > shore(y, -1) - 14 * k && x < shore(y, 1) + 14 * k) continue;
      const c = ["#3f8f5a", "#6fba70", "#93d07f"][i % 3];
      [-1, 0, 1].forEach((d) => line(g, c, 1.3 * k, [x, y], [x + d * 3.4 * k, y - (6 + rnd(i, 63) * 5) * k]));
      if (i % 6 === 0) disc(g, pick(["#ffffff", "#f6c445", "#f08bb4", "#b9a5ee"], i, 64), x, y - 10 * k, 2.3 * k);
    }
  });
  const life = strip(W, H, H * 0.06, (g) => {
    const put2 = (x, y, fn) => { g.save(); g.translate(x, y); fn(); g.restore(); };
    // The elephants have come down to drink.
    const ex = wide ? cx - 205 * k : cx - 128 * k;
    put2(ex - (wide ? 104 : 0) * k, H * 0.868, () => wide && elephant(g, 0.62 * k, true));
    put2(ex, H * 0.9, () => elephant(g, (wide ? 1.06 : 0.84) * k, true));
    if (wide) put2(ex - 190 * k, H * 0.915, () => elephant(g, 0.86 * k, true));
    // Cranes on the other bank.
    const rx = wide ? cx + 232 * k : cx + 112 * k;
    put2(rx, H * 0.885, () => crane(g, 0.92 * k, true));
    if (wide) put2(rx + 52 * k, H * 0.9, () => crane(g, 0.88 * k, false));
    // Seedlings, each with its stake, and the tools that planted them.
    const sapling = (x, y, s, seed) => put2(x, y, () => {
      g.scale(s * k, s * k);
      g.fillStyle = "#6a4a35";
      g.beginPath();
      g.ellipse(0, 1, 15, 5.4, 0, 0, TAU);
      g.fill();
      g.fillStyle = "#8a6548";
      g.beginPath();
      g.ellipse(-1, -0.6, 11, 3.4, 0, 0, TAU);
      g.fill();
      line(g, "#c9a577", 2, [6, 0], [6, -34]);
      line(g, "#5b8a4a", 2, [0, 0], [-1, -20], [1, -42]);
      line(g, "#e8684a", 1.3, [-1, -24], [6, -25]);
      [[-1, -14, -1], [0, -20, 1], [0, -27, -1], [1, -33, 1], [1, -39, -1], [1, -42, 1]].forEach(([x1, y1, d], i) => {
        g.save();
        g.translate(x1, y1);
        g.rotate(d * (0.95 + rnd(i, seed) * 0.3));
        for (const [c, l] of [["#4faa5c", 0], ["#8ed67c", 1]]) {
          g.fillStyle = c;
          g.beginPath();
          g.moveTo(0, 0);
          g.quadraticCurveTo(-5.4, -8, 0, -16);
          g.quadraticCurveTo(l ? 0 : 5.4, -8, 0, 0);
          g.fill();
        }
        g.restore();
      });
    });
    const s0 = wide ? cx + 372 * k : cx + 62 * k;
    (wide ? [0, 1, 2, 3] : [1.4]).forEach((i) => sapling(s0 + i * 62 * k, H * (0.855 + (i % 2) * 0.03), 1.08 + (i % 2) * 0.12, i));
    if (wide) {
      // Watering can and spade.
      put2(s0 + 238 * k, H * 0.9, () => {
        g.scale(k, k);
        g.strokeStyle = "#2f8f86";
        g.lineWidth = 2.6;
        g.beginPath();
        g.arc(0, -27, 11, Math.PI, 0);
        g.stroke();
        g.beginPath();
        g.arc(14, -15, 9, -1.3, 1.3);
        g.stroke();
        poly(g, "#2f8f86", [-13, -8], [-32, -27], [-29, -30], [-11, -17]);
        poly(g, "#4fb3a8", [-36, -26], [-27, -35], [-25, -32], [-33, -24]);
        poly(g, "#3fa398", [-14, -27], [14, -27], [16, 0], [-16, 0]);
        poly(g, "#62c0b4", [-14, -27], [-5, -27], [-6, 0], [-16, 0]);
        g.fillStyle = "#2f8f86";
        g.fillRect(-16, -28.4, 32, 3);
      });
      put2(s0 - 36 * k, H * 0.885, () => {
        g.scale(k, k);
        g.rotate(0.12);
        line(g, "#a9763f", 3.2, [0, -12], [0, -58]);
        line(g, "#a9763f", 3.2, [-7, -59], [7, -59]);
        poly(g, "#aebbc2", [-8, -20], [8, -20], [7, -1], [0, 5], [-7, -1]);
        poly(g, "#d3dde1", [-8, -20], [-1, -20], [0, 5], [-7, -1]);
      });
    }
    // The two great trees that frame it all.
    const giant = (x, d, h, seed) => {
      const tones = ["#1f5f47", "#2f7c55", "#479864", "#74b974"];
      bigTree(g, x, H * 0.99, h * k, tones, ["#3b342c", "#63574a"], seed, 3.4 * k);
      // A branch towards the middle, with lianas.
      const bx = x + d * 108 * k;
      const by = H * 0.99 - h * 0.5 * k;
      g.lineCap = "round";
      g.strokeStyle = "#4b4238";
      g.lineWidth = 7 * k;
      g.beginPath();
      g.moveTo(x, H * 0.99 - h * 0.4 * k);
      g.quadraticCurveTo(x + d * 46 * k, by + 8 * k, bx, by);
      g.stroke();
      canopy(g, [[bx + d * 6 * k, by - 8 * k, 20 * k], [bx - d * 20 * k, by - 15 * k, 17 * k]], tones, seed + 7, 3.2 * k);
      [[34, 54], [58, 38], [86, 66]].forEach(([q, l]) => {
        const lx = x + d * q * k;
        const ly = by + (12 - q * 0.08) * k;
        g.strokeStyle = "#3f7d4f";
        g.lineWidth = 1.7 * k;
        g.beginPath();
        g.moveTo(lx, ly);
        g.quadraticCurveTo(lx + 5 * k, ly + l * 0.5 * k, lx - 2 * k, ly + l * k);
        g.stroke();
        for (let j = 1; j < 7; j++) { g.fillStyle = j % 2 ? "#5cab66" : "#3f8d55"; g.beginPath(); g.ellipse(lx + (j % 2 ? 4 : -2) * k, ly + (l * j * k) / 7, 3.6 * k, 1.8 * k, j % 2 ? 0.6 : -0.6, 0, TAU); g.fill(); }
      });
      return [x + d * 70 * k, by + 5 * k];
    };
    if (wide) {
      giant(W * 0.045, 1, 262, 51);
      const [mx, my] = giant(W * 0.958, -1, 270, 57);
      put2(mx, my - 2 * k, () => colobus(g, 0.95 * k));
      put2(mx + 27 * k, my + 5 * k, () => colobus(g, 0.72 * k));
    } else giant(W * 0.01, 1, 236, 51);
  });

  // Ferns along the front: they rustle, and bend away from the mouse.
  const fern = (c, size, seed) => cut(size * 2.3, size * 1.15, (g) => {
    const [x, y] = [size * 1.15, size * 1.13];
    g.strokeStyle = g.fillStyle = c;
    g.lineCap = "round";
    const n = 5 + (seed % 2);
    for (let j = 0; j < n; j++) {
      const s = (j / (n - 1)) * 2 - 1;
      const L = size * (0.74 + rnd(j, seed) * 0.26);
      const [ex, ey, qx, qy] = [x + s * L, y - L * (1 - Math.abs(s) * 0.62), x + s * L * 0.25, y - L * 0.95];
      g.lineWidth = 1.5 * k;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(qx, qy, ex, ey);
      g.stroke();
      g.beginPath();
      for (let q = 2; q < 14; q++) {
        const u = q / 14;
        const px = (1 - u) ** 2 * x + 2 * u * (1 - u) * qx + u * u * ex;
        const py = (1 - u) ** 2 * y + 2 * u * (1 - u) * qy + u * u * ey;
        const an = Math.atan2((1 - u) * (qy - y) + u * (ey - qy), (1 - u) * (qx - x) + u * (ex - qx));
        const r = Math.sin(Math.min(1, u * 1.15) * Math.PI * 0.86 + 0.3) * size * 0.062 + 0.8;
        [-1, 1].forEach((d) => { const [lx, ly] = [px + Math.cos(an + d * 1.1) * r, py + Math.sin(an + d * 1.1) * r]; g.moveTo(lx + r, ly); g.ellipse(lx, ly, r, r * 0.3, an + d * 1.05, 0, TAU); });
      }
      g.fill();
    }
  });
  const kinds = [["#2f7a55", 52], ["#245c49", 46], [INK, 40], [INK, 33]].flatMap(([c, s], i) => [fern(c, s * k, i), fern(c, s * 0.84 * k, i + 9)]);
  sheet(kinds);
  const ferns = [];
  [[0, 64, 7], [1, 58, 5], [2, 40, 3]].forEach(([tier, gap, lift]) => {
    for (let x = -10, i = 0; x < W + 20; x += gap * k * (0.7 + rnd(i, tier + 70) * 0.6), i++) {
      const open = Math.abs(x - cx) < (wide ? 250 : 90) * k;
      if (open && tier < 2) continue;
      ferns.push({ x, y: H - lift * k, art: kinds[tier * 2 + (open || i % 2 ? 1 : 0) + (tier === 2 && i % 3 === 0 ? 2 : 0)] || kinds[5], s: open ? 0.62 : 1, push: 0 });
    }
  });
  const fly = glowSprite(7 * k, "255,246,160", 1);
  const spray = glowSprite(46 * k, "255,255,255", 0.75);
  const lines = Array.from({ length: 13 }, (_, i) => ({ f: (i / 12) * 2 - 1, w: 1 + rnd(i, 81) * 2.4, v: 120 + rnd(i, 82) * 60, o: rnd(i, 83) * 90 }));
  const glints = Array.from({ length: wide ? 22 : 12 }, (_, i) => ({ u: rnd(i, 91), f: rnd(i, 92) * 2 - 1, l: 10 + rnd(i, 93) * 18 }));
  return (ctx, t, dt, m) => {
    const dx = -m.p * 5;
    back(ctx, dx);
    // Water coming down, and the ripples it sends out.
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(255,255,255,.85)";
    for (const l of lines) {
      ctx.lineWidth = l.w * k;
      ctx.setLineDash([26 * k, 16 * k, 11 * k, 22 * k]);
      ctx.lineDashOffset = -(t * l.v + l.o) * k;
      ctx.beginPath();
      ctx.moveTo(cx + dx + l.f * fw * 0.8, fallY);
      ctx.lineTo(cx + dx + l.f * fw * 1.14, pool + 3 * k);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    for (let i = 0; i < 11; i++) dot(ctx, cx + dx + (i - 5) * 8 * k, pool + (5 + Math.sin(t * 3 + i * 2) * 2) * k, (5.5 + Math.sin(t * 4.3 + i * 1.7) * 1.8) * k);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,.55)";
    ctx.lineWidth = 1.5 * k;
    ctx.beginPath();
    for (const q of glints) {
      const u = (q.u + t * 0.05) % 1;
      const y = pool + (12 + u * 56) * k;
      const half = (shore(y, 1) - cx) * 0.82;
      const x = cx + dx + q.f * half + Math.sin(t + q.f * 9) * 3 * k;
      const l = q.l * (0.4 + u * 0.8) * Math.sin(u * Math.PI) * k;
      ctx.moveTo(x - l, y);
      ctx.lineTo(x + l, y);
    }
    // Rings round the mouse when it is on the water.
    if (m.in && m.y > pool && Math.abs(m.x - cx) < shore(m.y, 1) - cx)
      for (let i = 0; i < 3; i++) {
        const r = ((t * 0.7 + i / 3) % 1) * 40 * k;
        ctx.moveTo(m.x + r, m.y);
        ctx.ellipse(m.x, m.y, r, r * 0.26, 0, 0, TAU);
      }
    ctx.stroke();
    for (let i = 0; i < 3; i++) put(ctx, spray, cx + dx + (i - 1) * 32 * k + Math.sin(t * 0.6 + i * 2) * 7 * k, pool - 4 * k, 0.85 + Math.sin(t * 0.9 + i) * 0.12);
    birds(ctx, W, t + 26, H * 0.2, 7, "#5f8f7a");
    life(ctx, -m.p * 11);
    for (let i = 0; i < (wide ? 16 : 7); i++) {
      ctx.globalAlpha = Math.max(0, Math.sin(t * 1.3 + i * 2.7)) * 0.9;
      put(ctx, fly, rnd(i, 1) * W + Math.sin(t * 0.4 + i) * 24, H * (0.42 + rnd(i, 2) * 0.46) + Math.cos(t * 0.5 + i * 2) * 13);
    }
    ctx.globalAlpha = 1;
    for (const f of ferns) {
      const d = f.x - m.x;
      const want = m.in && Math.abs(d) < 90 * k ? Math.sign(d || 1) * (1 - Math.abs(d) / (90 * k)) * 0.45 : 0;
      f.push += (want - f.push) * Math.min(1, dt * 6);
      const a = Math.sin(t * 1.1 + f.x * 0.02) * 0.035 + f.push;
      ctx.save();
      ctx.transform(f.s, 0, -a * f.s, f.s, f.x - m.p * 16, f.y);
      blit(ctx, f.art, -f.art.w / 2, -f.art.h + 6 * k);
      ctx.restore();
    }
    ctx.fillStyle = INK;
    ctx.fillRect(0, H - 9 * k, W, 10 * k);
  };
}

// Earth Day: the planet turning in space, with a different landscape on every
// side. Angles are in degrees round the planet; the ball is one picture.
function planet(W, H, k, still) {
  const wide = W > 700;
  const R = clamp(W * 0.4, 290, 640) * (0.55 + 0.45 * k);
  const top = H * 0.5;
  const cx = W / 2;
  const cy = top + R;
  const rim = 104 * k;
  const S = (R + rim) * 2;
  const spinners = [];
  const rad = (d) => (d * Math.PI) / 180;
  const px = 360 / (TAU * R); // degrees in one pixel along the ground
  const fill = (g, c, ...d) => { g.fillStyle = c; g.beginPath(); d.forEach(([x, y, rx, ry, a = 0]) => { g.moveTo(x + rx, y); g.ellipse(x, y, rx, ry, a, 0, TAU); }); g.fill(); };
  const pine = (g, h, snow) => {
    poly(g, "#6d5138", [-h * 0.035, 0], [h * 0.035, 0], [h * 0.03, -h * 0.25], [-h * 0.03, -h * 0.25]);
    for (let j = 0; j < 4; j++) {
      const [w, y, t] = [h * (0.27 - j * 0.05), -h * (0.14 + j * 0.18), h * 0.34];
      poly(g, "#1f6b55", [-w, y], [0, y - t], [w, y]);
      poly(g, "#388a68", [-w, y], [0, y - t], [-w * 0.1, y + h * 0.02]);
      if (snow) poly(g, "#f4fafc", [-w * 0.42, y - t * 0.58], [0, y - t], [w * 0.42, y - t * 0.58], [w * 0.1, y - t * 0.66], [-w * 0.1, y - t * 0.5]);
    }
  };
  const palm = (g, h, d) => {
    g.strokeStyle = "#9b7350";
    g.lineWidth = h * 0.075;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(d * h * 0.02, -h * 0.5, d * h * 0.2, -h * 0.9);
    g.stroke();
    for (let j = 0; j < 7; j++) {
      const a = Math.PI + (j / 6) * Math.PI;
      const [x, y] = [d * h * 0.2, -h * 0.9];
      g.fillStyle = j % 2 ? "#4db36d" : "#2f9160";
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * h * 0.28, y + Math.sin(a) * h * 0.3 - h * 0.1, x + Math.cos(a) * h * 0.46, y + Math.sin(a) * h * 0.12 + h * 0.12);
      g.quadraticCurveTo(x + Math.cos(a) * h * 0.2, y + Math.sin(a) * h * 0.14 - h * 0.02, x, y);
      g.fill();
    }
    fill(g, "#7a4f33", [d * h * 0.18, -h * 0.86, h * 0.035, h * 0.035], [d * h * 0.24, -h * 0.85, h * 0.035, h * 0.035]);
  };
  const house = (g, c, s) => {
    g.scale(s, s);
    poly(g, "#fff7ea", [-13, 0], [13, 0], [13, -19], [-13, -19]);
    poly(g, "#e6d8c8", [4, 0], [13, 0], [13, -19], [4, -19]);
    poly(g, "#9a6d52", [5, -28], [10, -28], [10, -38], [5, -38]);
    poly(g, c, [-17, -18], [0, -35], [17, -18]);
    poly(g, "rgba(0,0,0,.14)", [0, -35], [17, -18], [5, -18]);
    poly(g, "#7a4f3a", [-3, 0], [3, 0], [3, -10], [-3, -10]);
    g.fillStyle = "#ffd873";
    g.fillRect(-10.5, -13.5, 5, 5);
    g.fillRect(6, -13.5, 5, 5);
  };
  const tower = (g, w, h, c, c2, green) => {
    poly(g, c, [-w / 2, 2], [w / 2, 2], [w / 2, -h], [-w / 2, -h]);
    poly(g, c2, [w * 0.16, 2], [w / 2, 2], [w / 2, -h], [w * 0.16, -h]);
    for (let y = -h + 5; y < -5; y += 6.5) for (let x = -w / 2 + 3; x < w / 2 - 3; x += 5.4) { g.fillStyle = rnd(x * 3 + y, 7) < 0.55 ? "#ffe08f" : "rgba(255,255,255,.35)"; g.fillRect(x, y, 2.9, 3.6); }
    if (green) {
      fill(g, "#3f9a5c", ...[-0.38, -0.12, 0.14, 0.38].map((f, i) => [w * f, -h - 1.5, w * 0.17, 3.6 + (i % 2) * 2]));
      fill(g, "#7cc77f", ...[-0.3, 0.05, 0.32].map((f) => [w * f, -h - 3, w * 0.1, 2.4]));
      for (let y = -h * 0.72; y < -8; y += h * 0.26) { fill(g, "#4fae66", [-w / 2, y, 2.6, 3.4], [-w / 2 + 2, y + 4, 2, 4]); }
    } else {
      poly(g, "#2d4f8f", [-w * 0.42, -h - 1], [-w * 0.3, -h - 6], [w * 0.42, -h - 6], [w * 0.3, -h - 1]);
      line(g, "#8db4ea", 0.8, [-w * 0.36, -h - 3.5], [w * 0.36, -h - 3.5]);
    }
  };
  const lush = (g, h, seed, tones = ["#2b7f56", "#45a067", "#6cbd78", "#9ad88b"]) => bigTree(g, 0, 0, h, tones, ["#5b4a3a", "#806a54"], seed, h > 50 ? 1.9 * k : 0);

  const ball = sprite(S, S, (g) => {
    g.translate(S / 2, S / 2);
    const at = (deg, fn, lift = 0) => { g.save(); g.rotate(rad(deg)); g.translate(0, -R + 2 * k + lift * k); g.scale(k, k); fn(); g.restore(); };
    // Mountains stand behind everything else.
    [[140, 62, 74], [149, 84, 98], [159, 66, 78], [131, 40, 58], [167, 46, 62]].forEach(([d, h, w]) => at(d, () => {
      poly(g, "#7f93ad", [-w / 2, 4], [-w * 0.2, -h * 0.62], [0, -h], [w * 0.22, -h * 0.56], [w / 2, 4]);
      poly(g, "#a9bbcf", [-w / 2, 4], [-w * 0.2, -h * 0.62], [0, -h], [-w * 0.04, -h * 0.45], [-w * 0.12, 4]);
      poly(g, "#ffffff", [-w * 0.15, -h * 0.71], [0, -h], [w * 0.16, -h * 0.7], [w * 0.08, -h * 0.62], [w * 0.02, -h * 0.72], [-w * 0.06, -h * 0.58]);
    }));
    // Rainforest.
    for (let d = 3, i = 0; d < 48; d += px * (21 + rnd(i, 1) * 12) * k, i++) at(d, () => (i % 5 === 3 ? palm(g, 56 + rnd(i, 2) * 14, i % 2 ? 1 : -1) : lush(g, 46 + rnd(i, 3) * 34, i + 3, i % 2 ? ["#1f6b4c", "#35875a", "#58a869", "#8acb7d"] : undefined)));
    // Savannah, with its herd.
    [[88, 46], [95, 56], [104, 40], [117, 54], [125, 44]].forEach(([d, h], i) => at(d, () => acacia(g, 0, 1, h, "#6f9a4a", "#7a5636", i + 2, "#9dbd5f")));
    const giraffe = (s, f) => { shape(g, GIRAFFE, f ? -62 * s : -62 * s, -131 * s, s, f); g.save(); g.scale(f ? -1 : 1, 1); g.translate(f ? -62 * s : -62 * s, -131 * s); g.scale(s, s); g.fillStyle = "#a8652b"; [[38, 34], [42, 48], [50, 60], [62, 70], [74, 72], [86, 74], [56, 80], [70, 84], [84, 86]].forEach(([x, y]) => g.fillRect(x, y, 6, 6)); g.restore(); };
    at(100, () => { g.fillStyle = "#e0a04a"; giraffe(0.42, false); });
    at(107.5, () => { g.fillStyle = "#e0a04a"; giraffe(0.3, false); });
    at(112, () => elephant(g, 0.36, false));
    at(121, () => elephant(g, 0.24, false));
    // Pines climbing to the snow.
    for (let d = 128, i = 0; d < 174; d += px * (17 + rnd(i, 4) * 16) * k, i++) at(d, () => pine(g, 30 + rnd(i, 5) * 24, d > 148));
    at(144.5, () => house(g, "#c4564a", 0.8));
    // Ice, penguins and a polar bear.
    [[181, 34, 46], [205, 42, 52], [212, 24, 34]].forEach(([d, h, w]) => at(d, () => {
      poly(g, "#bfe2f2", [-w / 2, 3], [-w * 0.3, -h * 0.7], [-w * 0.05, -h], [w * 0.2, -h * 0.6], [w / 2, 3]);
      poly(g, "#f4fbff", [-w / 2, 3], [-w * 0.3, -h * 0.7], [-w * 0.05, -h], [-w * 0.1, 3]);
    }));
    [186, 188, 190.4, 192].forEach((d, i) => at(d, () => { g.scale(0.9 - (i % 2) * 0.25, 0.9 - (i % 2) * 0.25); fill(g, "#26303a", [0, -12, 6.4, 11.5]); fill(g, "#ffffff", [0.6, -10.5, 4.2, 8.6]); fill(g, "#26303a", [0, -23, 4.6, 4.6]); fill(g, "#f4a63a", [5, -22.6, 2.6, 1.2], [-2.4, 0, 2.8, 1.3], [3, 0, 2.8, 1.3]); fill(g, "#fff", [1.6, -24, 1, 1]); }));
    at(198.5, () => { fill(g, "#e3edf2", [-9, -5, 3.4, 7], [10, -5, 3.4, 7]); fill(g, "#fdfefe", [0, -14, 17, 9], [-13, -4.5, 3.4, 6], [6, -4.5, 3.4, 6], [17, -20, 7.4, 6.2], [13.4, -25.4, 2.2, 2.2], [20, -25.6, 2.2, 2.2], [23, -18.4, 4, 3]); fill(g, "#26303a", [26.4, -19, 1.4, 1.2], [18.6, -21.4, 0.9, 0.9]); });
    // A green city.
    [[223, 20, 62, "#e8eef4", "#c3d0de", 1], [226.6, 24, 88, "#9fc3d8", "#7ea6c2", 0], [230.6, 18, 48, "#f6e3cf", "#dec3a8", 1], [234, 26, 104, "#dfe8ee", "#b9c8d6", 1], [238, 20, 70, "#8fb8c9", "#6f9bb2", 0], [241.4, 24, 54, "#f3d9c4", "#d9b79d", 1], [245.4, 20, 82, "#e8eef4", "#c3d0de", 1]].forEach(([d, w, h, a, b, n]) => at(d, () => tower(g, w, h * 0.86, a, b, n)));
    [220.6, 228.8, 236.2, 243.6, 248.6].forEach((d, i) => at(d, () => lush(g, 24 + (i % 2) * 7, i + 20)));
    // Wind farm, farmhouses and flower fields.
    [[254, 78], [262, 90], [271, 80]].forEach(([d, h]) => { at(d, () => { poly(g, "#f4f7fa", [-2.8, 2], [-1.2, -h], [1.2, -h], [2.8, 2]); poly(g, "#cfdbe4", [0.6, 2], [0.4, -h], [1.2, -h], [2.8, 2]); }); spinners.push([d, h]); });
    [[258, "#e5735a"], [267, "#4a8fc4"], [283, "#e8a23c"], [296, "#e5735a"]].forEach(([d, c]) => at(d, () => house(g, c, 0.92)));
    for (let d = 251, i = 0; d < 309; d += px * (11 + rnd(i, 8) * 8) * k, i++) at(d, () => {
      if (i % 9 === 4 && [258, 267, 283, 296].every((q) => Math.abs(q - d) > 2.6)) return lush(g, 32 + rnd(i, 9) * 14, i + 40);
      const h = 9 + rnd(i, 10) * 9;
      line(g, "#4a9a60", 1.3, [0, 2], [0, -h]);
      g.save();
      g.translate(0, -h - 2);
      BLOOMS[i % 3 ? "daisy" : "tulip"](g, 5.4, pick(["#ffffff", "#f7a8c4", "#ffe07a", "#c3b5f7", "#f58a6c"], i, 11));
      g.restore();
    });
    // Islands, a sailing boat and a whale's tail.
    at(331, () => { fill(g, "#f3e2b0", [0, 2, 36, 7]); palm(g, 52, 1); g.translate(-14, 0); palm(g, 40, -1); });
    const boat = () => { poly(g, "#c4564a", [-17, -7], [17, -7], [11, 2], [-11, 2]); poly(g, "#fff7ea", [-17, -9], [17, -9], [17, -7], [-17, -7]); line(g, "#7a5636", 1.8, [0, -9], [0, -44]); poly(g, "#ffffff", [2, -42], [19, -13], [2, -13]); poly(g, "#ffd873", [-2, -38], [-14, -13], [-2, -13]); };
    at(347, boat, 2);
    at(64, boat, 2);
    at(74, () => { g.fillStyle = "#35618f"; g.fill(new Path2D("M-5 4 C-4 -10 -4 -16 -18 -25 C-9 -30 -2 -25 0 -19 C2 -25 9 -30 18 -25 C4 -16 4 -10 5 4Z")); fill(g, "rgba(255,255,255,.8)", [0, 2, 13, 2.6]); });

    // The planet's own face.
    g.save();
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.clip();
    const sea = g.createRadialGradient(0, 0, R * 0.55, 0, 0, R);
    [[0, "#1f5fa8"], [0.55, "#2c83c9"], [0.85, "#45a6e0"], [1, "#86d3f2"]].forEach(([o, c]) => sea.addColorStop(o, c));
    g.fillStyle = sea;
    g.fillRect(-R, -R, R * 2, R * 2);
    g.lineCap = "round";
    for (let j = 0; j < 130; j++) { g.strokeStyle = `rgba(255,255,255,${0.14 + rnd(j, 10) * 0.2})`; g.lineWidth = 1.8 * k; const a = rnd(j, 11) * TAU; g.beginPath(); g.arc(0, 0, R * (0.68 + rnd(j, 12) * 0.3), a, a + 0.012 + rnd(j, 13) * 0.035); g.stroke(); }
    // Land: [from, to, depth, shore, ground, light, lightest]
    [[-3, 51, 104, "#f0dfae", "#2f8d57", "#4aa867", "#74c47c"], [82, 129, 92, "#f0dfae", "#d2a04d", "#e2b863", "#efcf83"], [124, 179, 116, "#d8cdb0", "#4f9a6d", "#7db58b", "#b4d3c0"], [176, 216, 84, "#cfeaf6", "#e3f2f9", "#f2f9fc", "#ffffff"], [216, 313, 108, "#f0dfae", "#54ac66", "#77c47a", "#a4db8e"], [323, 339, 24, "#f6e7b9", "#f3e2b0", "#8fcf80", "#6dbd70"]].forEach(([a0, a1, depth, sand, c1, c2, c3], j) => {
      const coast = (q, c) => {
        g.fillStyle = c;
        g.beginPath();
        const mid = (a0 + a1) / 2;
        const half = ((a1 - a0) / 2) * (0.2 + 0.8 * q);
        for (let s = 0; s <= 60; s++) {
          const u = (s / 60) * 2 - 1;
          const wob = 0.82 + 0.13 * Math.sin(u * 5.2 + j * 2) + 0.09 * Math.sin(u * 11 + j * 5 + q * 2) + 0.05 * Math.sin(u * 23 + j);
          const r = R - Math.max(0, 1 - Math.abs(u) ** 3.2) ** 0.7 * depth * q * wob * k;
          const a = rad(mid + u * half - 90);
          g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        for (let s = 60; s >= 0; s--) { const a = rad(mid + ((s / 60) * 2 - 1) * half - 90); g.lineTo(Math.cos(a) * (R + 4), Math.sin(a) * (R + 4)); }
        g.fill();
      };
      coast(1.1, "rgba(190,240,250,.45)");
      coast(1.03, sand);
      coast(0.95, c1);
      coast(0.68, c2);
      coast(0.36, c3);
    });
    // Fields in stripes below the farms, rivers from the hills.
    for (let d = 252, i = 0; d < 306; d += 4.4, i++) {
      const c = ["#f4b6c8", "#8fd07c", "#f6d873", "#6dbd70", "#c9b6ee"][i % 5];
      g.fillStyle = c;
      g.beginPath();
      g.arc(0, 0, R - 9 * k, rad(d - 90), rad(d + 3.9 - 90));
      g.arc(0, 0, R - (30 + (i % 3) * 9) * k, rad(d + 3.9 - 90), rad(d - 90), true);
      g.fill();
    }
    [[28, 70], [150, 82], [236, 58]].forEach(([d, l]) => {
      g.strokeStyle = "#6cc3ec";
      g.lineWidth = 4 * k;
      g.beginPath();
      for (let s = 0; s <= 16; s++) { const r = R - (6 + (s / 16) * l) * k; const a = rad(d + Math.sin(s * 0.9) * 0.9 - 90); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.stroke();
    });
    // Fish and a turtle in the open water.
    [[58, 40], [60.5, 52], [67, 66], [318, 46], [344, 60], [352, 38], [354, 52]].forEach(([d, y], i) => { g.save(); g.rotate(rad(d)); g.translate(0, -R + y * k); g.scale((i % 2 ? -1 : 1) * k, k); fill(g, ["#ffd873", "#ff9d7a", "#bfe9f7"][i % 3], [0, 0, 7.5, 3.8]); poly(g, ["#f0b93f", "#ec7c5a", "#8fd0ea"][i % 3], [-6, 0], [-12, -4.4], [-12, 4.4]); fill(g, INK, [4, -0.8, 0.9, 0.9]); g.restore(); });
    g.restore();
    // A lip of turf, sand or snow along the edge.
    [[-3, 51, "#58b56c"], [82, 128, "#e2b863"], [128, 152, "#7fbf86"], [152, 216, "#ffffff"], [216, 313, "#8fd58a"]].forEach(([a, b, c]) => { g.strokeStyle = c; g.lineWidth = 6.5 * k; g.beginPath(); g.arc(0, 0, R - 1.5 * k, rad(a - 90), rad(b - 90)); g.stroke(); });
  });

  // Space, fading up into the page, with the glow of the air round the planet.
  const space = layer(W, H, (g) => {
    sky(g, W, H, [[0, "rgba(238,241,245,0)"], [0.14, "rgba(198,212,240,.75)"], [0.36, "#7f97d6"], [0.62, "#3a4f9c"], [1, "#17214f"]]);
    for (let i = 0; i < W / 7; i++) { const y = rnd(i, 2) ** 0.7; g.fillStyle = `rgba(255,255,255,${0.25 + y * 0.65})`; g.beginPath(); dot(g, -PAD + rnd(i, 1) * (W + PAD * 2), H * (0.16 + y * 0.84), (0.5 + rnd(i, 3) * 1.1) * k); g.fill(); }
    const air = g.createRadialGradient(cx, cy, R * 0.97, cx, cy, R + 150 * k);
    [[0, "rgba(190,240,255,.95)"], [0.16, "rgba(140,215,250,.62)"], [0.5, "rgba(110,175,240,.24)"], [1, "rgba(110,175,240,0)"]].forEach(([o, c]) => air.addColorStop(o, c));
    g.fillStyle = air;
    g.fillRect(-PAD, 0, W + PAD * 2, H);
    // Moon.
    const [mx, my, mr] = [W * (wide ? 0.885 : 0.86), H * (wide ? 0.38 : 0.26), (wide ? 33 : 19) * k];
    g.save();
    g.translate(mx, my);
    shade(g, mr * 2.4, "255,250,225", 0.4);
    disc(g, "#f4efdf", 0, 0, mr);
    g.beginPath();
    dot(g, 0, 0, mr);
    g.clip();
    [[-0.35, -0.3, 0.24], [0.3, 0.1, 0.3], [-0.2, 0.45, 0.18], [0.35, -0.5, 0.14], [-0.65, 0.15, 0.13], [0.1, -0.12, 0.09]].forEach(([x, y, r]) => { disc(g, "#d8d0bd", x * mr, y * mr, r * mr); disc(g, "#e6dfcc", (x + 0.03) * mr, (y + 0.04) * mr, r * 0.82 * mr); });
    g.fillStyle = "rgba(40,50,110,.3)";
    g.beginPath();
    g.rect(-mr, -mr, mr * 2, mr * 2);
    g.ellipse(-mr * 0.32, -mr * 0.12, mr * 1.06, mr * 1.06, 0, 0, TAU, true);
    g.fill("evenodd");
    g.restore();
  });
  // The far side of the planet falls into shade.
  const dusk = strip(W, H, top - 4 * k, (g) => {
    g.beginPath();
    g.arc(cx, cy, R + 1, 0, TAU);
    g.clip();
    const gr = g.createRadialGradient(cx - R * 0.35, cy - R * 0.55, R * 0.35, cx - R * 0.2, cy - R * 0.1, R * 1.15);
    gr.addColorStop(0, "rgba(255,255,235,.12)");
    gr.addColorStop(0.55, "rgba(20,35,90,0)");
    gr.addColorStop(1, "rgba(20,30,90,.5)");
    g.fillStyle = gr;
    g.fillRect(-PAD, 0, W + PAD * 2, H);
  });
  const puffs = [0, 1, 2].map((i) => cut((92 + i * 16) * k, 42 * k, (g) => {
    const s = (1 + i * 0.16) * k;
    g.translate(46 * s, 25 * k);
    for (const [c, dy, q] of [["#c9def2", 3, 1], ["#ffffff", 0, 0.94]]) { g.fillStyle = c; g.beginPath(); [[-25, 2, 9], [-10, -6, 14], [9, -4, 12], [25, 3, 8]].forEach(([x, y, r]) => dot(g, x * s, (y + dy) * k, r * q * k)); g.roundRect(-34 * s, (0 + dy) * k, 68 * s, 11 * k, 5.5 * k); g.fill(); }
  }));
  const sat = cut(96 * k, 40 * k, (g) => {
    g.scale(k, k);
    g.translate(48, 20);
    line(g, "#dfe7ee", 2, [-30, 0], [30, 0]);
    [-1, 1].forEach((d) => { g.save(); g.scale(d, 1); poly(g, "#3d6fc0", [15, -9], [43, -9], [43, 9], [15, 9]); poly(g, "#6f9fe4", [15, -9], [43, -9], [15, 2]); for (let i = 1; i < 4; i++) line(g, "#dfe9f6", 0.8, [15 + i * 7, -9], [15 + i * 7, 9]); line(g, "#dfe9f6", 0.8, [15, 0], [43, 0]); g.restore(); });
    poly(g, "#f6c556", [-9, -11], [9, -11], [9, 11], [-9, 11]);
    poly(g, "#d99a2e", [3, -11], [9, -11], [9, 11], [3, 11]);
    fill(g, "#f4f7fa", [0, 14, 8, 3.4]);
    line(g, "#dfe7ee", 1.6, [0, -11], [0, -17]);
    disc(g, "#ff7a6b", 0, -18, 2);
  });
  sheet([...puffs, sat]);
  const stars = Array.from({ length: wide ? 20 : 9 }, (_, i) => [rnd(i, 31) * W, H * (0.3 + rnd(i, 32) * 0.55), (1.3 + rnd(i, 33) * 1.4) * k, rnd(i, 34) * TAU]);
  let spin = rad(-118); // the savannah and the mountains come first
  return (ctx, t, dt, m) => {
    spin += still ? 0 : dt * (0.035 + (m.in ? clamp(m.v, -40, 40) * 0.006 : 0));
    space(ctx, -m.p * 3);
    ctx.fillStyle = "#fff";
    for (const [x, y, r, p] of stars) {
      ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.8 + p));
      ctx.beginPath();
      ctx.moveTo(x, y - r * 2.2);
      ctx.quadraticCurveTo(x, y, x + r * 2.2, y);
      ctx.quadraticCurveTo(x, y, x, y + r * 2.2);
      ctx.quadraticCurveTo(x, y, x - r * 2.2, y);
      ctx.quadraticCurveTo(x, y, x, y - r * 2.2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // A shooting star now and then.
    const q = (t % 11) / 0.9;
    if (q < 1) {
      const [x, y] = [W * (0.1 + 0.16 * q), H * (0.3 + 0.2 * q)];
      const gr = ctx.createLinearGradient(x - 70 * k, y - 26 * k, x, y);
      gr.addColorStop(0, "rgba(255,255,255,0)");
      gr.addColorStop(1, `rgba(255,255,255,${1 - q})`);
      line(ctx, gr, 2 * k, [x - 70 * k, y - 26 * k], [x, y]);
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.save();
    ctx.rotate(spin);
    ctx.drawImage(ball.cv, -S / 2, -S / 2, S, S);
    for (const [d, h] of spinners) {
      ctx.save();
      ctx.rotate(rad(d));
      ctx.translate(0, -R + (2 - h) * k);
      ctx.rotate(t * 2.2 + d);
      for (let b = 0; b < 3; b++) { ctx.rotate(TAU / 3); poly(ctx, "#ffffff", [-1.8 * k, 0], [0, -31 * k], [2.6 * k, -6 * k], [1.4 * k, 0]); }
      disc(ctx, "#d5e0e8", 0, 0, 2.4 * k);
      ctx.restore();
    }
    ctx.restore();
    ctx.restore();
    dusk(ctx);
    ctx.save();
    ctx.translate(cx, cy);
    for (let i = 0; i < 10; i++) {
      const a = ((((i / 10) * TAU + spin * 0.55 + t * 0.008) % TAU) + TAU) % TAU;
      if (a > 1.35 && a < TAU - 1.35) continue;
      ctx.save();
      ctx.rotate(a);
      const p = puffs[i % 3];
      blit(ctx, p, -p.w / 2, -R - (92 + rnd(i, 21) * 34) * k);
      ctx.restore();
    }
    // A satellite, going the other way.
    ctx.rotate(0.62 - ((t * 0.05) % 1.7));
    ctx.translate(0, -R - 112 * k);
    ctx.rotate(0.35);
    blit(ctx, sat, -sat.w / 2, -sat.h / 2);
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
  // The cubes roll slowly, so they are a picture as well: redrawn 20 times a
  // second (30 near the mouse), and never in the same frame as the sky.
  const fieldTop = Math.max(0, Math.floor(Math.min(...cells.map((c) => c.y)) - 92 * k - B * 3));
  const fieldCv = sprite(W, H - fieldTop, () => {});
  const field = fieldCv.cv.getContext("2d");
  field.translate(0, -fieldTop);
  let wait = 1;
  let fresh = true;
  return (ctx, t, dt, m) => {
    under(ctx);
    // Paint moves slowly: fifteen new skies a second look the same as sixty.
    stale += dt;
    wait += dt;
    const cubes = wait > (m.in ? 0.03 : 0.048) && !(stale > 0.1);
    if (fresh || (stale > 0.06 && !cubes)) {
      stale = 0;
      over.clearRect(0, 0, W, skyH);
      strokes(over, buckets, t, m);
    }
    ctx.drawImage(overCv.cv, 0, 0, W, skyH);
    scene(ctx, -m.p * 14);
    if (fresh || cubes) {
      fresh = false;
      roll(t, Math.min(wait, 0.1), m);
      wait = 0;
    }
    ctx.drawImage(fieldCv.cv, 0, fieldTop, W, H - fieldTop);
  };
  function roll(t, dt, m) {
    field.clearRect(0, fieldTop, W, H - fieldTop);
    for (const c of cells) {
      const dx = c.x - m.x;
      const dy = (c.y - 24 * k - m.y) * 1.7;
      const d2 = m.in ? Math.hypot(dx, dy) : 999;
      const want = d2 < 200 ? 0.5 + 0.5 * Math.cos((d2 / 200) * Math.PI) : 0;
      c.lift += (want - c.lift) * Math.min(1, dt * (want > c.lift ? 8 : 2.4));
      const w = Math.sin(c.x * 0.0085 + t * 0.7) + Math.sin(c.y * 0.026 - t * 0.5 + c.x * 0.0042) + 0.7 * Math.sin((c.x - c.y * 2) * 0.015 + t * 0.4);
      const raw = clamp((w + 2.7) / 5.4, 0, 1);
      const y = c.y - (raw * raw * (3 - 2 * raw) * 36 + c.n * 9 + c.lift * 44) * k;
      if (y - B < H) put3(field, fieldCubes[clamp(Math.round((raw * 0.62 + c.n * 0.08 + c.lift * 0.5) * (FIELD - 1)), 0, FIELD - 1) * LOOKS + c.look], c.x, y);
    }
  }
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
  // The lights along the steps flicker in five groups, each one picture.
  const rowH = 24 * k;
  const lights = Array.from({ length: 5 }, (_, n) => sprite(W + PAD * 2, rowH, (g) => {
    shore.forEach((x, i) => {
      if ((i * 3 + (i >> 2)) % 5 !== n) return;
      put(g, glow, x + PAD, rowH / 2, 0.2 * k);
      g.fillStyle = "#fff0b8";
      g.fillRect(x + PAD - 1, rowH / 2 - 2 * k, 2, 3 * k);
    });
  }));
  // Bowls and petals never change, so each size is drawn once.
  const bowls = new Map();
  for (const l of lamps) {
    l.s = (5 + l.z * 27) * k;
    const petal = l.z > 0.25 ? l.i % 3 : 3;
    const r = Math.round(l.s);
    const key = `${r} ${petal}`;
    if (!bowls.has(key)) bowls.set(key, cut(r * 1.6 + 4, r * 0.9 + 4, (g) => {
      const [x, y] = [r * 0.8 + 2, r * 0.4 + 2];
      if (petal < 3) {
        g.fillStyle = ["#e0558f", "#f08a3c", "#f3b73f"][petal];
        g.beginPath();
        for (let j = -3; j <= 3; j++) g.ellipse(x + j * r * 0.17, y + r * 0.02 + Math.abs(j) * -r * 0.02, r * 0.11, r * 0.17, j * 0.22, 0, TAU);
        g.fill();
      }
      g.fillStyle = "#a1432c";
      g.beginPath();
      g.moveTo(x - r * 0.46, y - r * 0.14);
      g.quadraticCurveTo(x, y + r * 0.5, x + r * 0.46, y - r * 0.14);
      g.fill();
      g.fillStyle = "#d9744a";
      g.beginPath();
      g.ellipse(x, y - r * 0.14, r * 0.46, r * 0.1, 0, 0, TAU);
      g.fill();
    }));
    l.bowl = bowls.get(key);
    l.r = r;
  }
  sheet([...bowls.values()]);
  // The river is a picture as well, redrawn 30 times a second.
  const top = Math.max(0, Math.floor(wl - 30 * k));
  const riverCv = sprite(W, H - top, () => {});
  const river = riverCv.cv.getContext("2d");
  river.translate(0, -top);
  let wait = 1;
  const ripples = [];
  return (ctx, t, dt, m) => {
    back(ctx, -m.p * 7);
    lights.forEach((s, n) => {
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 5 + n * 2.3);
      ctx.drawImage(s.cv, -PAD - m.p * 7, wl - 9 * k - rowH / 2, s.w, s.h);
    });
    ctx.globalAlpha = 1;
    wait += dt;
    if (wait > 0.03) {
      flow(river, t, Math.min(wait, 0.1), m);
      wait = 0;
    }
    ctx.drawImage(riverCv.cv, 0, top, W, H - top);
  };
  function flow(ctx, t, dt, m) {
    ctx.clearRect(0, top, W, H - top);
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
      const { s, r } = l;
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
      blit(ctx, l.bowl, l.x - r * 0.8 - 2, y - r * 0.4 - 2);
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
  }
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
