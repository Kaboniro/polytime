import { EVENT_CATEGORIES, TYPE_FILTER_OPTIONS } from "@/lib/constants";
import { daysUntil } from "@/lib/eventStatus";
import { DATE_OPTIONS, geographyFilterOptions, hasEnded, matchesDate, matchesSoftware, pickOption, pickOptions, softwareOptions } from "@/lib/filters";
import { geographyIconInfo, geographyLabel } from "@/lib/geography";
import { realLocation } from "@/lib/seo";

// The Timeline's filters, built from the events themselves: every option
// comes from what's actually listed (a country appears once an event there is
// approved, and disappears when none are left), and each shows how many events
// it would give alongside the other filters already chosen ("faceted" counts).
// Options with nothing to show are dropped, unless they're currently ticked.
//
// Each facet: name (the URL param), label, kind ("radio": one choice, the
// first being allLabel; "checkbox": any number, comma-separated in the URL),
// options, and test(event, value) for whether an event matches one option.

const DEADLINE_OPTIONS = [
  { value: "open", label: "Accepting entries" },
  { value: "7d", label: "Closes within 7 days" },
  { value: "30d", label: "Closes within 30 days" },
];

const FORMAT_OPTIONS = [
  { value: "online", label: "Online" },
  { value: "in-person", label: "In person" },
];

const AI_OPTIONS = [{ value: "no-ai", label: "No AI-generated work" }];

const isOnline = (e) => /online|virtual|remote/i.test(e.location || "");
const isInPerson = (e) => Boolean(realLocation(e)) && !/online|virtual|remote/i.test(e.location || "");

function deadlineTest(e, value) {
  if (hasEnded(e)) return false;
  const d = daysUntil(e.submission_deadline);
  if (value === "open") return d == null ? true : d >= 0;
  const max = value === "7d" ? 7 : 30;
  return d != null && d >= 0 && d <= max;
}

export function buildEventFacets(events, sp) {
  const geoOptions = geographyFilterOptions(events).map((o) => ({ value: o.value, label: geographyLabel(o.value), icon: geographyIconInfo(o.value) }));
  const facets = [
    {
      name: "date",
      label: "When",
      kind: "radio",
      allLabel: "Current & upcoming",
      // "upcoming" is the same set as the default, so it isn't offered twice.
      options: DATE_OPTIONS.filter((o) => o.value !== "upcoming"),
      test: (e, v) => matchesDate(e, v),
      // With no date chosen, finished events stay hidden.
      allTest: (e) => !hasEnded(e),
    },
    { name: "deadline", label: "Deadline", kind: "radio", allLabel: "Any deadline", options: DEADLINE_OPTIONS, test: deadlineTest },
    { name: "category", label: "Discipline", kind: "checkbox", options: EVENT_CATEGORIES, test: (e, v) => e.category === v },
    { name: "type", label: "Kind of event", kind: "radio", allLabel: "All kinds", options: TYPE_FILTER_OPTIONS, test: (e, v) => e.event_type === v },
    { name: "format", label: "Format", kind: "radio", allLabel: "Online & in person", options: FORMAT_OPTIONS, test: (e, v) => (v === "online" ? isOnline(e) : isInPerson(e)) },
    { name: "geography", label: "Where", kind: "checkbox", options: geoOptions, test: (e, v) => (e.geography || "international") === v },
    { name: "software", label: "Software", kind: "checkbox", options: softwareOptions(events), test: (e, v) => matchesSoftware(e, [v]) },
    { name: "ai", label: "AI policy", kind: "checkbox", options: AI_OPTIONS, test: (e) => Boolean(e.no_ai) },
  ];

  // The chosen values, from the URL. Old single-value links (?geography=x) still work.
  for (const f of facets) f.value = f.kind === "checkbox" ? pickOptions(sp?.[f.name], f.options) : pickOption(sp?.[f.name], f.options);

  const passes = (f, e) => {
    if (f.kind === "checkbox") return f.value.length === 0 || f.value.some((v) => f.test(e, v));
    return f.value === "all" ? (f.allTest ? f.allTest(e) : true) : f.test(e, f.value);
  };
  const matching = events.filter((e) => facets.every((f) => passes(f, e)));

  // Counts per option against the events every *other* filter lets through.
  for (const f of facets) {
    const pool = events.filter((e) => facets.every((g) => g === f || passes(g, e)));
    const chosen = new Set(Array.isArray(f.value) ? f.value : [f.value]);
    f.options = f.options
      .map((o) => ({ ...o, count: pool.filter((e) => f.test(e, o.value)).length }))
      .filter((o) => o.count > 0 || chosen.has(o.value));
    if (f.kind === "radio") f.allCount = pool.filter((e) => (f.allTest ? f.allTest(e) : true)).length;
  }

  // The URL params for the current choice (pagination and tab links keep them).
  const query = {};
  for (const f of facets) {
    if (f.kind === "checkbox" ? f.value.length : f.value !== "all") query[f.name] = Array.isArray(f.value) ? f.value.join(",") : f.value;
  }

  // Plain data for the client FilterBar (no functions); groups with nothing
  // to offer are left out.
  const filters = facets
    .filter((f) => f.options.length > 0)
    .map(({ name, label, kind, allLabel, allCount, options, value }) => ({ name, label, kind, allLabel, allCount, options, value }));

  return { matching, filters, query, facetNames: facets.map((f) => f.name) };
}
