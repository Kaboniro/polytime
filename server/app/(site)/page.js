import { startOfDay } from "date-fns";
import EventTile, { deadlineText, fillFor } from "@/components/EventTile";
import JsonLd from "@/components/JsonLd";
import { eventJsonLd } from "@/lib/seo";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site";
import Pagination from "@/components/Pagination";
import { EmptyState } from "@/components/polytime-ui";
import { DATED_EVENT_TYPES } from "@/lib/constants";
import { buildEventFacets } from "@/lib/eventFacets";
import { toTableRow } from "@/lib/eventRows";
import { getApprovedEvents } from "@/lib/queries";
import { GROUPS, buildHubs, hubPath, isIndexable } from "@/lib/landing";

import { eventPhase } from "@/lib/filters";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 24;


// The Timeline's tabs: one table at a time. `marker` matches each tab's colour
// square; `note` explains the two undated kinds.
const VIEWS = [
  { key: "dated", label: "Dated", marker: "bg-band" },
  { key: "ongoing", label: "Ongoing", marker: "bg-go", note: "Open-ended: no fixed dates, join any time." },
  { key: "rolling", label: "Rolling", marker: "bg-cerulean", note: "Recurring: a new round every week, month or season." },
];

// Filtered and paginated views are the same content re-sliced; only the
// unfiltered page should rank, so the rest point at it and stay out of the index.
export async function generateMetadata({ searchParams }) {
  const sp = await searchParams;
  const variant = ["category", "type", "geography", "software", "date", "deadline", "format", "ai", "page", "view"].some((k) => sp?.[k]);
  return {
    title: { absolute: `${SITE_NAME} — 3D art events, competitions & challenges` },
    description: SITE_DESCRIPTION,
    alternates: { canonical: "/" },
    ...(variant ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function HomePage({ searchParams }) {
  const sp = await searchParams;
  const today = startOfDay(new Date());

  // Filter in JS rather than SQL: the dataset is small, and the filter
  // options and their counts need every approved event anyway (lib/eventFacets.js).
  const everything = getApprovedEvents();
  const { matching, query: pageQuery } = buildEventFacets(everything, sp);
  const pageNum = Math.max(1, parseInt(sp?.page, 10) || 1);

  // Three tabs: dated events (one-offs, conferences), ongoing and rolling.
  // The query returns start_date ascending (undated last), so each group stays
  // soonest-first. Dated order: running (most time-sensitive), upcoming, then
  // archived (most recently ended first).
  const rows = matching.map((e) => toTableRow(e, today));
  const dated = rows.filter((r) => DATED_EVENT_TYPES.includes(r.type));
  const running = dated.filter((r) => r.phase === "running");
  const upcoming = dated.filter((r) => r.phase === "upcoming");
  const archived = dated.filter((r) => r.phase === "archived").reverse();
  const byView = {
    dated: [...running, ...upcoming, ...archived],
    ongoing: rows.filter((r) => r.type === "ongoing"),
    rolling: rows.filter((r) => r.type === "rolling"),
  };

  // ?view= picks the tab. Without one, open the first tab that has anything,
  // so a filter like Type: Rolling doesn't land on an empty Dated tab.
  const asked = VIEWS.find((v) => v.key === sp?.view)?.key;
  const view = asked || VIEWS.find((v) => byView[v.key].length > 0)?.key || "dated";
  const viewRows = byView[view];
  const viewInfo = VIEWS.find((v) => v.key === view);

  const totalPages = Math.max(1, Math.ceil(viewRows.length / PAGE_SIZE));
  const page = Math.min(pageNum, totalPages);
  const pageRows = viewRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // pageQuery (plain data, from buildEventFacets) keeps the filters on the
  // pagination and tab links.
  const keep = view !== "dated" ? { view } : {};
  const viewHref = (key) => {
    const params = new URLSearchParams(pageQuery);
    if (key !== "dated") params.set("view", key);
    const qs = params.toString();
    return qs ? `/?${qs}` : "/";
  };

  // Event markup for events that are live or coming up, on the unfiltered first page only.
  const structured =
    Object.keys(pageQuery).length === 0 && page === 1
      ? matching
          .filter((e) => ["running", "upcoming"].includes(eventPhase(e)) && e.start_date)
          .slice(0, 30)
          .map(eventJsonLd)
      : [];

  // "Browse by topic" links to the landing pages (lib/landing.js) in the sidebar:
  // the home page is the site's strongest page, so linking the hubs from it
  // is what gets them crawled and ranked.
  const browse = buildHubs(everything).filter(isIndexable);

  // Overview numbers and the "Closing soon" list, from every approved event
  // (not the filtered set), so the top panel always describes the whole site.
  const allRows = everything.map((e) => toTableRow(e, today));
  const live = allRows.filter((r) => r.phase !== "archived");
  const closing = live
    .filter((r) => r.deadlineDays != null && r.deadlineDays >= 0)
    .sort((x, y) => x.deadlineDays - y.deadlineDays)
    .slice(0, 4);
  const countries = new Set(
    live.map((r) => r.geoLabel).filter((g) => g && !/international|online|worldwide|global/i.test(g))
  ).size;
  const stats = [
    { icon: "spark", value: live.length, label: "Open or coming up" },
    { icon: "clock", value: live.filter((r) => r.deadlineDays != null && r.deadlineDays >= 0 && r.deadlineDays <= 14).length, label: "Closing within 2 weeks" },
    { icon: "mic", value: live.filter((r) => r.type === "conference").length, label: "Conferences ahead" },
    { icon: "globe", value: countries, label: countries === 1 ? "Country" : "Countries" },
  ];

  return (
    <div className="flex flex-col gap-10">
      <JsonLd data={structured} />

      {/* Overview: a summary panel and the nearest deadlines beside it. */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className="rounded-2xl border border-neutral-800 bg-white p-6">
          <p className="text-[13px] text-neutral-500">The community-curated 3D art calendar</p>
          <h1 className="mt-1 text-[28px] font-medium leading-tight tracking-tight text-ink">
            <span className="sr-only">PolyTime: </span>3D art competitions, conferences &amp; challenges
          </h1>
          <div className="mt-6 grid grid-cols-2 gap-y-6 border-t border-neutral-800 pt-6 md:grid-cols-4 md:divide-x md:divide-neutral-800">
            {stats.map((st) => (
              <div key={st.label} className="md:px-6 md:first:pl-0">
                <Icon name={st.icon} />
                <p className="mt-3 text-[26px] font-medium leading-none tracking-tight text-ink tabular-nums">{st.value}</p>
                <p className="mt-1.5 text-xs text-neutral-500">{st.label}</p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="closing-h" className="rounded-2xl border border-neutral-800 bg-white p-5">
          <h2 id="closing-h" className="border-b border-neutral-800 pb-3 text-[15px] font-medium text-ink">
            Closing soon
          </h2>
          {closing.length === 0 ? (
            <p className="py-6 text-sm text-neutral-500">No open deadlines right now.</p>
          ) : (
            <ul className="divide-y divide-neutral-800">
              {closing.map((r) => (
                <li key={r.id}>
                  <a href={r.href} className="group flex items-center gap-3 py-3.5">
                    <span aria-hidden="true" className={`h-9 w-9 shrink-0 rounded-lg ${fillFor(r.id)}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink group-hover:text-teal-ink">{r.title}</span>
                      <span className="mt-0.5 block text-xs text-neutral-500">{deadlineText(r)}</span>
                    </span>
                    <span aria-hidden="true" className="text-neutral-600 group-hover:text-ink">→</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section aria-labelledby="all-h">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div>
            <h2 id="all-h" className="text-2xl font-medium tracking-tight text-ink">Events</h2>
            {viewInfo.note && <p className="mt-0.5 text-[13px] text-neutral-500">{viewInfo.note}</p>}
          </div>
          {/* Plain links, not client-side tabs: each tab is a real URL that
              keeps the current filters and can be shared or bookmarked. */}
          <nav aria-label="Event kinds" className="flex gap-1 rounded-xl bg-white p-1">
            {VIEWS.map((v) => {
              const active = v.key === view;
              return (
                <a
                  key={v.key}
                  href={viewHref(v.key)}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-[13px] transition-colors ${
                    active ? "bg-go-wash font-medium text-teal-ink" : "text-neutral-500 hover:text-ink"
                  }`}
                >
                  {v.label}
                  <span className="text-xs tabular-nums opacity-60">{byView[v.key].length}</span>
                </a>
              );
            })}
          </nav>
        </div>

        {rows.length === 0 ? (
          <EmptyState>
            {everything.length === 0 ? (
              <>
                Nothing approved here yet.{" "}
                <a href="/submit" className="text-teal-ink hover:underline">
                  Be the first to submit one.
                </a>
              </>
            ) : (
              <>
                No events match these filters.{" "}
                <a href="/" className="text-teal-ink hover:underline">
                  Clear filters
                </a>
              </>
            )}
          </EmptyState>
        ) : viewRows.length === 0 ? (
          <EmptyState>No {viewInfo.label.toLowerCase()} events match these filters.</EmptyState>
        ) : (
          <>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {pageRows.map((r) => (
                <li key={r.id}>
                  <EventTile row={r} />
                </li>
              ))}
            </ul>
            <div className="mt-8">
              <Pagination page={page} totalPages={totalPages} basePath="/" query={{ ...pageQuery, ...keep }} />
            </div>
          </>
        )}
      </section>

      {/* Topic pages: the home page is the site's strongest page, so linking
          them from here is what gets them crawled and ranked. */}
      {browse.length > 0 && (
        <section aria-labelledby="topics-h" className="rounded-2xl border border-neutral-800 bg-white p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-800 pb-4">
            <h2 id="topics-h" className="text-[15px] font-medium text-ink">Browse by topic</h2>
            <a href="/competitions" className="text-[13px] font-medium text-teal-ink hover:underline">
              All topic pages →
            </a>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
            {GROUPS.map((g) => {
              const list = browse.filter((h) => h.group === g.key).sort((a, b) => b.count - a.count).slice(0, 8);
              if (list.length === 0) return null;
              return (
                <div key={g.key}>
                  <p className="mb-2.5 text-xs text-neutral-500">{g.title}</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {list.map((h) => (
                      <li key={h.slug}>
                        <a
                          href={hubPath(h.slug)}
                          className="inline-flex rounded-lg border border-neutral-800 bg-neutral-900 px-2.5 py-1 text-[13px] text-ink transition-colors hover:border-teal hover:bg-go-wash"
                        >
                          {h.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

// Small outlined icons in a bordered square, for the overview numbers.
function Icon({ name }) {
  const paths = {
    spark: <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />,
    clock: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M12 8v4l3 2" />
      </>
    ),
    mic: (
      <>
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
      </>
    ),
    globe: (
      <>
        <circle cx="12" cy="12" r="8" />
        <path d="M4 12h16M12 4c2.5 2.5 2.5 13.5 0 16M12 4c-2.5 2.5-2.5 13.5 0 16" />
      </>
    ),
  };
  return (
    <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-800 text-neutral-500">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {paths[name]}
      </svg>
    </span>
  );
}
