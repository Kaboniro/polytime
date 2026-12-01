import { pill } from "@/lib/ui";

// Status → palette. Each pill takes ink text (>= 6:1 on every fill). `edge`
// is the matching left-border class the Timeline table puts on each row, so
// state reads down the table at a glance.
export const TONE = {
  open: { pill: "bg-band/25", dot: "bg-band", edge: "border-l-band" },
  live: { pill: "bg-go-wash", dot: "bg-go", edge: "border-l-go" },
  soon: { pill: "bg-apricot", dot: "bg-ink", edge: "border-l-apricot" },
  ended: { pill: "bg-neutral-800", dot: "bg-neutral-500", edge: "border-l-neutral-700" },
  ongoing: { pill: "bg-go-wash", dot: "bg-go", edge: "border-l-go" },
  rolling: { pill: "bg-cerulean/15", dot: "bg-cerulean", edge: "border-l-cerulean" },
};

// `status` comes from lib/eventStatus.js's eventStatus().
export default function StatusPill({ status }) {
  const t = TONE[status.tone];
  return (
    <span className={`${pill} ${t.pill}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${t.dot}`} aria-hidden="true" />
      {status.label}
    </span>
  );
}
