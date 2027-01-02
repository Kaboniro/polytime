// World Art Day: the mouse paints the page background, behind the content. Each
// stroke is a handful of bristles in one pale tint that thin out as they dry.
// Runs in the footer's worker; the loop sleeps whenever the page is dry.
const TINTS = [["#bcd3f2", "#a9c6ee", "#cfe0f7"], ["#bfe9e0", "#a8e0d4", "#d3f2eb"], ["#fbe5a6", "#f8da8b", "#fdefc6"], ["#f9c9d6", "#f6b6c8", "#fbdce5"], ["#d6cdf8", "#c6baf4", "#e4defb"]];
const DRY = 3200; // ms until a stroke is gone
const BRISTLES = 9;

export function paint(canvas) {
  const ctx = canvas.getContext("2d");
  let W = 0;
  let H = 0;
  let marks = []; // { x, y, nx, ny, at, tint, first }
  let raf = 0;
  let seen = false;
  let far = 0;
  const tick = () => {
    const now = performance.now();
    ctx.clearRect(0, 0, W, H);
    marks = marks.filter((p) => now - p.at < DRY);
    for (let i = 1; i < marks.length; i++) {
      const a = marks[i - 1];
      const b = marks[i];
      if (b.first) continue;
      const wet = 1 - (now - b.at) / DRY;
      for (let j = 0; j < BRISTLES; j++) {
        const o = (j - (BRISTLES - 1) / 2) * 3.6;
        // Outer bristles run dry first.
        const w = 5.4 * Math.min(1, wet * 2.4 - Math.abs(o) * 0.045 - ((j * 7) % 5) * 0.05);
        if (w < 0.3) continue;
        ctx.strokeStyle = b.tint[(j * 2) % 3];
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(a.x + a.nx * o, a.y + a.ny * o);
        ctx.lineTo(b.x + b.nx * o, b.y + b.ny * o);
        ctx.stroke();
      }
    }
    raf = seen && marks.length ? requestAnimationFrame(tick) : 0;
  };
  return {
    size(w, h, d) {
      const dpr = Math.min(1.25, d);
      W = w;
      H = h;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round";
    },
    show(on) {
      seen = on;
    },
    move(x, y, real) {
      if (!real) return;
      const last = marks[marks.length - 1];
      const now = performance.now();
      const d = last ? Math.hypot(x - last.x, y - last.y) : 0;
      if (last && d < 7) return;
      const first = !last || now - last.at > 400 || d > 260;
      far += first ? 0 : d;
      // The bristles lie across the direction of travel, turning gradually.
      let nx = first ? 0 : -(y - last.y) / d;
      let ny = first ? 1 : (x - last.x) / d;
      if (!first) {
        const flip = nx * last.nx + ny * last.ny < 0 ? -1 : 1;
        nx = last.nx * 0.55 + nx * flip * 0.45;
        ny = last.ny * 0.55 + ny * flip * 0.45;
        const l = Math.hypot(nx, ny) || 1;
        nx /= l;
        ny /= l;
      }
      marks.push({ x, y, nx, ny, at: now, first, tint: TINTS[Math.floor(far / 700) % TINTS.length] });
      if (marks.length > 140) marks.shift();
      if (seen && !raf) raf = requestAnimationFrame(tick);
    },
    leave() {},
    stop() {
      cancelAnimationFrame(raf);
      seen = false;
    },
  };
}
