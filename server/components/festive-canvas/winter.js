// Everything that moves at Christmas and New Year: the string of lights, the
// falling snow, the snow drift on the footer, and the New Year fireworks. Runs in a worker (winter.worker.js), so there is no `window` or
// `document` here; see FestiveCanvas.js.
import { BULBS, FLAKE_INK, rnd, SNOW_BAND, SNOW_EDGE, SNOW_FILL } from "./snow";

// New Year fireworks behind the greeting strip's text. Rockets climb on a
// trail of embers and burst in one of several styles: a round peony, a crisp
// ring, a drooping gold willow, a two-colour burst, or a crossette whose
// sparks split again. Sparks streak, glow where they overlap ("lighter"
// blending on the dark strip), and crackle as they fade; each burst opens with
// a soft flash. The canvas paints its own dark background each frame at low
// opacity, which leaves short light trails. Most launches keep to the sides so
// the text stays readable.
const FW_COLORS = ["#f4c430", "#ff6b6b", "#5ad1ff", "#4fd1b8", "#c9c6f7", "#f9a8d4", "#ffffff"];
const FW_BG = "27, 36, 48"; // --color-ink

function fireworks(canvas) {
  const ctx = canvas.getContext("2d");
  let W = 0;
  let H = 0;
  let rockets = [];
  let sparks = [];
  let flashes = [];
  let raf = 0;
  let seen = false;
  let last = performance.now();
  let nextLaunch = performance.now() + 300;
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const size = (w, h, dpr) => {
    W = w;
    H = h;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = `rgb(${FW_BG})`;
    ctx.fillRect(0, 0, W, H);
  };
  const launch = () => {
    // 75% from the outer thirds, so bursts rarely sit right behind the text.
    const side = Math.random();
    const x = side < 0.75 ? (Math.random() < 0.5 ? 0.03 + Math.random() * 0.27 : 0.7 + Math.random() * 0.27) : 0.3 + Math.random() * 0.4;
    rockets.push({
      x: W * x,
      y: H + 4,
      vx: (Math.random() - 0.5) * 14,
      vy: -(95 + Math.random() * 45),
      top: H * (0.18 + Math.random() * 0.3),
      c: pick(FW_COLORS),
      emberT: 0,
    });
  };
  const spark = (x, y, vx, vy, c, o = {}) =>
    sparks.push({ x, y, px: x, py: y, vx, vy, c, life: 1, decay: o.decay ?? 0.75 + Math.random() * 0.35, g: o.g ?? 38, drag: o.drag ?? 0.9, w: o.w ?? 1.9, crackle: o.crackle ?? Math.random() < 0.35, split: o.split || 0 });
  const burst = (r) => {
    const type = pick(["peony", "peony", "ring", "willow", "double", "crossette"]);
    const c2 = pick(FW_COLORS.filter((c) => c !== r.c));
    flashes.push({ x: r.x, y: r.y, life: 1, c: r.c });
    const n = type === "ring" ? 36 : type === "willow" ? 40 : 52;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (type === "ring" ? 0 : Math.random() * 0.25);
      let sp = type === "ring" ? 88 : 52 + Math.random() * 52;
      let c = r.c;
      const o = {};
      if (type === "willow") {
        c = "#f4c430";
        sp = 40 + Math.random() * 34;
        Object.assign(o, { decay: 0.38 + Math.random() * 0.15, g: 46, drag: 0.55, w: 1.1, crackle: true });
      } else if (type === "double" && i % 2) {
        c = c2;
        sp *= 0.55;
      } else if (type === "crossette" && i % 5 === 0) {
        Object.assign(o, { split: 0.45, w: 1.8, decay: 0.9 });
      }
      // Squashed vertically: the strip is wide and short.
      spark(r.x, r.y, Math.cos(a) * sp, Math.sin(a) * sp * 0.62, c, o);
    }
  };
  const tick = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (now > nextLaunch) {
      launch();
      if (Math.random() < 0.25) launch(); // the odd salvo
      nextLaunch = now + 420 + Math.random() * 760;
    }
    // Fade what was drawn last frame towards the strip colour: light trails.
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(${FW_BG}, 0.17)`;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";

    // Flashes: a quick soft glow where a shell opens.
    flashes = flashes.filter((fl) => (fl.life -= dt * 9) > 0);
    for (const fl of flashes) {
      const g = ctx.createRadialGradient(fl.x, fl.y, 0, fl.x, fl.y, 14);
      g.addColorStop(0, `rgba(255,255,255,${0.32 * fl.life})`);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(fl.x - 14, fl.y - 14, 28, 28);
    }

    rockets = rockets.filter((r) => {
      const px = r.x;
      const py = r.y;
      r.vy += 40 * dt;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      ctx.strokeStyle = "rgba(255, 236, 180, 0.9)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(r.x, r.y);
      ctx.stroke();
      // Embers dropping off the rocket's tail.
      r.emberT += dt;
      if (r.emberT > 0.03) {
        r.emberT = 0;
        spark(r.x, r.y + 2, (Math.random() - 0.5) * 10, 8 + Math.random() * 10, "#f4c430", { decay: 2.4, g: 20, w: 0.9, crackle: false });
      }
      if (r.y <= r.top || r.vy > -12) {
        burst(r);
        return false;
      }
      return true;
    });

    const drag0 = dt;
    const born = [];
    sparks = sparks.filter((p) => {
      p.px = p.x;
      p.py = p.y;
      const k = Math.pow(p.drag, drag0 * 3);
      p.vx *= k;
      p.vy = p.vy * k + p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= p.decay * dt;
      if (p.split && 1 - p.life > p.split) {
        // Crossette: split into four smaller sparks.
        for (let j = 0; j < 4; j++) {
          const a = (j / 4) * Math.PI * 2 + Math.PI / 4;
          born.push([p.x, p.y, Math.cos(a) * 40, Math.sin(a) * 28, p.c]);
        }
        return false;
      }
      if (p.life <= 0) return false;
      let alpha = Math.min(1, p.life * 1.4);
      if (p.crackle && p.life < 0.4) alpha *= Math.random() < 0.5 ? 0.15 : 1; // crackle
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = p.c;
      ctx.lineWidth = p.w * (0.6 + 0.4 * p.life);
      ctx.beginPath();
      ctx.moveTo(p.px, p.py);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      return true;
    });
    for (const [x, y, vx, vy, c] of born) spark(x, y, vx, vy, c, { decay: 1.3, w: 1.1, crackle: true });
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    raf = seen ? requestAnimationFrame(tick) : 0;
  };
  return {
    size,
    show(on) {
      seen = on;
      if (!on || raf) return;
      last = performance.now();
      nextLaunch = last + 300;
      raf = requestAnimationFrame(tick);
    },
    move() {},
    leave() {},
    stop() {
      cancelAnimationFrame(raf);
      seen = false;
    },
  };
}

// Snow that settles along the top edge of the footer, building up slowly like
// real snowfall. On desktop (a fine pointer that can hover) sweeping the mouse
// across the drift clears it, with a little puff of flakes; on phones and
// tablets it just sits there. Drawn on one canvas; it never blocks clicks.
function snowPile(canvas, { still, hover }) {
  const ctx = canvas.getContext("2d");
  const H = 120; // canvas height in CSS px: the drift sits on its bottom edge, the rest is room for flying snow
  const MAX = 30; // tallest the drift gets
  const STEP = 4; // px per column
  let W = 0;
  let cols = [];
  let puffs = [];
  let raf = 0;
  let seen = false;
  let left = performance.now(); // when it was last on screen
  let last = performance.now();
  let lastMouse = null;

  const size = (w, h, dpr) => {
    W = w;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.ceil(W / STEP) + 1;
    const old = cols;
    // Start with a light dusting; keep what's there on resize.
    cols = Array.from({ length: n }, (_, i) => old[i] ?? 8 + rnd(i, 20) * 7);
    draw();
  };

  const draw = () => {
    ctx.clearRect(0, 0, W, H);
    // Draw a softened copy (two box-blur passes) so the surface reads as
    // rounded, pillowy snow rather than a jagged line; the data stays sharp.
    let sm = cols;
    for (let pass = 0; pass < 2; pass++) {
      sm = sm.map((v, i) => (2 * v + (sm[i - 1] ?? v) + (sm[i + 1] ?? v) + (sm[i - 2] ?? v) + (sm[i + 2] ?? v)) / 6);
    }
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let i = 0; i < sm.length; i++) {
      const x = i * STEP;
      const y = H - sm[i];
      if (i === 0) ctx.lineTo(x, y);
      else {
        const px = (i - 1) * STEP;
        const py = H - sm[i - 1];
        ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
      }
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    // A sky-tinted band along the bottom, white snow above it, a blue edge.
    const g = ctx.createLinearGradient(0, H - MAX, 0, H);
    g.addColorStop(0, SNOW_FILL);
    g.addColorStop(0.7, SNOW_FILL);
    g.addColorStop(1, SNOW_BAND);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = SNOW_EDGE;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    for (const p of puffs) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      if (p.kind === "glint") {
        // A quick four-point sparkle where the snow was cleared.
        const k = p.r * (0.6 + 0.4 * Math.sin((1 - p.life) * Math.PI));
        ctx.strokeStyle = p.c;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(p.x - k, p.y);
        ctx.lineTo(p.x + k, p.y);
        ctx.moveTo(p.x, p.y - k);
        ctx.lineTo(p.x, p.y + k);
        ctx.stroke();
      } else if (p.kind === "flake") {
        // A tiny tumbling six-armed flake.
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.strokeStyle = p.c;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let a = 0; a < 3; a++) {
          const ang = (a * Math.PI) / 3;
          ctx.moveTo(-Math.cos(ang) * p.r, -Math.sin(ang) * p.r);
          ctx.lineTo(Math.cos(ang) * p.r, Math.sin(ang) * p.r);
        }
        ctx.stroke();
        ctx.restore();
      } else {
        // A soft clump of snow: white with a blue rim.
        ctx.fillStyle = SNOW_FILL;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = SNOW_EDGE;
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  };

  // One frame of snowfall on the drift.
  const settle = () => {
    if (!still) {
      // Flakes landing: a few random columns get a little more snow each frame.
      for (let k = 0; k < 6; k++) {
        // A landing flake adds a soft little mound, not a single spike.
        const c = Math.floor(Math.random() * cols.length);
        for (let o = -2; o <= 2; o++) {
          const i = c + o;
          if (i < 0 || i >= cols.length) continue;
          cols[i] = Math.min(MAX, cols[i] + [0.25, 0.6, 1, 0.6, 0.25][o + 2] * 0.7 * (1 - cols[i] / (MAX + 4)));
        }
      }
    }
    // Settle: snow slides a little towards lower neighbours, keeping it soft.
    for (let i = 1; i < cols.length - 1; i++) {
      const avg = (cols[i - 1] + cols[i + 1]) / 2;
      cols[i] += (avg - cols[i]) * 0.018;
    }
  };

  const tick = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    settle();
    // Thrown snow: arcs under gravity with a little air drag, tumbles, and
    // settles back into the drift wherever it comes down.
    const drag = Math.pow(0.12, dt);
    for (const p of puffs) {
      if (p.kind === "glint") {
        p.life -= dt * 2.6;
        continue;
      }
      p.vy += (p.kind === "flake" ? 220 : 560) * dt;
      p.vx *= drag;
      if (p.kind === "flake") p.vy = Math.min(p.vy, 70); // flakes flutter down slowly
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      const i = Math.round(p.x / STEP);
      if (p.vy > 0 && i >= 0 && i < cols.length && p.y >= H - cols[i]) {
        cols[i] = Math.min(MAX, cols[i] + p.r * 0.45);
        p.life = 0;
      } else if (p.x < -10 || p.x > W + 10 || p.y > H + 10) {
        p.life = 0;
      } else {
        p.life -= dt * 0.25;
      }
    }
    puffs = puffs.filter((p) => p.life > 0);
    draw();
    raf = seen ? requestAnimationFrame(tick) : 0;
  };

  const move = (x, y) => {
    if (!hover) return;
    const prev = lastMouse;
    lastMouse = { x, y };
    // Only when the pointer is over the drift itself (or just below it).
    if (y < H - MAX - 26 || y > H + 16 || x < 0 || x > W) return;
    if (!prev) return;
    const dx = x - prev.x;
    const speed = Math.min(70, Math.hypot(dx, y - prev.y));
    if (speed < 1) return;
    const dir = dx < 0 ? -1 : 1;
    const radius = 22 + speed * 0.25;
    let removed = 0;
    const surf = []; // where snow came off, to throw it from there
    for (let i = Math.max(0, Math.floor((x - radius) / STEP)); i <= Math.min(cols.length - 1, Math.ceil((x + radius) / STEP)); i++) {
      const d = Math.abs(i * STEP - x) / radius;
      if (d > 1) continue;
      const falloff = 0.5 + 0.5 * Math.cos(d * Math.PI); // soft-edged scoop
      const take = Math.min(cols[i], falloff * speed * 0.55);
      if (take <= 0) continue;
      surf.push([i * STEP, H - cols[i]]);
      cols[i] -= take;
      removed += take;
    }
    if (removed <= 0) return;
    // Plough: some of it is pushed into a little ridge just ahead of the sweep.
    const ahead = Math.round((x + dir * (radius + 6)) / STEP);
    const pushed = removed * 0.3;
    for (let k = 0; k < 4; k++) {
      const i = ahead + dir * k;
      if (i >= 0 && i < cols.length) cols[i] = Math.min(MAX + 6, cols[i] + pushed * (0.4 - k * 0.08));
    }
    // The rest is flung up and forward, harder for faster sweeps.
    const n = Math.min(16, Math.round(removed / 2.2));
    for (let k = 0; k < n && puffs.length < 420; k++) {
      const [sx, sy] = surf[Math.floor(Math.random() * surf.length)];
      const flake = Math.random() < 0.18;
      puffs.push({
        kind: flake ? "flake" : "clump",
        x: sx + (Math.random() - 0.5) * 6,
        y: sy - 2,
        vx: dir * (speed * (3 + Math.random() * 4) + 20) + (Math.random() - 0.5) * 60,
        vy: -(90 + Math.random() * 150 + speed * 2.2),
        r: flake ? 2.5 + Math.random() * 2 : 1.2 + Math.random() * 2.4,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 12,
        life: 1.6,
        c: FLAKE_INK[Math.floor(Math.random() * FLAKE_INK.length)],
      });
    }
    // A couple of sparkles where the snow came off.
    for (let k = 0; k < 2 && puffs.length < 420; k++) {
      const [sx, sy] = surf[Math.floor(Math.random() * surf.length)];
      puffs.push({ kind: "glint", x: sx, y: sy + 4 + Math.random() * 8, r: 3 + Math.random() * 3, life: 1, c: Math.random() < 0.5 ? "#4fc9b8" : SNOW_EDGE });
    }
  };

  return {
    size,
    show(on) {
      if (on === seen) return;
      seen = on;
      if (!on) {
        left = performance.now();
        return;
      }
      // Nothing is drawn off screen: catch up on the snow that fell meanwhile.
      last = performance.now();
      lastMouse = null;
      for (let n = Math.min(1800, (last - left) * 0.06); n > 0; n--) settle();
      if (!raf) raf = requestAnimationFrame(tick);
    },
    move,
    leave() {},
    stop() {
      cancelAnimationFrame(raf);
      seen = false;
    },
  };
}

// The CSS "ease-in-out" curve.
const ease = (x) => {
  let t = x;
  for (let i = 0; i < 4; i++) {
    const u = 1 - t;
    const at = 1.26 * u * u * t + 1.74 * u * t * t + t * t * t;
    t -= (at - x) / (1.26 * u * (1 - 3 * t) + 1.74 * t * (2 - 3 * t) + 3 * t * t || 1);
  }
  return t * t * (3 - 2 * t);
};
const mix = (a, b, f) => a + (b - a) * f;
const wrap = (x) => x - Math.floor(x);

// A loop that runs only while on screen. draw(seconds) paints one frame.
function looped(draw, still) {
  const born = performance.now();
  let raf = 0;
  let seen = false;
  const now = () => (performance.now() - born) / 1000;
  const tick = () => {
    draw(now());
    raf = seen ? requestAnimationFrame(tick) : 0;
  };
  return {
    redraw: () => draw(now()),
    show(on) {
      seen = on;
      if (on && !raf && !still) raf = requestAnimationFrame(tick);
    },
    move() {},
    leave() {},
    stop() {
      cancelAnimationFrame(raf);
      seen = false;
    },
  };
}

// Christmas lights under the header: bulbs in the traditional red, green, gold
// and blue swing on the wire, each with a soft halo that twinkles out of step.
function lights(canvas, { still }) {
  const ctx = canvas.getContext("2d");
  const COUNT = 28;
  let W = 0;
  let D = 1;
  let halos = [];
  const bulbs = Array.from({ length: COUNT }, (_, i) => {
    const hex = BULBS[i % BULBS.length];
    return { rgb: [1, 3, 5].map((o) => parseInt(hex.slice(o, o + 2), 16)), swing: 2.8 + rnd(i, 3) * 1.6, at: rnd(i, 2) * 3, wait: rnd(i, 4) * 2.4 };
  });
  // The colour after brightness() then saturate(), as the CSS filters do it.
  const lit = ([r, g, b], bright, sat) => {
    const c = [r, g, b].map((v) => Math.min(255, v * bright));
    const grey = 0.213 * c[0] + 0.715 * c[1] + 0.072 * c[2];
    return `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(255, grey + (v - grey) * sat)))).join()})`;
  };
  const halo = ([r, g, b]) => {
    const cv = typeof document === "undefined" ? new OffscreenCanvas(28 * D, 28 * D) : Object.assign(document.createElement("canvas"), { width: 28 * D, height: 28 * D });
    const g2 = cv.getContext("2d");
    g2.scale(D, D);
    const gr = g2.createRadialGradient(14, 14, 0, 14, 14, 14 * Math.SQRT2);
    [[0, 0.667], [0.35, 0.267], [0.7, 0]].forEach(([at, a]) => gr.addColorStop(at, `rgba(${r},${g},${b},${a})`));
    g2.fillStyle = gr;
    g2.beginPath();
    g2.arc(14, 14, 14, 0, Math.PI * 2);
    g2.fill();
    return cv;
  };
  const loop = looped((t) => {
    ctx.clearRect(0, 0, W, 36);
    bulbs.forEach((b, i) => {
      if (W < 640 && i % 2) return;
      const s = wrap((t + b.at) / b.swing);
      const angle = still ? 0 : mix(-7, 7, ease(s < 0.5 ? s * 2 : 2 - s * 2));
      const w = still || t < b.wait ? 0 : wrap((t - b.wait) / 2.4);
      const dim = ease(w < 0.45 ? w / 0.45 : (1 - w) / 0.55);
      ctx.save();
      ctx.translate(((i + 0.5) / COUNT) * W, 3);
      ctx.rotate((angle * Math.PI) / 180);
      ctx.fillStyle = "#1f5135";
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(-3, 0, 6, 4, 1) : ctx.rect(-3, 0, 6, 4);
      ctx.fill();
      const r = 14 * mix(1, 0.8, dim);
      ctx.globalAlpha = mix(1, 0.35, dim);
      ctx.drawImage(halos[i % BULBS.length], -r, 10.5 - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = still || t < b.wait ? `rgb(${b.rgb.join()})` : lit(b.rgb, mix(1.15, 0.75, dim), mix(1.1, 0.9, dim));
      ctx.beginPath();
      ctx.ellipse(0, 9.2, 4.5, 5.2, 0, Math.PI, 0);
      ctx.ellipse(0, 9.2, 4.5, 7.8, 0, 0, Math.PI);
      ctx.fill();
      ctx.restore();
    });
  }, still);
  return {
    ...loop,
    size(w, h, dpr) {
      W = w;
      D = Math.ceil(dpr);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      halos = bulbs.slice(0, BULBS.length).map((b) => halo(b.rgb));
      loop.redraw();
    },
  };
}

// Snowflakes falling behind the page. Each is a six-armed crystal in a deeper
// shade of the site's sky, lavender or teal so it reads on light backgrounds,
// with a white core like real snow.
function snowfall(canvas) {
  const ctx = canvas.getContext("2d");
  let W = 0;
  let H = 0;
  const flakes = Array.from({ length: 30 }, (_, i) => ({
    x: rnd(i, 6),
    alpha: 0.75 + rnd(i, 10) * 0.25,
    fall: 10 + rnd(i, 7) * 10,
    at: rnd(i, 8) * 20,
    sway: Math.round(rnd(i, 9) * 60 - 30),
    spin: (6 + rnd(i, 11) * 8) * (i % 2 ? -1 : 1),
    size: 10 + Math.round(rnd(i, 5) * 10),
    color: FLAKE_INK[i % FLAKE_INK.length],
    box: null, // where it was last drawn
  }));
  const crystal = (size, color, dpr) => {
    const px = Math.ceil((size + 2) * dpr);
    const cv = typeof document === "undefined" ? new OffscreenCanvas(px, px) : Object.assign(document.createElement("canvas"), { width: px, height: px });
    const g = cv.getContext("2d");
    g.translate(px / 2, px / 2);
    g.scale((size / 24) * dpr, (size / 24) * dpr);
    g.strokeStyle = color;
    g.lineCap = "round";
    g.lineWidth = 1.6;
    for (let a = 0; a < 6; a++) {
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -10);
      [[-6.5, -3, -9], [-6.5, 3, -9], [-3.5, -2, -5], [-3.5, 2, -5]].forEach(([y, x1, y1]) => {
        g.moveTo(0, y);
        g.lineTo(x1, y1);
      });
      g.stroke();
      g.rotate(Math.PI / 3);
    }
    g.fillStyle = "#ffffff";
    g.lineWidth = 1;
    g.beginPath();
    g.arc(0, 0, 1.8, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    return { cv, half: px / dpr / 2 };
  };
  const loop = looped((t) => {
    // Clear just the flakes, not the whole window.
    for (const f of flakes) if (f.box) ctx.clearRect(...f.box);
    for (const f of flakes) {
      const u = wrap((t + f.at) / f.fall);
      const half = f.size / 2;
      const x = f.x * W + half + f.sway * (u < 0.5 ? u * 2 : 2 - u * 2);
      const y = -24 + half + (H * (u < 0.5 ? mix(-2, 50, u * 2) : mix(50, 105, u * 2 - 1))) / 100;
      ctx.save();
      ctx.globalAlpha = f.alpha;
      ctx.translate(x, y);
      ctx.rotate((t / f.spin) * Math.PI * 2);
      ctx.drawImage(f.art.cv, -f.art.half, -f.art.half, f.art.half * 2, f.art.half * 2);
      ctx.restore();
      const r = Math.ceil(f.art.half * 1.5) + 1;
      f.box = [Math.floor(x) - r, Math.floor(y) - r, r * 2 + 1, r * 2 + 1];
    }
  });
  return {
    ...loop,
    size(w, h, d) {
      const dpr = Math.min(2, d);
      W = w;
      H = h;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const f of flakes) f.art = crystal(f.size, f.color, dpr);
      loop.redraw();
    },
  };
}

const DRAWINGS = { fireworks, lights, snowfall, snowPile };
export const start = (canvas, name, options) => DRAWINGS[name](canvas, options);
