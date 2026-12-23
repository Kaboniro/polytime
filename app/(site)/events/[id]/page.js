import { notFound } from "next/navigation";
import GeoIcon from "@/components/GeoIcon";
import JsonLd from "@/components/JsonLd";
import { imageForId } from "@/components/SideImage";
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

// A small labelled tag for the secondary details (kind, discipline, software).
function Tag({ label, children }) {
  if (!children) return null;
  return (
    <li className="inline-flex items-baseline gap-1.5 rounded-full border border-neutral-800 bg-white px-3 py-1 text-[13px]">
      <span className="text-[11px] font-black uppercase tracking-[0.06em] text-neutral-500">{label}</span>
      <span className="font-bold text-neutral-200">{children}</span>
    </li>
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

  // The hero's background: the event's own picture, else a decorative photo.
  const fallback = imageForId(e.id);
  const hero = pic || { src: fallback.src, position: fallback.position };

  return (
    <article>
      <JsonLd data={ld} />
      <nav aria-label="Breadcrumb" className="mb-4 text-xs font-bold text-neutral-500">
        <a href="/" className="hover:text-ink hover:underline">All events</a>
        <span aria-hidden="true"> / </span>
        <span>{category}</span>
      </nav>

      {/* Hero: the picture fills the background, the essentials sit on a borderless frosted card. */}
      <section className="relative isolate overflow-hidden rounded-3xl bg-neutral-900">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={hero.src}
          srcSet={hero.srcSet}
          sizes={hero.srcSet ? "(min-width: 1400px) 1360px, 100vw" : undefined}
          alt=""
          width={1200}
          height={630}
          fetchPriority={ended ? "low" : "high"}
          decoding="async"
          className={`absolute inset-0 -z-10 h-full w-full object-cover ${ended ? "opacity-70 grayscale" : ""}`}
          style={{ objectPosition: hero.position || "50% 50%" }}
        />
        <div className="flex min-h-[380px] items-end p-3 pt-40 sm:min-h-[460px] sm:p-8 sm:pt-48">
          <div className="w-full max-w-2xl rounded-2xl bg-white/90 p-5 shadow-2xl shadow-black/25 backdrop-blur-md sm:p-8">
        <header>
          <StatusPill status={status} />
          <h1 className="mt-3 text-3xl font-black leading-tight tracking-tight text-ink sm:text-4xl">{e.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-neutral-400">
            <span className="text-neutral-200">{when}</span>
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
        </header>

        {deadlineOpen && (
          <p className="mt-5 flex flex-wrap items-baseline gap-x-2 rounded-xl border-l-4 border-band bg-band/10 px-4 py-2.5 text-sm font-bold text-ink">
            Entries close {fmtDate(e.submission_deadline)}
            <span className="text-orange-400">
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
          </div>
        </div>
      </section>

      <div className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div>
          {e.description && (
            <p className="max-w-[65ch] whitespace-pre-line text-[15px] leading-relaxed text-neutral-300">{e.description}</p>
          )}

          <ul className={`${e.description ? "mt-6" : ""} flex flex-wrap gap-2`}>
            <Tag label="Kind">{labelFor(EVENT_TYPES, e.event_type)}</Tag>
            <Tag label="Discipline">{category}</Tag>
            <Tag label="Software">{e.software}</Tag>
          </ul>

          <p className="mt-8 text-xs text-neutral-500">
            Spotted something wrong?{" "}
            <a href="/submit" className={textLink}>
              Let us know
            </a>
            .
          </p>
        </div>

        {(related.length > 0 || hubs.length > 0) && (
          <section aria-labelledby="related-heading" className="border-t border-neutral-800 pt-6 lg:border-t-0 lg:pt-0">
            <h2 id="related-heading" className={`mb-3 ${eyebrow}`}>
              More events
            </h2>
            {related.length > 0 && (
              <ul className="divide-y divide-neutral-800">
                {related.map((o) => (
                  <li key={o.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5">
                    <a href={eventPath(o)} className="font-extrabold text-ink hover:underline">
                      {o.title}
                    </a>
                    <span className="text-xs font-semibold text-neutral-500">
                      {[fmtDateRange(o.start_date, o.end_date), geographyLabel(o.geography)].filter(Boolean).join(" · ")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {hubs.length > 0 && (
              <p className="mt-3 text-[13px] font-semibold text-neutral-500">
                Browse:{" "}
                {hubs.map((h, i) => (
                  <span key={h.slug}>
                    {i > 0 && " · "}
                    <a href={hubPath(h.slug)} className={textLink}>
                      {h.h1}
                    </a>
                  </span>
                ))}
              </p>
            )}
          </section>
        )}
      </div>
    </article>
  );
}
