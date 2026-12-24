// Vetro's edge glow: light that pours in from the screen edge being slid, follows the finger on
// a spring, stretches with speed, and drains back out when the finger lifts. Rust sends
// { edge, y } about 30 times a second while an edge is slid, and null when the finger lifts.
// The loop runs only while something is visible.
const EDGES = ["right", "left", "top", "bottom"];
const els = Object.fromEntries(EDGES.map((e) => [e, document.getElementById(e)]));
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
// y runs bottom to top on the sides and left to right on top and bottom.
const along = (e, y) => (e === "left" || e === "right" ? 1 - y : y);

let edge = null, shown = null, want = 0.5;
let p = 0.5, vp = 0, q = 0.5, d = 0, vd = 0, raf = 0, last = 0;
const PAL = {
  jewel: { right: "82,164,255|204,231,255|22,82,208", left: "238,193,100|255,243,212|172,114,36", top: "168,126,244|236,222,255|88,52,186", bottom: "238,108,144|255,220,229|158,32,86" },
  neon: { right: "0,200,255|170,240,255|0,100,200", left: "255,230,0|255,250,170|190,140,0", top: "200,60,255|235,170,255|110,20,190", bottom: "255,40,110|255,170,200|180,0,70" },
  sunset: { right: "255,120,80|255,200,170|200,60,30", left: "255,190,90|255,235,180|200,120,20", top: "255,90,150|255,190,215|190,30,100", bottom: "255,140,60|255,210,160|190,80,10" },
  mono: { right: "235,240,255|255,255,255|140,150,185", left: "235,240,255|255,255,255|140,150,185", top: "235,240,255|255,255,255|140,150,185", bottom: "235,240,255|255,255,255|140,150,185" },
};
// The accent colour of macOS itself, lightened and darkened for the other two tones.
function accent() {
  const probe = document.body.appendChild(document.createElement("i"));
  probe.style.background = "AccentColor";
  const [r, g, b] = (getComputedStyle(probe).backgroundColor.match(/\d+/g) || [0, 122, 255]).map(Number);
  probe.remove();
  const mix = (t, k) => [r, g, b].map((v) => Math.round(v + (t - v) * k)).join(",");
  const c = `${r},${g},${b}|${mix(255, 0.6)}|${mix(0, 0.45)}`;
  return { right: c, left: c, top: c, bottom: c };
}
let pal = "jewel", flash = 0;
function paint(name) {
  pal = name;
  const set = name === "accent" ? accent() : PAL[name] || PAL.jewel;
  for (const e of EDGES) {
    const [c, hi, lo] = set[e].split("|");
    els[e].style.setProperty("--c", c);
    els[e].style.setProperty("--hi", hi);
    els[e].style.setProperty("--lo", lo);
  }
  tone();
}
const np = document.getElementById("np");
let media = null, toned = false; // what is playing: { title, artist, app, color, at }
const fresh = () => media && performance.now() - media.at < 30000;
// The bottom light takes the cover's colour, and the capsule names what is playing.
function tone() {
  if (!fresh() || !media.color) return;
  const rgb = media.color.split(",").map(Number);
  const mix = (t, k) => rgb.map((v) => Math.round(v + (t - v) * k)).join(",");
  els.bottom.style.setProperty("--c", media.color);
  els.bottom.style.setProperty("--hi", mix(255, 0.6));
  els.bottom.style.setProperty("--lo", mix(0, 0.45));
  np.style.setProperty("--nc", media.color);
  toned = true;
}
function playing(info) {
  media = { ...info, at: performance.now() };
  np.querySelector("b").textContent = [info.title, info.artist].filter(Boolean).join(" · ");
  np.querySelector("span").textContent = info.app || "";
  tone();
}
let gl = 0.5, sw = 1, p0 = 0.5; // strength setting, shockwave progress and where it started

function frame(now) {
  raf = 0;
  const dt = Math.min(0.034, (now - last) / 1000 || 0.016);
  last = now;
  const e = edge || shown;
  if (!e) return;
  // The light trails the finger on a soft spring, so it settles with a slight ripple.
  vp += (260 * (want - p) - 24 * vp) * dt;
  p += vp * dt;
  if (still) { p = want; vp = 0; }
  q += (p - q) * Math.min(1, dt * 5); // the wake lags further behind
  // Pouring in and draining out is underdamped: it swells a little past full, then settles.
  vd += (190 * ((edge ? 1 : 0) - d) - 15 * vd) * dt;
  d += vd * dt;
  if (d < 0) { d = 0; vd = 0; }
  const speed = Math.min(1, Math.abs(vp) * 2.2);
  // The strength setting scales how deep and how bright the light is.
  const glare = 0.3 + 0.7 * gl;
  if (sw < 1) sw = Math.min(1, sw + dt * 2.4);
  flash = Math.max(0, flash - dt * 3.4);
  if (toned && !fresh()) {
    toned = false; // an old cover's colour does not linger
    paint(pal);
  }
  const breath = 1 + 0.06 * Math.sin(now / 240); // a slow breath while held
  const s = els[e].style;
  s.opacity = (Math.min(1, d * 1.25) * glare * Math.min(1, breath)).toFixed(3);
  s.filter = flash > 0.01 ? `brightness(${(1 + flash * 1.3).toFixed(2)}) saturate(${(1 - flash * 0.5).toFixed(2)})` : "";
  s.setProperty("--gs", (0.25 + 0.75 * gl).toFixed(3));
  s.setProperty("--p0", p0.toFixed(4));
  s.setProperty("--sw", sw.toFixed(3));
  s.setProperty("--xo", ((1 - sw) ** 1.6 * 0.85 * glare).toFixed(3));
  s.setProperty("--p", p.toFixed(4));
  s.setProperty("--q", q.toFixed(4));
  s.setProperty("--d", d.toFixed(3));
  s.setProperty("--st", (1 + speed * 0.55).toFixed(3)); // stretches along the edge as it moves
  s.setProperty("--sq", (1 - speed * 0.12).toFixed(3)); // and flattens a touch
  np.style.opacity = e === "bottom" && fresh() && media.title ? Math.min(1, d).toFixed(3) : 0;
  if (edge || d > 0.01 || Math.abs(vd) > 0.01 || sw < 1 || flash > 0.01) raf = requestAnimationFrame(frame);
  else {
    s.opacity = 0;
    np.style.opacity = 0;
    shown = null;
  }
}

function set(c) {
  if (c && c.pal && c.pal !== pal) paint(c.pal);
  if (c && typeof c.g === "number") gl = Math.min(1, Math.max(0.1, c.g));
  if (c && els[c.edge]) {
    if (c.edge !== edge) {
      if (shown && shown !== c.edge) els[shown].style.opacity = 0;
      if (shown !== c.edge) { d = 0; vd = 0; }
      p = q = p0 = along(c.edge, c.y);
      vp = 0;
      sw = 0;
    }
    edge = shown = c.edge;
    want = along(c.edge, c.y);
  } else edge = null;
  if (!raf) raf = requestAnimationFrame(frame);
}

window.__TAURI__?.event.listen("vetro://glow", (e) => set(e.payload));
window.__TAURI__?.event.listen("vetro://media", (e) => {
  playing(e.payload);
  if (!raf) raf = requestAnimationFrame(frame);
});
window.__TAURI__?.event.listen("vetro://glow-bump", () => {
  flash = 1;
  if (!raf) raf = requestAnimationFrame(frame);
});
// Outside the app (previews): ?demo=right|left|top|bottom sweeps the light by itself.
const demo = new URLSearchParams(location.search).get("demo");
if (demo) {
  if (new URLSearchParams(location.search).get("np")) playing({ title: "Midnight City", artist: "M83", app: "Google Chrome", color: "120,200,255" });
  const t0 = performance.now();
  setInterval(() => set({ edge: demo, y: 0.5 + 0.38 * Math.sin((performance.now() - t0) / 700), g: +(new URLSearchParams(location.search).get("g") || 0.5), pal: new URLSearchParams(location.search).get("pal") || "jewel" }), 33);
}
