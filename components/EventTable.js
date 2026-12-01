"use client";

import { useState } from "react";
import GeoIcon from "@/components/GeoIcon";
import StatusPill, { TONE } from "@/components/StatusPill";
import { btnPrimary, btnSecondary, eyebrow } from "@/lib/ui";

// "Viewport" layout (the 2026-12 overhaul): a dense, app-like table with an
// inspector panel under it. Selecting a row shows its details in the
// inspector instead of expanding the row, so the list never jumps.
//
// Rows arrive already shaped and formatted by the server page (see
// app/(site)/page.js) so only public fields cross into this client bundle,
// and dates/countdowns are computed once on the server: no client/server
// "is it past yet?" hydration drift.

const COLUMNS = [
  { key: "name", label: "Event", className: "w-[26%] min-w-[220px]" },
  { key: "status", label: "Status", className: "w-[13%]" },
  { key: "dates", label: "Dates", className: "w-[14%]" },
  { key: "deadline", label: "Deadline", className: "w-[10%]" },
  { key: "category", label: "Category", className: "w-[12%]" },
  { key: "where", label: "Where", className: "w-[11%]" },
  { key: "host", label: "Host", className: "w-[14%]" },
];

const th = "border-b border-neutral-800 px-3.5 py-2.5 text-[11px] font-black uppercase tracking-[0.06em] text-neutral-500";
const td = "px-3.5 py-3 align-top [overflow-wrap:anywhere]";

export default function EventTable({ rows }) {
  const [selectedId, setSelectedId] = useState(rows[0]?.id ?? null);
  const selected = rows.find((r) => r.id === selectedId) ?? rows[0];

  // The title stays a real link to the event's page (for new-tab clicks,
  // crawlers and sharing); a plain click or Enter selects the row instead.
  function select(e, id) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button === 1) return;
    e.preventDefault();
    setSelectedId(id);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-neutral-500 lg:hidden">Swipe sideways for more columns →</p>
      <div className="overflow-x-auto rounded-2xl border border-neutral-800 bg-white">
        <table className="w-full min-w-[960px] table-fixed border-collapse text-[13px]">
          <thead>
            <tr className="bg-neutral-900 text-left">
              {COLUMNS.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={`${th} ${c.className} ${c.key === "name" ? "sticky left-0 z-10 bg-neutral-900 max-xl:shadow-[6px_0_8px_-4px_rgb(0_0_0_/_0.12)]" : ""}`}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const isSel = r.id === selected?.id;
              const ended = r.status.tone === "ended";
              return (
                <tr
                  key={r.id}
                  onClick={(e) => {
                    if (!e.target.closest("a")) setSelectedId(r.id);
                  }}
                  className={`cursor-pointer border-b border-neutral-800 last:border-b-0 transition-colors ${
                    isSel ? "bg-go-wash" : "bg-white hover:bg-neutral-900"
                  } ${ended ? "text-neutral-400" : "text-neutral-200"}`}
                >
                  <td
                    className={`${td} sticky left-0 z-10 border-l-4 bg-inherit max-xl:shadow-[6px_0_8px_-4px_rgb(0_0_0_/_0.12)] ${TONE[r.status.tone].edge}`}
                  >
                    <a
                      href={r.href}
                      onClick={(e) => select(e, r.id)}
                      aria-current={isSel ? "true" : undefined}
                      className={`font-extrabold hover:underline ${ended ? "text-neutral-400" : "text-ink"}`}
                    >
                      {r.title}
                    </a>
                    <div className="mt-0.5 text-xs text-neutral-500">{r.typeLabel}</div>
                    {ended && <span className="sr-only"> (ended)</span>}
                  </td>
                  <td className={td}>
                    <StatusPill status={r.status} />
                  </td>
                  <td className={`${td} tabular-nums`}>{r.dates}</td>
                  <td className={`${td} tabular-nums`}>
                    {r.deadline ? (
                      <>
                        <div className={`font-black ${r.deadlineDays >= 0 && !ended ? "text-orange-400" : "text-neutral-500"}`}>
                          {r.deadlineDays > 0 ? `${r.deadlineDays} ${r.deadlineDays === 1 ? "day" : "days"}` : r.deadlineDays === 0 ? "Today" : "Closed"}
                        </div>
                        <div className="text-xs text-neutral-500">{r.deadline}</div>
                      </>
                    ) : (
                      <span className="text-neutral-600">—</span>
                    )}
                  </td>
                  <td className={td}>{r.category}</td>
                  <td className={td}>
                    {r.geo && <GeoIcon info={r.geo} />} {r.geoLabel}
                  </td>
                  <td className={`${td} text-neutral-400`}>{r.host || <span className="text-neutral-600">—</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {selected && <Inspector r={selected} />}
    </div>
  );
}

function Detail({ label, children }) {
  if (!children) return null;
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-black uppercase tracking-[0.06em] text-neutral-500">{label}</dt>
      <dd className="mt-0.5 font-bold text-neutral-200 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}


// The selected event's details. aria-live so a screen reader hears the new
// title when the selection changes.
function Inspector({ r }) {
  const ended = r.status.tone === "ended";
  return (
    <section aria-label="Selected event" aria-live="polite" className="flex flex-wrap overflow-hidden rounded-2xl border border-neutral-800 bg-white">
      <div className={`min-w-0 flex-[2_1_420px] border-t-4 p-5 ${ended ? "border-t-neutral-700" : "border-t-go"}`}>
        <p className={eyebrow}>Selected</p>
        <h2 className="mt-1 mb-2 text-xl font-black text-ink">{r.title}</h2>
        <p className="max-w-[65ch] whitespace-pre-line leading-relaxed text-neutral-300">
          {r.description || <span className="text-neutral-500">No description provided.</span>}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href={r.href} className={btnPrimary}>
            Open event page
          </a>
          {r.url && (
            <a href={r.url} target="_blank" rel="noopener noreferrer" className={btnSecondary}>
              Visit event site ↗
            </a>
          )}
          {!ended && r.gcal && (
            <a href={r.gcal} target="_blank" rel="noopener noreferrer" className={btnSecondary}>
              Add to Google Calendar
            </a>
          )}
          {!ended && r.gcalDeadline && r.deadlineDays >= 0 && (
            <a href={r.gcalDeadline} target="_blank" rel="noopener noreferrer" className={btnSecondary}>
              Add deadline to calendar
            </a>
          )}
        </div>
      </div>
      <dl className="grid flex-[1_1_280px] grid-cols-2 content-start gap-x-4 gap-y-3 bg-neutral-900 p-5 text-[13px]">
        <Detail label="Type">{r.typeLabel}</Detail>
        <Detail label="Where">{r.geoLabel}</Detail>
        <Detail label="Starts">{r.start}</Detail>
        <Detail label="Ends">{r.end}</Detail>
        <Detail label="Deadline">{r.deadline}</Detail>
        <Detail label="Location">{r.location}</Detail>
        <Detail label="Software">{r.software}</Detail>
        <Detail label="Host">{r.host}</Detail>
      </dl>
    </section>
  );
}
