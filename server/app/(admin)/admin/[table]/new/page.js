import { notFound } from "next/navigation";
import { requireAdminPage } from "@/lib/adminGuard";
import { emptyValues, getResource } from "@/lib/resources";
import ResourceForm from "@/components/admin/ResourceForm";

export const dynamic = "force-dynamic";

export default async function NewResourcePage({ params }) {
  await requireAdminPage();
  const { table } = await params;
  const resource = getResource(table);
  if (!resource) notFound();

  return (
    <div>
      <div className="mb-6 border-b border-neutral-800 pb-4">
        <a href={`/admin/${table}`} className="text-xs font-bold text-neutral-500 hover:text-ink hover:underline">
          ← {resource.plural}
        </a>
        <h1 className="mt-1 text-2xl font-black tracking-tight text-ink">New {resource.singular}</h1>
        <p className="mt-1 text-sm font-semibold text-neutral-400">
          Added as Approved by default, so it goes live immediately. Set Status to Pending to keep it hidden.
        </p>
      </div>
      <ResourceForm table={table} resource={resource} initial={emptyValues(resource)} />
    </div>
  );
}
