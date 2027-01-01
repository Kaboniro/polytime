// Which occasion (if any) the site is dressed up for on a given date.
// Pure date logic, no DOM: components/Festive.js draws Christmas and New Year;
// components/FestiveScenes.js holds each occasion's layout and greeting.
//
// Moveable dates are worked out, not typed in, except Diwali (see below).

const DAY = 86400000;
// Dates are compared as whole days, in the visitor's own calendar date.
const day = (y, m, d) => Date.UTC(y, m - 1, d);

// Nth given weekday of a month (0 = Sunday).
function nthWeekday(y, m, weekday, n) {
  const first = new Date(day(y, m, 1)).getUTCDay();
  return day(y, m, 1 + ((weekday - first + 7) % 7) + (n - 1) * 7);
}

// Western Easter Sunday (the "anonymous Gregorian" computus).
export function easterSunday(y) {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  return day(y, month, ((h + l - 7 * m + 114) % 31) + 1);
}

// Islamic month and day, from the browser's own Umm al-Qura calendar. Kenya
// goes by moon sighting, which can land a day later, so both Eids stay up for
// three days.
let islamicFmt;
function islamic(t) {
  try {
    islamicFmt ??= new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { month: "numeric", day: "numeric", timeZone: "UTC" });
    if (islamicFmt.resolvedOptions().calendar !== "islamic-umalqura") return null;
    const p = Object.fromEntries(islamicFmt.formatToParts(t).map((x) => [x.type, Number(x.value)]));
    return { m: p.month, d: p.day };
  } catch {
    return null;
  }
}

// Diwali follows the Hindu lunisolar calendar, which browsers don't compute.
// Add a line here for later years; with no line it is simply skipped.
const DIWALI = { 2027: [10, 29], 2028: [10, 17], 2029: [11, 5], 2030: [10, 26], 2031: [11, 14], 2032: [11, 2] };

// First match wins, so single days sit above the longer seasons they fall in
// (Jamhuri Day interrupts Christmas, Diwali interrupts Halloween week).
// Each test gets the day `t` and its year; `within` is days before/after.
const within = (t, date, before, after = 0) => t >= date - before * DAY && t <= date + after * DAY;

const RULES = [
  ["newyear", (t, y) => within(t, day(y, 1, 1), 0, 6)],
  ["eidfitr", (t) => { const i = islamic(t); return !!i && i.m === 10 && i.d <= 3; }],
  ["eidadha", (t) => { const i = islamic(t); return !!i && i.m === 12 && i.d >= 10 && i.d <= 12; }],
  ["jamhuri", (t, y) => within(t, day(y, 12, 12), 1)],
  ["mashujaa", (t, y) => within(t, day(y, 10, 20), 1)],
  ["mazingira", (t, y) => within(t, day(y, 10, 10), 1)],
  ["madaraka", (t, y) => within(t, day(y, 6, 1), 1)],
  ["labour", (t, y) => within(t, day(y, 5, 1), 1)],
  ["diwali", (t, y) => !!DIWALI[y] && within(t, day(y, ...DIWALI[y]), 1)],
  ["easter", (t, y) => within(t, easterSunday(y), 3, 1)], // Thursday to Easter Monday
  ["womensday", (t, y) => within(t, day(y, 3, 8), 0)],
  ["artday", (t, y) => within(t, day(y, 4, 15), 0)],
  ["earthday", (t, y) => within(t, day(y, 4, 22), 0)],
  ["africaday", (t, y) => within(t, day(y, 5, 25), 0)],
  ["mothersday", (t, y) => within(t, nthWeekday(y, 5, 0, 2), 3)],
  ["fathersday", (t, y) => within(t, nthWeekday(y, 6, 0, 3), 3)],
  ["valentines", (t, y) => within(t, day(y, 2, 14), 6)],
  ["halloween", (t, y) => within(t, day(y, 10, 31), 6)],
  ["christmas", (t, y) => within(t, day(y, 12, 1), 0, 30)],
];

export const OCCASIONS = RULES.map(([id]) => id);

export function occasionOn(date) {
  const y = date.getFullYear();
  const t = day(y, date.getMonth() + 1, date.getDate());
  return RULES.find(([, test]) => test(t, y))?.[0] ?? null;
}

export const OCCASION_NAMES = {
  newyear: "New Year",
  eidfitr: "Eid al-Fitr",
  eidadha: "Eid al-Adha",
  jamhuri: "Jamhuri Day",
  mashujaa: "Mashujaa Day",
  mazingira: "Mazingira Day",
  madaraka: "Madaraka Day",
  labour: "Labour Day",
  diwali: "Diwali",
  easter: "Easter",
  womensday: "Women's Day",
  artday: "World Art Day",
  earthday: "Earth Day",
  africaday: "Africa Day",
  mothersday: "Mother's Day",
  fathersday: "Father's Day",
  valentines: "Valentine's Day",
  halloween: "Halloween",
  christmas: "Christmas",
};

// When each occasion is next on the site (or on now), soonest first, as
// { id, start, end } with Dates at midday. An occasion interrupted by another
// (Christmas by Jamhuri Day) counts as one run.
export function upcomingOccasions(from) {
  const runs = {};
  const at = (i) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, 12);
  const today = at(0);
  for (let i = -31; i <= 800; i++) {
    const d = at(i);
    const id = occasionOn(d);
    if (!id) continue;
    const list = (runs[id] ??= []);
    const last = list[list.length - 1];
    if (last && d - last.end < 5 * DAY) last.end = d;
    else list.push({ id, start: d, end: d });
  }
  return OCCASIONS.map((id) => runs[id]?.find((r) => r.end >= today) ?? { id, start: null, end: null }).sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity));
}
