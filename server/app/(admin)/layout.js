import { Nunito } from "next/font/google";
import "../globals.css";
// GeoIcon renders real flag SVGs (see app/(site)/layout.js's note) and is
// also used here — the Events admin table and the Activity page's location
// table both show a country flag next to geography values.
import "flag-icons/css/flag-icons.min.css";
import { cookies } from "next/headers";
import { isAdminRequest } from "@/lib/auth";
import LogoutClient from "@/components/LogoutClient";
import NavLinks from "@/components/NavLinks";
import { HexClockLogo } from "@/components/polytime-ui";

const ADMIN_NAV = [
  { href: "/admin", label: "Review queue", exact: true },
  { href: "/admin/events", label: "Events" },
  { href: "/admin/links", label: "Links" },
  { href: "/admin/submissions", label: "Submissions" },
  { href: "/admin/activity", label: "Activity" },
];

// Same font as the public site (app/(site)/layout.js) — one typeface site-
// wide, not just on the public pages.
const nunito = Nunito({ subsets: ["latin"], variable: "--font-sans-ui", display: "swap" });

export const metadata = {
  title: "Admin — PolyTime",
  // Never indexed, and not followed: this whole area is private.
  robots: { index: false, follow: false },
};

// A separate root layout from app/(site)/layout.js (see that file's note) —
// no public nav, footer, or cookie banner here, just this panel. The login
// page renders inside this same shell before a session exists, so the top
// bar is the only thing shown unconditionally; everything nav-related below
// it only appears once isAdminRequest confirms a real session, not just
// because the visitor is somewhere under /admin.
export default async function AdminLayout({ children }) {
  const cookieStore = await cookies();
  const authed = isAdminRequest(cookieStore);

  return (
    <html lang="en" className={nunito.variable}>
      <body className="min-h-screen bg-neutral-950 text-neutral-100 antialiased">
        {/* The same grapefruit-pink band as the public header, so the panel
            reads as part of the same site; the ink "Admin" tag marks where
            you are. Pinned to the top while scrolling: one 72px row from xl
            up, and below that logo + actions on the first row with the tabs
            under them (scrolling sideways if they don't fit). Its height is
            --admin-header-h (app/globals.css) — keep the two in step. */}
        <header className="sticky top-0 z-40 bg-band text-ink shadow-[0_1px_0_rgb(0_0_0_/_0.08)]">
          <div className="mx-auto grid max-w-[1760px] grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:px-8 xl:h-[72px] xl:grid-cols-[1fr_auto_1fr] xl:gap-x-4 xl:py-0">
            <a href={authed ? "/admin" : "/"} className="flex items-center gap-2 text-xl font-black tracking-tight">
              <HexClockLogo size={28} />
              PolyTime
              <span className="rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-black uppercase tracking-[0.08em] text-white">Admin</span>
            </a>
            {authed && (
              <div className="col-span-2 -mx-4 [overflow-x:auto] px-4 max-xl:order-last xl:col-span-1 xl:mx-0 xl:[overflow-x:visible] xl:px-0">
                <NavLinks items={ADMIN_NAV} />
              </div>
            )}
            <div className="flex items-center gap-1 justify-self-end">
              <a href="/" className="whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-extrabold text-ink transition-colors hover:bg-ink/10">
                <span className="sm:hidden">Site</span>
                <span className="max-sm:hidden">Public site</span> ↗
              </a>
              {authed && <LogoutClient />}
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1760px] px-4 pt-8 pb-16 sm:px-8">{children}</main>
      </body>
    </html>
  );
}
