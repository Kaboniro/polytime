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
    // One line always: the headers let it scroll sideways on narrow screens
    // rather than wrap, so the pinned header keeps a fixed height.
    <nav aria-label="Main" className="flex w-max items-center gap-1 text-[13px] md:mx-auto">
      {items.map((n) => {
        const exact = n.exact ?? n.href === "/";
        const active = exact ? pathname === n.href : pathname.startsWith(n.href);
        return (
          <a
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 font-black uppercase tracking-[0.06em] transition-colors md:px-4 md:py-2 ${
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
