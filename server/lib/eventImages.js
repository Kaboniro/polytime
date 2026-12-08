import fs from "node:fs";
import path from "node:path";

// Each event site's own share picture (its og:image), shown faded behind the
// event's row in the Timeline table. Same approach as the Links page icons
// (app/api/link-icon): the server downloads the picture once into
// data/event-images/ and serves it itself, so visitors' browsers never
// contact the event sites. Only approved events' own URLs are ever fetched.
//
// Files per event id: <id> (the original image), <id>.type (its content
// type), <id>.src (the event URL it came from, so editing the URL refetches),
// <id>.miss (no usable picture; retried after MISS_RETRY_MS) and
// <id>.w<width>.webp (resized copies, made on first request; see below).

export const IMAGE_DIR = path.join(process.cwd(), "data", "event-images");
const MAX_HTML = 2_000_000;
const MAX_IMAGE = 1_500_000;
const MISS_RETRY_MS = 3 * 24 * 60 * 60 * 1000;
const UA = "Mozilla/5.0 (compatible; PolyTimeImageFetcher/1.0)";
const inflight = (globalThis.__eventImageFetches ||= new Map());

export function sniffImage(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) return "image/gif";
  if (buf.slice(0, 4).toString() === "RIFF" && buf.slice(8, 12).toString() === "WEBP") return "image/webp";
  return null;
}

// Public web addresses only: no localhost, raw IPs or odd schemes, so an
// event URL can't point the server at something on its own network.
function safeUrl(raw, base) {
  try {
    const u = new URL(raw, base);
    if (!/^https?:$/.test(u.protocol)) return null;
    if (/^(localhost|.*\.local|\d+\.\d+\.\d+\.\d+|\[.*\])$/i.test(u.hostname)) return null;
    return u;
  } catch {
    return null;
  }
}

async function get(url, accept, max) {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: accept },
    redirect: "follow",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (Number(res.headers.get("content-length")) > max) throw new Error("too large");
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > max) throw new Error("too large");
  return { buf, url: res.url };
}

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? (m[1] ?? m[2] ?? m[3]) : null;
}

// The page's share pictures, best first.
function imageCandidates(html, base) {
  const rank = { "og:image:secure_url": 0, "og:image": 1, "og:image:url": 1, "twitter:image": 2, "twitter:image:src": 2 };
  const found = [];
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const key = (attr(tag, "property") || attr(tag, "name") || "").toLowerCase();
    if (!(key in rank)) continue;
    const content = attr(tag, "content");
    if (content) found.push({ href: content.replace(/&amp;/g, "&"), score: rank[key] });
  }
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    if ((attr(tag, "rel") || "").toLowerCase() === "image_src" && attr(tag, "href")) found.push({ href: attr(tag, "href"), score: 3 });
  }
  const out = [];
  for (const c of found.sort((a, b) => a.score - b.score)) {
    const u = safeUrl(c.href, base);
    if (u && !out.includes(u.href)) out.push(u.href);
  }
  return out;
}

async function download(eventUrl) {
  const page = await get(eventUrl, "text/html", MAX_HTML);
  for (const url of imageCandidates(page.buf.toString("utf8"), page.url).slice(0, 4)) {
    try {
      const { buf } = await get(url, "image/*", MAX_IMAGE);
      const type = sniffImage(buf);
      if (type) return { buf, type };
    } catch {}
  }
  return null;
}

const files = (id) => {
  const file = path.join(IMAGE_DIR, String(id));
  return { file, type: `${file}.type`, src: `${file}.src`, miss: `${file}.miss` };
};

function read(p) {
  try {
    return fs.readFileSync(p, "utf8");
  } catch {
    return null;
  }
}

// The stored picture's address for an event row, or null. When there's none
// yet (or the event's URL changed), starts a background download and returns
// null, so a slow site never holds up the page; the next visit shows it.
export function eventImageSrc(e, width) {
  const u = e?.url && safeUrl(e.url);
  if (!u) return null;
  const f = files(e.id);
  const src = read(f.src);
  if (src === u.href && fs.existsSync(f.file)) {
    const v = Math.floor(fs.statSync(f.file).mtimeMs / 1000).toString(36);
    return `/api/event-image/${e.id}?v=${v}${width ? `&w=${width}` : ""}`;
  }
  const missedRecently =
    src === u.href && fs.existsSync(f.miss) && Date.now() - fs.statSync(f.miss).mtimeMs < MISS_RETRY_MS;
  if (!missedRecently && !inflight.has(e.id) && inflight.size < 4) {
    inflight.set(
      e.id,
      download(u.href)
        .catch(() => null)
        .then((got) => {
          fs.mkdirSync(IMAGE_DIR, { recursive: true });
          fs.writeFileSync(f.src, u.href);
          if (!got) {
            fs.rmSync(f.file, { force: true });
            return fs.writeFileSync(f.miss, "");
          }
          removeVariants(e.id);
          fs.writeFileSync(f.file, got.buf);
          fs.writeFileSync(f.type, got.type);
          fs.rmSync(f.miss, { force: true });
        })
        .catch(() => {})
        .finally(() => inflight.delete(e.id))
    );
  }
  return null;
}

// Resized copies, so a page downloads a ~20-60 KB WebP instead of the site's
// full-size original (often several hundred KB). 640 for the faded table-row
// backgrounds, 1200 for the event page's banner (and its 2x screens at 640).
// Events that have ended get the "lo" set instead: smaller, greyscale and
// heavily compressed (a few KB), since they're shown washed-out anyway.
export const IMAGE_WIDTHS = [640, 1200];
export const LO_WIDTHS = [320, 800];
const QUALITY = { 640: 60, 1200: 76 };
const LO_QUALITY = 32;
const variantPath = (id, w, lo = false) => path.join(IMAGE_DIR, `${id}.${lo ? "lo" : "w"}${w}.webp`);

function removeVariants(id) {
  for (const w of IMAGE_WIDTHS) fs.rmSync(variantPath(id, w), { force: true });
  for (const w of LO_WIDTHS) fs.rmSync(variantPath(id, w, true), { force: true });
}

// sharp is loaded on first use. If it isn't available (it's a native module),
// the original picture is served instead, so images never break.
let sharpLoad;
async function loadSharp() {
  sharpLoad ||= import("sharp").then((m) => m.default).catch(() => null);
  return sharpLoad;
}

// For the serving route: the stored picture at the asked width (WebP), made
// and saved on first request; or the original when no width is asked for or
// resizing isn't possible. `lo` picks the ended-event set (LO_WIDTHS).
export async function storedEventImage(id, width, lo = false) {
  const f = files(id);
  const type = read(f.type);
  if (!type || !fs.existsSync(f.file)) return null;
  if ((lo ? LO_WIDTHS : IMAGE_WIDTHS).includes(width)) {
    const out = variantPath(id, width, lo);
    if (fs.existsSync(out)) return { buf: fs.readFileSync(out), type: "image/webp" };
    const sharp = await loadSharp();
    if (sharp) {
      try {
        let img = sharp(fs.readFileSync(f.file), { animated: false, limitInputPixels: 40_000_000 })
          .rotate()
          .resize({ width, withoutEnlargement: true });
        if (lo) img = img.greyscale();
        const buf = await img
          .webp(lo ? { quality: LO_QUALITY, effort: 6, smartSubsample: true } : { quality: QUALITY[width], effort: 4 })
          .toBuffer();
        fs.writeFileSync(out, buf);
        return { buf, type: "image/webp" };
      } catch {}
    }
  }
  return { buf: fs.readFileSync(f.file), type };
}
