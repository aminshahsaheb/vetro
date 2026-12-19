// Vetro's edge glow. Rust sends { edge, y } about 30 times a second while an edge is slid, and
// null when the finger lifts. The light eases toward the finger (a little late, so it ripples)
// and the loop stops by itself once everything is at rest.
const EDGES = ["right", "left", "top", "bottom"];
const els = Object.fromEntries(EDGES.map((e) => [e, document.getElementById(e)]));
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let edge = null; // the edge being slid
let want = 0.5; // where the finger is, 0..1 along that edge
let p = 0.5, q = 0.5, v = 0, vel = 0, shown = null, raf = 0;

// y runs bottom to top on the sides and left to right on top and bottom.
const along = (e, y) => (e === "left" || e === "right" ? 1 - y : y);

function frame() {
  raf = 0;
  const e = edge || shown;
  if (!e) return;
  vel = vel * 0.6 + (want - p) * 0.2;
  p = still ? want : p + vel;
  q += (p - q) * 0.09; // the soft wake lags behind
  v += ((edge ? 1 : 0) - v) * (edge ? 0.22 : 0.08);
  const el = els[e].style;
  el.opacity = (v * 0.9).toFixed(3);
  el.setProperty("--p", p.toFixed(4));
  el.setProperty("--q", q.toFixed(4));
  el.setProperty("--s", (1 + Math.min(Math.abs(vel) * 18, 0.7)).toFixed(3)); // stretches as it moves
  if (edge || v > 0.01 || Math.abs(vel) > 0.0004) raf = requestAnimationFrame(frame);
  else {
    el.opacity = 0;
    shown = null;
  }
}

function set(c) {
  if (c && EDGES.includes(c.edge)) {
    if (c.edge !== edge) {
      if (shown && shown !== c.edge) els[shown].style.opacity = 0;
      p = q = want = along(c.edge, c.y);
      vel = 0;
    }
    edge = shown = c.edge;
    want = along(c.edge, c.y);
  } else edge = null;
  if (!raf) raf = requestAnimationFrame(frame);
}

window.__TAURI__?.event.listen("vetro://glow", (e) => set(e.payload));
// Outside the app (previews): ?demo=right|left|top|bottom sweeps the light by itself.
const demo = new URLSearchParams(location.search).get("demo");
if (demo) {
  const t0 = performance.now();
  setInterval(() => set({ edge: demo, y: 0.5 + 0.38 * Math.sin((performance.now() - t0) / 700) }), 33);
}
