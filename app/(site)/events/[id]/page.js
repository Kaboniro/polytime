import { notFound } from "next/navigation";
import GeoIcon from "@/components/GeoIcon";
import JsonLd from "@/components/JsonLd";
import SideImage, { imageForId } from "@/components/SideImage";
import StatusPill from "@/components/StatusPill";
import { eventCalendarLinks } from "@/lib/calendarLinks";
import { EVENT_CATEGORIES, EVENT_TYPES, labelFor } from "@/lib/constants";
import { fmtDate, fmtDateRange } from "@/lib/dates";
import { daysUntil, eventStatus } from "@/lib/eventStatus";
import { effectiveEnd, eventPhase } from "@/lib/filters";
import { buildHubs, hubPath, hubsForEvent } from "@/lib/landing";
import { geographyIconInfo, geographyLabel } from "@/lib/geography";
import { getApprovedEventById, getApprovedEvents } from "@/lib/queries";
import { breadcrumbJsonLd, eventDescription, eventImagePath, eventJsonLd, eventPath, eventTitle, realLocation } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site";
import { btnPrimary, btnSecondary, eyebrow, textLink } from "@/lib/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { id } = await params;
  const e = getApprovedEventById(id);
  if (!e) return { title: "Event not found", robots: { index: false, follow: false } };
  const description = eventDescription(e);
  const title = eventTitle(e);
  const images = [{ url: eventImagePath(e), width: 1200, height: 630, alt: e.title }];
  return {
    title,
    description,
    alternates: { canonical: eventPath(e) },
    openGraph: { type: "website", title, description, url: eventPath(e), images },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

function Fact({ label, children }) {
  if (!children) return null;
  return (
    <div className="min-w-0">
      <dt className={eyebrow}>{label}</dt>
      <dd className="mt-0.5 font-bold text-neutral-200 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

// One approved event on its own page: the thing a search engine (or someone
// sharing a link) can land on directly. Laid out like the Timeline's details
// panel — description and actions, with the facts in a grey side column.
// Everything shown here is public data already visible in the events table —
// never the submitter's email or notes.
export default async function EventPage({ params }) {
  const { id } = await params;
  const e = getApprovedEventById(id);
  if (!e) notFound();

  const status = eventStatus(e);
  const ended = status.tone === "ended";
  const range = fmtDateRange(e.start_date, e.end_date);
  const { gcal, gcalDeadline } = eventCalendarLinks(e, effectiveEnd(e), absoluteUrl(eventPath(e)));
  const deadlineDays = daysUntil(e.submission_deadline);
  const category = labelFor(EVENT_CATEGORIES, e.category);

  // Internal links for readers and crawlers alike: the landing pages this
  // event belongs to, and other open events in the same category.
  const all = getApprovedEvents();
  const hubs = hubsForEvent(e, buildHubs(all));
  const related = all
    .filter((o) => o.id !== e.id && o.category === e.category && eventPhase(o) !== "archived")
    .slice(0, 6);
  const ld = [
    eventJsonLd(e),
    breadcrumbJsonLd([
      { name: "Events", path: "/" },
      { name: e.title, path: eventPath(e) },
    ]),
  ];

  return (
    <div className="flex items-stretch gap-12">
      <article className="w-full max-w-3xl shrink-0">
        <JsonLd data={ld} />
        <nav aria-label="Breadcrumb" className="mb-4 text-xs font-bold text-neutral-500">
          <a href="/" className="hover:text-ink hover:underline">All events</a>
          <span aria-hidden="true"> / </span>
          <span>{category}</span>
        </nav>

        <header className="mb-6 border-b border-neutral-800 pb-5">
          <div className="mb-3">
            <StatusPill status={status} />
          </div>
          <h1 className="text-3xl font-black leading-tight tracking-tight text-ink sm:text-4xl">{e.title}</h1>
          {e.host && <p className="mt-1.5 font-semibold text-neutral-400">Hosted by {e.host}</p>}
        </header>

        <section aria-label="Event details" className="flex flex-wrap overflow-hidden rounded-2xl border border-neutral-800 bg-white">
          <div className={`min-w-0 flex-[2_1_340px] border-t-4 p-5 ${ended ? "border-t-neutral-700" : "border-t-go"}`}>
            <p className="whitespace-pre-line leading-relaxed text-neutral-300">
              {e.description || <span className="text-neutral-500">No description provided.</span>}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {e.url && (
                <a href={e.url} target="_blank" rel="noopener noreferrer" className={btnPrimary}>
                  Visit the official event page <span aria-hidden="true">↗</span>
                </a>
              )}
              {!ended && gcal && (
                <a href={gcal} target="_blank" rel="noopener noreferrer" className={btnSecondary}>
                  Add to Google Calendar
                </a>
              )}
              {!ended && gcalDeadline && deadlineDays >= 0 && (
                <a href={gcalDeadline} target="_blank" rel="noopener noreferrer" className={btnSecondary}>
                  Add deadline to calendar
                </a>
              )}
            </div>
          </div>
          <dl className="grid flex-[1_1_240px] grid-cols-2 content-start gap-x-4 gap-y-4 bg-neutral-900 p-5 text-[13px]">
            <div className="col-span-2">
              <Fact label="When">
                {range || (e.event_type === "rolling" ? "Rolling — recurring" : e.event_type === "ongoing" ? "Ongoing — no fixed date" : "Dates to be announced")}
              </Fact>
            </div>
            {e.submission_deadline && (
              <div className="col-span-2">
                <Fact label="Submission deadline">
                  {fmtDate(e.submission_deadline)}
                  {!ended && deadlineDays > 0 && <span className="ml-1.5 text-orange-400">· {deadlineDays} {deadlineDays === 1 ? "day" : "days"} left</span>}
                  {!ended && deadlineDays === 0 && <span className="ml-1.5 text-orange-400">· today</span>}
                </Fact>
              </div>
            )}
            <Fact label="Type">{labelFor(EVENT_TYPES, e.event_type)}</Fact>
            <Fact label="Category">{category}</Fact>
            <Fact label="Where">
              <span className="inline-flex items-center gap-1.5">
                <GeoIcon info={geographyIconInfo(e.geography)} /> {geographyLabel(e.geography)}
              </span>
            </Fact>
            <Fact label="Location">{realLocation(e)}</Fact>
            <Fact label="Software">{e.software}</Fact>
          </dl>
        </section>

        {hubs.length > 0 && (
          <section aria-labelledby="more-heading" className="mt-8">
            <h2 id="more-heading" className={`mb-2.5 ${eyebrow}`}>
              More like this
            </h2>
            <ul className="flex flex-wrap gap-2">
              {hubs.map((h) => (
                <li key={h.slug}>
                  <a
                    href={hubPath(h.slug)}
                    className="inline-flex items-center gap-2 rounded-full border border-neutral-700 bg-white px-3.5 py-1.5 text-[13px] font-bold text-neutral-200 transition-colors hover:border-ink hover:text-ink"
                  >
                    {h.h1}
                    <span className="text-xs tabular-nums text-neutral-500">{h.count}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {related.length > 0 && (
          <section aria-labelledby="related-heading" className="mt-8">
            <h2 id="related-heading" className={`mb-2.5 ${eyebrow}`}>
              Other {category} events
            </h2>
            <ul className="divide-y divide-neutral-800 overflow-hidden rounded-2xl border border-neutral-800 bg-white">
              {related.map((o) => (
                <li key={o.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-3">
                  <a href={eventPath(o)} className="font-extrabold text-ink hover:underline">
                    {o.title}
                  </a>
                  <span className="text-xs font-semibold text-neutral-500">
                    {[fmtDateRange(o.start_date, o.end_date), geographyLabel(o.geography)].filter(Boolean).join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <p className="mt-8 text-xs text-neutral-500">
          Spotted something wrong or want this removed?{" "}
          <a href="/submit" className={textLink}>
            Send us a query
          </a>
          .
        </p>
      </article>
      <SideImage {...imageForId(e.id)} />
    </div>
  );
}
