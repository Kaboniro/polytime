"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { btnSm, emptyBox, pill } from "@/lib/ui";

const LABELS = {
  events: (r) => r.title,
  links: (r) => r.title,
};

const SUBLABELS = {
  events: (r) => [r.event_type, r.category, r.software, r.start_date, r.host].filter(Boolean).join(" · "),
  links: (r) => [r.category, r.url].filter(Boolean).join(" · "),
};

// Submitted URLs are untrusted — only link out to plain http(s) addresses,
// never javascript: or data: ones.
function safeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

function Row({ table, row }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const siteUrl = safeUrl(row.url);

  async function act(action) {
    setBusy(true);
    await fetch("/api/admin/moderate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ table, id: row.id, action }),
    });
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-neutral-800 px-4 py-3 last:border-b-0 hover:bg-neutral-900/60">
      <div className="min-w-0">
        <p className="truncate text-sm font-extrabold text-ink">{LABELS[table](row)}</p>
        <p className="text-xs text-neutral-500 truncate">{SUBLABELS[table](row)}</p>
        {row.submitted_by === "crawler" ? (
          <span className={`mt-1 ${pill} bg-cerulean/15`}>Crawler</span>
        ) : (
          row.submitted_by && <p className="text-xs text-neutral-500">from {row.submitted_by}</p>
        )}
        {row.submitter_note && <p className="text-xs italic text-neutral-500">"{row.submitter_note}"</p>}
      </div>
      <div className="flex shrink-0 flex-wrap gap-1.5">
        {siteUrl && (
          <a
            href={siteUrl}
            target="_blank"
            rel="noopener noreferrer"
            title={siteUrl}
            className={btnSm("info")}
          >
            Visit ↗
          </a>
        )}
        <a
          href={`/admin/${table}/${row.id}`}
          className={btnSm()}
        >
          Edit
        </a>
        <button
          disabled={busy}
          onClick={() => act("approve")}
          className={btnSm("go")}
        >
          Approve
        </button>
        <button
          disabled={busy}
          onClick={() => act("archive")}
          title="Set aside without approving — hidden from the site, kept in the resource tab"
          className={btnSm()}
        >
          Archive
        </button>
        <button
          disabled={busy}
          onClick={() => act("reject")}
          className={btnSm()}
        >
          Reject
        </button>
        <button
          disabled={busy}
          onClick={() => act("delete")}
          className={btnSm("danger")}
        >
          Delete
        </button>
      </div>
    </div>
  );
}

// Only ever rendered with pending rows now (see app/admin/page.js) — approved
// and rejected items live in their own resource tab instead of a read-only
// "recently reviewed" list here.
export default function AdminQueue({ title, table, rows }) {
  if (rows.length === 0) {
    return (
      <div className="mb-8">
        <h2 className="mb-2 text-[11px] font-black uppercase tracking-[0.08em] text-neutral-500">{title} · 0</h2>
        <p className={emptyBox}>Nothing here.</p>
      </div>
    );
  }
  return (
    <div className="mb-8">
      <h2 className="mb-2 text-[11px] font-black uppercase tracking-[0.08em] text-neutral-500">
        {title} · {rows.length}
      </h2>
      <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-white">
        {rows.map((r) => (
          <Row key={r.id} table={table} row={r} />
        ))}
      </div>
    </div>
  );
}
