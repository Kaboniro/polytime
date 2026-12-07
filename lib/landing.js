import { DATED_EVENT_TYPES } from "@/lib/constants";
import { effectiveEnd, eventPhase, matchesSoftware, softwareOptions } from "@/lib/filters";
import { parseGeography } from "@/lib/geography";

// Landing pages ("hubs") at /competitions/<slug>: one per category, software,
// country/region, International, year and event kind, built from the
// approved events themselves. They exist so search engines have a page that
// answers what people actually type — "Blender challenges", "3D art
// competitions in Japan", "3D art competitions 2026" — instead of only the
// filterable Timeline, whose filtered URLs are deliberately noindexed.
//
// A hub only exists while at least one event matches it, and only asks to be
// indexed (and goes in the sitemap) once it has MIN_INDEXABLE events, so the
// site never publishes thin pages that would drag its search ranking down.

export const MIN_INDEXABLE = 3;

// SEO-friendly slugs and names for the categories. Explicit rather than
// derived from the labels: some stored values are historical ("rendering" is
// 3D Fashion, "printing" is Stop Motion) and the labels have slashes.
const CATEGORY_HUBS = {
  general: { slug: "multi-discipline", name: "Multi-discipline 3D art" },
  "3d": { slug: "3d-art", name: "3D art" },
  "3d-printing": { slug: "3d-printing", name: "3D printing" },
  animation: { slug: "animation", name: "3D animation" },
  rendering: { slug: "3d-fashion", name: "3D fashion" },
  archviz: { slug: "archviz", name: "Architectural visualization" },
  "game-art": { slug: "game-art", name: "Game art" },
  character: { slug: "character-art", name: "Character & creature art" },
  vfx: { slug: "vfx", name: "VFX" },
  product: { slug: "product-visualization", name: "Product visualization" },
  sculpting: { slug: "sculpting", name: "Digital sculpting" },
  printing: { slug: "stop-motion", name: "Stop motion" },
  concept: { slug: "concept-art", name: "Concept art" },
  pixel: { slug: "pixel-art", name: "Pixel art" },
};

const KIND_HUBS = [
  {
    slug: "conferences",
    h1: "3D art & CG conferences",
    title: "3D art & CG conferences",
    what: "3D art and computer graphics conferences",
    match: (e) => e.event_type === "conference",
  },
  {
    slug: "recurring-challenges",
    h1: "Recurring 3D art challenges",
    title: "Weekly & monthly 3D art challenges",
    what: "recurring 3D art challenges, with a new round every week, month or season",
    match: (e) => e.event_type === "rolling",
  },
  {
    slug: "ongoing-challenges",
    h1: "Ongoing 3D art challenges",
    title: "Ongoing 3D art challenges — join any time",
    what: "open-ended 3D art challenges you can join any time",
    match: (e) => e.event_type === "ongoing",
  },
];

export const slugify = (s) =>
  String(s)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const YEAR = () => new Date().getFullYear();

// The years an event's dates touch (start through its last date).
function yearsOf(e) {
  if (!DATED_EVENT_TYPES.includes(e.event_type) || !e.start_date) return [];
  const from = Number(e.start_date.slice(0, 4));
  const to = Number((effectiveEnd(e) || e.start_date).slice(0, 4));
  const out = [];
  for (let y = from; y <= to && y - from < 5; y++) out.push(y);
  return out;
}

// Every hub with at least one matching event. Each hub: { slug, group, h1,
// title, what, match(e), label, count } — `label` is the short name for chips.
export function buildHubs(events) {
  const hubs = [];
  const add = (hub) => {
    const matching = events.filter(hub.match);
    if (matching.length === 0 || hubs.some((h) => h.slug === hub.slug)) return;
    // For software hubs, how many events actually name that software (the
    // rest accept any software): decides whether the page is worth indexing.
    const specificCount = hub.specific ? events.filter(hub.specific).length : matching.length;
    hubs.push({ ...hub, count: matching.length, specificCount });
  };

  for (const [value, c] of Object.entries(CATEGORY_HUBS)) {
    add({
      slug: c.slug,
      group: "category",
      label: c.name,
      h1: `${c.name} competitions & challenges`,
      title: `${c.name} competitions & challenges ${YEAR()}`,
      what: `${c.name.toLowerCase()} competitions, challenges and events`,
      match: (e) => e.category === value,
    });
  }

  for (const { value: sw } of softwareOptions(events)) {
    add({
      slug: slugify(sw),
      group: "software",
      label: sw,
      h1: `${sw} competitions & challenges`,
      title: `${sw} competitions & challenges ${YEAR()}`,
      what: `3D art competitions and challenges you can enter with ${sw}, including those open to any software`,
      // Events that accept any software count too: a Blender artist can enter them.
      match: (e) => matchesSoftware(e, [sw]),
      // ...but a software page needs at least one event naming it.
      specific: (e) => (e.software || "").toLowerCase().split(",").map((s) => s.trim()).includes(sw.toLowerCase()),
    });
  }

  const places = new Map();
  for (const e of events) {
    const value = e.geography || "international";
    if (!places.has(value)) places.set(value, parseGeography(value));
  }
  for (const [value, g] of places) {
    if (g.scope === "international") {
      add({
        slug: "international",
        group: "place",
        label: "International",
        h1: "International 3D art competitions",
        title: `International 3D art competitions ${YEAR()} — open worldwide`,
        what: "international 3D art competitions and events open to artists anywhere",
        match: (e) => (e.geography || "international") === "international",
      });
    } else {
      add({
        slug: slugify(g.label),
        group: "place",
        label: g.label,
        h1: `3D art competitions & events in ${g.label}`,
        title: `3D art competitions & events in ${g.label} ${YEAR()}`,
        what: `3D art competitions, challenges and conferences in ${g.label}`,
        match: (e) => e.geography === value,
      });
    }
  }

  const years = new Set(events.flatMap(yearsOf));
  for (const y of [...years].sort()) {
    add({
      slug: String(y),
      group: "year",
      label: String(y),
      h1: `3D art competitions & events in ${y}`,
      title: `3D art competitions & events ${y}`,
      what: `3D art competitions, challenges and conferences taking place in ${y}`,
      match: (e) => yearsOf(e).includes(y),
    });
  }

  for (const k of KIND_HUBS) add({ ...k, group: "kind", label: k.h1 });

  return hubs.filter((h) => !h.specific || events.some(h.specific));
}

export const GROUPS = [
  { key: "category", title: "By discipline" },
  { key: "software", title: "By software" },
  { key: "place", title: "By country or region" },
  { key: "year", title: "By year" },
  { key: "kind", title: "By kind" },
];

export const hubPath = (slug) => `/competitions/${slug}`;
// A software page also needs at least 2 events naming that software, so one
// niche tool plus a pile of "any software" events doesn't become a page.
export const isIndexable = (hub) => hub.count >= MIN_INDEXABLE && (!hub.specific || hub.specificCount >= 2);

// The hubs an event belongs to, for "More like this" links on its own page.
export function hubsForEvent(e, hubs) {
  return hubs.filter((h) => h.group !== "year" && h.match(e) && (!h.specific || h.specific(e)));
}

// Split a hub's events the same way the Timeline does: dated ones running or
// coming up (soonest first), always-open ones, and recently ended ones.
export function splitHubEvents(events) {
  const dated = events.filter((e) => DATED_EVENT_TYPES.includes(e.event_type));
  return {
    current: [...dated.filter((e) => eventPhase(e) === "running"), ...dated.filter((e) => eventPhase(e) === "upcoming")],
    always: events.filter((e) => !DATED_EVENT_TYPES.includes(e.event_type)),
    ended: dated
      .filter((e) => eventPhase(e) === "archived")
      .sort((a, b) => (effectiveEnd(b) || "").localeCompare(effectiveEnd(a) || "")),
  };
}
