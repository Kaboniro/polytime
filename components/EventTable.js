"use client";

import GeoIcon from "@/components/GeoIcon";
import StatusPill, { TONE } from "@/components/StatusPill";

// A dense, app-like table. Each row shows its event site's own share picture
// faded behind it (row.image, stored server-side by lib/eventImages.js; see
// .row-img in globals.css), and clicking anywhere on a row opens the event.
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
              const ended = r.status.tone === "ended";
              return (
                <tr
                  key={r.id}
                  onClick={(e) => {
                    // The title is the real link (new tabs, crawlers); the rest of the row follows it.
                    if (!e.target.closest("a") && !window.getSelection()?.toString()) window.location.href = r.href;
                  }}
                  style={r.image ? { "--row-img": `url("${r.image}")` } : undefined}
                  className={`cursor-pointer border-b border-neutral-800 last:border-b-0 transition-colors ${
                    r.image ? `row-img ${ended ? "row-img-ended" : ""}` : "bg-white hover:bg-neutral-900"
                  } ${ended ? "text-neutral-400" : "text-neutral-200"}`}
                >
                  <td
                    className={`${td} sticky left-0 z-10 border-l-4 max-xl:bg-white max-xl:shadow-[6px_0_8px_-4px_rgb(0_0_0_/_0.12)] ${TONE[r.status.tone].edge}`}
                  >
                    <a href={r.href} className={`font-extrabold hover:underline ${ended ? "text-neutral-400" : "text-ink"}`}>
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
    </div>
  );
}
