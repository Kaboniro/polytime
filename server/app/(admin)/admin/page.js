import { requireAdminPage } from "@/lib/adminGuard";
import { getApprovedEvents, getCrawlerStatus, getOpenSubmissionCount, getPending } from "@/lib/queries";
import { eventPhase } from "@/lib/filters";
import AdminQueue from "@/components/AdminQueue";
import CrawlerPanel from "@/components/admin/CrawlerPanel";
import AutoRefresh from "@/components/admin/AutoRefresh";
import HeadingInfo from "@/components/HeadingInfo";

export const dynamic = "force-dynamic";

// Just the crawler's finds waiting on a decision; everything visitors send
// through the public forms goes to the Submissions tab. Anything already
// approved/rejected lives in its own resource tab (Events / Links) with
// search and a status filter — no need to duplicate it here as a
// "recently reviewed" backlog.
export default async function AdminPage() {
  await requireAdminPage();

  const pending = getPending();
  const crawler = getCrawlerStatus();
  const openSubmissions = getOpenSubmissionCount();
  const liveEvents = getApprovedEvents().filter((e) => eventPhase(e) !== "archived").length;

  // At-a-glance numbers, in the same white panel style as the public home page.
  const stats = [
    { label: "Pending events", value: pending.events.length, href: "#queue", tint: "bg-lemon" },
    { label: "Pending links", value: pending.links.length, href: "#queue", tint: "bg-lavender" },
    { label: "Open submissions", value: openSubmissions, href: "/admin/submissions", tint: "bg-pink" },
    { label: "Live on the site", value: liveEvents, href: "/admin/events", tint: "bg-mint" },
  ];

  return (
    <div>
      <AutoRefresh />
      <div className="mb-6">
        <HeadingInfo as="h1" title="Review queue">
          Events and links the crawler found, waiting for a decision. Only approved items show up on the public
          pages. Anything visitors send through the site's forms is on the Submissions tab.
        </HeadingInfo>
      </div>

      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((st) => (
          <a
            key={st.label}
            href={st.href}
            className="group flex items-center gap-4 rounded-2xl border border-neutral-800 bg-white p-5 transition-colors hover:border-neutral-700"
          >
            <span aria-hidden="true" className={`h-11 w-11 shrink-0 rounded-xl ${st.tint}`} />
            <span className="min-w-0">
              <span className="block text-[26px] font-medium leading-none tracking-tight text-ink tabular-nums">{st.value}</span>
              <span className="mt-1.5 block text-xs text-neutral-500 group-hover:text-ink">{st.label}</span>
            </span>
          </a>
        ))}
      </div>

      <div id="queue" className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div>
          <AdminQueue title="Pending events" table="events" rows={pending.events} />
          <AdminQueue title="Pending links" table="links" rows={pending.links} />
        </div>
        <aside className="lg:sticky lg:top-[calc(var(--admin-header-h)+1.5rem)]">
          <CrawlerPanel initial={crawler} />
        </aside>
      </div>
    </div>
  );
}
