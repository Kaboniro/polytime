"use client";

import { pageLabel } from "@/components/admin/activityFormat";
import { btnSecondary, segment, segmented } from "@/lib/ui";

const RANGES = [
  ["7d", "7 days"],
  ["30d", "30 days"],
  ["90d", "90 days"],
  ["365d", "1 year"],
  ["all", "All time"],
];

const EXPORTS = [
  ["views", "csv", "Raw page views (CSV)"],
  ["daily", "csv", "Daily totals (CSV)"],
  ["pages", "csv", "Pages (CSV)"],
  ["countries", "csv", "Countries (CSV)"],
  ["flows", "csv", "Navigation paths (CSV)"],
  ["report", "json", "Full report (JSON)"],
];

// Range tabs, a per-page filter, and the export menu. Everything is expressed
// in the URL (?range=&page=), so views are linkable and the exports below use
// exactly what is on screen.
export default function ActivityControls({ range, page, pages }) {
  const qs = (next) => {
    const p = new URLSearchParams();
    const r = next.range ?? range;
    const pg = "page" in next ? next.page : page;
    if (r !== "30d") p.set("range", r);
    if (pg) p.set("page", pg);
    const s = p.toString();
    return `/admin/activity${s ? "?" + s : ""}`;
  };
  const exportHref = (type, format) => {
    const p = new URLSearchParams({ type, format, range });
    if (page) p.set("page", page);
    return `/api/admin/activity/export?${p}`;
  };

  return (
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <nav className={`flex-wrap ${segmented}`} aria-label="Date range">
        {RANGES.map(([value, label]) => (
          <a
            key={value}
            href={qs({ range: value })}
            aria-current={range === value ? "page" : undefined}
            className={segment(range === value)}
          >
            {label}
          </a>
        ))}
      </nav>

      <label className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.06em] text-neutral-500">
        Page
        <select
          value={page || ""}
          onChange={(e) => (window.location.href = qs({ page: e.target.value || null }))}
          className="h-9 rounded-xl border border-neutral-700 bg-white px-2.5 text-[13px] font-semibold normal-case tracking-normal text-neutral-100 focus:border-go focus:outline-none focus:ring-2 focus:ring-go/40"
        >
          <option value="">All pages</option>
          {pages.map((p) => (
            <option key={p} value={p}>
              {pageLabel(p)}
            </option>
          ))}
        </select>
      </label>

      <details className="relative ml-auto">
        <summary className={`cursor-pointer list-none [&::-webkit-details-marker]:hidden ${btnSecondary}`}>
          Export ▾
        </summary>
        <ul className="absolute right-0 z-20 mt-1 w-56 rounded-xl border border-neutral-700 bg-white p-1 shadow-xl">
          {EXPORTS.map(([type, format, label]) => (
            <li key={type}>
              <a href={exportHref(type, format)} download className="block rounded-lg px-3 py-2 text-xs font-semibold text-neutral-200 hover:bg-go-wash hover:text-ink">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
