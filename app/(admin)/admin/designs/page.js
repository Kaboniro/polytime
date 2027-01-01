import { requireAdminPage } from "@/lib/adminGuard";
import { OCCASION_NAMES, upcomingOccasions } from "@/lib/festive-calendar";
import HeadingInfo from "@/components/HeadingInfo";
import DesignPreview from "@/components/admin/DesignPreview";

export const dynamic = "force-dynamic";

const DAY = 86400000;
const fmt = (d, opts) => d.toLocaleDateString("en-GB", opts);

function dates({ start, end }) {
  if (!start) return "Not scheduled";
  const year = { day: "numeric", month: "short", year: "numeric" };
  if (+start === +end) return fmt(start, year);
  return `${fmt(start, start.getMonth() === end.getMonth() ? { day: "numeric" } : { day: "numeric", month: "short" })} – ${fmt(end, year)}`;
}

// Every seasonal design, shown on the real public pages without waiting for
// its date. Nothing here changes what visitors see.
export default async function DesignsPage({ searchParams }) {
  await requireAdminPage();
  const sp = await searchParams;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  const items = upcomingOccasions(now).map((o) => {
    const days = o.start ? Math.round((o.start - today) / DAY) : null;
    return { id: o.id, name: OCCASION_NAMES[o.id], dates: dates(o), when: days === null ? "" : days <= 0 ? "On now" : days === 1 ? "Tomorrow" : `In ${days} days` };
  });

  return (
    <div>
      <div className="mb-6">
        <HeadingInfo as="h1" title="Designs">
          The seasonal designs switch on by themselves on the dates shown. Pick one to see it on the public site now.
          This is only a preview: visitors keep seeing the normal site, and it isn&apos;t counted in Activity.
        </HeadingInfo>
      </div>
      <DesignPreview items={items} initial={items.some((i) => i.id === sp?.design) ? sp.design : items[0].id} />
    </div>
  );
}
