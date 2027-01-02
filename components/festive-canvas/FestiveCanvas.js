"use client";

// A decorative canvas drawn in a background worker, so building and animating
// it never holds up scrolling, clicks or typing. Browsers that can't draw in a
// worker run the same code on the page instead.
//
//   worker    () => new Worker(new URL(...)) whose file calls serve() (serve.js)
//   fallback  () => import(...) of the module with the same `start`
//   name      which drawing to start
import { useEffect, useRef } from "react";

const idle = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 200));

// Drawings from the same file share one worker. It ends with its last drawing.
const running = new Map(); // worker function -> { w, jobs: id -> what to do if it fails }
let nextId = 0;
function join(make, onFail) {
  let run = running.get(make);
  if (!run) {
    run = { w: make(), jobs: new Map() };
    running.set(make, run);
    run.w.onerror = (e) => {
      e.preventDefault?.();
      run.w.terminate();
      if (running.get(make) === run) running.delete(make);
      run.jobs.forEach((fail) => fail());
      run.jobs.clear();
    };
  }
  const id = ++nextId;
  run.jobs.set(id, onFail);
  return {
    post: (msg, hand) => run.w.postMessage([id, ...msg], hand),
    leave() {
      if (!run.jobs.delete(id)) return;
      if (run.jobs.size) run.w.postMessage([id, "stop"]);
      else {
        run.w.terminate();
        if (running.get(make) === run) running.delete(make);
      }
    },
  };
}

export default function FestiveCanvas({ worker, fallback, name, className }) {
  const ref = useRef(null);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    let canvas = null;
    let send = null; // (kind, ...values) => to the drawing
    let end = () => {};
    let gone = false;
    let seen = false;

    // Made here rather than in the markup: a canvas can be handed to a worker
    // only once, so every start needs a new one.
    const fresh = () => {
      canvas?.remove();
      canvas = document.createElement("canvas");
      canvas.style.cssText = "display:block;width:100%;height:100%";
      box.append(canvas);
      return canvas;
    };
    const size = () => {
      const { clientWidth: w, clientHeight: h } = box;
      if (w && h) send?.("size", w, h, window.devicePixelRatio || 1);
    };
    const ready = () => {
      size();
      send("show", seen);
    };
    const onPage = () => {
      send = null;
      idle(async () => {
        const { start } = await fallback();
        if (gone) return;
        const drawing = start(fresh(), name, { still, hover });
        send = (kind, ...v) => drawing[kind](...v);
        end = drawing.stop;
        ready();
      });
    };
    const inWorker = () => {
      const off = fresh().transferControlToOffscreen();
      const job = join(worker, () => {
        end = () => {};
        if (!gone) onPage();
      });
      end = job.leave;
      job.post(["start", off, name, { still, hover }], [off]);
      send = (...m) => job.post(m);
      ready();
    };
    if (typeof Worker !== "undefined" && "transferControlToOffscreen" in HTMLCanvasElement.prototype) {
      try {
        inWorker();
      } catch {
        end();
        end = () => {};
        onPage();
      }
    } else onPage();

    const io = new IntersectionObserver((list) => {
      seen = list[list.length - 1].isIntersecting;
      send?.("show", seen);
    });
    io.observe(box);
    const ro = new ResizeObserver(size);
    ro.observe(box);
    const onMove = (e) => {
      if (!seen || !send) return;
      const r = box.getBoundingClientRect();
      send("move", e.clientX - r.left, e.clientY - r.top, e.pointerType === "mouse");
    };
    const onLeave = () => send?.("leave");
    if (!still || hover) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
      window.addEventListener("pointercancel", onLeave);
    }
    return () => {
      gone = true;
      end();
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pointercancel", onLeave);
      canvas?.remove();
    };
  }, [worker, fallback, name]);
  return <div ref={ref} aria-hidden="true" className={`pointer-events-none ${className}`} />;
}
