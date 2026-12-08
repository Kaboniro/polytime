"use client";

import { useEffect, useState } from "react";
import { btnPrimary, btnSecondary, textLink } from "@/lib/ui";

const CONSENT_COOKIE = "cg_consent";
const VISITOR_COOKIE = "cg_visitor";
const YEAR = 60 * 60 * 24 * 365;

function readCookie(name) {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

// Not HttpOnly, unlike the admin session cookie in lib/auth.js — this one is
// a random opaque id with no privileges attached, so client JS setting and
// reading it directly is the right amount of protection, not a shortcut.
function setCookie(name, value) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${YEAR}; SameSite=Lax`;
}

// Shows once, before any activity is logged (see app/layout.js /
// lib/analytics.js — nothing is recorded until cg_consent=1 and cg_visitor
// both exist). "Cookie preferences" in the footer re-opens this to change
// the choice later; see app/layout.js for that link.
export default function CookieConsent() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (readCookie(CONSENT_COOKIE) === null) setVisible(true);
    const reopen = () => setVisible(true);
    window.addEventListener("cg:open-cookie-prefs", reopen);
    return () => window.removeEventListener("cg:open-cookie-prefs", reopen);
  }, []);

  function accept() {
    setCookie(CONSENT_COOKIE, "1");
    if (!readCookie(VISITOR_COOKIE)) setCookie(VISITOR_COOKIE, crypto.randomUUID());
    setVisible(false);
  }

  function decline() {
    setCookie(CONSENT_COOKIE, "0");
    // No visitor id set: declining means nothing gets an id to log against,
    // not just "we won't look" — there's no cookie left that could enable it.
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Cookie preferences"
      className="fixed inset-x-0 bottom-0 z-40 border-t-4 border-t-cerulean bg-white px-4 py-4 shadow-[0_-8px_24px_rgb(0_0_0_/_0.08)] sm:px-8"
    >
      <div className="mx-auto max-w-[1360px]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-2xl text-sm font-semibold text-neutral-300">
            We use a strictly necessary cookie to remember your preference. With your consent, we also
            use an optional first-party cookie to measure page visits and approximate region, which
            helps us improve PolyTime. No data is shared with third parties.{" "}
            <a href="/terms#cookies" className={textLink}>
              Cookie Policy
            </a>
          </p>
          <div className="flex shrink-0 gap-2">
            <button
              onClick={decline}
              type="button"
              className={btnSecondary}
            >
              Reject optional
            </button>
            <button
              onClick={accept}
              type="button"
              className={btnPrimary}
            >
              Accept all
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
