import { indexNowKey } from "@/lib/indexnow";

// The IndexNow key file (see lib/indexnow.js): search engines fetch it to
// confirm the pings really come from this site.
export const dynamic = "force-dynamic";

export function GET() {
  const key = indexNowKey();
  if (!key) return new Response("Not found", { status: 404 });
  return new Response(key, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
