import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/adminGuard";
import { getResource } from "@/lib/resources";
import { listAll } from "@/lib/adminQueries";
import { eventImageSrc } from "@/lib/eventImages";
import { rowImage } from "@/lib/eventRows";
import { eventPhase } from "@/lib/filters";
import ResourceTable from "@/components/admin/ResourceTable";
import HeadingInfo from "@/components/HeadingInfo";

export const dynamic = "force-dynamic";

export default async function AdminResourcePage({ params }) {
  await requireAdminPage();
  const { table } = await params;
  const resource = getResource(table);
  if (!resource) notFound();

  // Approved events carry their site's stored share picture (lib/eventImages.js),
  // shown faded behind the row as on the public Timeline. Unapproved rows are
  // never fetched: nothing is downloaded for a submission nobody has reviewed.
  const rows = listAll(table).map((r) =>
    table === "events" && r.status === "approved" ? { ...r, _image: rowImage(eventImageSrc(r), eventPhase(r) === "archived") } : r
  );

  // Participants lives as a plain column on events (see lib/resources.js),
  // not a separate resource — this one-line total is the only aggregate
  // treatment it gets, so tracking it doesn't need its own tab/page.
  let participantsNote = null;
  if (table === "events") {
    const tracked = rows.filter((r) => r.participants != null);
    if (tracked.length > 0) {
      const total = tracked.reduce((sum, r) => sum + r.participants, 0);
      participantsNote = `${total.toLocaleString()} total participants across ${tracked.length} of ${rows.length} events with a count entered.`;
    }
  }

  return (
    <div>
      <div className="mb-6 border-b border-neutral-800 pb-4">
        <HeadingInfo as="h1" title={resource.plural}>
          Everything in the database, whatever its status. Only approved rows appear on the public site.
        </HeadingInfo>
        {participantsNote && <p className="mt-1 text-sm font-semibold text-neutral-500">{participantsNote}</p>}
      </div>
      <ResourceTable table={table} resource={resource} rows={rows} />
    </div>
  );
}
