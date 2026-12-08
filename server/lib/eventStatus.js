import { differenceInCalendarDays, isValid, parseISO, startOfDay } from "date-fns";
import { effectiveEnd, eventPhase } from "@/lib/filters";

// Whole calendar days from `today` to an ISO date (negative once it's past).
export function daysUntil(iso, today = startOfDay(new Date())) {
  if (!iso) return null;
  const d = parseISO(iso);
  return isValid(d) ? differenceInCalendarDays(d, today) : null;
}

// An event's status pill: a tone (its colour, see components/StatusPill.js)
// and a short label. Entries still open beats plain "live", since that's the
// thing to act on. Used by the Timeline table and the event page.
export function eventStatus(e, today = startOfDay(new Date())) {
  if (e.event_type === "ongoing") return { tone: "ongoing", label: "Ongoing" };
  if (e.event_type === "rolling") return { tone: "rolling", label: "Rolling" };
  const phase = eventPhase(e);
  if (phase === "archived") return { tone: "ended", label: "Ended" };
  if (phase === "upcoming") {
    const d = daysUntil(e.start_date, today);
    if (d === null) return { tone: "soon", label: "Dates TBA" };
    return { tone: "soon", label: d === 1 ? "Tomorrow" : `In ${d} days` };
  }
  const dl = daysUntil(e.submission_deadline, today);
  if (dl !== null && dl >= 0) return { tone: "open", label: "Entries open" };
  return { tone: "live", label: daysUntil(effectiveEnd(e), today) === 0 ? "Last day" : "Live" };
}
