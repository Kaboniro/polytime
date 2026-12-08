import { getApprovedEventById } from "@/lib/queries";
import { storedEventImage } from "@/lib/eventImages";

// Serves an event site's share picture stored by lib/eventImages.js (shown
// faded behind the event's Timeline row). Only for approved events; the
// ?v= on the address changes whenever the picture does, so it can be cached
// for a long time.
export async function GET(_req, { params }) {
  const { id } = await params;
  const event = /^\d+$/.test(id) ? getApprovedEventById(Number(id)) : null;
  const img = event ? storedEventImage(event.id) : null;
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
