"use client";

// Christmas and New Year decorations: a greeting strip above the header (with
// fireworks at New Year), a string of glowing lights under it, snowfall, snow
// on the cards and a drift on the footer. The other occasions each have their
// own layout in FestiveScenes.js. Everything switches itself on and off by
// date (lib/festive-calendar.js), so nothing needs removing afterwards.
// Preview any occasion with ?festive=<id>, e.g. ?festive=newyear (?festive=off
// hides them). Everything decides after mount, so the server render is
// unchanged, and all motion stops for visitors who prefer reduced motion.
import { useEffect, useRef, useState } from "react";
import { OCCASIONS, occasionOn } from "@/lib/festive-calendar";

function seasonNow() {
  const forced = new URLSearchParams(window.location.search).get("festive");
  if (forced === "off") return null;
  return OCCASIONS.includes(forced) ? forced : occasionOn(new Date());
}

// True when a design is being previewed with ?festive=<id> (the admin's Designs
// page does this): greetings then always show, and closing one isn't saved.
export function isPreview() {
  return OCCASIONS.includes(new URLSearchParams(window.location.search).get("festive"));
}

// Today's occasion, whichever it is.
export function useSeason() {
  const [season, setSeason] = useState(null);
  useEffect(() => setSeason(seasonNow()), []);
  return season;
}

// Only Christmas and New Year, for everything in this file.
function useWinter() {
  const season = useSeason();
  return season === "christmas" || season === "newyear" ? season : null;
}

// Small deterministic "random" so the layout is the same on every visit.
const rnd = (i, salt) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export function FestiveStrip() {
  const season = useWinter();
  const [hidden, setHidden] = useState(true);
  useEffect(() => setHidden(!isPreview() && sessionStorage.getItem("pt-festive-strip") === "off"), []);
  if (!season || hidden) return null;
  const year = new Date().getFullYear() + (season === "christmas" ? 1 : 0);
  const ny = season === "newyear";
  return (
    <div className={`relative overflow-hidden bg-ink text-white ${ny ? "h-16" : ""}`}>
      {ny && <Fireworks />}
      <p className={`relative mx-auto flex max-w-[1360px] items-center justify-center gap-2 px-10 text-center text-[13px] ${ny ? "h-full" : "py-2"}`}>
        <span aria-hidden="true" className="pt-twinkle text-lemon">✦</span>
        {ny ? (
          <span>
            Happy New Year <span className="pt-shimmer font-semibold">{year}</span>! Here&apos;s to a year of great entries.
          </span>
        ) : (
          <span>Season&apos;s greetings from PolyTime. May your renders be quick and your deadlines kind.</span>
        )}
        <span aria-hidden="true" className="pt-twinkle text-mint" style={{ animationDelay: "0.8s" }}>✦</span>
      </p>
      <button
        type="button"
        aria-label="Hide greeting"
        onClick={() => {
          if (!isPreview()) sessionStorage.setItem("pt-festive-strip", "off");
          setHidden(true);
        }}
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md px-2 text-white/70 hover:text-white"
      >
        ×
      </button>
    </div>
  );
}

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

function Fireworks() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    let W = 0;
    let H = 0;
    let rockets = [];
    let sparks = [];
    let flashes = [];
    let raf = 0;
    let last = performance.now();
    let nextLaunch = performance.now() + 300;
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      W = canvas.clientWidth;
      H = canvas.clientHeight;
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
      raf = requestAnimationFrame(tick);
    };
    resize();
    raf = requestAnimationFrame(tick);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
}

// A string of Christmas lights hanging just below the header: a dark green
// wire with bulbs in the traditional red, green, gold and blue, each with a
// soft glow (a radial halo, not a shadow) that twinkles out of step.
const BULBS = ["#e63946", "#2a9d4b", "#f4c430", "#2f7fd6"];

export function FestiveGarland() {
  const season = useWinter();
  if (!season) return null;
  const count = 28;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full h-9 overflow-hidden">
      <svg className="absolute inset-x-0 top-0 h-3 w-full" preserveAspectRatio="none" viewBox="0 0 100 10">
        <path d="M0 0 Q 2 6 4 0 T 8 0 T 12 0 T 16 0 T 20 0 T 24 0 T 28 0 T 32 0 T 36 0 T 40 0 T 44 0 T 48 0 T 52 0 T 56 0 T 60 0 T 64 0 T 68 0 T 72 0 T 76 0 T 80 0 T 84 0 T 88 0 T 92 0 T 96 0 T 100 0" fill="none" stroke="#1f5135" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
      </svg>
      {Array.from({ length: count }, (_, i) => {
        const c = BULBS[i % BULBS.length];
        const delay = `${(rnd(i, 4) * 2.4).toFixed(2)}s`;
        return (
          <span
            key={i}
            className={`pt-swing absolute top-[3px] flex flex-col items-center ${i % 2 ? "max-sm:hidden" : ""}`}
            style={{ left: `${((i + 0.5) / count) * 100}%`, animationDelay: `${(rnd(i, 2) * -3).toFixed(2)}s`, animationDuration: `${2.8 + rnd(i, 3) * 1.6}s` }}
          >
            <span className="h-[4px] w-[6px] rounded-[1px] bg-[#1f5135]" />
            <span className="relative flex items-center justify-center">
              <span
                className="pt-glow absolute h-7 w-7 rounded-full"
                style={{ background: `radial-gradient(circle, ${c}aa 0%, ${c}44 35%, transparent 70%)`, animationDelay: delay }}
              />
              <span
                className="pt-bulb relative h-[13px] w-[9px]"
                style={{ backgroundColor: c, borderRadius: "50% 50% 50% 50% / 40% 40% 60% 60%", animationDelay: delay }}
              />
            </span>
          </span>
        );
      })}
    </div>
  );
}

// Snowflakes falling behind the page content (-z-10: they show on the grey
// background and pass behind panels, cards and text). Each is a six-armed
// crystal drawn in a deeper shade of the site's sky, lavender or teal so it
// reads on light backgrounds, with a white core like real snow.
const FLAKE_INK = ["#7fb6e3", "#9f99ec", "#4fc9b8"]; // deeper sky, lavender, teal
// Snow caps and the footer drift: white, outlined in the deeper sky blue.
const SNOW_FILL = "#ffffff";
const SNOW_EDGE = "#8cc0ea";
const SNOW_BAND = "#dcedfb"; // the sky-tinted underside of a drift

// One arm, pointing up from the centre (0,0) of a 24x24 box; rotated six times.
const ARM = "M0 0 V-10 M0 -6.5 L-3 -9 M0 -6.5 L3 -9 M0 -3.5 L-2 -5 M0 -3.5 L2 -5";

function Snowflake({ size, color }) {
  return (
    <svg width={size} height={size} viewBox="-12 -12 24 24" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round">
      {[0, 60, 120, 180, 240, 300].map((r) => (
        <path key={r} d={ARM} transform={`rotate(${r})`} />
      ))}
      <circle r="1.8" fill="#ffffff" stroke={color} strokeWidth="1" />
    </svg>
  );
}

export function FestiveSky() {
  const season = useWinter();
  // A shovel for a cursor in season, on devices with a mouse (see .pt-shovel
  // in globals.css; links, buttons and text fields keep their usual cursors).
  useEffect(() => {
    if (!season || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    document.documentElement.classList.add("pt-shovel");
    return () => document.documentElement.classList.remove("pt-shovel");
  }, [season]);
  if (!season) return null;
  const flakes = 30;
  return (
    <div aria-hidden="true" className="pt-festive-sky pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {Array.from({ length: flakes }, (_, i) => (
        <span
          key={`s${i}`}
          className="pt-snow absolute -top-6"
          style={{
            left: `${rnd(i, 6) * 100}%`,
            opacity: 0.75 + rnd(i, 10) * 0.25,
            animationDuration: `${10 + rnd(i, 7) * 10}s`,
            animationDelay: `${-rnd(i, 8) * 20}s`,
            "--pt-sway": `${(rnd(i, 9) * 60 - 30).toFixed(0)}px`,
          }}
        >
          <span className="pt-flake-spin block" style={{ animationDuration: `${6 + rnd(i, 11) * 8}s`, animationDirection: i % 2 ? "reverse" : "normal" }}>
            <Snowflake size={10 + Math.round(rnd(i, 5) * 10)} color={FLAKE_INK[i % FLAKE_INK.length]} />
          </span>
        </span>
      ))}
    </div>
  );
}

// A small flat Santa hat perched on the header logo in season (the logo
// itself is untouched; the hat sits on top of it). Christmas and New Year.
export function FestiveHat() {
  const season = useWinter();
  if (!season) return null;
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="18"
      viewBox="0 0 22 18"
      className="pointer-events-none absolute -right-[7px] -top-[11px] rotate-[18deg]"
    >
      {/* Hat body, tip flopping to the right */}
      <path d="M3 13 C 4 6, 9 2, 14 3 C 17 3.5, 19 6, 19.5 9 L 17.5 9.5 C 16.8 7.5, 15.5 6.5, 14 6.6 C 15.5 9, 16.5 11, 17 13 Z" fill="#ef5b5b" />
      {/* White trim */}
      <rect x="1.5" y="12" width="17" height="4.5" rx="2.25" fill="#ffffff" stroke="#e6eaef" strokeWidth="0.8" />
      {/* Pompom */}
      <circle cx="19" cy="10" r="2.4" fill="#ffffff" stroke="#e6eaef" strokeWidth="0.8" />
    </svg>
  );
}

// Snow that settles along the top edge of the footer, building up slowly like
// real snowfall. On desktop (a fine pointer that can hover) sweeping the mouse
// across the drift clears it, with a little puff of flakes; on phones and
// tablets it just sits there. Drawn on one canvas; it never blocks clicks.
export function FestiveSnowPile() {
  const season = useWinter();
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!season || !canvas) return;
    const ctx = canvas.getContext("2d");
    const H = 120; // canvas height in CSS px: the drift sits on its bottom edge, the rest is room for flying snow
    const MAX = 30; // tallest the drift gets
    const STEP = 4; // px per column
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sweepable = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    let W = 0;
    let cols = [];
    let puffs = [];
    let raf = 0;
    let last = performance.now();
    let lastMouse = null;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      W = canvas.clientWidth;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.ceil(W / STEP) + 1;
      const old = cols;
      // Start with a light dusting; keep what's there on resize.
      cols = Array.from({ length: n }, (_, i) => old[i] ?? 8 + rnd(i, 20) * 7);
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

    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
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
      raf = requestAnimationFrame(tick);
    };

    const onMove = (e) => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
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

    resize();
    raf = requestAnimationFrame(tick);
    window.addEventListener("resize", resize);
    if (sweepable) window.addEventListener("mousemove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMove);
    };
  }, [season]);
  if (!season) return null;
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-full block h-[120px] w-full" />;
}

// Snow settled on the top edge of every card and panel in the page content.
// One overlay layer (it doesn't touch the cards themselves) measures where the
// cards are and draws a lumpy off-white cap on each, which slowly builds up.
// Re-measured when the layout changes (resize, new content, tab switches).
const CAP_H = 13; // px, a full cap's tallest mounds above the card's top edge
const CAP_DROP = 8; // px the snow hangs down over the corners and in drips

// A cap resting on the card's top edge. Its underside follows the card's
// real outline (flat top, 16px rounded corners), so at each end the snow
// slides a little way down the corner curve. The top is a row of soft
// mounds of uneven width and height; the layer thins smoothly towards the
// ends and finishes in a round, pillowy end. A few small drips hang over
// the front. The card spans x = 2 .. w-2 (the cap overhangs by 2px).
const CARD_R = 16;

function capPath(w, seed) {
  const base = CAP_H; // the card's top edge
  const L = 2;
  const Rx = w - 2;
  // Underside height at x: the card outline.
  const under = (x) => {
    if (x < L + CARD_R) return base + CARD_R - Math.sqrt(Math.max(0, CARD_R ** 2 - (x - L - CARD_R) ** 2));
    if (x > Rx - CARD_R) return base + CARD_R - Math.sqrt(Math.max(0, CARD_R ** 2 - (x - Rx + CARD_R) ** 2));
    return base;
  };
  // The snow ends 45 degrees down each corner.
  const off = CARD_R * (1 - Math.SQRT1_2);
  const x0 = L + off;
  const x1 = Rx - off;
  // Mound boundaries 22-48px apart, with a valley depth at each.
  const xs = [x0];
  let k = 0;
  while (xs[xs.length - 1] < x1 - 30) xs.push(xs[xs.length - 1] + 22 + rnd(k++, seed) * 26);
  xs[xs.length - 1] = x1;
  const valleys = xs.map((_, i) => 0.5 + rnd(i, seed + 3) * 0.15);
  const peaks = xs.map((_, i) => 0.78 + rnd(i, seed + 1) * 0.22);
  const thick = (x) => {
    let i = 1;
    while (i < xs.length - 1 && x > xs[i]) i++;
    const a0 = xs[i - 1];
    const a1 = xs[i];
    const t = Math.min(1, Math.max(0, (x - a0) / (a1 - a0)));
    const v = valleys[i - 1] + (valleys[i] - valleys[i - 1]) * t;
    const m = v + (peaks[i] - v) * Math.pow(Math.sin(Math.PI * t), 0.9);
    // Thin out a little over the last 36px at each end (smoothstep).
    const e = Math.min(x - x0, x1 - x) / 36;
    const taper = e >= 1 ? 1 : 0.55 + 0.45 * e * e * (3 - 2 * e);
    return CAP_H * m * taper;
  };
  // Top surface between the two pillowy ends.
  const END = 11;
  const xa = x0 + END;
  const xb = x1 - END;
  const pts = [];
  for (let x = xa; x <= xb + 0.01; x += 2) pts.push([x, under(x) - thick(x)]);
  if (pts[pts.length - 1][0] < xb) pts.push([xb, under(xb) - thick(xb)]);
  const f1 = (n) => n.toFixed(1);
  const [sx, sy] = pts[0];
  const [ex, ey] = pts[pts.length - 1];
  const tL = under(xa) - sy;
  const tR = under(xb) - ey;
  // Left end: rises from the corner with a rounded, slightly overhanging lip.
  let top = `M${f1(x0)} ${f1(under(x0))} C${f1(x0 - 3)} ${f1(under(x0) - tL * 0.55)} ${f1(x0 + 2)} ${f1(sy)} ${f1(sx)} ${f1(sy)}`;
  for (let i = 1; i < pts.length; i++) {
    const [px, py] = pts[i - 1];
    const [x, y] = pts[i];
    top += ` Q${f1(px)} ${f1(py)} ${f1((px + x) / 2)} ${f1((py + y) / 2)}`;
  }
  top += ` L${f1(ex)} ${f1(ey)}`;
  // Right end, mirrored.
  top += ` C${f1(x1 - 2)} ${f1(ey)} ${f1(x1 + 3)} ${f1(under(x1) - tR * 0.55)} ${f1(x1)} ${f1(under(x1))}`;
  let d = top;
  // Underside, right to left, along the card outline, with 1-3 drips.
  const drips = [];
  const count = 1 + Math.floor(rnd(seed, 7) * 3);
  for (let j = 0; j < count; j++) drips.push(L + CARD_R + 14 + rnd(j, seed + 9) * Math.max(0, w - 2 * (CARD_R + 18)));
  drips.sort((p, q) => q - p);
  let di = 0;
  let dripEdge = "";
  for (let x = x1; x >= x0 - 0.01; x -= 2) {
    const dx = drips[di];
    if (dx !== undefined && x <= dx + 3) {
      const r = 2.4 + rnd(Math.round(dx), seed) * 1.8;
      const len = 3 + rnd(Math.round(dx) + 1, seed) * (CAP_DROP - 3);
      const drip = `C${f1(dx + r)} ${f1(base + len)} ${f1(dx - r)} ${f1(base + len)} ${f1(dx - r)} ${f1(base)}`;
      d += ` L${f1(dx + r)} ${f1(base)} ${drip}`;
      dripEdge += ` M${f1(dx + r)} ${f1(base)} ${drip}`;
      x = dx - r;
      di++;
      continue;
    }
    d += ` L${f1(x)} ${f1(under(x))}`;
  }
  // fill: the whole cap; edge: just the top surface, so no outline is drawn
  // across the card underneath.
  return { fill: d + " Z", edge: top + dripEdge };
}

function CapShape({ w, seed }) {
  const { fill, edge } = capPath(w, seed);
  return (
    <>
      <path d={fill} fill={SNOW_FILL} />
      <path d={edge} fill="none" stroke={SNOW_EDGE} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
}

// Where the page's outermost cards are, kept up to date. Empty out of season.
export function useCards(season) {
  const [caps, setCaps] = useState([]);
  useEffect(() => {
    if (!season) return;
    const main = document.querySelector("main");
    if (!main) return;
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const all = [...main.querySelectorAll(".rounded-2xl")];
        // Only the outermost cards: skip a card sitting inside another one.
        const outer = all.filter((el) => !all.some((o) => o !== el && o.contains(el)));
        const sx = window.scrollX;
        const sy = window.scrollY;
        const next = [];
        for (const el of outer) {
          const r = el.getBoundingClientRect();
          if (r.width < 120 || r.height < 40 || getComputedStyle(el).visibility === "hidden") continue;
          next.push({ x: Math.round(r.left + sx - 2), y: Math.round(r.top + sy), w: Math.round(r.width + 4), seed: next.length + 30 });
        }
        setCaps((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    const mo = new MutationObserver(measure);
    mo.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    window.addEventListener("resize", measure);
    window.addEventListener("load", measure);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("load", measure);
    };
  }, [season]);
  return caps;
}

export function FestiveCardSnow() {
  const season = useWinter();
  const caps = useCards(season);
  if (!season || !caps.length) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute left-0 top-0 z-20">
      {caps.map((c) => (
        <svg
          key={`${c.x}-${c.y}-${c.w}`}
          className="pt-cap absolute overflow-visible"
          style={{ left: c.x, top: c.y - CAP_H, transformOrigin: `50% ${CAP_H}px`, animationDelay: `${(rnd(c.seed, 3) * -12).toFixed(1)}s` }}
          width={c.w}
          height={CAP_H + CAP_DROP + 2}
          viewBox={`0 0 ${c.w} ${CAP_H + CAP_DROP + 2}`}
        >
          <CapShape w={c.w} seed={c.seed} />
        </svg>
      ))}
    </div>
  );
}
