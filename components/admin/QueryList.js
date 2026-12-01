"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { QUERY_KINDS, labelFor } from "@/lib/constants";
import { btnSm, emptyBox, pill, textLink } from "@/lib/ui";

// Palette pills with ink text, like the public status pills.
const KIND_TONE = {
  removal: "bg-band/25",
  correction: "bg-apricot",
  question: "bg-cerulean/15",
  other: "bg-neutral-800",
};

// One Query-form message. `tag`: an extra label shown before the kind (the
// Submissions tab's Event / Link / Query tag).
export function QueryItem({ q, tag = null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function act(action) {
    if (action === "delete" && !window.confirm("Delete this message? This can't be undone.")) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/queries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: q.id, action }),
      });
      if (!res.ok) throw new Error();
      router.refresh();
    } catch {
      setError("Couldn't save that change. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const resolved = q.status === "resolved";
  const btn = btnSm();

  return (
    <li className={`rounded-2xl border border-neutral-800 bg-white p-4 ${resolved ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {tag}
          <span className={`${pill} ${KIND_TONE[q.kind] || KIND_TONE.other}`}>
            {labelFor(QUERY_KINDS, q.kind)}
          </span>
          {resolved && <span className={`ml-2 ${pill} bg-go-wash`}>Resolved</span>}
          <h3 className="mt-1.5 font-black text-ink">{q.subject}</h3>
          <p className="text-xs text-neutral-500">{q.created_at} (UTC)</p>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <button type="button" disabled={busy} onClick={() => act(resolved ? "reopen" : "resolve")} className={btn}>
            {resolved ? "Reopen" : "Mark resolved"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => act("delete")}
            className={btnSm("danger")}
          >
            Delete
          </button>
        </div>
      </div>

      <p className="mt-3 whitespace-pre-line text-sm text-neutral-200">{q.message}</p>

      <dl className="mt-3 space-y-1 text-xs text-neutral-400">
        {q.page_url && (
          <div className="flex gap-2">
            <dt className="text-neutral-500">About</dt>
            <dd className="min-w-0 truncate">
              <a href={q.page_url} target="_blank" rel="noopener noreferrer" className={textLink}>
                {q.page_url}
              </a>
            </dd>
          </div>
        )}
        <div className="flex gap-2">
          <dt className="text-neutral-500">Reply to</dt>
          <dd>
            {q.contact ? (
              <a
                href={`mailto:${q.contact}?subject=${encodeURIComponent("Re: " + q.subject)}`}
                className={textLink}
              >
                {q.contact}
              </a>
            ) : (
              <span className="text-neutral-500">no contact given</span>
            )}
          </dd>
        </div>
      </dl>
      {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
    </li>
  );
}

export default function QueryList({ queries }) {
  if (queries.length === 0) {
    return (
      <div className={emptyBox}>
        No messages yet.
      </div>
    );
  }
  return (
    <ul className="space-y-3">
      {queries.map((q) => (
        <QueryItem key={q.id} q={q} />
      ))}
    </ul>
  );
}
