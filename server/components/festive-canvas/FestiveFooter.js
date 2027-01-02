"use client";

import FestiveCanvas from "./FestiveCanvas";

const worker = () => new Worker(new URL("./footers.worker.js", import.meta.url), { type: "module" });
const fallback = () => import("./footers");

// The scene standing on the footer. Its artwork is in footers.js.
export default function FestiveFooter({ season }) {
  return <FestiveCanvas worker={worker} fallback={fallback} name={season} className="h-[210px] w-full sm:h-[300px]" />;
}
