"use client";

import { usePathname } from "next/navigation";

// Plain <a> (not next/link) on purpose — see FilterBar.js's note on why this
// site avoids client-side routing. usePathname only marks the current page.
// Both headers (public and admin) sit on the grapefruit-pink band: bold
// uppercase tabs, the current one a solid ink pill, the rest getting a faint
// ink wash on hover.
export default function NavLinks({ items }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-wrap items-center justify-center gap-1 text-[13px]">
      {items.map((n) => {
        const exact = n.exact ?? n.href === "/";
        const active = exact ? pathname === n.href : pathname.startsWith(n.href);
        return (
          <a
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full px-4 py-2 font-black uppercase tracking-[0.06em] transition-colors ${
              active ? "bg-ink text-white" : "text-ink hover:bg-ink/10"
            }`}
          >
            {n.label}
          </a>
        );
      })}
    </nav>
  );
}
