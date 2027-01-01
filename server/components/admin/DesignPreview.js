"use client";

import { useEffect, useRef, useState } from "react";
import { btnIcon, btnSecondary, segment, segmented } from "@/lib/ui";

const PAGES = [
  ["/", "Events"],
  ["/timeline", "Calendar"],
  ["/links", "Links"],
  ["/about", "About"],
  ["/submit", "Submit"],
];
const SCREENS = { desktop: { label: "Desktop", w: 1440, h: 900 }, phone: { label: "Phone", w: 390, h: 780 } };

// Put into the previewed page. The greeting is at the very top and the main
// artwork on the footer, more than a screen apart, so "Whole design" cuts the
// page's own content short to bring both into view. The cookie notice would
// cover the footer.
const NO_NOTICE = '[aria-label="Cookie preferences"]{display:none!important}';
const WHOLE = "body{height:100vh;min-height:0!important;overflow:hidden}body>*{flex-shrink:0}body>main{flex:1 1 0!important;min-height:0;overflow:hidden;padding-bottom:0!important}";

// A list of the seasonal designs beside a live, working copy of the site with
// the chosen one switched on (?festive=<id>, see components/Festive.js).
export default function DesignPreview({ items, initial }) {
  const [id, setId] = useState(initial);
  const [page, setPage] = useState("/");
  const [screen, setScreen] = useState("desktop");
  const [whole, setWhole] = useState(true);
  const [run, setRun] = useState(0); // bumped to replay the opening animations
  const [room, setRoom] = useState(0);
  const box = useRef(null);
  const frame = useRef(null);
  const at = items.findIndex((i) => i.id === id);
  const current = items[at];
  const src = `${page}?festive=${id}`;
  const { w, h } = SCREENS[screen];
  // Desktop is drawn at full size, then scaled down to fit.
  const scale = room ? Math.min(1, room / w) : 0;

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setRoom(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const dress = () => {
    const win = frame.current?.contentWindow;
    const doc = win?.document;
    if (!doc?.head) return;
    let style = doc.getElementById("pt-preview");
    if (!style) {
      style = doc.createElement("style");
      style.id = "pt-preview";
      doc.head.append(style);
    }
    style.textContent = NO_NOTICE + (whole ? WHOLE : "");
    win.scrollTo(0, 0);
    win.dispatchEvent(new Event("scroll")); // some designs grow as the page scrolls
  };
  useEffect(dress, [whole]);

  const choose = (next) => {
    setId(next);
    // Keep the address in step, so a refresh or a shared link opens the same one.
    window.history.replaceState(null, "", `/admin/designs?design=${next}`);
  };
  const step = (d) => choose(items[(at + d + items.length) % items.length].id);
  const scrollFrame = (bottom) => {
    const win = frame.current?.contentWindow;
    win?.scrollTo({ top: bottom ? win.document.documentElement.scrollHeight : 0, behavior: "smooth" });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start">
      <label className="lg:hidden">
        <span className="mb-1.5 block text-xs text-neutral-500">Design</span>
        <select value={id} onChange={(e) => choose(e.target.value)} className="w-full rounded-xl border border-neutral-700 bg-white px-3 py-2.5 text-sm text-ink">
          {items.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.dates})</option>)}
        </select>
      </label>

      <ul aria-label="Designs" className="rounded-2xl border border-neutral-800 bg-white p-2 max-lg:hidden lg:sticky lg:top-[calc(var(--admin-header-h)+1.5rem)] lg:max-h-[calc(100vh-var(--admin-header-h)-3rem)] lg:overflow-y-auto">
        {items.map((i) => (
          <li key={i.id}>
            <button
              type="button"
              aria-pressed={i.id === id}
              onClick={() => choose(i.id)}
              className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors ${i.id === id ? "bg-go-wash" : "hover:bg-neutral-900"}`}
            >
              <span className="min-w-0">
                <span className={`block text-sm ${i.id === id ? "font-medium text-teal-ink" : "text-ink"}`}>{i.name}</span>
                <span className="block text-xs text-neutral-500">{i.dates}</span>
              </span>
              <span className={`shrink-0 text-[11px] ${i.when === "On now" ? "rounded-md bg-mint px-1.5 py-0.5 font-medium text-ink" : "text-neutral-500"}`}>{i.when}</span>
            </button>
          </li>
        ))}
      </ul>

      <section aria-label={`${current.name} preview`} className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="mr-auto flex items-center gap-2">
            <button type="button" onClick={() => step(-1)} aria-label="Previous design" className={btnIcon}>←</button>
            <button type="button" onClick={() => step(1)} aria-label="Next design" className={btnIcon}>→</button>
            <h2 className="ml-1 text-[17px] font-medium text-ink">{current.name}</h2>
          </div>
          <div role="group" aria-label="How much to show" className={segmented}>
            <button type="button" aria-pressed={whole} onClick={() => setWhole(true)} className={segment(whole)}>Whole design</button>
            <button type="button" aria-pressed={!whole} onClick={() => setWhole(false)} className={segment(!whole)}>Full page</button>
          </div>
          <div role="group" aria-label="Screen size" className={segmented}>
            {Object.entries(SCREENS).map(([key, s]) => (
              <button key={key} type="button" aria-pressed={screen === key} onClick={() => setScreen(key)} className={segment(screen === key)}>{s.label}</button>
            ))}
          </div>
          <select aria-label="Page" value={page} onChange={(e) => setPage(e.target.value)} className="rounded-xl border border-neutral-700 bg-white px-3 py-2 text-[13px] text-ink">
            {PAGES.map(([href, label]) => <option key={href} value={href}>{label} page</option>)}
          </select>
          {!whole && (
            <>
              <button type="button" onClick={() => scrollFrame(false)} className={btnSecondary}>Top</button>
              <button type="button" onClick={() => scrollFrame(true)} className={btnSecondary}>Footer</button>
            </>
          )}
          <button type="button" onClick={() => setRun((r) => r + 1)} className={btnSecondary}>Replay</button>
          <a href={src} target="_blank" rel="noreferrer" className={btnSecondary}>Open ↗</a>
        </div>
        <div ref={box}>
          <div className="mx-auto overflow-hidden rounded-2xl border border-neutral-700 bg-white" style={{ width: scale ? w * scale + 2 : "100%", height: h * (scale || 0.6) + 2 }}>
            {scale > 0 && (
              <iframe
                key={`${src}-${run}`}
                ref={frame}
                src={src}
                onLoad={dress}
                title={`${current.name} on the public site`}
                className="block origin-top-left border-0"
                style={{ width: w, height: h, transform: `scale(${scale})` }}
              />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
