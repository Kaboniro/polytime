import { cookies, headers } from "next/headers";
import { Nunito } from "next/font/google";
import "../globals.css";
// Real flag SVGs for the Geography column/filter (see lib/geography.js) —
// not Unicode flag emoji, which Windows renders as bare two-letter text
// instead of a flag picture. Next.js resolves this package's stylesheet and
// the flag images its rules reference into the build automatically, the
// same as importing any other third-party CSS. MIT licensed:
// https://github.com/lipis/flag-icons
import "flag-icons/css/flag-icons.min.css";
import { recordPageView } from "@/lib/analytics";
import { isAdminRequest } from "@/lib/auth";
import CookieConsent from "@/components/CookieConsent";
import JsonLd from "@/components/JsonLd";
import { websiteJsonLd } from "@/lib/seo";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, siteUrl } from "@/lib/site";
import CookiePrefsLink from "@/components/CookiePrefsLink";
import NavLinks from "@/components/NavLinks";
import { HexClockLogo } from "@/components/polytime-ui";

// Warm, rounded, still very legible at small sizes — pairs with the
// rounded-corner "playful" accents (components/polytime-ui) and the new
// palette better than a plain system sans would. Wired to --font-sans-ui,
// which app/globals.css's body rule and @theme inline block both read.
const nunito = Nunito({ subsets: ["latin"], variable: "--font-sans-ui", display: "swap" });

// Search engine ownership checks, as <meta> tags on every public page. Set
// only the ones you use in .env.production (the values aren't secret: they
// appear in the page). Google can also verify by DNS instead.
const env = (k) => process.env[k] || undefined;
const verification = {
  google: env("GOOGLE_SITE_VERIFICATION"),
  yandex: env("YANDEX_SITE_VERIFICATION"),
  other: Object.fromEntries(
    [
      ["msvalidate.01", env("BING_SITE_VERIFICATION")],
      ["naver-site-verification", env("NAVER_SITE_VERIFICATION")],
    ].filter(([, v]) => v)
  ),
};

export const metadata = {
  metadataBase: new URL(siteUrl()),
  verification,
  title: { default: `${SITE_NAME} — ${SITE_TAGLINE}`, template: `%s — ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: SITE_NAME, locale: "en_US", title: `${SITE_NAME} — ${SITE_TAGLINE}`, description: SITE_DESCRIPTION, url: "/" },
  twitter: { card: "summary_large_image", title: `${SITE_NAME} — ${SITE_TAGLINE}`, description: SITE_DESCRIPTION },
  robots: { index: true, follow: true },
};

const NAV = [
  { href: "/", label: "Timeline" },
  { href: "/timeline", label: "Calendar" },
  { href: "/links", label: "Links" },
  { href: "/about", label: "About" },
];

// This is a separate root layout from app/(admin)/layout.js — a Next.js
// route group, so the two areas each get their own <html>/<body> and don't
// share chrome. The admin panel isn't a "logged-in view" of the public
// site, it's a different audience doing a different job, so it never shows
// this nav/footer/cookie banner, and this file never shows admin controls.
export default async function SiteLayout({ children }) {
  // Logs this page view — only when the visitor has opted in via
  // CookieConsent (cg_consent=1 and a cg_visitor id both present). Reading
  // cookies()/headers() here opts this render into per-request rendering,
  // which is what lets a plain <a> navigation (see FilterBar.js's note on
  // why this site avoids client-side routing) log reliably on every page,
  // with no client-side beacon script needed. See lib/analytics.js for what
  // is and isn't recorded — never the IP address itself.
  const cookieStore = await cookies();
  const headerStore = await headers();
  if (cookieStore.get("cg_consent")?.value === "1") {
    const visitorId = cookieStore.get("cg_visitor")?.value;
    if (visitorId) {
      recordPageView({ visitorId, path: headerStore.get("x-pathname") || "/", headers: headerStore });
    }
  }

  // Admin-only nav link: a normal visitor never sees it, and it's never a
  // way *into* the admin panel (the login page still requires the real
  // password) — just a shortcut for whoever is already signed in and
  // browsing the public site to jump back to the panel.
  const nav = isAdminRequest(cookieStore) ? [...NAV, { href: "/admin", label: "Admin" }] : NAV;

  return (
    <html lang="en" className={nunito.variable}>
      <body className="flex min-h-screen flex-col bg-neutral-950 text-neutral-100 antialiased">
        {/* Pinned to the top while scrolling. Logo | tabs | Submit on one
            72px row from md up (the equal side columns keep the tabs
            centered on the page); on phones, logo and Submit share the
            first row and the tabs sit below, scrolling sideways if they
            don't fit. Its height is --site-header-h (app/globals.css), which
            sticky elements inside pages use to sit just below it — keep the
            two in step if this changes. */}
        <header className="sticky top-0 z-40 bg-band text-ink shadow-[0_1px_0_rgb(0_0_0_/_0.08)]">
          <div className="mx-auto grid max-w-[1360px] grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 px-4 py-2.5 sm:px-8 md:h-[72px] md:grid-cols-[1fr_auto_1fr] md:gap-x-4 md:py-0">
            <a href="/" className="flex items-center gap-2 text-xl font-black tracking-tight md:gap-2.5 md:text-2xl">
              <HexClockLogo size={28} />
              PolyTime
            </a>
            <div className="col-span-2 -mx-4 [overflow-x:auto] px-4 max-md:order-last md:col-span-1 md:mx-0 md:[overflow-x:visible] md:px-0">
              <NavLinks items={nav} />
            </div>
            <a
              href="/submit"
              className="justify-self-end whitespace-nowrap rounded-full border-2 border-ink bg-go px-3.5 py-1.5 text-xs font-black uppercase tracking-[0.04em] text-ink shadow-pop-sm transition-[transform,box-shadow] hover:-translate-y-0.5 hover:shadow-pop motion-reduce:transform-none md:px-5 md:py-2.5 md:text-[13px]"
            >
              + Submit event
            </a>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 pt-8 pb-16 sm:px-8">{children}</main>
        {/* Pinned to the bottom while scrolling: one slim row. On phones the
            tagline is dropped so the links fit on a single line. */}
        <footer className="sticky bottom-0 z-30 bg-cerulean text-white">
          <div className="mx-auto flex w-full max-w-[1360px] items-center gap-x-5 [overflow-x:auto] whitespace-nowrap px-4 py-3 text-[13px] font-bold sm:px-8">
            <span className="hidden sm:inline">
              PolyTime is community-curated.{" "}
              <a href="/submit" className="underline decoration-white/50 hover:decoration-white">Know one we're missing?</a>
            </span>
            <span className="flex-1" aria-hidden="true" />
            <a href="/competitions" className="hover:underline">Browse</a>
            <a href="/about" className="hover:underline">About</a>
            <a href="/privacy" className="hover:underline">Privacy & data</a>
            <a href="/terms" className="hover:underline">Terms</a>
            <CookiePrefsLink className="hover:underline" />
          </div>
        </footer>
        <CookieConsent />
        <JsonLd data={websiteJsonLd()} />
      </body>
    </html>
  );
}
