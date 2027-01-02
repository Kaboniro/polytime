"use client";

// One composition per occasion. Each has its own layout on purpose: the string
// of lights, hat, snow and card caps belong to Christmas (components/Festive.js)
// and nothing here repeats them. Illustrations come from FestiveMotifs.js and
// dates from lib/festive-calendar.js.
//
// A scene fills any of these slots (placed in app/(site)/layout.js):
//   top    above the header          under  in the page, just below the header
//   hang   attached to the header    back   fixed behind the content
//   foot   on top of the footer: every scene has one, in festive-canvas/footers.js
import { useEffect, useState } from "react";
import { isPreview, useCards, useSeason } from "./Festive";
import { Motif } from "./FestiveMotifs";
import FestiveFooter from "./festive-canvas/FestiveFooter";


const INK = "#1b2430";
const K_RED = "#c8202f";
const K_GREEN = "#1f7a3d";
const GOLD = "#f4c430";

const c = (name, color) => [name, { c: color }];
const rnd = (i, salt) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const range = (n) => Array.from({ length: n }, (_, i) => i);

/* ---------- Shared pieces ---------- */

function Close({ onClick, dark }) {
  return (
    <button
      type="button"
      aria-label="Hide greeting"
      onClick={onClick}
      className={`absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-md px-2 ${dark ? "text-ink/60 hover:text-ink" : "text-white/70 hover:text-white"}`}
    >
      ×
    </button>
  );
}

// Closing a greeting is remembered per occasion for the visit.
function useGreeting() {
  const key = `pt-festive-strip-${useSeason()}`;
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(isPreview() || sessionStorage.getItem(key) !== "off"), [key]);
  const close = () => {
    if (!isPreview()) sessionStorage.setItem(key, "off");
    setOpen(false);
  };
  return [open, close];
}

// A full-width greeting bar. `art` is drawn behind the text; `edge` may hang
// out of the bottom, over the header.
function Bar({ hi, text, art, edge, big, left, onClose, className = "", style }) {
  const [open, close] = useGreeting();
  if (!open) return null;
  return (
    <div className={`relative z-50 flex items-center text-white ${className}`} style={style}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">{art}</div>
      <p className={`relative mx-auto flex w-full max-w-[1360px] flex-col px-10 py-2 text-[13px] ${left ? "sm:px-8" : "items-center text-center"}`}>
        <span>
          <span className={`font-semibold text-lemon ${big ? "block text-[20px] leading-tight sm:text-[24px]" : ""}`}>{hi}</span> {text}
        </span>
      </p>
      {edge}
      <Close onClick={() => { close(); onClose?.(); }} />
    </div>
  );
}

// A wide drawing that keeps its height and crops at the sides (phones see the
// middle). Coordinates run 0..1920 across.
function Wide({ h, children, align = "xMidYMax" }) {
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 1920 ${h}`} preserveAspectRatio={`${align} slice`}>
      {children}
    </svg>
  );
}

// A motif standing at (x, ground) in a Wide drawing, `s` tall.
const Stand = ({ m, x, y, s }) => <Motif m={m} size={s} x={x - s / 2} y={y - s} />;

/* ---------- Valentine's: Cupid's arrow under the header, a letter in the corner ---------- */

// Flies in along a looping trail, once, and lands in a heart on the right.
const CupidArrow = () => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 h-9 overflow-hidden">
    <div className="pt-trail absolute inset-y-0 left-0 right-[calc(4%+74px)] overflow-hidden">
      <svg className="pt-trail-in h-full w-full" viewBox="0 0 1000 36" preserveAspectRatio="none">
        <path d="M0 10 C90 32 190 30 270 16 S430 4 520 17 S700 32 790 20 S930 16 1000 18" fill="none" stroke="#ef8fab" strokeWidth="2" strokeDasharray="2 8" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
    <span className="pt-struck absolute right-[4%] top-0"><Motif m={c("heart", "#d92f5b")} size={34} /></span>
    <svg className="pt-arrow absolute right-[calc(4%+14px)] top-[9px]" width="70" height="18" viewBox="0 0 70 18">
      <path d="M8 9 H62" stroke="#8c4a5c" strokeWidth="2.4" />
      <path d="M70 9 L59 3.5 L62 9 L59 14.5Z" fill="#8c4a5c" />
      <path d="M0 1 H10 L18 9 H8Z" fill="#f7a1bd" /><path d="M0 17 H10 L18 9 H8Z" fill="#ef5b7b" />
    </svg>
  </div>
);

// The letter opens by itself once a visit, then folds into a small sealed
// envelope, out of the way of the page. Clicking the envelope opens it again.
function LoveLetter() {
  const [shown, hide] = useGreeting();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!shown) return;
    if (!isPreview() && sessionStorage.getItem("pt-letter") === "read") return;
    const a = setTimeout(() => {
      setOpen(true);
      sessionStorage.setItem("pt-letter", "read");
    }, 500);
    const b = setTimeout(() => setOpen(false), 8000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [shown]);
  // Sits above the footer once that is on screen, clear of its links.
  const [lift, setLift] = useState(0);
  useEffect(() => {
    const footer = document.querySelector("footer");
    if (!shown || !footer) return;
    const io = new IntersectionObserver(([e]) => setLift(e.isIntersecting ? footer.offsetHeight : 0), { threshold: 0.3 });
    io.observe(footer);
    return () => io.disconnect();
  }, [shown]);
  if (!shown) return null;
  return (
    <div
      className={`pt-mail pointer-events-none fixed bottom-4 right-4 z-30 w-[230px] origin-bottom-right ${open ? "max-sm:scale-[0.8]" : "scale-[0.4]"}`}
      style={{ translate: `0 ${-lift}px` }}
    >
      <div aria-hidden="true" className="pt-festive-sky absolute inset-x-0 bottom-32 h-0">
        {range(9).map((i) => (
          <span
            key={i}
            className="pt-floatup absolute"
            style={{ left: `${8 + rnd(i, 1) * 76}%`, animationDelay: `${i * -0.9}s`, "--pt-sway": `${(rnd(i, 2) * 90 - 60).toFixed(0)}px` }}
          >
            <Motif m={c("heart", ["#ef5b7b", "#f7a1bd", "#c9b5f5"][i % 3])} size={14 + Math.round(rnd(i, 3) * 16)} />
          </span>
        ))}
      </div>
      <svg aria-hidden="true" viewBox="0 0 230 70" className="pt-flap-fold absolute bottom-[88px] w-full origin-bottom" style={{ transform: open ? "none" : "scaleY(-1)", zIndex: open ? 0 : 2 }}>
        <path d="M4 70 L115 4 L226 70Z" fill={open ? "#e5799b" : "#f58fb0"} />
      </svg>
      <div className="relative z-[1] overflow-hidden">
        <div className={`pt-mail relative mx-4 rounded-lg border border-[#f3c3d3] bg-white px-4 pb-20 pt-4 text-center text-[13px] text-ink ${open ? "pointer-events-auto" : "translate-y-full"}`} inert={!open}>
          <span className="mb-1 block text-[17px] font-semibold text-[#b3244d]">Happy Valentine&apos;s!</span>
          Made with love, rendered with patience.
          <button type="button" aria-label="Hide greeting" onClick={hide} className="absolute right-1 top-0 px-2 py-1 text-ink/50 hover:text-ink">×</button>
        </div>
        <svg aria-hidden="true" viewBox="0 0 230 92" className="relative -mt-[72px] block w-full">
          <path d="M4 2 L115 62 L226 2 V82 A8 8 0 0 1 218 90 H12 A8 8 0 0 1 4 82Z" fill="#f9b6cc" />
          <path d="M6 88 L92 50 M224 88 L138 50" stroke="#e5799b" strokeWidth="2" />
        </svg>
      </div>
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? "Fold the love letter away" : "Open the love letter"}
        onClick={() => setOpen(!open)}
        className="pointer-events-auto absolute inset-x-0 bottom-0 z-[3] flex h-[92px] items-end justify-center pb-4"
      >
        <Motif m={c("heart", "#d92f5b")} size={36} />
      </button>
    </div>
  );
}

/* ---------- Eid al-Fitr: lanterns in a night sky ---------- */

const LANTERNS = [[300, 46, 34, 0], [390, 20, 26, 1], [640, 34, 30, 2], [770, 8, 24, 0], [1150, 8, 24, 1], [1280, 38, 32, 0], [1480, 18, 26, 2], [1580, 50, 36, 1]];

const EidNight = () => (
  <Bar
    big
    className="h-40"
    style={{ backgroundColor: "#10304a" }}
    hi="Eid Mubarak!"
    text="Wishing you peace, joy and a table full of good food."
    art={
      <Wide h={160}>
        <Motif m="crescent" size={84} x={480} y={22} />
        {range(26).map((i) => <circle key={i} cx={rnd(i, 1) * 1920} cy={6 + rnd(i, 2) * 90} r={0.8 + rnd(i, 3) * 1.4} fill="#fff" opacity=".7" />)}
        {LANTERNS.map(([x, len, s, k], i) => (
          <g key={i} className="pt-sway" style={{ transformOrigin: `${x}px 0px`, animationDelay: `${i * -0.8}s` }}>
            <path d={`M${x} 0 V${len}`} stroke={GOLD} strokeWidth="1.3" strokeDasharray="3 2" />
            <Motif m={c("lantern", ["#14b8a6", "#8f88ea", "#ef7f5b"][k])} size={s} x={x - s / 2} y={len} />
          </g>
        ))}
      </Wide>
    }
  />
);

/* ---------- Easter: an egg hunt ---------- */

const EGGS = [["#c9c6f7", "#8f88ea"], ["#fbeb9a", "#e0a92b"], ["#fbd0e0", "#ea6f9c"], ["#b6f0e0", "#37b5a2"], ["#fbd3b4", "#e58a4e"], ["#cfe6fb", "#5d9fd6"]].map(([a, d]) => ["egg", { c: a, d }]);

// Eggs peep over the top edges of the page's own cards; clicking one finds it.
function EggHunt() {
  const cards = useCards("easter");
  const [found, setFound] = useState([]);
  const [open, close] = useGreeting(); // closing the bar ends the hunt
  const total = open && cards.length ? EGGS.length : 0;
  const done = total > 0 && found.length === total;
  return (
    <>
      <Bar
        className="min-h-12"
        style={{ backgroundColor: "#4a3f8f" }}
        onClose={close}
        hi="Happy Easter!"
        text={
          <>
            {done ? "You found every egg!" : "There are six eggs hidden on this page."}
            <span role="status" aria-label={`${found.length} of ${EGGS.length} eggs found`} className="ml-3 inline-flex gap-1 align-middle">
              {EGGS.map((m, i) => <span key={i} className={found.includes(i) ? "" : "opacity-25 grayscale"}><Motif m={m} size={18} /></span>)}
            </span>
          </>
        }
      />
      <div className="absolute left-0 top-0 z-20">
        {total > 0 && EGGS.map((m, i) => {
          if (found.includes(i)) return null;
          // Spread over the cards; a second egg on a card goes to its far side.
          const card = cards[Math.floor((i * cards.length) / EGGS.length)];
          const x = card.x + 24 + (card.w - 84) * ((i * 0.44 + 0.12) % 1);
          return (
            <button
              key={i}
              type="button"
              aria-label="Hidden Easter egg"
              onClick={() => setFound((f) => (f.includes(i) ? f : [...f, i]))}
              className="pt-peep absolute h-[19px] w-9 cursor-pointer overflow-hidden"
              style={{ left: x, top: card.y - 18 }}
            >
              <span className="flex justify-center pt-[3px]" style={{ animationDelay: `${i * -1.3}s` }}><Motif m={m} size={30} /></span>
            </button>
          );
        })}
      </div>
      {done && (
        <div aria-hidden="true" className="pt-festive-sky pointer-events-none fixed bottom-0 left-0 z-30">
          <div className="pt-parade flex items-end gap-4">
            {["bunny", "chick", "bunny", "chick", "chick"].map((m, i) => (
              <span key={i} className="pt-hop" style={{ animationDelay: `${i * -0.17}s` }}><Motif m={m} size={m === "bunny" ? 72 : 40} /></span>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

/* ---------- Halloween: slime, webs and a pumpkin pile ---------- */

const SLIME = (() => {
  let d = "M0 0 V3";
  let x = 0;
  for (let i = 0; x < 1900; i++) {
    x += 8 + rnd(i, 1) * 46;
    const r = 3 + rnd(i, 2) * 3.5;
    const y = 5 + rnd(i, 3) ** 2 * 12;
    d += ` H${x.toFixed(1)} V${y.toFixed(1)} a${r.toFixed(1)} ${r.toFixed(1)} 0 0 0 ${(2 * r).toFixed(1)} 0 V3`;
    x += 2 * r;
  }
  return `${d} H1920 V0Z`;
})();

const Slime = () => (
  <Bar
    className="h-12"
    style={{ backgroundColor: "#4b3a78" }}
    hi="Happy Halloween!"
    text="May only your topology be scary."
    edge={
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full -mt-px h-6">
        <svg className="h-full w-full" viewBox="0 0 1920 24" preserveAspectRatio="xMidYMin slice"><path d={SLIME} fill="#4b3a78" /></svg>
      </div>
    }
  />
);

function Web({ flip }) {
  const spokes = [0, 18, 36, 54, 72, 90].map((a) => (a * Math.PI) / 180);
  const at = (a, r) => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
  return (
    <svg viewBox="0 0 170 170" className={`absolute top-0 ${flip ? "right-0 h-[110px] w-[110px] -scale-x-100 sm:h-[180px] sm:w-[180px]" : "left-0 h-[72px] w-[72px] sm:h-[100px] sm:w-[100px]"}`} fill="none" stroke="#7c7398" strokeOpacity=".55" strokeWidth="1.1">
      {spokes.map((a) => <path key={a} d={`M0 0 L${at(a, 166)}`} />)}
      {[34, 62, 92, 124, 154].map((r) => (
        <path key={r} d={spokes.slice(1).reduce((d, a, i) => `${d} Q${at((a + spokes[i]) / 2, r * 0.86)} ${at(a, r)}`, `M${at(0, r)}`)} />
      ))}
    </svg>
  );
}

const Webs = () => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full">
    <Web /><Web flip />
    {[["left-[18px]", 250, 38, 0], ["right-[16px]", 360, 44, -3]].map(([side, len, s, delay]) => (
      <span key={side} className={`absolute top-0 overflow-hidden max-xl:hidden ${side}`}>
        <span className="pt-yoyo flex flex-col items-center" style={{ animationDelay: `${delay}s` }}>
          <span className="w-px bg-[#8d86a8]" style={{ height: len }} />
          <Motif m="spider" size={s} />
        </span>
      </span>
    ))}
  </div>
);

// One swarm crossing together, rather than bats scattered about.
const Swarm = () => (
  <div aria-hidden="true" className="pt-festive-sky pointer-events-none fixed inset-0 -z-10 overflow-hidden">
    <div className="pt-drift absolute top-[32%]" style={{ animationDuration: "22s", "--pt-sway": "-70px" }}>
      {range(13).map((i) => (
        <span key={i} className="pt-flap absolute" style={{ left: -rnd(i, 1) * 320, top: rnd(i, 2) * 170, animationDelay: `${-rnd(i, 3)}s` }}>
          <Motif m={c("bat", i % 3 ? "#4b3a78" : "#8a76c0")} size={22 + Math.round(rnd(i, 4) * 30)} />
        </span>
      ))}
    </div>
  </div>
);

/* ---------- Madaraka Day: a savannah panorama ---------- */

const Acacia = ({ x, y, s, trunk = "#3a2a2c", leaf = "#24493a", top = "#3f7350" }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M0 0 C-1 -8 -2 -13 0 -18 M0 -16 C-5 -24 -14 -25 -19 -32 M0 -17 C-2 -25 -5 -28 -5 -35 M0 -17 C4 -25 11 -27 18 -33" fill="none" stroke={trunk} strokeWidth="2.4" strokeLinecap="round" />
    <path d="M-33 -31 C-30 -38 -19 -41 -9 -39 C0 -45 17 -44 24 -38 C32 -38 36 -33 33 -30 C14 -33 -14 -28 -33 -31Z" fill={leaf} />
    <path d="M-25 -35 C-19 -39 -12 -40 -7 -38 C2 -43 14 -42 20 -38 C8 -38 -10 -35 -25 -35Z" fill={top} />
  </g>
);

// The Madaraka Express, heading right. 820 x 34 with its headlight, wheels on the bottom edge.
const Train = () => (
  <svg width="820" height="34" viewBox="0 0 820 34" className="block">
    <defs>
      <linearGradient id="pt-beam"><stop stopColor="#fff3c4" stopOpacity=".85" /><stop offset="1" stopColor="#fff3c4" stopOpacity="0" /></linearGradient>
      <linearGradient id="pt-coach" x2="0" y2="1"><stop stopColor="#fffaf0" /><stop offset="1" stopColor="#e9d8bd" /></linearGradient>
    </defs>
    <path d="M696 19 L820 8 V34 L696 25Z" fill="url(#pt-beam)" />
    {range(4).map((i) => (
      <g key={i} transform={`translate(${i * 142} 0)`}>
        <rect x="136" y="23" width="10" height="4" fill="#2a2f38" />
        <rect x="12" y="1.6" width="112" height="4" rx="2" fill="#b9aa95" />
        <rect x="1" y="4" width="136" height="23" rx="3.5" fill="url(#pt-coach)" />
        {range(7).map((j) => <rect key={j} x={18 + j * 14.8} y="8" width="11" height="7.5" rx="1.6" fill={(i + j) % 4 === 1 ? "#48656b" : "#ffd873"} />)}
        {[5, 124].map((x) => <rect key={x} x={x} y="7" width="9" height="19" rx="1.5" fill="#d8c3a2" />)}
        <path d="M1 18.5 H137 V20 H1Z" fill={INK} /><path d="M1 20 H137 V23 H1Z" fill={K_RED} /><path d="M1 23 H137 V25 H1Z" fill={K_GREEN} />
        <rect x="12" y="27" width="30" height="3" fill="#2a2f38" /><rect x="96" y="27" width="30" height="3" fill="#2a2f38" />
        {[18, 36, 102, 120].map((x) => <g key={x}><circle cx={x} cy="30" r="4" fill="#2a2f38" /><circle cx={x} cy="30" r="1.6" fill="#a9b3b8" /></g>)}
      </g>
    ))}
    <g transform="translate(568 0)">
      <rect x="18" y="0.6" width="44" height="5" rx="1.5" fill="#b9aa95" />
      <path d="M1 7 Q1 3.6 5 3.6 H92 C106 3.6 120 11 128 20 Q131 25 126 27.5 H1Z" fill={K_RED} />
      <path d="M1 17 H125.4 L128 20 Q129.4 22.4 128.8 24 H1Z" fill="#fff6e4" /><path d="M1 24 H128.8 Q128.4 26.4 126 27.5 H1Z" fill={K_GREEN} />
      <path d="M5 3.6 H92 C97 3.6 102 4.6 106.6 6.2 H1.1 Q1.8 3.6 5 3.6Z" fill="#ec5a5c" />
      <path d="M95 6.4 C106 7.4 114 11.4 119.4 16 H99 Q95 16 95 12.6Z" fill="#29424d" /><path d="M101 7.2 L108 9.4 L104 16 H98.8Z" fill="#7fb2bd" />
      <rect x="83" y="7" width="8.5" height="8.6" rx="1.5" fill="#ffd873" />
      {range(5).map((j) => <rect key={j} x={8 + j * 5} y="7.5" width="2.6" height="7" rx="1" fill="#9c1824" />)}
      <text x="36" y="13.4" fontSize="6.6" fontWeight="700" letterSpacing=".4" fill="#fff6e4">EXPRESS</text>
      <circle cx="125.5" cy="21" r="2.2" fill="#fff8d8" />
      <rect x="10" y="27" width="34" height="3" fill="#2a2f38" /><rect x="82" y="27" width="34" height="3" fill="#2a2f38" />
      {[15, 27, 39, 87, 99, 111].map((x) => <g key={x}><circle cx={x} cy="30" r="4" fill="#2a2f38" /><circle cx={x} cy="30" r="1.6" fill="#a9b3b8" /></g>)}
    </g>
  </svg>
);

function MadarakaBar() {
  const [open, close] = useGreeting();
  if (!open) return null;
  return (
    <div className="relative z-50 h-[156px] overflow-hidden text-white sm:h-[140px]" style={{ background: "linear-gradient(#0c3732, #17564b 42%, #b98a55 68%, #f3b766 82%, #f8d595)" }}>
      <div aria-hidden="true">
        <Wide h={140}>
          <circle cx="1230" cy="92" r="70" fill="#ffe3a0" opacity=".22" /><circle cx="1230" cy="92" r="50" fill="#ffe3a0" opacity=".35" /><circle cx="1230" cy="92" r="33" fill="#fff0c2" />
          <path d="M0 102 C160 84 300 92 420 98 C560 74 700 78 830 96 C960 84 1120 92 1260 98 C1420 76 1560 80 1690 94 C1780 86 1860 88 1920 92 V140 H0Z" fill="#c9854f" />
          <path d="M0 112 C200 96 420 112 640 106 C860 98 1060 114 1290 107 C1500 99 1720 112 1920 104 V140 H0Z" fill="#8a6440" />
          {[[130, 108, 0.62], [395, 110, 0.5], [610, 107, 0.7], [905, 106, 0.55], [1085, 111, 0.74], [1385, 106, 0.6], [1560, 105, 0.78], [1790, 108, 0.62]].map(([x, y, s]) => <Acacia key={x} x={x} y={y} s={s} trunk="#5b4234" leaf="#3f5d3e" top="#6f8a50" />)}
          <path d="M0 128 C240 116 520 130 800 122 C1080 116 1320 130 1600 121 C1740 118 1840 124 1920 122 V140 H0Z" fill="#2c5a41" />
          <path d="M1120 40 q5 -5 9 0 q4 -5 9 0 M1146 50 q4 -4 7 0 q3 -4 7 0 M1168 37 q4 -4 7 0 q3 -4 7 0" fill="none" stroke="#f6d9a4" strokeWidth="1.6" strokeLinecap="round" />
        </Wide>
        <div className="pt-train absolute bottom-[29px] left-0"><Train /></div>
        {/* The viaduct, in real pixels so the train always sits on its rails. */}
        <svg className="absolute inset-x-0 bottom-0 h-[30px] w-full">
          <pattern id="pt-viaduct" width="132" height="30" patternUnits="userSpaceOnUse">
            <path d="M52 11 H80 L75 16 V30 H57 V16Z" fill="#cdb692" /><path d="M67 11 H80 L75 16 V30 H67Z" fill="#a58a69" />
            <path d="M0 0 H132 V1.6 H0Z" fill="#5d666c" />
            <path d="M0 1.6 H132 V4.4 H0Z" fill={INK} /><path d="M0 4.4 H132 V5.2 H0Z" fill="#fff" /><path d="M0 5.2 H132 V8 H0Z" fill={K_RED} /><path d="M0 8 H132 V8.8 H0Z" fill="#fff" /><path d="M0 8.8 H132 V11.6 H0Z" fill={K_GREEN} />
            <path d="M0 11.6 H132 V13 H0Z" fill="#14281f" opacity=".35" />
          </pattern>
          <rect width="100%" height="30" fill="url(#pt-viaduct)" />
          <rect y="26" width="100%" height="4" fill="#1f4532" />
        </svg>
      </div>
      <div className="relative mx-auto max-w-[1360px] px-4 pr-12 pt-3.5 sm:px-8">
        <p className="text-[13px] leading-snug sm:text-[14px]">
          <span className="block text-[20px] font-semibold leading-tight text-[#ffe08a] sm:text-[24px]">Happy Madaraka Day!</span>
          Celebrating the day Kenya took charge of its own story.
        </p>
      </div>
      <button type="button" aria-label="Hide greeting" onClick={close} className="absolute right-3 top-4 z-10 rounded-md px-2 text-white/70 hover:text-white">×</button>
    </div>
  );
}

/* ---------- Jamhuri Day: the flag itself, flying ---------- */

// A wavy band from y0 to y1, one 480-unit wave repeated, wide enough to slide.
function wave(y0, y1) {
  const edge = (y, dir) => range(10).map(() => `q${dir * 60} -12 ${dir * 120} 0 t${dir * 120} 0`).join(" ");
  return `M0 ${y0} ${edge(y0, 1)} V${y1} ${edge(y1, -1)}Z`;
}

const FlyingFlag = () => {
  const [open, close] = useGreeting();
  if (!open) return null;
  return (
    <div className="relative h-36 overflow-hidden text-white" style={{ backgroundColor: INK }}>
      <svg aria-hidden="true" className="absolute inset-0 h-full w-full" viewBox="0 0 1920 144" preserveAspectRatio="xMidYMid slice">
        <g className="pt-flag">
          <path d={wave(38, 170)} fill="#fff" /><path d={wave(43, 170)} fill={K_RED} />
          <path d={wave(106, 170)} fill="#fff" /><path d={wave(111, 170)} fill={K_GREEN} />
          {range(10).map((i) => <path key={i} d={`M${i * 240 + 130} 0 h90 l-24 144 h-90Z`} fill="#000" opacity=".09" />)}
        </g>
        <g className="max-sm:hidden"><Motif m="shield" size={132} x={440} y={6} /><Motif m="shield" size={132} x={1348} y={6} /></g>
      </svg>
      <p className="absolute inset-x-0 top-[50px] flex h-[49px] flex-col items-center justify-center px-10 text-center text-[12px] leading-tight sm:text-[13px]">
        <span className="text-[17px] font-semibold sm:text-[21px]">Happy Jamhuri Day!</span>
        <span>Celebrating Kenya, proudly independent.</span>
      </p>
      <Close onClick={close} />
    </div>
  );
};

/* ---------- Mashujaa Day: a medal and a guard of honour ---------- */

const MedalBar = () => (
  <Bar
    className="min-h-12"
    style={{ backgroundColor: "#7c1722" }}
    hi="Happy Mashujaa Day!"
    text="To Kenya's heroes, past and present."
    edge={<span aria-hidden="true" className="pt-sway pointer-events-none absolute left-[60%] top-full origin-top max-lg:hidden"><Motif m="medal" size={88} /></span>}
  />
);

/* ---------- Labour Day: hazard tape and turning gears ---------- */

function HazardTape() {
  const [open, close] = useGreeting();
  if (!open) return null;
  return (
    <div className="relative flex min-h-14 items-center justify-center px-12 py-2" style={{ background: `repeating-linear-gradient(-45deg, ${GOLD} 0 24px, ${INK} 24px 48px)` }}>
      <p className="relative rounded-lg bg-white py-2 pl-4 pr-10 text-center text-[13px] text-ink">
        <span className="font-semibold">Happy Labour Day!</span> Put the tools down. The render can wait.
        <Close dark onClick={close} />
      </p>
    </div>
  );
}

/* ---------- Mazingira Day: vines that grow as you scroll ---------- */

function Vines() {
  const [grown, setGrown] = useState(0.35);
  useEffect(() => {
    const onScroll = () => {
      const room = document.documentElement.scrollHeight - window.innerHeight;
      setGrown(0.35 + 0.65 * (room > 0 ? Math.min(1, window.scrollY / room) : 1));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {["left-0", "right-0 -scale-x-100"].map((side) => (
        <div key={side} className={`absolute inset-y-0 w-[72px] transition-[clip-path] duration-700 ease-out ${side}`} style={{ clipPath: `inset(0 0 ${((1 - grown) * 100).toFixed(1)}% 0)` }}>
          <svg width="72" height="1400" viewBox="0 0 72 1400" className="block">
            <path d={`M30 0 ${range(14).map((i) => `q${i % 2 ? -26 : 26} 50 0 100`).join(" ")}`} fill="none" stroke="#3b9b5f" strokeWidth="3.5" />
            {range(38).map((i) => {
              const y = 14 + i * 37;
              const x = 30 + Math.sin((y / 100) * Math.PI) * 13;
              const s = 22 + rnd(i, 1) * 14;
              return (
                <g key={i} transform={`translate(${x.toFixed(1)} ${y}) rotate(${i % 2 ? 60 : -120}) translate(${(-s * 0.13).toFixed(1)} ${(-s * 0.9).toFixed(1)})`}>
                  <Motif m={i % 7 === 3 ? c("flower", "#fbd0e0") : c("leaf", ["#4faf62", "#9ccc4a", "#2f8f6b"][i % 3])} size={s} />
                </g>
              );
            })}
          </svg>
        </div>
      ))}
    </div>
  );
}

const Note = ({ hi, text, m, bg }) => {
  const [open, close] = useGreeting();
  if (!open) return null;
  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 pt-6 sm:px-8">
      <p className="relative flex items-center gap-4 rounded-xl py-3 pl-5 pr-12 text-[14px] text-ink" style={{ backgroundColor: bg }}>
        <span aria-hidden="true" className="shrink-0"><Motif m={m} size={44} /></span>
        <span><span className="block text-[17px] font-semibold">{hi}</span>{text}</span>
        <Close dark onClick={close} />
      </p>
    </div>
  );
};

/* ---------- Earth Day: a planet turning under the page ---------- */

function Toast() {
  const [open, close] = useGreeting();
  if (!open) return null;
  return (
    <p className="fixed bottom-5 left-5 z-30 flex max-w-[330px] items-center gap-3 rounded-full py-2 pl-2 pr-12 text-[13px] leading-snug text-white" style={{ backgroundColor: "#17476b" }}>
      <span aria-hidden="true" className="shrink-0"><Motif m="globe" size={58} /></span>
      <span><span className="block text-[15px] font-semibold text-lemon">Happy Earth Day!</span>The best environment ever made. Look after it.</span>
      <Close onClick={close} />
    </p>
  );
}

/* ---------- Women's Day: flowers climbing down both sides ---------- */

const BLOOMS = ["#f08bb4", "#a79bf0", "#c9b5f5", "#8f5bd6", "#f9c6d8"];

const Blooms = () => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full h-[560px] overflow-x-clip">
    {["left-0", "right-0 -scale-x-100"].map((side, k) => (
      <div key={side} className={`absolute top-0 ${side}`}>
        {range(30).map((i) => {
          const s = i < 6 ? 46 - i * 3 : Math.round(62 - i * 1.3 - rnd(i, 1) * 14);
          const y = i < 6 ? -16 + rnd(i, 2) * 6 : (i - 6) * 20;
          const x = i < 6 ? i * 32 - 20 : -16 + rnd(i, 3) * 44;
          return (
            <span key={i} className={`absolute ${i > 5 ? "max-sm:hidden" : ""}`} style={{ left: x, top: y }}>
              <Motif m={i % 5 === 4 ? c("leaf", "#5cb87c") : c("flower", BLOOMS[(i + k) % 5])} size={s} />
            </span>
          );
        })}
      </div>
    ))}
  </div>
);

/* ---------- Mother's Day: a flowered greeting card on the page ---------- */

const PETAL = "M0 0C-25 -10 -31 -43 -10 -50Q0 -44 10 -50C31 -43 25 -10 0 0Z";
const CARD_HUES = { pink: ["#ffd3e0", "#f08bb0", "#c9406f"], coral: ["#ffe0cf", "#f8a888", "#dc6547"], blush: ["#fff6f2", "#fbd5d8", "#eb93a4"], lilac: ["#ebe2ff", "#bda6ee", "#8565cd"] };

// Each flower is drawn once, 100 across, and placed with <use>.
const CardFlowers = () => (
  <svg aria-hidden="true" width="0" height="0" className="absolute">
    <defs>
      {Object.entries(CARD_HUES).map(([n, [a, b, d]]) => (
        <radialGradient key={n} id={`pt-g-${n}`} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="52"><stop offset=".12" stopColor={d} /><stop offset=".55" stopColor={b} /><stop offset="1" stopColor={a} /></radialGradient>
      ))}
      {Object.entries(CARD_HUES).map(([n, [, , d]]) => (
        <g key={n}>
          <g id={`pt-peony-${n}`}>
            {[[9, 1, 0], [8, 0.78, 20], [7, 0.57, 8], [5, 0.37, 30]].map(([count, s, r]) => range(count).map((i) => <path key={`${s}${i}`} d={PETAL} fill={`url(#pt-g-${n})`} transform={`rotate(${(i * 360) / count + r}) scale(${s})`} />))}
            <circle r="6.5" fill={d} />{range(7).map((i) => <circle key={i} cx={(Math.cos(i * 0.9) * 5.4).toFixed(1)} cy={(Math.sin(i * 0.9) * 5.4).toFixed(1)} r="2" fill="#ffdf86" />)}
          </g>
          <g id={`pt-rose-${n}`}>
            {range(6).map((i) => <path key={i} d={PETAL} fill={`url(#pt-g-${n})`} transform={`rotate(${i * 60 + 12})`} />)}
            {[[33, 3, -2], [27, -3, 1], [21, 2, 3], [15, -1, -2], [9, 1, 0]].map(([r, x, y]) => <circle key={r} cx={x} cy={y} r={r} fill={`url(#pt-g-${n})`} stroke={d} strokeOpacity=".3" strokeWidth="1.2" />)}
          </g>
        </g>
      ))}
      <g id="pt-daisy">
        {range(14).map((i) => <ellipse key={i} cy="-32" rx="6.6" ry="18" fill={i % 2 ? "#ffffff" : "#f4eef4"} transform={`rotate(${(i * 360) / 14})`} />)}
        <circle r="14" fill="#e39a1f" /><circle r="12" cx="-1" cy="-1.5" fill="#f9c846" />
      </g>
      <g id="pt-sprig">
        <path d="M0 0C6 -34 4 -70 -4 -112" fill="none" stroke="#5d9a78" strokeWidth="2.6" strokeLinecap="round" />
        {range(6).map((i) => [-1, 1].map((d) => <ellipse key={`${i}${d}`} cx={d * (14 - i)} cy={-16 - i * 17} rx={12.5 - i} ry={8.5 - i * 0.6} fill={d > 0 ? "#a9d3bb" : "#7db894"} transform={`rotate(${d * -24} 0 ${-16 - i * 17})`} />))}
        <ellipse cx="-5" cy="-116" rx="4.5" ry="8" fill="#a9d3bb" />
      </g>
      <g id="pt-leaf">
        <path d="M0 0C-26 -24 -24 -66 0 -96C24 -66 26 -24 0 0Z" fill="#4f9f6f" /><path d="M0 0C26 -24 24 -66 0 -96Z" fill="#74ba86" /><path d="M0 0V-88" stroke="#3c8159" strokeWidth="1.6" />
      </g>
      <g id="pt-berry">
        <path d="M0 0C2 -30 0 -60 -4 -84M1 -34C10 -46 16 -54 18 -68M0 -44C-10 -52 -18 -58 -22 -70" fill="none" stroke="#8a6a5c" strokeWidth="2" strokeLinecap="round" />
        {[[-4, -88], [18, -72], [-22, -74], [9, -52], [-10, -56]].map(([x, y]) => <g key={y}><circle cx={x} cy={y} r="6" fill="#e0567f" /><circle cx={x - 1.8} cy={y - 2} r="1.8" fill="#ffc9d8" /></g>)}
      </g>
    </defs>
  </svg>
);

// A corner of the card, full of flowers: 360 x 250, growing from the bottom left.
function CardCorner({ hues: [a, b, d], className }) {
  const at = (id, x, y, s, r = 0) => <use key={`${id}${x}`} href={`#pt-${id}`} transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} />;
  return (
    <svg aria-hidden="true" viewBox="0 0 360 250" className={`pointer-events-none absolute bottom-0 overflow-visible ${className}`}>
      {at("sprig", 78, 120, 1, -8)}{at("sprig", 126, 130, 0.95, 24)}{at("sprig", 232, 206, 1, 66)}{at("sprig", 24, 120, 0.8, -4)}
      {at("berry", 102, 112, 0.95, 8)}{at("berry", 200, 170, 0.9, 50)}
      {at("leaf", 150, 140, 0.8, 38)}{at("leaf", 206, 200, 0.85, 84)}{at("leaf", 44, 110, 0.75, -26)}{at("leaf", 176, 160, 0.72, 62)}
      {at(`rose-${d}`, 146, 126, 0.64)}{at("daisy", 92, 88, 0.56, 9)}{at(`peony-${b}`, 200, 212, 0.98, 14)}{at("daisy", 196, 142, 0.52)}
      {at(`peony-${a}`, 66, 168, 1.34)}{at(`rose-${b}`, 20, 92, 0.6, 30)}{at(`rose-${a}`, 142, 200, 0.72, 40)}{at("daisy", 266, 232, 0.6, 20)}{at(`rose-${d}`, 20, 240, 0.7)}{at("daisy", 118, 244, 0.58, 5)}
    </svg>
  );
}

// Taped to the card: one of the drawings she kept.
const KeptDrawing = ({ className }) => (
  <svg aria-hidden="true" viewBox="0 0 128 112" className={`pointer-events-none absolute ${className}`}>
    <rect x="10" y="14" width="110" height="92" fill="#a32a59" opacity=".13" /><rect x="7" y="10" width="110" height="92" fill="#fffdf6" />
    <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4">
      <path d="M18 88Q62 82 106 89" stroke="#4fae6a" strokeWidth="5" /><path d="M26 58L46 38L67 57" stroke="#e8486f" /><path d="M31 57V85H62V56" stroke="#4a7fd0" /><path d="M42 85V70H51V85" stroke="#8a5a34" />
      <path d="M84 86V62M84 76L93 69" stroke="#4fae6a" /><path d="M92 28L98 17M101 36L112 34M82 27L77 18" stroke="#f9b53c" strokeWidth="3" />
    </g>
    <circle cx="91" cy="35" r="7.5" fill="#f9c846" />{range(6).map((i) => <circle key={i} cx={84 + Math.round(Math.cos(i * 1.047) * 7)} cy={56 + Math.round(Math.sin(i * 1.047) * 7)} r="4.6" fill="#a77be0" />)}<circle cx="84" cy="56" r="4.4" fill="#f9c846" />
    <path d="M46 33C40 27 36 23 40 19Q44 17 46 22Q49 17 53 19C56 23 52 28 46 33Z" fill="#e8486f" />
    <path d="M44 3H82V17H44Z" fill="#f9dc8c" opacity=".85" />
  </svg>
);

// Round scallops all the way along the edge.
const SCALLOP = "linear-gradient(#000 0 0) center/calc(100% - 20px) calc(100% - 20px) no-repeat, radial-gradient(farthest-side, #000 97%, #0000) 0 0/20px 20px round";

function GreetingCard() {
  const [open, close] = useGreeting();
  if (!open) return null;
  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 pt-8 sm:px-8">
      <CardFlowers />
      <div className="relative flex h-[250px] justify-center text-center text-ink sm:h-[220px] sm:items-center">
        <div aria-hidden="true" className="absolute inset-0" style={{ background: "linear-gradient(100deg, #ffd3e1, #fff1ea 45%, #ffdcd6)", mask: SCALLOP, WebkitMask: SCALLOP }} />
        <div aria-hidden="true" className="absolute inset-[15px] rounded-xl border border-[#e99ab5]" />
        <CardCorner hues={["pink", "coral", "lilac"]} className="left-0 w-[200px] sm:w-[270px] lg:w-[316px]" />
        <CardCorner hues={["coral", "pink", "blush"]} className="right-0 w-[200px] -scale-x-100 max-sm:hidden sm:w-[270px] lg:w-[316px]" />
        <KeptDrawing className="bottom-6 right-6 w-[108px] rotate-6 sm:hidden" />
        <KeptDrawing className="right-[22%] top-7 hidden w-[124px] rotate-6 xl:block" />
        <p className="relative px-8 pt-9 text-[14px] sm:max-w-[420px] sm:px-0 sm:pt-0 sm:text-[15px]"><span className="mb-1.5 block text-[25px] font-semibold leading-tight text-[#a32a59] sm:text-[30px] lg:text-[36px] lg:whitespace-nowrap">Happy Mother&apos;s Day!</span>To the mums who kept every drawing.</p>
        <button type="button" aria-label="Hide greeting" onClick={close} className="absolute right-5 top-5 rounded-md px-2 text-ink/60 hover:text-ink">×</button>
      </div>
    </div>
  );
}

/* ---------- Father's Day: the workshop wall ---------- */

function Workshop() {
  const [open, close] = useGreeting();
  if (!open) return null;
  const hung = [["wrench", 430, 50], [c("tie", "#4a7fd0"), 520, 74], [c("wrench", "#d9534f"), 610, 42], [c("tie", "#14a594"), 1310, 74], ["wrench", 1400, 50], [c("tie", "#d9534f"), 1480, 74]];
  const shelf = [["mug", 320, 56], [c("hardhat", GOLD), 395, 46], ["mug", 690, 46], ["cone", 1220, 50], ["mug", 1560, 58], [c("hardhat", "#6db9ee"), 1640, 48]];
  return (
    <div className="relative h-36 overflow-hidden" style={{ backgroundColor: "#e6cba0", backgroundImage: "radial-gradient(#b98f58 1.6px, transparent 2px)", backgroundSize: "18px 18px" }}>
      <div aria-hidden="true">
        <Wide h={144}>
          {hung.map(([m, x, s], i) => <g key={i}><circle cx={x} cy="9" r="3.5" fill="#6b4a26" /><Motif m={m} size={s} x={x - s / 2} y={9} /></g>)}
          {shelf.map(([m, x, s], i) => <Stand key={i} m={m} x={x} y={134} s={s} />)}
          <rect y="133" width="1920" height="11" fill="#8a5a34" />
        </Wide>
      </div>
      <div className="absolute inset-x-4 top-1/2 -translate-y-[56%]">
        <div className="relative mx-auto w-fit rounded-xl border-2 border-[#8a5a34] bg-white py-3 pl-6 pr-11 text-center text-[13px] text-ink">
          <span className="block text-[20px] font-semibold text-[#1f3f6e]">Happy Father&apos;s Day!</span>
          To the dads who can fix anything, except their own PC.
          <Close dark onClick={close} />
        </div>
      </div>
    </div>
  );
}

/* ---------- Africa Day: an Afrofuturist city; panels of light down the sides ---------- */

// One repeat of the panel, 40x120: woven-cloth geometry drawn as lit circuitry.
function LightPanel({ id }) {
  return (
    <svg width="100%" height="100%" className="block">
      <pattern id={id} width="40" height="120" patternUnits="userSpaceOnUse">
        <rect width="40" height="120" fill="#21164a" />
        <g fill="none" strokeWidth="2">
          <path d="M20 8 L34 30 L20 52 L6 30Z" stroke="#ffc94d" />
          <path d="M20 18 L28 30 L20 42 L12 30Z" stroke="#35d6c3" />
          <path d="M0 60 L10 70 L20 60 L30 70 L40 60 M0 68 L10 78 L20 68 L30 78 L40 68" stroke="#ff5f9e" />
          <path d="M8 112 V98 H16 V90 H24 V98 H32 V112" stroke="#5b7cff" />
          <path d="M20 52 V60 M20 104 V120 M20 0 V8" stroke="#ffc94d" />
        </g>
        <circle cx="20" cy="30" r="3.5" fill="#ffc94d" /><circle cx="20" cy="103" r="2.5" fill="#35d6c3" />
      </pattern>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

const LightSides = () => (
  <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 max-sm:hidden">
    <div className="absolute inset-y-0 left-0 w-5 xl:w-10"><LightPanel id="pt-panel-l" /></div>
    <div className="absolute inset-y-0 right-0 w-5 xl:w-10"><LightPanel id="pt-panel-r" /></div>
  </div>
);

/* ---------- World Art Day: a stroke of paint ---------- */

// One loaded brush, bristle by bristle: gold and coral along the top, deep blue
// through the middle (the text sits on it), teal underneath.
const BRISTLES = range(17).map((i) => {
  const mid = i > 2 && i < 14;
  const y = 9 + i * 4.7;
  const from = 16 + rnd(i, 1) * 34 + Math.abs(i - 8) * 2;
  const to = 700 + rnd(i, 2) * 50 - Math.abs(i - 8) * 5;
  return {
    d: `M${from.toFixed()} ${(y + 3).toFixed(1)} C230 ${(y - 7 + rnd(i, 3) * 3).toFixed(1)} 450 ${(y + 7 - rnd(i, 4) * 3).toFixed(1)} ${to.toFixed()} ${(y - 3).toFixed(1)}`,
    color: mid ? ["#1d3b87", "#22459a", "#1a3579"][i % 3] : i < 3 ? ["#f9cb55", "#f2a93b", "#ef7f6b"][i] : ["#2f6fc0", "#3aa79c", "#7fd3c6"][i - 14],
    width: mid ? 8.5 : 5 + rnd(i, 5) * 2,
    late: rnd(i, 6) * 0.18,
  };
});

function BrushStroke() {
  const [open, close] = useGreeting();
  if (!open) return null;
  return (
    <div className="mx-auto w-full max-w-[1360px] px-4 pt-6 sm:px-8">
      <div className="relative h-[92px] max-w-[760px]">
        <svg aria-hidden="true" className="absolute inset-0 h-full w-full" viewBox="0 0 760 92" preserveAspectRatio="none" fill="none" strokeLinecap="round">
          {BRISTLES.map((b, i) => <path key={i} className="pt-paint" pathLength="1" d={b.d} stroke={b.color} strokeWidth={b.width} style={{ animationDelay: `${b.late.toFixed(2)}s` }} />)}
          <g fill="#f2a93b"><circle cx="742" cy="78" r="4" /><circle cx="754" cy="66" r="2.2" /><circle cx="10" cy="20" r="3" fill="#ef7f6b" /><circle cx="6" cy="72" r="2.2" fill="#3aa79c" /></g>
        </svg>
        <p className="relative flex h-full flex-col justify-center pl-9 pr-16 text-[13px] leading-tight text-white sm:pl-12 sm:text-[14px]">
          <span className="text-[18px] font-semibold text-[#ffe692] sm:text-[24px]">Happy World Art Day!</span>
          <span>Go make something, even if it&apos;s a default cube.</span>
        </p>
        <span aria-hidden="true" className="pt-brush absolute -top-3 right-0 max-sm:hidden lg:-right-6"><span className="block rotate-[38deg]"><Motif m={c("brush", "#22459a")} size={104} /></span></span>
        <button type="button" aria-label="Hide greeting" onClick={close} className="absolute right-8 top-1/2 -translate-y-1/2 px-2 text-white/80 hover:text-white sm:right-24">×</button>
      </div>
    </div>
  );
}

/* ---------- Diwali: a rangoli ringed with lamps ---------- */

const LampRow = () => (
  <Bar
    className="h-28 pb-9"
    style={{ backgroundColor: "#57204f" }}
    big
    hi="Happy Diwali!"
    text="May your lights always be well placed."
    art={
      <div className="absolute inset-x-0 bottom-1 flex justify-center gap-5">
        {range(31).map((i) => <span key={i} className="pt-light shrink-0" style={{ animationDelay: `${0.25 + Math.abs(i - 15) * 0.12}s` }}><Motif m="diya" size={28} /></span>)}
      </div>
    }
  />
);

/* ---------- Which scene fills which slots ---------- */

const SCENES = {
  valentines: { under: () => <div className="relative"><CupidArrow /><LoveLetter /></div> },
  eidfitr: { top: EidNight },
  eidadha: { top: () => <Bar left className="min-h-11" style={{ backgroundColor: "#0c4a44" }} hi="Eid al-Adha Mubarak!" text="Wishing you and your family a blessed celebration." /> },
  easter: { top: EggHunt },
  halloween: { top: Slime, hang: Webs, back: Swarm },
  madaraka: { top: MadarakaBar },
  jamhuri: { top: FlyingFlag },
  mashujaa: { top: MedalBar },
  labour: { top: HazardTape },
  mazingira: { under: () => <Note m="sapling" bg="#cdeed3" hi="Happy Mazingira Day!" text="Plant a tree today. Scroll down and watch these vines grow." />, back: Vines },
  earthday: { under: Toast },
  womensday: { top: () => <Bar className="min-h-12" style={{ backgroundColor: "#4f2a86" }} hi="Happy International Women's Day!" text="To the women shaping 3D, and everything else." />, hang: Blooms },
  mothersday: { under: GreetingCard },
  fathersday: { top: Workshop },
  africaday: { top: () => <Bar className="min-h-11" style={{ backgroundColor: "#21164a" }} hi="Happy Africa Day!" text="Building the future, one render at a time." />, back: LightSides },
  artday: { under: BrushStroke },
  diwali: { top: LampRow },
};

export function FestiveScene({ slot }) {
  const season = useSeason();
  if (slot === "foot") return SCENES[season] ? <FestiveFooter season={season} /> : null;
  const Part = SCENES[season]?.[slot];
  return Part ? <Part /> : null;
}
