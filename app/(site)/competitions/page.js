import JsonLd from "@/components/JsonLd";
import PageHeader from "@/components/PageHeader";
import { GROUPS, buildHubs, hubPath } from "@/lib/landing";
import { getApprovedEvents } from "@/lib/queries";
import { breadcrumbJsonLd } from "@/lib/seo";
import { absoluteUrl, SITE_NAME } from "@/lib/site";
import { eyebrow, panel } from "@/lib/ui";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Browse 3D art competitions by discipline, software, country and year",
  description:
    "Every 3D art competition, challenge and conference on PolyTime, grouped by discipline (character art, archviz, game art…), software (Blender, ZBrush, Maya…), country, year and kind.",
  alternates: { canonical: "/competitions" },
};

// The index of every landing page (lib/landing.js), grouped. Its job is as
// much internal linking as navigation: one crawlable page that reaches every hub.
export default function BrowsePage() {
  const hubs = buildHubs(getApprovedEvents());

  const ld = [
    breadcrumbJsonLd([
      { name: "Events", path: "/" },
      { name: "Browse", path: "/competitions" },
    ]),
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "Browse 3D art competitions",
      url: absoluteUrl("/competitions"),
      isPartOf: { "@type": "WebSite", name: SITE_NAME, url: absoluteUrl("/") },
      hasPart: hubs.map((h) => ({ "@type": "CollectionPage", name: h.h1, url: absoluteUrl(hubPath(h.slug)) })),
    },
  ];

  return (
    <div>
      <JsonLd data={ld} />
      <PageHeader
        title="Browse 3D art competitions"
        description="Every competition, challenge and conference on PolyTime, grouped by discipline, software, place, year and kind."
      />
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {GROUPS.map((g) => {
          const list = hubs.filter((h) => h.group === g.key).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
          if (list.length === 0) return null;
          return (
            <section key={g.key} aria-labelledby={`g-${g.key}`} className={`p-5 ${panel}`}>
              <h2 id={`g-${g.key}`} className={`mb-3 ${eyebrow}`}>
                {g.title}
              </h2>
              <ul className="divide-y divide-neutral-800">
                {list.map((h) => (
                  <li key={h.slug}>
                    <a href={hubPath(h.slug)} className="flex items-baseline justify-between gap-3 py-2 text-sm font-bold text-neutral-200 hover:text-ink hover:underline">
                      <span>{h.h1}</span>
                      <span className="text-xs tabular-nums text-neutral-500">{h.count}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
