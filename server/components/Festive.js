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
import FestiveCanvas from "./festive-canvas/FestiveCanvas";
import { rnd, SNOW_EDGE, SNOW_FILL } from "./festive-canvas/snow";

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

const winterWorker = () => new Worker(new URL("./festive-canvas/winter.worker.js", import.meta.url), { type: "module" });
const winterFallback = () => import("./festive-canvas/winter");

// False until mounted, and for visitors who prefer reduced motion.
export function useMotion() {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(!window.matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  return on;
}

// Fireworks behind the greeting: fireworks() in festive-canvas/winter.js.
function Fireworks() {
  return useMotion() && <FestiveCanvas worker={winterWorker} fallback={winterFallback} name="fireworks" className="absolute inset-0" />;
}

// Gold text with a sheen sliding across it. Stepped 20 times a second, and only
// on screen: as a CSS animation it repainted the page on every frame.
function Shimmer({ children }) {
  const ref = useRef(null);
  const moving = useMotion();
  useEffect(() => {
    if (!moving) return;
    let timer = 0;
    const io = new IntersectionObserver(([e]) => {
      clearInterval(timer);
      if (!e.isIntersecting) return;
      timer = setInterval(() => {
        if (ref.current) ref.current.style.backgroundPosition = `${200 - ((performance.now() % 3000) / 3000) * 400}% 0`;
      }, 50);
    });
    io.observe(ref.current);
    return () => {
      clearInterval(timer);
      io.disconnect();
    };
  }, [moving]);
  return <span ref={ref} className="pt-shimmer font-semibold">{children}</span>;
}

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
            Happy New Year <Shimmer>{year}</Shimmer>! Here&apos;s to a year of great entries.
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

// A string of Christmas lights hanging just below the header: a dark green
// wire, with bulbs drawn by lights() in festive-canvas/winter.js.
export function FestiveGarland() {
  const season = useWinter();
  if (!season) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full h-9 overflow-hidden">
      <svg className="absolute inset-x-0 top-0 h-3 w-full" preserveAspectRatio="none" viewBox="0 0 100 10">
        <path d="M0 0 Q 2 6 4 0 T 8 0 T 12 0 T 16 0 T 20 0 T 24 0 T 28 0 T 32 0 T 36 0 T 40 0 T 44 0 T 48 0 T 52 0 T 56 0 T 60 0 T 64 0 T 68 0 T 72 0 T 76 0 T 80 0 T 84 0 T 88 0 T 92 0 T 96 0 T 100 0" fill="none" stroke="#1f5135" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
      </svg>
      <FestiveCanvas worker={winterWorker} fallback={winterFallback} name="lights" className="absolute inset-0" />
    </div>
  );
}

// Snowflakes falling behind the page content (-z-10: they show on the grey
// background and pass behind panels, cards and text). Drawn by snowfall() in
// festive-canvas/winter.js; hidden for visitors who prefer reduced motion.
export function FestiveSky() {
  const season = useWinter();
  const moving = useMotion();
  // A shovel for a cursor in season, on devices with a mouse (see .pt-shovel
  // in globals.css; links, buttons and text fields keep their usual cursors).
  useEffect(() => {
    if (!season || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    document.documentElement.classList.add("pt-shovel");
    return () => document.documentElement.classList.remove("pt-shovel");
  }, [season]);
  if (!season || !moving) return null;
  return <FestiveCanvas worker={winterWorker} fallback={winterFallback} name="snowfall" className="fixed inset-0 -z-10" />;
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

// Snow that settles along the top edge of the footer, and that the mouse can
// sweep away. Drawn by snowPile() in festive-canvas/winter.js.
export function FestiveSnowPile() {
  const season = useWinter();
  if (!season) return null;
  return <FestiveCanvas worker={winterWorker} fallback={winterFallback} name="snowPile" className="absolute inset-x-0 bottom-full h-[120px] w-full" />;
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
