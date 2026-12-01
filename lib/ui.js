// Shared class strings for the public site's "Viewport" look (the 2026-12
// overhaul, modelled on the Timeline page): app-like panels with quiet 1px
// borders, a light-grey side panel, segmented controls, and solid palette
// buttons. Only existing tokens from app/globals.css — no new colours or
// fonts. Kept as strings, not components, so server and client files can
// both use them with plain elements (<a>, <button>, <input>).

// A white content panel, and the light-grey variant for side panels/facts.
export const panel = "rounded-2xl border border-neutral-800 bg-white";
export const sidePanel = "rounded-2xl border border-neutral-800 bg-neutral-900";

// Small uppercase label above a value or a panel ("FILTERS", "TYPE").
export const eyebrow = "text-[11px] font-black uppercase tracking-[0.08em] text-neutral-500";

// Buttons. Primary is the sea-green "go" action; secondary is outlined.
const btnBase =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-xl px-4 text-[13px] font-extrabold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-50";
export const btnPrimary = `${btnBase} bg-go text-ink hover:bg-go-hover`;
export const btnSecondary = `${btnBase} border border-neutral-700 bg-white text-neutral-200 hover:border-ink hover:text-ink`;
// A square icon-only button (‹ › ✕) — give it an aria-label.
export const btnIcon =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-neutral-700 bg-white text-neutral-200 transition-colors hover:border-ink hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

// A segmented control (the Timeline's Dated / Ongoing / Rolling tabs): the
// track, and each segment, raised white when active.
export const segmented = "inline-flex gap-0.5 rounded-xl border border-neutral-800 bg-neutral-900 p-[3px]";
export const segment = (active) =>
  `flex items-center gap-2 rounded-[9px] px-3 py-1.5 text-[13px] transition-colors ${
    active ? "bg-white font-extrabold text-ink shadow-sm" : "font-semibold text-neutral-300 hover:text-ink"
  }`;

// Form fields.
export const input =
  "w-full rounded-xl border border-neutral-700 bg-white px-3 py-2 text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-go focus:outline-none focus:ring-2 focus:ring-go/40";
export const fieldLabel = "mb-1 block text-[13px] font-extrabold text-ink";
export const fieldHint = "mt-1 block text-xs text-neutral-500";

// Inline text link.
export const textLink = "font-bold text-orange-400 hover:underline";

// The status pill used across the site (Timeline table, Calendar).
export const pill = "inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-black uppercase tracking-[0.05em] text-ink";
