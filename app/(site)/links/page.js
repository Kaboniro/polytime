import LinkCard, { linkColor } from "@/components/LinkCard";
import PageHeader from "@/components/PageHeader";
import Pagination from "@/components/Pagination";
import { EmptyState } from "@/components/polytime-ui";
import { eyebrow } from "@/lib/ui";
import { pickOption } from "@/lib/filters";
import { LINK_CATEGORIES } from "@/lib/constants";
import { getApprovedLinks } from "@/lib/queries";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Useful links for 3D artists",
  description: "Communities, tools, plugins, asset libraries and tutorials worth knowing about, curated for 3D artists.",
  alternates: { canonical: "/links" },
};

const PAGE_SIZE = 25;

// Short names for the category list; the full labels (LINK_CATEGORIES) stay on the cards.
const TAB_LABEL = {
  community: "Community",
  tool: "Tools & plugins",
  software: "Software",
  "asset-library": "Asset libraries",
  "3d-printing": "3D printing",
  tutorial: "Tutorials",
  "job-board": "Jobs",
  other: "Other",
};
const ORDER = Object.fromEntries(LINK_CATEGORIES.map((c, i) => [c.value, i]));

// One entry per category, marked with that category's card colour, so
// "filter by colour" and "filter by category" are the same click. Plain links,
// like the rest of the site's filters (see FilterBar.js on why there's no
// client-side routing). A side panel from xl up, like the Timeline's filters;
// wrapping pills above the cards on smaller screens.
function CategoryNav({ category, counts, total }) {
  const tabs = [
    { value: "all", label: "All links", count: total },
    ...LINK_CATEGORIES.map((c) => ({ value: c.value, label: TAB_LABEL[c.value] || c.label, count: counts[c.value] || 0 })),
  ];
  return (
    <nav aria-label="Link categories" className="flex flex-wrap gap-1.5 xl:flex-col xl:flex-nowrap xl:gap-0.5">
      {tabs.map((t) => {
        const active = t.value === category;
        const dot = t.value === "all" ? "var(--color-ink)" : linkColor(t.value).fill;
        return (
          <a
            key={t.value}
            href={t.value === "all" ? "/links" : `/links?category=${t.value}`}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-[13px] transition-colors xl:border-transparent ${
              active
                ? "border-ink bg-white font-extrabold text-ink shadow-sm"
                : "border-neutral-800 bg-white font-semibold text-neutral-200 hover:text-ink xl:bg-transparent xl:hover:bg-white/70"
            } ${t.count === 0 && !active ? "opacity-50" : ""}`}
          >
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: dot }} aria-hidden="true" />
            <span className="flex-1">{t.label}</span>
            <span className="text-xs font-bold tabular-nums text-neutral-500">{t.count}</span>
          </a>
        );
      })}
    </nav>
  );
}

export default async function LinksPage({ searchParams }) {
  const sp = await searchParams;
  const category = pickOption(sp?.category, LINK_CATEGORIES);
  const pageNum = Math.max(1, parseInt(sp?.page, 10) || 1);
  // Everything once: the list needs every category's count. "All" is grouped by
  // category in list order (so same-colored cards sit together), then by title.
  const everything = getApprovedLinks();
  const counts = {};
  for (const l of everything) counts[l.category] = (counts[l.category] || 0) + 1;
  const allLinks =
    category === "all"
      ? [...everything].sort((a, b) => (ORDER[a.category] ?? 99) - (ORDER[b.category] ?? 99) || a.title.localeCompare(b.title))
      : everything.filter((l) => l.category === category);

  const totalPages = Math.max(1, Math.ceil(allLinks.length / PAGE_SIZE));
  const page = Math.min(pageNum, totalPages);
  const links = allLinks.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // Plain serializable data, not a function — a Server Component can't hand
  // a function prop to Pagination (a Client Component) at all.
  const pageQuery = {};
  if (category !== "all") pageQuery.category = category;

  return (
    <div>
      <PageHeader title="Useful links" description="Communities, tools, asset libraries and tutorials worth knowing about." />

      <div className="xl:grid xl:grid-cols-[264px_minmax(0,1fr)] xl:gap-6">
        <aside className="mb-5 xl:mb-0">
          <div className="xl:sticky xl:top-[calc(var(--site-header-h)+1.5rem)] xl:rounded-2xl xl:border xl:border-neutral-800 xl:bg-neutral-900 xl:p-3">
            <h2 className={`mb-2 hidden px-3 pt-1 xl:block ${eyebrow}`}>Categories</h2>
            <CategoryNav category={category} counts={counts} total={everything.length} />
          </div>
        </aside>

        <div className="min-w-0">
          {allLinks.length === 0 ? (
            <EmptyState>
              Nothing listed yet.{" "}
              <a href="/submit" className="text-orange-400 hover:underline">
                Suggest one.
              </a>
            </EmptyState>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {links.map((l) => (
                  <LinkCard key={l.id} l={l} />
                ))}
              </div>
              <Pagination page={page} totalPages={totalPages} basePath="/links" query={pageQuery} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
