import { notFound } from "next/navigation";
import { startOfDay } from "date-fns";
import EventTile from "@/components/EventTile";
import JsonLd from "@/components/JsonLd";
import { EmptyState } from "@/components/polytime-ui";
import { fmtDate, fmtDateRange } from "@/lib/dates";
import { daysUntil } from "@/lib/eventStatus";
import { toTableRow } from "@/lib/eventRows";
import { eventPhase } from "@/lib/filters";
import { GROUPS, buildHubs, hubPath, isIndexable, splitHubEvents } from "@/lib/landing";
import { getApprovedEvents } from "@/lib/queries";
import { breadcrumbJsonLd, eventJsonLd, eventPath } from "@/lib/seo";
import { absoluteUrl, SITE_NAME } from "@/lib/site";
import { eyebrow, panel, textLink } from "@/lib/ui";

export const dynamic = "force-dynamic";

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function loadHub(slug) {
  const events = getApprovedEvents();
  const hubs = buildHubs(events);
  const hub = hubs.find((h) => h.slug === slug);
  if (!hub) return null;
  return { hub, hubs, events: events.filter(hub.match) };
}

// The soonest submission deadline still open among these events.
function nextDeadline(events, today) {
  return events
    .map((e) => ({ e, d: daysUntil(e.submission_deadline, today) }))
    .filter((x) => x.d !== null && x.d >= 0)
    .sort((a, b) => a.d - b.d)[0];
}

function metaDescription(hub, parts) {
  const open = parts.current.length + parts.always.length;
  return `${hub.count} ${hub.what} on ${SITE_NAME}${open ? `, ${open} open now or coming up` : ""}. Dates, deadlines, where they're held and links to enter, updated daily.`.slice(0, 300);
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const loaded = loadHub(slug);
  if (!loaded) return { title: "Not found", robots: { index: false, follow: false } };
  const { hub, events } = loaded;
  const description = metaDescription(hub, splitHubEvents(events));
  const path = hubPath(hub.slug);
  return {
    title: hub.title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", title: hub.title, description, url: path },
    twitter: { card: "summary_large_image", title: hub.title, description },
    // Thin pages stay out of the index until they have enough events.
    ...(isIndexable(hub) ? {} : { robots: { index: false, follow: true } }),
  };
}

function EventList({ events }) {
  return (
    <ul className={`divide-y divide-neutral-800 overflow-hidden ${panel}`}>
      {events.map((e) => (
        <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-3">
          <a href={eventPath(e)} className="font-extrabold text-ink hover:underline">
            {e.title}
          </a>
          <span className="text-xs font-semibold text-neutral-500">
            {[fmtDateRange(e.start_date, e.end_date), e.host].filter(Boolean).join(" · ")}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default async function HubPage({ params }) {
  const { slug } = await params;
  const loaded = loadHub(slug);
  if (!loaded) notFound();
  const { hub, hubs, events } = loaded;

  const today = startOfDay(new Date());
  const parts = splitHubEvents(events);
  const rows = parts.current.map((e) => toTableRow(e, today));
  const running = parts.current.filter((e) => eventPhase(e) === "running").length;
  const upcoming = parts.current.length - running;
  const soonest = nextDeadline(events, today);
  const path = hubPath(hub.slug);

  // A factual, page-specific opening line built from the live counts.
  const counts = [
    running > 0 && `${running} running now`,
    upcoming > 0 && `${upcoming} coming up`,
    parts.always.length > 0 && `${parts.always.length} always open`,
    parts.ended.length > 0 && `${parts.ended.length} recently ended`,
  ].filter(Boolean);
  const countText = counts.length > 1 ? `${counts.slice(0, -1).join(", ")} and ${counts.at(-1)}` : counts[0];
  const intro = `${SITE_NAME} tracks ${hub.what}, checked by hand against each organizer's own page. There ${
    hub.count === 1 ? "is" : "are"
  } ${plural(hub.count, "listing", "listings")} here: ${countText}.`;

  // Other hubs to explore: the rest of this group first, then one row from each other group.
  const related = [
    ...hubs.filter((h) => h.group === hub.group && h.slug !== hub.slug),
    ...hubs.filter((h) => h.group !== hub.group && isIndexable(h)),
  ].slice(0, 18);

  const ld = [
    breadcrumbJsonLd([
      { name: "Events", path: "/" },
      { name: "Browse", path: "/competitions" },
      { name: hub.h1, path },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: hub.h1,
      url: absoluteUrl(path),
      description: metaDescription(hub, parts),
      isPartOf: { "@type": "WebSite", name: SITE_NAME, url: absoluteUrl("/") },
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: events.length,
        itemListElement: [...parts.current, ...parts.always, ...parts.ended].slice(0, 100).map((e, i) => ({
          "@type": "ListItem",
          position: i + 1,
          url: absoluteUrl(eventPath(e)),
          name: e.title,
        })),
      },
    },
    ...parts.current.slice(0, 30).map(eventJsonLd),
  ];

  return (
    <div>
      <JsonLd data={ld} />
      <nav aria-label="Breadcrumb" className="mb-3 text-xs font-bold text-neutral-500">
        <a href="/" className="hover:text-ink hover:underline">Events</a>
        <span aria-hidden="true"> / </span>
        <a href="/competitions" className="hover:text-ink hover:underline">Browse</a>
        <span aria-hidden="true"> / </span>
        <span>{hub.label}</span>
      </nav>

      <header className="mb-6 border-b border-neutral-800 pb-5">
        <h1 className="text-[28px] font-medium leading-tight tracking-tight text-ink">{hub.h1}</h1>
        <p className="mt-2 max-w-[75ch] font-semibold leading-relaxed text-neutral-300">
          {intro}{" "}
          {soonest && (
            <>
              The next entry deadline is{" "}
              <a href={eventPath(soonest.e)} className={textLink}>
                {soonest.e.title}
              </a>{" "}
              on {fmtDate(soonest.e.submission_deadline)}.
            </>
          )}
        </p>
      </header>

      <section aria-labelledby="open-heading" className="mb-10">
        <h2 id="open-heading" className={`mb-3 ${eyebrow}`}>
          Open now &amp; coming up · {parts.current.length}
        </h2>
        {rows.length > 0 ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {rows.map((r) => (
              <li key={r.id}>
                <EventTile row={r} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState>
            Nothing dated is open right now.{" "}
            <a href="/submit" className="text-orange-400 hover:underline">
              Know one we're missing?
            </a>
          </EmptyState>
        )}
      </section>

      {parts.always.length > 0 && (
        <section aria-labelledby="always-heading" className="mb-10">
          <h2 id="always-heading" className={`mb-3 ${eyebrow}`}>
            Always open · {parts.always.length}
          </h2>
          <EventList events={parts.always} />
        </section>
      )}

      {parts.ended.length > 0 && (
        <section aria-labelledby="ended-heading" className="mb-10">
          <h2 id="ended-heading" className={`mb-3 ${eyebrow}`}>
            Recently ended · {Math.min(parts.ended.length, 12)}
          </h2>
          <EventList events={parts.ended.slice(0, 12)} />
        </section>
      )}

      {related.length > 0 && (
        <section aria-labelledby="related-heading">
          <h2 id="related-heading" className={`mb-3 ${eyebrow}`}>
            Explore more
          </h2>
          <ul className="flex flex-wrap gap-2">
            {related.map((h) => (
              <li key={h.slug}>
                <a
                  href={hubPath(h.slug)}
                  className="inline-flex items-center gap-2 rounded-full border border-neutral-700 bg-white px-3.5 py-1.5 text-[13px] font-bold text-neutral-200 transition-colors hover:border-ink hover:text-ink"
                >
                  {h.label}
                  <span className="text-xs tabular-nums text-neutral-500">{h.count}</span>
                </a>
              </li>
            ))}
            <li>
              <a href="/competitions" className="inline-flex items-center rounded-full px-3.5 py-1.5 text-[13px] font-extrabold text-orange-400 hover:underline">
                All {GROUPS.length} ways to browse →
              </a>
            </li>
          </ul>
        </section>
      )}
    </div>
  );
}
