"use client";

// Seasonal decorations: a greeting strip above the header (with fireworks at
// New Year), a string of glowing Christmas lights under it, gentle off-white
// snowfall and a snow drift on the footer. They switch themselves on and off by date, so nothing needs
// removing afterwards:
//   Christmas: 1 to 31 December    New Year: 1 to 7 January
// Preview any time with ?festive=christmas or ?festive=newyear (?festive=off
// hides them). Everything decides after mount, so the server render is
// unchanged, and all motion stops for visitors who prefer reduced motion.
import { useEffect, useRef, useState } from "react";

function seasonNow() {
  const forced = new URLSearchParams(window.location.search).get("festive");
  if (forced === "off") return null;
  if (forced === "christmas" || forced === "newyear") return forced;
  const d = new Date();
  if (d.getMonth() === 11) return "christmas";
  if (d.getMonth() === 0 && d.getDate() <= 7) return "newyear";
  return null;
}

function useSeason() {
  const [season, setSeason] = useState(null);
  useEffect(() => setSeason(seasonNow()), []);
  return season;
}

// Small deterministic "random" so the layout is the same on every visit.
const rnd = (i, salt) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

export function FestiveStrip() {
  const season = useSeason();
  const [hidden, setHidden] = useState(true);
  useEffect(() => setHidden(sessionStorage.getItem("pt-festive-strip") === "off"), []);
  if (!season || hidden) return null;
  const year = new Date().getFullYear() + (season === "christmas" ? 1 : 0);
  const ny = season === "newyear";
  return (
    <div className={`relative overflow-hidden bg-ink text-white ${ny ? "h-14" : ""}`}>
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
          sessionStorage.setItem("pt-festive-strip", "off");
          setHidden(true);
        }}
        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md px-2 text-white/70 hover:text-white"
      >
        ×
      </button>
    </div>
  );
}

// New Year fireworks bursting behind the greeting strip's text: rockets rise
// from the bottom edge and pop into sparks that fall and fade.
function Fireworks() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    const COLORS = ["#f4c430", "#ff5a5f", "#5ad1ff", "#9eeedb", "#c9c6f7", "#ffffff", "#f9cdb0"];
    let W = 0;
    let H = 0;
    let rockets = [];
    let sparks = [];
    let raf = 0;
    let last = performance.now();
    let nextLaunch = 0;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const launch = () => {
      rockets.push({
        x: W * (0.05 + Math.random() * 0.9),
        y: H + 2,
        vy: -(70 + Math.random() * 40),
        top: H * (0.2 + Math.random() * 0.35),
        c: COLORS[Math.floor(Math.random() * COLORS.length)],
      });
    };
    const burst = (r) => {
      const n = 34 + Math.floor(Math.random() * 18);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.2;
        const sp = 36 + Math.random() * 46;
        sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.7, life: 1, c: Math.random() < 0.8 ? r.c : "#ffffff" });
      }
    };
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (now > nextLaunch) {
        launch();
        nextLaunch = now + 220 + Math.random() * 480;
      }
      ctx.clearRect(0, 0, W, H);
      rockets = rockets.filter((r) => {
        r.y += r.vy * dt;
        ctx.fillStyle = r.c;
        ctx.fillRect(r.x - 0.75, r.y, 1.5, 4);
        if (r.y <= r.top) {
          burst(r);
          return false;
        }
        return true;
      });
      sparks = sparks.filter((p) => p.life > 0);
      for (const p of sparks) {
        p.vy += 30 * dt;
        p.vx *= 0.985;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt * 0.75;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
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
  const season = useSeason();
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

// Off-white snow across the whole page (a cool, icy tint so it shows on the
// white panels as well as the grey page).
const FLAKES = ["#e6edf5", "#d9e4ef", "#eef2f7"];

export function FestiveSky() {
  const season = useSeason();
  if (!season) return null;
  const flakes = 34;
  return (
    <div aria-hidden="true" className="pt-festive-sky pointer-events-none fixed inset-0 z-30 overflow-hidden">
      {Array.from({ length: flakes }, (_, i) => {
        const size = 4 + Math.round(rnd(i, 5) * 6);
        return (
          <span
            key={`s${i}`}
            className="pt-snow absolute -top-4 rounded-full"
            style={{
              left: `${rnd(i, 6) * 100}%`,
              width: size,
              height: size,
              backgroundColor: FLAKES[i % FLAKES.length],
              border: "1px solid #c9d5e2",
              animationDuration: `${9 + rnd(i, 7) * 9}s`,
              animationDelay: `${-rnd(i, 8) * 18}s`,
              "--pt-sway": `${(rnd(i, 9) * 60 - 30).toFixed(0)}px`,
            }}
          />
        );
      })}
    </div>
  );
}

// A small flat Santa hat perched on the header logo in season (the logo
// itself is untouched; the hat sits on top of it). Christmas and New Year.
export function FestiveHat() {
  const season = useSeason();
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
  const season = useSeason();
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!season || !canvas) return;
    const ctx = canvas.getContext("2d");
    const H = 44; // canvas height in CSS px; the drift sits on its bottom edge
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
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let i = 0; i < cols.length; i++) {
        const x = i * STEP;
        const y = H - cols[i];
        if (i === 0) ctx.lineTo(x, y);
        else {
          const px = (i - 1) * STEP;
          const py = H - cols[i - 1];
          ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
        }
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = "#eef2f7";
      ctx.fill();
      ctx.strokeStyle = "#c9d5e2";
      ctx.lineWidth = 1;
      ctx.stroke();
      for (const p of puffs) {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!still) {
        // Flakes landing: a few random columns get a little more snow each frame.
        for (let k = 0; k < 6; k++) {
          const i = Math.floor(Math.random() * cols.length);
          cols[i] = Math.min(MAX, cols[i] + 1.3 * (1 - cols[i] / (MAX + 4)));
        }
      }
      // Settle: snow slides a little towards lower neighbours, keeping it soft.
      for (let i = 1; i < cols.length - 1; i++) {
        const avg = (cols[i - 1] + cols[i + 1]) / 2;
        cols[i] += (avg - cols[i]) * 0.018;
      }
      puffs = puffs.filter((p) => p.life > 0);
      for (const p of puffs) {
        p.vy += 260 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt * 1.4;
      }
      draw();
      raf = requestAnimationFrame(tick);
    };

    const onMove = (e) => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const prev = lastMouse;
      lastMouse = { x, y };
      if (y < -10 || y > H + 16 || x < 0 || x > W) return;
      const speed = prev ? Math.min(60, Math.hypot(x - prev.x, y - prev.y)) : 0;
      if (speed < 1) return;
      const radius = 26;
      let removed = 0;
      for (let i = Math.max(0, Math.floor((x - radius) / STEP)); i <= Math.min(cols.length - 1, Math.ceil((x + radius) / STEP)); i++) {
        const d = Math.abs(i * STEP - x) / radius;
        if (d > 1) continue;
        const take = Math.min(cols[i], (1 - d) * speed * 0.7);
        cols[i] -= take;
        removed += take;
      }
      const dir = prev && x < prev.x ? -1 : 1;
      for (let k = 0; k < Math.min(10, removed / 3); k++) {
        puffs.push({
          x: x + (Math.random() - 0.5) * 20,
          y: H - 6 - Math.random() * 12,
          vx: dir * (40 + Math.random() * 120),
          vy: -(60 + Math.random() * 120),
          r: 1.5 + Math.random() * 2,
          life: 1,
          c: Math.random() < 0.7 ? "#e6edf5" : "#d9e4ef",
        });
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
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-full block h-[44px] w-full" />;
}
