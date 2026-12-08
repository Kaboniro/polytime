import { absoluteUrl, siteUrl } from "@/lib/site";

// Rendered per request, like sitemap.js: SITE_URL is a runtime setting, and a
// build-time render bakes in whatever the build machine had (localhost).
export const dynamic = "force-dynamic";

// Crawlers that collect pages to train AI models, not to answer searches.
// PolyTime opts out of training but stays open to every search engine and to
// the AI search/answer bots (OAI-SearchBot, ChatGPT-User, PerplexityBot,
// Claude-SearchBot, Claude-User…), so it can still be found and cited there.
const TRAINING_BOTS = [
  "GPTBot",
  "ClaudeBot",
  "anthropic-ai",
  "CCBot",
  "Google-Extended",
  "Applebot-Extended",
  "Bytespider",
  "meta-externalagent",
  "cohere-ai",
  "cohere-training-data-crawler",
  "Diffbot",
  "omgili",
  "MistralAI-Training",
];

// The admin panel and API are off limits to everyone (they also send
// noindex, since robots.txt alone doesn't remove a URL linked from elsewhere).
// Note: if Cloudflare's "managed robots.txt" is switched on, Cloudflare puts
// its own rules in front of these; switch it off so these are the rules.
export default function robots() {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/admin", "/api/"] },
      { userAgent: TRAINING_BOTS, disallow: "/" },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
    host: siteUrl(),
  };
}
