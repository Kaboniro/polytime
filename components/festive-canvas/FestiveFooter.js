"use client";

import { useEffect, useRef } from "react";
import FestiveCanvas from "./FestiveCanvas";

const worker = () => new Worker(new URL("./footers.worker.js", import.meta.url), { type: "module" });
const fallback = () => import("./footers");

// The scene standing on the footer. Its artwork is in footers.js.
export default function FestiveFooter({ season }) {
  return <FestiveCanvas worker={worker} fallback={fallback} name={season} className="h-[210px] w-full sm:h-[300px]" />;
}

// World Art Day: paint that follows the mouse behind the page (paint.js). Hidden
// once dry, so the browser isn't layering an empty page-sized canvas.
export function PaintedPage() {
  const ref = useRef(null);
  useEffect(() => {
    let dry = 0;
    const onMove = (e) => {
      if (e.pointerType !== "mouse") return;
      ref.current.style.visibility = "visible";
      clearTimeout(dry);
      dry = setTimeout(() => ref.current && (ref.current.style.visibility = "hidden"), 3500);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      clearTimeout(dry);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);
  return (
    <div ref={ref} className="pointer-events-none fixed inset-0 -z-10" style={{ visibility: "hidden" }}>
      <FestiveCanvas worker={worker} fallback={fallback} name="paint" className="h-full w-full" />
    </div>
  );
}
