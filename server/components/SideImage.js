// A decorative photo filling the free space beside a page's content (the
// Submit page and every event page). It's a square pinned near the top of
// the page, bleeds to the window's right edge, and is faded with a CSS mask on
// every edge — much more on the left, so it dissolves into the content side and
// keeps a crisp edge on the right. Hidden below the lg breakpoint, where there
// is no free space beside the content.
const SOFT_MASK = [
  "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.35) 20%, #000 55%)",
  "linear-gradient(to left, transparent 0%, #000 2%)",
  "linear-gradient(to bottom, transparent 0%, #000 10%, #000 90%, transparent 100%)",
].join(", ");

// The photos in public/images that suit the page (see the note in README).
export const SIDE_IMAGES = [
  { src: "/images/emma-candy1.webp", position: "30% 50%" },
  { src: "/images/emma-maina-sky1.webp", position: "50% 50%" },
  { src: "/images/emma-princess12.webp", position: "50% 50%" },
  { src: "/images/rosewine1.webp", position: "50% 50%" },
];

// The same event always gets the same photo, and neighbours in a list differ.
export const imageForId = (id) => SIDE_IMAGES[Math.abs(Number(id) || 0) % SIDE_IMAGES.length];

// A `cutout` is a transparent PNG: shown whole (not cropped) and not faded.
// srcSet/sizes: for an event's own picture (resized copies, see lib/eventImages.js).
export default function SideImage({ src, srcSet, sizes, position = "30% 50%", cutout = false }) {
  return (
    <aside
      // A square panel pinned near the top (it stays in view while the text
      // beside it scrolls), so the square photos always show whole: never
      // cropped top and bottom on short pages, never zoomed in on long ones.
      className="relative hidden aspect-square min-w-0 flex-1 self-start lg:sticky lg:top-[calc(var(--site-header-h)+2rem)] lg:block"
      aria-hidden="true"
      // Bleeds past the page's max-width container (1360px with 2rem padding,
      // see app/(site)/layout.js) to
      // the window's right edge.
      style={{ marginRight: "calc(-1 * max(2rem, (100vw - 1360px) / 2 + 2rem))" }}
    >
      <img
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        alt=""
        width={1080}
        height={1080}
        loading="lazy"
        decoding="async"
        className={`absolute inset-0 h-full w-full ${cutout ? "object-contain" : "object-cover"}`}
        style={
          cutout
            ? { objectPosition: position }
            : {
                objectPosition: position,
                WebkitMaskImage: SOFT_MASK,
                maskImage: SOFT_MASK,
                WebkitMaskComposite: "source-in",
                maskComposite: "intersect",
              }
        }
      />
    </aside>
  );
}
