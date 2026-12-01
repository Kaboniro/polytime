// "Add to Google Calendar" links. Google's event-template URL opens a
// prefilled new-event page in the visitor's own calendar; they review it and
// press Save, so the site needs no sign-in or API access.
//
// Events here are whole days, so the entries are all-day ones: `dates` is
// YYYYMMDD/YYYYMMDD with the end day exclusive (the day after the last day).

const compact = (iso) => iso.replaceAll("-", "");

function dayAfter(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// Google rejects very long URLs, so long descriptions are cut short; the
// event page link at the end has the full details.
const MAX_DETAILS = 900;

export function googleCalendarUrl({ title, start, end, details = "", location = "" }) {
  const body = details.length > MAX_DETAILS ? `${details.slice(0, MAX_DETAILS).trimEnd()}…` : details;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${compact(start)}/${compact(dayAfter(end || start))}`,
  });
  if (body) params.set("details", body);
  if (location) params.set("location", location);
  return `https://calendar.google.com/calendar/render?${params}`;
}

// Both "Add to Google Calendar" links for one event row: its dates (`gcal`,
// null when it has no start date) and its submission deadline
// (`gcalDeadline`, null when it has none). The details carry the description,
// the organiser's page and the PolyTime page. `end` is the last date to show
// (see lib/filters.js's effectiveEnd). Shared by the Timeline, the Calendar
// and the event page so all three offer the same entry.
export function eventCalendarLinks(e, end, pageUrl) {
  const details = [e.description, e.url && `Event page: ${e.url}`, `On PolyTime: ${pageUrl}`].filter(Boolean).join("\n\n");
  const where = e.location && !/^(online|tba|see event page)$/i.test(e.location.trim()) ? e.location : "";
  return {
    gcal: e.start_date ? googleCalendarUrl({ title: e.title, start: e.start_date, end, details, location: where }) : null,
    gcalDeadline: e.submission_deadline
      ? googleCalendarUrl({ title: `Deadline: ${e.title}`, start: e.submission_deadline, details: `Last day to enter.\n\n${details}` })
      : null,
  };
}
