import { cookies, headers } from "next/headers";
import { DM_Sans } from "next/font/google";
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
import { FestiveCardSnow, FestiveGarland, FestiveHat, FestiveSky, FestiveSnowPile, FestiveStrip } from "@/components/Festive";
import { FestiveScene } from "@/components/FestiveScenes";
import { HexClockLogo } from "@/components/polytime-ui";

// DM Sans: a soft, clean sans for the light app look. (Variable name
// kept from the earlier Nunito setup.)
// Wired to --font-sans-ui,
// which app/globals.css's body rule and @theme inline block both read.
const nunito = DM_Sans({ subsets: ["latin"], variable: "--font-sans-ui", display: "swap" });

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
  { href: "/", label: "Events" },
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
  // Previews inside the admin's Designs page (an iframe) are not visits.
  if (cookieStore.get("cg_consent")?.value === "1" && headerStore.get("sec-fetch-dest") !== "iframe") {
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
      <body className="flex min-h-screen flex-col bg-page text-neutral-100 antialiased">
        {/* Pinned to the top while scrolling: a white bar with a hairline
            under it. Logo | tabs | Submit on one 72px row from md up; on
            phones the tabs drop to a second row that scrolls sideways. Its
            height is --site-header-h (app/globals.css) — keep them in step. */}
        <FestiveStrip />
        <FestiveScene slot="top" />
        <header className="sticky top-0 z-40 border-b border-neutral-800 bg-white text-ink">
          <div className="mx-auto grid max-w-[1360px] grid-cols-[1fr_auto] items-center gap-x-3 px-4 pt-3 sm:px-8 md:h-[72px] md:grid-cols-[auto_1fr_auto] md:gap-x-10 md:pt-0">
            <a href="/" className="flex items-center gap-2 text-[17px] tracking-tight text-ink">
              <span className="relative inline-flex">
                <HexClockLogo size={26} />
                <FestiveHat />
              </span>
              <span>
                <span className="font-normal">Poly</span>
                <span className="font-semibold">Time</span>
              </span>
            </a>
            <div className="col-span-2 -mx-4 [overflow-x:auto] px-4 max-md:order-last md:col-span-1 md:mx-0 md:[overflow-x:visible] md:px-0">
              <NavLinks items={nav} />
            </div>
            <a
              href="/submit"
              className="justify-self-end whitespace-nowrap rounded-xl bg-ink px-4 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-neutral-300"
            >
              Submit an event
            </a>
          </div>
          <FestiveGarland />
          <FestiveScene slot="hang" />
        </header>
        <FestiveScene slot="under" />
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 pt-8 pb-16 sm:px-8">{children}</main>
        <FestiveSky />
        <FestiveScene slot="back" />
        <FestiveCardSnow />
        <FestiveScene slot="foot" />
        <footer className="relative bg-ink">
          <FestiveSnowPile />
          <div className="mx-auto flex max-w-[1360px] flex-wrap items-center gap-x-6 gap-y-3 px-4 py-6 text-[13px] text-white/65 sm:px-8">
            <span className="flex items-center gap-2 text-white">
              <HexClockLogo size={20} />
              <span>
                <span className="font-normal">Poly</span>
                <span className="font-semibold">Time</span>
              </span>
            </span>
            <span className="hidden sm:inline">A community-curated calendar of 3D art events.</span>
            <span className="flex-1" aria-hidden="true" />
            <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
              <a href="/competitions" className="hover:text-white">Topics</a>
              <a href="/about" className="hover:text-white">About</a>
              <a href="/submit" className="hover:text-white">Submit</a>
              <a href="/terms" className="hover:text-white">Terms of Service</a>
              <CookiePrefsLink className="hover:text-white" />
            </nav>
          </div>
        </footer>
        <CookieConsent />
        <JsonLd data={websiteJsonLd()} />
      </body>
    </html>
  );
}
