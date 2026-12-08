import { NextResponse } from "next/server";
import { siteUrl } from "@/lib/site";

// Two jobs, both cheap (no I/O):
//
// 1. Send visitors who arrived over plain http to https (301). Cloudflare is
//    in front of the site, so the scheme the *visitor* used is in its
//    CF-Visitor header ({"scheme":"http"}); the connection from Cloudflare to
//    this server tells us nothing, and checking it instead would loop
//    forever. Without this, every page also exists at an http:// address,
//    which search engines can treat as duplicate content. (Cloudflare's
//    "Always Use HTTPS" does the same at the edge; this is the backstop.)
//
// 2. Pass the pathname along: the one thing a Server Component can't
//    otherwise learn about the current request (it isn't a header). The
//    analytics logging in app/(site)/layout.js reads it; the actual DB write
//    stays there, in the Node runtime.
export function proxy(request) {
  const visitor = request.headers.get("cf-visitor");
  // Built from SITE_URL, not the request: behind the proxy the app only sees
  // its internal address. Only when SITE_URL itself is https.
  if (visitor && /"scheme"\s*:\s*"http"/.test(visitor) && siteUrl().startsWith("https://")) {
    return NextResponse.redirect(new URL(request.nextUrl.pathname + request.nextUrl.search, siteUrl()), 301);
  }

  const headers = new Headers(request.headers);
  headers.set("x-pathname", request.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  // Skip static assets and Next's own internals — no page view to log there.
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|ico|css|js|map)$).*)"],
};
