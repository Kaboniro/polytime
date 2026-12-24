"use client";

import { useState } from "react";

const SIZE = {
  h1: "text-[28px] font-medium tracking-tight text-ink",
  h2: "text-[15px] font-medium text-ink",
};

// A heading with its explanatory text collapsed behind an "i" toggle instead
// of always shown — same pattern as the "i" in GanttChart's and WinnerCard's
// modals: a page opens on the heading alone, description on demand.
export default function HeadingInfo({ as = "h1", title, children, className = "" }) {
  const [open, setOpen] = useState(false);
  const Tag = as;

  if (!children) {
    return <Tag className={`${SIZE[as] || SIZE.h1} ${className}`}>{title}</Tag>;
  }

  return (
    <div className={className}>
      <div className="flex items-center gap-2">
        <Tag className={SIZE[as] || SIZE.h1}>{title}</Tag>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label={open ? "Hide description" : "Show description"}
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-black italic transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${open ? "border-ink bg-ink text-white" : "border-neutral-700 bg-white text-neutral-400 hover:border-ink hover:text-ink"}`}
        >
          i
        </button>
      </div>
      {open && <div className="mt-2 max-w-2xl space-y-3 text-sm font-semibold text-neutral-400">{children}</div>}
    </div>
  );
}
