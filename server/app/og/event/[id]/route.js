import { ImageResponse } from "next/og";
import { EVENT_CATEGORIES, labelFor } from "@/lib/constants";
import { fmtDateRange, fmtDate } from "@/lib/dates";
import { daysUntil, eventStatus } from "@/lib/eventStatus";
import { geographyLabel } from "@/lib/geography";
import { getApprovedEventById } from "@/lib/queries";

// The 1200x630 share image for one event (search previews, Slack, Discord,
// X, Facebook): its status, title, dates and where, in the site palette.
// Served at a stable URL (/og/event/<id>) so the event page's metadata and
// its schema.org Event can both point at it.

const SIZE = { width: 1200, height: 630 };

// Status pill colours: the same palette tones as components/StatusPill.js,
// as solid fills (an image has no translucency to blend over).
const TONE = {
  open: { bg: "#cdf1ff", fg: "#13293d" },
  live: { bg: "#c6edee", fg: "#13293d" },
  soon: { bg: "#dfecea", fg: "#13293d" },
  ended: { bg: "#e3e3e3", fg: "#3d3d3d" },
  ongoing: { bg: "#c6edee", fg: "#13293d" },
  rolling: { bg: "#bcd9ed", fg: "#13293d" },
};

// Fonts come from Google Fonts' text-subset API: only the glyphs this image
// uses, so even a CJK font is a few KB. With no browser User-Agent, Google
// serves TrueType, which the image renderer needs (it can't read WOFF2).
async function googleFont(family, weight, text) {
  const css = await (
    await fetch(`https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@${weight}&text=${encodeURIComponent(text)}`, {
      signal: AbortSignal.timeout(5000),
    })
  ).text();
  const src = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
  if (!src) throw new Error(`no font file for ${family}`);
  return (await fetch(src, { signal: AbortSignal.timeout(5000) })).arrayBuffer();
}

// Titles are often Korean, Japanese or Chinese (the crawler keeps them in
// their own language), which DM Sans can't draw: add the matching Noto Sans.
function cjkFamily(text) {
  if (/[぀-ヿ]/.test(text)) return "Noto Sans JP";
  if (/[가-힯ᄀ-ᇿ]/.test(text)) return "Noto Sans KR";
  if (/[一-鿿]/.test(text)) return "Noto Sans TC";
  return null;
}

async function loadFonts(heavy, regular) {
  const all = heavy + regular;
  const wanted = [
    ["DM Sans", 700, heavy],
    ["DM Sans", 500, regular],
  ];
  const cjk = cjkFamily(all);
  if (cjk) wanted.push([cjk, 700, all]);
  const loaded = await Promise.allSettled(wanted.map(([f, w, t]) => googleFont(f, w, t)));
  // A font that fails to load is left out: the built-in font still draws Latin text.
  return loaded.flatMap((r, i) => (r.status === "fulfilled" ? [{ name: wanted[i][0], data: r.value, weight: wanted[i][1], style: "normal" }] : []));
}

function Logo() {
  return (
    <svg width="54" height="54" viewBox="0 0 64 64">
      <polygon points="32,32 32,3 57,17.5" fill="#eda100" />
      <polygon points="32,32 57,17.5 57,46.5" fill="#eb6834" />
      <polygon points="32,32 57,46.5 32,61" fill="#e34948" />
      <polygon points="32,32 32,61 7,46.5" fill="#4a3aa7" />
      <polygon points="32,32 7,46.5 7,17.5" fill="#2a78d6" />
      <polygon points="32,32 7,17.5 32,3" fill="#1baf7a" />
      <polygon points="32,3 57,17.5 57,46.5 32,61 7,46.5 7,17.5" fill="none" stroke="#1f2933" strokeWidth="3" />
      <circle cx="32" cy="32" r="12" fill="#ffffff" stroke="#1f2933" strokeWidth="2.5" />
      <path d="M32 32V24M32 32l6 4" stroke="#1f2933" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export async function GET(_req, ctx) {
  const { id } = await ctx.params;
  const e = getApprovedEventById(id);
  if (!e) return new Response("Not found", { status: 404 });

  const status = eventStatus(e);
  const tone = TONE[status.tone];
  const when =
    fmtDateRange(e.start_date, e.end_date) ||
    (e.event_type === "rolling" ? "Recurring — new rounds regularly" : e.event_type === "ongoing" ? "Ongoing — join any time" : "Dates to be announced");
  // Only a deadline that's still open is worth showing.
  const deadline = daysUntil(e.submission_deadline) >= 0 ? `Deadline ${fmtDate(e.submission_deadline)}` : null;
  const facts = [labelFor(EVENT_CATEGORIES, e.category), geographyLabel(e.geography), e.host].filter(Boolean).join("  ·  ");
  const title = e.title.length > 110 ? `${e.title.slice(0, 107).trimEnd()}…` : e.title;
  const titleSize = title.length > 70 ? 50 : title.length > 40 ? 60 : 72;

  const heavy = `PolyTime${status.label.toUpperCase()}${title}`;
  const regular = `3D art events${when}${deadline || ""}${facts}polytime.online`;
  const fonts = await loadFonts(heavy, regular);
  const family = fonts.map((f) => f.name).filter((n, i, a) => a.indexOf(n) === i).join(", ") || "sans-serif";

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#ffffff", fontFamily: family, color: "#13293d" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 104, padding: "0 56px", background: "#cdf1ff" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <Logo />
            <div style={{ marginLeft: 16, fontSize: 40, fontWeight: 700 }}>PolyTime</div>
          </div>
          <div style={{ fontSize: 26, fontWeight: 500 }}>3D art events</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "44px 56px 0" }}>
          <div style={{ display: "flex" }}>
            <div style={{ display: "flex", padding: "8px 20px", borderRadius: 999, background: tone.bg, color: tone.fg, fontSize: 24, fontWeight: 700, letterSpacing: 1.5 }}>
              {status.label.toUpperCase()}
            </div>
          </div>
          <div style={{ display: "flex", marginTop: 26, fontSize: titleSize, fontWeight: 700, lineHeight: 1.08, letterSpacing: -1 }}>{title}</div>
          <div style={{ display: "flex", marginTop: "auto", fontSize: 34, fontWeight: 500 }}>
            {when}
            {deadline && <span style={{ marginLeft: 24, color: "#b4243f" }}>{deadline}</span>}
          </div>
          <div style={{ display: "flex", marginTop: 10, marginBottom: 36, fontSize: 26, fontWeight: 500, color: "#5e5e5e" }}>{facts}</div>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", height: 56, padding: "0 56px", background: "#bcd9ed", color: "#13293d", fontSize: 24, fontWeight: 500 }}>
          polytime.online
        </div>
      </div>
    ),
    {
      ...SIZE,
      fonts,
      headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" },
    }
  );
}
