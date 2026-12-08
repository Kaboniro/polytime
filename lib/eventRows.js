import { startOfDay } from "date-fns";
import { EVENT_CATEGORIES, EVENT_TYPES, TYPE_FILTER_OPTIONS, labelFor } from "@/lib/constants";
import { eventCalendarLinks } from "@/lib/calendarLinks";
import { daysUntil, eventStatus } from "@/lib/eventStatus";
import { fmtDate, fmtDateRange } from "@/lib/dates";
import { effectiveEnd, eventPhase } from "@/lib/filters";
import { geographyIconInfo, geographyLabel } from "@/lib/geography";
import { absoluteUrl } from "@/lib/site";
import { eventImageSrc } from "@/lib/eventImages";

// Width/quality for a table-row background: see lib/eventImages.js.
export const rowImage = (src, ended) => (src ? `${src}${ended ? "&w=320&lo=1" : "&w=640"}` : null);

const TYPE_SHORT = { ongoing: "Ongoing", rolling: "Rolling" };

// Shape a DB row into exactly what EventTable needs. Server-only on purpose:
// EventTable is a client component, so anything passed to it is sent to the
// browser, and event rows carry submitter emails and notes that must never
// leave the server. Used by the Timeline (home) and the landing pages.
export function toTableRow(e, today = startOfDay(new Date())) {
  const phase = eventPhase(e);
  const range = fmtDateRange(e.start_date, e.end_date);
  const end = effectiveEnd(e);
  return {
    id: e.id,
    href: `/events/${e.id}`,
    type: e.event_type,
    title: e.title,
    dates: range || TYPE_SHORT[e.event_type] || "TBA",
    start: fmtDate(e.start_date),
    end: fmtDate(e.end_date),
    deadline: fmtDate(e.submission_deadline),
    deadlineDays: daysUntil(e.submission_deadline, today),
    category: labelFor(EVENT_CATEGORIES, e.category),
    software: e.software,
    geo: e.geography ? geographyIconInfo(e.geography) : null,
    geoLabel: geographyLabel(e.geography),
    host: e.host,
    // The short filter labels ("One-off", "Conference") fit under a title;
    // the long EVENT_TYPES labels are for forms.
    typeLabel: labelFor(TYPE_FILTER_OPTIONS, e.event_type) || labelFor(EVENT_TYPES, e.event_type),
    location: e.location,
    description: e.description,
    url: e.url,
    // The event site's share picture, faded behind the row (null until stored);
    // a tiny greyscale copy once the event has ended.
    image: rowImage(eventImageSrc(e), phase === "archived"),
    phase,
    status: eventStatus(e, today),
    ...eventCalendarLinks(e, end, absoluteUrl(`/events/${e.id}`)),
  };
}
