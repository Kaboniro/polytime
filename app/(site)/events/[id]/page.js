import { notFound } from "next/navigation";
import GeoIcon from "@/components/GeoIcon";
import JsonLd from "@/components/JsonLd";
import SideImage, { imageForId } from "@/components/SideImage";
import StatusPill from "@/components/StatusPill";
import { eventCalendarLinks } from "@/lib/calendarLinks";
import { EVENT_CATEGORIES, EVENT_TYPES, labelFor } from "@/lib/constants";
import { fmtDate, fmtDateRange } from "@/lib/dates";
import { daysUntil, eventStatus } from "@/lib/eventStatus";
import { effectiveEnd } from "@/lib/filters";
import { geographyIconInfo, geographyLabel } from "@/lib/geography";
import { getApprovedEventById } from "@/lib/queries";
import { breadcrumbJsonLd, eventDescription, eventJsonLd, eventPath, realLocation } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site";
import { btnPrimary, btnSecondary, eyebrow, textLink } from "@/lib/ui";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const { id } = await params;
  const e = getApprovedEventById(id);
  if (!e) return { title: "Event not found", robots: { index: false, follow: false } };
  const description = eventDescription(e);
  return {
    title: e.title,
    description,
    alternates: { canonical: eventPath(e) },
    openGraph: { type: "website", title: e.title, description, url: eventPath(e) },
    twitter: { card: "summary_large_image", title: e.title, description },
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
