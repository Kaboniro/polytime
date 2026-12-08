import { getApprovedEventById } from "@/lib/queries";
import { storedEventImage } from "@/lib/eventImages";

// Serves an event site's share picture stored by lib/eventImages.js (faded
// behind the event's table row, and the banner on its page). Only for
// approved events. ?w=640 or ?w=1200 serves a resized WebP copy (?w=320&lo=1 or
// ?w=800&lo=1: the tiny greyscale set for ended events); the ?v= on
// the address changes whenever the picture does, so it can be cached for a
// long time.
export async function GET(req, { params }) {
  const { id } = await params;
  const sp = new URL(req.url).searchParams;
  const width = Number(sp.get("w")) || null;
  const event = /^\d+$/.test(id) ? getApprovedEventById(Number(id)) : null;
  const img = event ? await storedEventImage(event.id, width, sp.get("lo") === "1") : null;
  if (!img) return new Response("Not found", { status: 404 });
  return new Response(img.buf, {
    headers: {
      "Content-Type": img.type,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cache-Control": "public, max-age=2592000, immutable",
    },
  });
}
