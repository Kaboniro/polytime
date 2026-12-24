// Shared class strings for the public site's "soft app" look (2026-12-24):
// white panels with hairline borders on a grey page, flat pastel blocks, a
// teal accent and light type. Kept as strings, not components, so server and client files can
// both use them with plain elements (<a>, <button>, <input>).

// A white content panel, and the light-grey variant for side panels/facts.
export const panel = "rounded-2xl border border-neutral-800 bg-white";
export const sidePanel = "rounded-2xl border border-neutral-800 bg-neutral-900";

// Small uppercase label above a value or a panel ("FILTERS", "TYPE").
export const eyebrow = "text-xs font-medium text-neutral-500";

// Buttons. Primary is the sea-green "go" action; secondary is outlined.
const btnBase =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-50";
export const btnPrimary = `${btnBase} bg-ink text-white hover:bg-neutral-300`;
export const btnSecondary = `${btnBase} border border-neutral-700 bg-white text-ink hover:bg-neutral-900`;
// A square icon-only button (‹ › ✕) — give it an aria-label.
export const btnIcon =
  "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-neutral-700 bg-white text-neutral-200 transition-colors hover:border-ink hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

// A segmented control (the Timeline's Dated / Ongoing / Rolling tabs): the
// track, and each segment, raised white when active.
export const segmented = "inline-flex gap-1 rounded-xl bg-neutral-900 p-1";
export const segment = (active) =>
  `flex items-center gap-2 rounded-[9px] px-3 py-1.5 text-[13px] transition-colors ${
    active ? "bg-go-wash font-medium text-teal-ink" : "font-normal text-neutral-500 hover:text-ink"
  }`;

// Form fields.
export const input =
  "w-full rounded-xl border border-neutral-700 bg-white px-3 py-2 text-sm text-neutral-100 placeholder:text-neutral-500 focus:border-teal focus:outline-none";
export const fieldLabel = "mb-1.5 block text-[13px] font-medium text-ink";
export const fieldHint = "mt-1 block text-xs text-neutral-500";

// Inline text link.
export const textLink = "font-medium text-teal-ink hover:underline";

// The status pill used across the site (Timeline table, Calendar).
export const pill = "inline-flex w-fit items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium text-ink";

// Small row-action buttons for dense lists (the admin's tables and queues).
// Tones: neutral (outlined), go (approve / primary), info (visit / open),
// danger (delete).
const btnSmBase =
  "inline-flex h-7 items-center justify-center rounded-lg px-2.5 text-xs font-extrabold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink disabled:opacity-50";
const BTN_SM = {
  neutral: "border border-neutral-700 bg-white text-neutral-200 hover:border-ink hover:text-ink",
  go: "bg-go text-ink hover:bg-go-hover",
  info: "bg-cerulean/15 text-ink hover:bg-cerulean/25",
  danger: "border border-red-400/40 bg-white text-red-400 hover:bg-red-400/10",
};
export const btnSm = (tone = "neutral") => `${btnSmBase} ${BTN_SM[tone]}`;

// A-style data tables: grey header row with small uppercase labels, white rows.
export const th = "border-b border-neutral-800 bg-white px-3.5 py-3 text-left text-xs font-medium text-neutral-500";
export const td = "border-b border-neutral-800 px-3.5 py-2.5 align-top";

// The dashed "nothing here" box.
export const emptyBox = "rounded-2xl border border-dashed border-neutral-700 bg-white p-10 text-center text-sm font-semibold text-neutral-500";
