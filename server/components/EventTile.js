// An event as a flat pastel card (modelled on the "course cards" in the
// user's reference): a colour block with a small white tag, the title and one
// line of facts, decorative flat shapes (or the event's own picture) in the
// corner, and a white strip at the bottom with the status and an arrow.
// `row` is the plain object from lib/eventRows.js's toTableRow — never the
// raw DB row.

// The pastel set (app/globals.css). Picked from the event's id, so each
// event always keeps the same colour and neighbours vary.
const FILLS = ["bg-lavender", "bg-mint", "bg-lime", "bg-pink", "bg-lemon", "bg-sky", "bg-peach"];
export function fillFor(key) {
  let h = 0;
  for (const ch of String(key || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FILLS[h % FILLS.length];
}

export function deadlineText(row) {
  if (row.phase === "archived" || row.deadlineDays == null || row.deadlineDays < 0) return null;
  if (row.deadlineDays === 0) return "Entries close today";
  return `Entries close in ${row.deadlineDays} ${row.deadlineDays === 1 ? "day" : "days"}`;
}

// The bottom strip: what matters most about the event right now.
function statusLine(row) {
  const closing = deadlineText(row);
  if (closing) return closing;
  if (row.phase === "archived") return "Ended";
  if (row.type === "rolling") return "New rounds regularly";
  if (row.type === "ongoing") return "Open any time";
  return row.status?.label || "";
}

// A bar that fills as the deadline gets closer (over the last 60 days).
function deadlineBar(row) {
  if (row.phase === "archived" || row.deadlineDays == null || row.deadlineDays < 0 || row.deadlineDays > 60) return null;
  return Math.max(4, Math.round((1 - row.deadlineDays / 60) * 100));
}

// The card's top area when there is no picture: two flat white shapes.
function Shapes() {
  return (
    <span aria-hidden="true" className="absolute inset-0 overflow-hidden">
      <span className="absolute -right-4 -top-8 h-28 w-28 rounded-full bg-white/45" />
      <span className="absolute right-24 top-6 h-20 w-11 rounded-full bg-white/40" />
      <span className="absolute -bottom-10 left-1/3 h-16 w-16 rounded-full bg-white/30" />
    </span>
  );
}

export default function EventTile({ row }) {
  const ended = row.phase === "archived";
  const bar = deadlineBar(row);
  return (
    <a
      href={row.href}
      className={`group flex h-full flex-col overflow-hidden rounded-2xl p-2.5 text-ink no-underline transition-opacity ${fillFor(row.id)} ${
        ended ? "opacity-70 hover:opacity-100" : ""
      }`}
    >
      <span className="relative block h-[120px] overflow-hidden rounded-xl">
        {row.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={row.image}
            alt=""
            width={1200}
            height={630}
            loading="lazy"
            decoding="async"
            className={`h-full w-full object-cover ${ended ? "grayscale" : ""}`}
          />
        ) : (
          <Shapes />
        )}
        <span className="absolute left-2 top-2 inline-flex max-w-[80%] truncate rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-ink">
          {row.category}
        </span>
      </span>
      <span className="block px-1.5 pt-3 text-[17px] font-medium leading-snug tracking-tight">{row.title}</span>
      <span className="block px-1.5 pb-4 pt-1 text-xs text-ink/60">{[row.dates, row.geoLabel].filter(Boolean).join(" · ")}</span>
      <span className="mt-auto flex items-center gap-3 rounded-xl bg-white p-2.5 pl-3">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] text-ink">{statusLine(row)}</span>
          {bar != null && (
            <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-neutral-800">
              <span className="block h-full rounded-full bg-teal" style={{ width: `${bar}%` }} />
            </span>
          )}
        </span>
        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-700 text-ink transition-colors group-hover:border-ink group-hover:bg-ink group-hover:text-white"
        >
          →
        </span>
      </span>
    </a>
  );
}
