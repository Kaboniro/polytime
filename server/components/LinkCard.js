import { labelFor, LINK_CATEGORIES } from "@/lib/constants";
import { linkDomain } from "@/lib/links";

// Each link category has its own solid color, clearly different from the
// others, so a card's color says what kind of resource it is and the Links
// page can filter by it (its tabs use the same colors). The first four are the
// site palette (grapefruit pink, light sea green, cerulean, apricot cream);
// violet, leaf green and slate are complementary additions. `ink` is the text
// colour on that fill (dark or white, whichever passes 4.5:1); `edge` a deeper
// shade for the border and hover shadow. Text on the cards is always full
// strength: faded text on a solid colour falls below readable contrast.
export const LINK_COLORS = {
  community: { fill: "#c9c6f7", edge: "#b9b5f2", ink: "#1b2430" },
  tool: { fill: "#9eeedb", edge: "#86e6cf", ink: "#1b2430" },
  software: { fill: "#c4e4fa", edge: "#aed8f6", ink: "#1b2430" },
  "asset-library": { fill: "#dcf59e", edge: "#cdee82", ink: "#1b2430" },
  "3d-printing": { fill: "#f9cdb0", edge: "#f6bc96", ink: "#1b2430" },
  tutorial: { fill: "#f9c3dc", edge: "#f6aecf", ink: "#1b2430" },
  "job-board": { fill: "#f5ef93", edge: "#efe773", ink: "#1b2430" },
  other: { fill: "#e6eaef", edge: "#d7dde4", ink: "#1b2430" },
};

export const linkColor = (category) => LINK_COLORS[category] || LINK_COLORS.other;

// A flat pastel card, styled like the event cards (components/EventTile.js).
export default function LinkCard({ l }) {
  const c = linkColor(l.category);
  const domain = linkDomain(l.url);
  return (
    <a
      href={l.url}
      target="_blank"
      rel="noopener noreferrer"
      style={{ "--card-fill": c.fill, "--card-edge": c.edge, color: c.ink }}
      className="group relative flex min-h-[220px] flex-col overflow-hidden rounded-2xl bg-[var(--card-fill)] p-4 no-underline"
    >
      <span aria-hidden="true" className="pointer-events-none absolute -right-6 -top-6 flex gap-1.5 opacity-60">
        <span className="mt-6 h-20 w-12 rounded-full bg-white/60" />
        <span className="h-24 w-24 rounded-full bg-white/50" />
      </span>
      <span className="relative inline-flex w-fit rounded-md bg-white px-2 py-0.5 text-[11px] font-medium">
        {labelFor(LINK_CATEGORIES, l.category)}
      </span>
      <div className="relative mt-4 flex items-center gap-2.5">
        {/* The site's own icon, served from our server (app/api/link-icon). */}
        <img
          src={`/api/link-icon/${domain}?c=${encodeURIComponent(c.edge)}`}
          alt=""
          width={28}
          height={28}
          loading="lazy"
          decoding="async"
          className="h-7 w-7 shrink-0 rounded-md bg-white object-contain p-0.5"
        />
        <h3 className="min-w-0 text-[17px] font-medium leading-snug tracking-tight">{l.title}</h3>
      </div>
      {l.description && <p className="relative mt-2 line-clamp-3 text-[13px] leading-relaxed opacity-75">{l.description}</p>}
      <span className="relative mt-auto flex items-center gap-3 rounded-xl bg-white p-2.5 pl-3 pt-2.5">
        <span className="min-w-0 flex-1 truncate text-[13px]">{domain}</span>
        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-700 transition-colors group-hover:border-ink group-hover:bg-ink group-hover:text-white"
        >
          ↗
        </span>
      </span>
    </a>
  );
}
