// A small caption under the site owner's own artwork (the photos in
// public/images), crediting them by their artist name. Not shown under
// pictures that come from an event's own website.
export const ARTIST_NAME = "naemmastae";

export default function ArtistCredit({ className = "" }) {
  return (
    <p className={`mt-1.5 px-1 text-right text-[11px] text-neutral-500 ${className}`}>
      Artwork by <span className="font-medium text-neutral-400">{ARTIST_NAME}</span>
    </p>
  );
}
