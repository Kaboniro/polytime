import { absoluteUrl, isProductionUrl, siteUrl } from "@/lib/site";

// IndexNow (https://www.indexnow.org): tells Bing, Yandex, Seznam, Naver and
// friends that a URL changed, so a newly approved event is crawled within
// minutes instead of whenever the bot next drops by. (Google doesn't take
// part; it finds new pages through the sitemap and Search Console.)
//
// Needs INDEXNOW_KEY (8–128 letters, digits or dashes) in the environment;
// the same key is served at /indexnow.txt (app/indexnow.txt/route.js) to
// prove the site owns it. Does nothing without a key or on localhost.

export const indexNowKey = () => {
  const k = (process.env.INDEXNOW_KEY || "").trim();
  return /^[A-Za-z0-9-]{8,128}$/.test(k) ? k : null;
};

// Fire and forget: never throws and never delays the admin action that
// triggered it. `paths` are site paths ("/events/12").
export function pingIndexNow(paths) {
  const key = indexNowKey();
  if (!key || !isProductionUrl()) return;
  const urlList = [...new Set(paths)].map((p) => absoluteUrl(p));
  fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(siteUrl()).host, key, keyLocation: absoluteUrl("/indexnow.txt"), urlList }),
    signal: AbortSignal.timeout(10000),
  })
    .then((res) => {
      if (!res.ok && res.status !== 202) console.warn(`[indexnow] ${res.status} for ${urlList.length} URL(s)`);
    })
    .catch((e) => console.warn("[indexnow] ping failed:", e.message));
}

// The pages worth re-crawling when one row changes: the row's own page (for
// events) plus the lists it appears on.
export function pathsForChange(table, id) {
  return table === "events" ? [`/events/${id}`, "/", "/competitions", "/sitemap.xml"] : ["/links"];
}
