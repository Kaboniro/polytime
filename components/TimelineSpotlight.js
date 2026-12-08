"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { btnIcon, btnSecondary, textLink } from "@/lib/ui";

// Each kind of spotlight card gets its own palette colour (chip and the
// placeholder tile shown when an event has no picture), paired with the text
// colour that reads on it.
const KIND = {
  deadline: { label: "Closing soon", bg: "var(--color-band)", fg: "var(--color-ink)" },
  new: { label: "Just added", bg: "var(--color-go)", fg: "var(--color-ink)" },
  both: { label: "New · closing soon", bg: "var(--color-apricot)", fg: "var(--color-ink)" },
};

function Countdown({ days }) {
  if (days == null || days < 0) return null;
  const text = days === 0 ? "Closes today" : days === 1 ? "1 day left" : `${days} days left`;
  return <span className="font-black text-orange-400">{text}</span>;
}

// The event site's own picture (resized, see lib/eventImages.js), or a
// coloured tile with the title's first letter when there isn't one.
function Thumb({ it, kind }) {
  if (it.image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={it.image}
        alt=""
        width={640}
        height={336}
        decoding="async"
        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex h-full w-full items-center justify-center text-4xl font-black"
      style={{ backgroundColor: kind.bg, color: kind.fg }}
    >
      {(it.title.match(/[\p{L}\p{N}]/u) || ["?"])[0].toUpperCase()}
    </span>
  );
}

// A popup on the calendar surfacing what's most worth noticing right now:
// the event with the soonest open submission deadline and the most recently
// added event (one card when they're the same). `items` is built server-side
// in timeline/page.js from data it already fetched.
export default function TimelineSpotlight({ items }) {
  const [open, setOpen] = useState(false);
  const closeBtnRef = useRef(null);
  const hasItems = items && items.length > 0;

  useEffect(() => {
    if (!hasItems) return;
    const t = setTimeout(() => setOpen(true), 500);
    return () => clearTimeout(t);
  }, [hasItems]);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open || !hasItems) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 px-4 py-6 backdrop-blur-[3px]"
      onClick={() => setOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="spotlight-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-full w-full max-w-[560px] flex-col overflow-hidden rounded-3xl border-2 border-ink bg-white shadow-pop animate-[gantt-grow_280ms_ease-out_both] motion-reduce:animate-none"
        style={{ transformOrigin: "center" }}
      >
        <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-5">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.08em] text-neutral-500">
              <span className="flex gap-1" aria-hidden="true">
                <span className="h-2 w-2 rounded-full bg-band" />
                <span className="h-2 w-2 rounded-full bg-go" />
                <span className="h-2 w-2 rounded-full bg-apricot" />
              </span>
              Spotlight
            </p>
            <h2 id="spotlight-title" className="mt-1 text-2xl font-black leading-tight tracking-tight text-ink">
              Worth a look right now
            </h2>
          </div>
          <button ref={closeBtnRef} type="button" onClick={() => setOpen(false)} aria-label="Close" className={btnIcon}>
            ✕
          </button>
        </div>

        <ul className="flex flex-col gap-3 overflow-y-auto px-6 py-4">
          {items.map((it) => {
            const kind = KIND[it.kind] || KIND.new;
            return (
              <li key={it.id}>
                <Link
                  href={`/events/${it.id}`}
                  onClick={() => setOpen(false)}
                  className="group grid grid-cols-[104px_minmax(0,1fr)] overflow-hidden rounded-2xl border border-neutral-800 bg-white transition-all hover:-translate-y-0.5 hover:border-ink hover:shadow-pop-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 sm:grid-cols-[168px_minmax(0,1fr)]"
                >
                  <span className="relative block min-h-[120px] overflow-hidden border-r border-neutral-800 bg-neutral-900">
                    <Thumb it={it} kind={kind} />
                  </span>
                  <span className="flex min-w-0 flex-col gap-1.5 p-4">
                    <span
                      className="w-fit rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-[0.06em]"
                      style={{ backgroundColor: kind.bg, color: kind.fg }}
                    >
                      {kind.label}
                    </span>
                    <span className="line-clamp-2 font-black leading-snug text-ink group-hover:underline">{it.title}</span>
                    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[13px] font-semibold text-neutral-400">
                      {it.meta && <span>{it.meta}</span>}
                      <Countdown days={it.daysLeft} />
                    </span>
                    <span className="truncate text-xs font-semibold text-neutral-500">
                      {[it.category, it.place, it.host].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center justify-between gap-3 border-t border-neutral-800 bg-neutral-900 px-6 py-3.5">
          <a href="/" className={`text-[13px] ${textLink}`}>
            Browse all events →
          </a>
          <button type="button" onClick={() => setOpen(false)} className={btnSecondary}>
            View calendar
          </button>
        </div>
      </div>
    </div>
  );
}
