import { notFound } from "next/navigation";
import GeoIcon from "@/components/GeoIcon";
import JsonLd from "@/components/JsonLd";
import { fillFor } from "@/components/EventTile";
import { imageForId } from "@/components/SideImage";
import ArtistCredit from "@/components/ArtistCredit";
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
import { eventImageSrc } from "@/lib/eventImages";
import { btnPrimary, btnSecondary, textLink } from "@/lib/ui";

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
  // The event site's own share picture (lib/eventImages.js), when one is
  // stored: beside the content on wide screens, in place of the decorative
  // photo (which is only the fallback), and as a banner above the title on
  // narrower ones. Both use the same addresses, so it downloads once.
  const banner = eventImageSrc(e);
  const pic = banner && {
    src: ended ? `${banner}&w=800&lo=1` : `${banner}&w=1200`,
    srcSet: ended ? undefined : `${banner}&w=640 640w, ${banner}&w=1200 1200w`,
    sizes: "(min-width: 800px) 768px, 100vw",
  };

  // Internal links for readers and crawlers alike: the landing pages this
  // event belongs to, and other open events in the same category.
  const all = getApprovedEvents();
  const hubs = hubsForEvent(e, buildHubs(all));
  const related = all
    .filter((o) => o.id !== e.id && o.category === e.category && eventPhase(o) !== "archived")
    .slice(0, 4);
  const ld = [
    eventJsonLd(e),
    breadcrumbJsonLd([
      { name: "Events", path: "/" },
      { name: e.title, path: eventPath(e) },
    ]),
  ];

  // One line of the essentials under the title, and the deadline only while it's open.
  const when =
    range || (e.event_type === "rolling" ? "Recurring rounds" : e.event_type === "ongoing" ? "Open any time" : "Dates to be announced");
  const place = realLocation(e) || geographyLabel(e.geography);
  const deadlineOpen = !ended && e.submission_deadline && deadlineDays >= 0;
  // One calendar button: the deadline while entries are open, otherwise the event itself.
  const calendarLink = ended ? null : deadlineOpen && gcalDeadline ? gcalDeadline : gcal;

  // Label / value rows for the Details panel; empty ones are skipped.
  const facts = [
    ["Status", status.label],
    ["Dates", when],
    ["Entries close", e.submission_deadline ? fmtDate(e.submission_deadline) : null],
    ["Where", place],
    ["Host", e.host],
    ["Kind", labelFor(EVENT_TYPES, e.event_type)],
    ["Discipline", category],
    ["Software", e.software],
  ].filter(([, v]) => v);

  return (
    <article>
      <JsonLd data={ld} />
      <nav aria-label="Breadcrumb" className="mb-4 text-[13px] text-neutral-500">
        <a href="/" className="hover:text-ink">Events</a>
        <span aria-hidden="true"> / </span>
        <span>{category}</span>
      </nav>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Main panel: picture, title, actions and description. */}
        <div className="rounded-2xl border border-neutral-800 bg-white p-3">
          <div className={`relative h-[220px] overflow-hidden rounded-xl sm:h-[320px] ${fillFor(e.id)}`}>
            {pic ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={pic.src}
                srcSet={pic.srcSet}
                sizes="(min-width: 1024px) 900px, 100vw"
                alt=""
                width={1200}
                height={630}
                fetchPriority={ended ? "low" : "high"}
                decoding="async"
                className={`h-full w-full object-cover ${ended ? "grayscale" : ""}`}
              />
            ) : (
              // No picture from the event's site: one of the site's own photos
              // instead (the same one for the same event every time).
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageForId(e.id).src}
                alt=""
                width={1080}
                height={1080}
                decoding="async"
                className={`h-full w-full object-cover ${ended ? "grayscale" : ""}`}
                style={{ objectPosition: imageForId(e.id).position }}
              />
            )}
            <span className="absolute left-3 top-3 inline-flex rounded-lg bg-white p-1">
              <StatusPill status={status} />
            </span>
          </div>
          {!pic && <ArtistCredit />}

          <div className="px-3 pb-4 pt-6 sm:px-5">
            <h1 className="text-[28px] font-medium leading-tight tracking-tight text-ink sm:text-[32px]">{e.title}</h1>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-neutral-500">
              <span>{when}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <GeoIcon info={geographyIconInfo(e.geography)} /> {place}
              </span>
              {e.host && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>by {e.host}</span>
                </>
              )}
            </p>

            {deadlineOpen && (
              <p className="mt-5 flex flex-wrap items-baseline gap-x-2 rounded-xl bg-go-wash px-4 py-3 text-sm text-ink">
                Entries close {fmtDate(e.submission_deadline)}
                <span className="font-medium text-teal-ink">
                  {deadlineDays === 0 ? "today" : `${deadlineDays} ${deadlineDays === 1 ? "day" : "days"} left`}
                </span>
              </p>
            )}

            {(e.url || calendarLink) && (
              <div className="mt-5 flex flex-wrap gap-2">
                {e.url && (
                  <a href={e.url} target="_blank" rel="noopener noreferrer" className={btnPrimary}>
                    Official event page <span aria-hidden="true">↗</span>
                  </a>
                )}
                {calendarLink && (
                  <a href={calendarLink} target="_blank" rel="noopener noreferrer" className={btnSecondary}>
                    {deadlineOpen && gcalDeadline ? "Add deadline to calendar" : "Add to calendar"}
                  </a>
                )}
              </div>
            )}

            {e.description && (
              <div className="mt-8 border-t border-neutral-800 pt-6">
                <h2 className="mb-2 text-[15px] font-medium text-ink">About this event</h2>
                <p className="max-w-[70ch] whitespace-pre-line text-[15px] leading-relaxed text-neutral-400">{e.description}</p>
              </div>
            )}

            <p className="mt-8 text-xs text-neutral-500">
              Spotted something wrong?{" "}
              <a href="/submit" className={textLink}>
                Let us know
              </a>
              .
            </p>
          </div>
        </div>

        <aside className="flex flex-col gap-4">
          <section aria-labelledby="details-h" className="rounded-2xl border border-neutral-800 bg-white p-5">
            <h2 id="details-h" className="border-b border-neutral-800 pb-3 text-[15px] font-medium text-ink">
              Details
            </h2>
            <dl className="divide-y divide-neutral-800 text-[13px]">
              {facts.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5">
                  <dt className="text-neutral-500">{k}</dt>
                  <dd className="text-right text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          {(related.length > 0 || hubs.length > 0) && (
            <section aria-labelledby="related-heading" className="rounded-2xl border border-neutral-800 bg-white p-5">
              <h2 id="related-heading" className="border-b border-neutral-800 pb-3 text-[15px] font-medium text-ink">
                More events
              </h2>
              {related.length > 0 && (
                <ul className="divide-y divide-neutral-800">
                  {related.map((o) => (
                    <li key={o.id}>
                      <a href={eventPath(o)} className="group flex items-center gap-3 py-3">
                        <span aria-hidden="true" className={`h-9 w-9 shrink-0 rounded-lg ${fillFor(o.id)}`} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-ink group-hover:text-teal-ink">{o.title}</span>
                          <span className="mt-0.5 block truncate text-xs text-neutral-500">
                            {[fmtDateRange(o.start_date, o.end_date), geographyLabel(o.geography)].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <span aria-hidden="true" className="text-neutral-600 group-hover:text-ink">→</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              {hubs.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-neutral-800 pt-4">
                  {hubs.map((h) => (
                    <a
                      key={h.slug}
                      href={hubPath(h.slug)}
                      className="inline-flex rounded-lg border border-neutral-800 bg-neutral-900 px-2.5 py-1 text-xs text-ink hover:border-teal hover:bg-go-wash"
                    >
                      {h.h1}
                    </a>
                  ))}
                </div>
              )}
            </section>
          )}
        </aside>
      </div>
    </article>
  );
}
