"use client";

import { usePathname } from "next/navigation";

// Plain <a> (not next/link) on purpose — see FilterBar.js's note on why this
// site avoids client-side routing. usePathname only marks the current page.
// `onBand`: the public header's grapefruit-pink band — bold uppercase tabs,
// the current one a solid ink pill, the rest getting a faint ink wash on
// hover. Without it (the admin bar) the current tab is an orange pill.
export default function NavLinks({ items, onBand = false }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className={`flex flex-wrap items-center justify-center ${onBand ? "gap-1 text-[13px]" : "gap-1 text-sm"}`}>
      {items.map((n) => {
        const exact = n.exact ?? n.href === "/";
        const active = exact ? pathname === n.href : pathname.startsWith(n.href);
        if (onBand) {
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
        }
        return (
          <a
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full px-3 py-1.5 font-medium transition-colors ${
              active ? "bg-orange-500 text-black" : "text-neutral-300 hover:bg-neutral-800 hover:text-neutral-50"
            }`}
          >
            {n.label}
          </a>
        );
      })}
    </nav>
  );
}
