"use client";

import { usePathname } from "next/navigation";

// Plain <a> (not next/link) on purpose — see FilterBar.js's note on why this
// site avoids client-side routing. usePathname only marks the current page.
// Plain text tabs; the current one is teal with a teal underline.
export default function NavLinks({ items }) {
  const pathname = usePathname();
  return (
    // One line always: the headers let it scroll sideways on narrow screens
    // rather than wrap, so the pinned header keeps a fixed height.
    <nav aria-label="Main" className="flex w-max items-center gap-1 text-sm">
      {items.map((n) => {
        const exact = n.exact ?? n.href === "/";
        const active = exact ? pathname === n.href : pathname.startsWith(n.href);
        return (
          <a
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={`relative whitespace-nowrap px-3 py-3 transition-colors md:py-[26px] ${
              active
                ? "font-medium text-teal-ink after:absolute after:inset-x-3 after:bottom-0 after:h-[2px] after:bg-teal"
                : "text-neutral-500 hover:text-ink"
            }`}
          >
            {n.label}
          </a>
        );
      })}
    </nav>
  );
}
