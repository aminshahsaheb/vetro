// Vetro's edge light, drawn by a shader: a pool of liquid light swells out of the screen edge
// under the finger, with the same meniscus, caustics and bubbles as the HUD. Rust sends
// { edge, y, g, pal } about 30 times a second while an edge is slid, then null. Nothing is
// drawn unless something is visible.
const EDGES = ["right", "left", "top", "bottom"];
const DEPTH = 230; // how far the light may reach into the screen, css px
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const cv = document.getElementById("light");
const gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
const np = document.getElementById("np");

const FRAG = `precision highp float;
uniform vec2 res; uniform float edge, px, p, q, t, depth, speed, size, power, shock, flash;
uniform vec3 cMid, cHi, cLo;
float hash(vec2 v){ return fract(sin(dot(v, vec2(41.3, 289.1))) * 43758.5453); }
vec3 sum = vec3(0.0); float al = 0.0;
void add(vec3 c, float a){ sum += c * a; al += a; }
void main(){
  vec2 f = gl_FragCoord.xy / px, r = res / px;
  float len = edge < 1.5 ? r.y : r.x;
  float s = edge < 1.5 ? r.y - f.y : f.x;                 // along the edge
  float d = edge < 0.5 ? r.x - f.x : edge < 1.5 ? f.x : edge < 2.5 ? r.y - f.y : f.y; // into the screen
  float x = s - p * len, w = 120.0 * size * (1.0 + speed * 0.9);
  float e = exp(-x * x / (w * w)), x2 = s - q * len, e2 = exp(-x2 * x2 / (w * w * 7.0));
  // the liquid's surface, two waves of different length, livelier with speed
  float wave = sin(s * 0.052 + t * 5.0) + 0.55 * sin(s * 0.117 - t * 7.6);
  float surf = depth * size * (40.0 * e + 11.0 * e2) + wave * (1.6 + 8.0 * speed) * e * depth;
  float inside = smoothstep(surf + 1.5, surf - 9.0, d);
  float k = clamp(d / max(surf, 1.0), 0.0, 1.0);
  add(mix(cHi, cMid, smoothstep(0.0, 0.8, k)), inside * e * 0.62);
  // the meniscus, split slightly into its colours like light leaving glass
  float m = exp(-abs(d - surf) / 1.3);
  add(vec3(1.0), m * e * 0.75);
  add(cHi * vec3(1.25, 0.8, 0.9), exp(-abs(d - surf - 2.6) / 1.4) * e * 0.55);
  add(cHi * vec3(0.75, 1.0, 1.3), exp(-abs(d - surf + 2.6) / 1.4) * e * 0.55);
  // caustics moving inside the liquid
  float c1 = sin(s * 0.07 + sin(d * 0.16 + t * 2.1) * 2.4 + t * 1.2), c2 = sin(d * 0.13 - t * 1.8 + sin(s * 0.031 + t) * 3.0);
  add(cHi, pow(abs(c1 * c2), 3.0) * inside * e * 0.55);
  // bubbles drifting along it
  vec2 g = vec2((s + t * 34.0) / 24.0, d / 13.0), id = floor(g), o = fract(g) - 0.5;
  o.x *= 24.0 / 13.0;
  float h = hash(id);
  add(vec3(1.0), step(0.83, h) * smoothstep(0.2 * h, 0.04, length(o)) * inside * e * 0.8);
  // aura fading into the screen, two tones deep
  float out_ = max(d - surf, 0.0);
  add(mix(cMid, cLo, clamp(out_ / 70.0, 0.0, 1.0)), exp(-out_ / (26.0 * size)) * (e * 0.5 + e2 * 0.16) * depth);
  // white-hot point under the finger
  add(mix(vec3(1.0), cHi, 0.2), exp(-d / 5.0) * exp(-x * x / 900.0) * 0.95);
  // touch-down shockwave running out both ways
  add(cHi, exp(-abs(abs(x) - shock * len) / 16.0) * (1.0 - shock) * exp(-d / 4.0) * 1.2);
  float raw = max(al, 0.001);
  al *= power * (1.0 - smoothstep(float(${DEPTH}) * 0.65, float(${DEPTH}), d));
  vec3 col = mix(sum / raw, vec3(1.0), flash * 0.65);
  float a = clamp(al * (1.0 + flash), 0.0, 1.0);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0) * a, a);
}`;

let loc = {};
function build() {
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, "attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }"], [gl.FRAGMENT_SHADER, FRAG]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(sh));
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(prog, "a");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  loc = {};
  for (const n of ["res", "edge", "px", "p", "q", "t", "depth", "speed", "size", "power", "shock", "flash", "cMid", "cHi", "cLo"]) loc[n] = gl.getUniformLocation(prog, n);
}
if (gl) {
  build();
  cv.addEventListener("webglcontextlost", (e) => e.preventDefault());
  cv.addEventListener("webglcontextrestored", build);
}

// Places the one canvas along an edge. The light is soft, so 1 canvas pixel per css pixel is enough.
const PX = 1;
function place(e) {
  const vert = e === "right" || e === "left", w = vert ? DEPTH : innerWidth, h = vert ? innerHeight : DEPTH;
  cv.width = w * PX;
  cv.height = h * PX;
  Object.assign(cv.style, { display: "block", width: `${w}px`, height: `${h}px`, left: e === "right" ? "auto" : "0", right: e === "right" ? "0" : "auto", top: e === "bottom" ? "auto" : "0", bottom: e === "bottom" ? "0" : "auto" });
  gl?.viewport(0, 0, cv.width, cv.height);
}

// y runs bottom to top on the sides and left to right on top and bottom.
const along = (e, y) => (e === "left" || e === "right" ? 1 - y : y);
let edge = null, shown = null, want = 0.5, p = 0.5, vp = 0, q = 0.5, d = 0, vd = 0, raf = 0, last = 0;
let pal = "jewel", tones = PALETTES.get(pal), strength = 0.5, sw = 1, flash = 0;
let media = null;
const fresh = () => media && performance.now() - media.at < 30000;

function frame(now) {
  raf = 0;
  const dt = Math.min(0.034, (now - last) / 1000 || 0.016);
  last = now;
  const e = edge || shown;
  if (!e || !gl) return;
  vp += (240 * (want - p) - 23 * vp) * dt; // a soft spring, so the pool trails and settles
  p += vp * dt;
  if (still) { p = want; vp = 0; }
  q += (p - q) * Math.min(1, dt * 4.5);
  vd += (175 * ((edge ? 1 : 0) - d) - 14 * vd) * dt; // swells past full, then settles
  d += vd * dt;
  if (d < 0) { d = 0; vd = 0; }
  if (sw < 1) sw = Math.min(1, sw + dt * 1.9);
  flash = Math.max(0, flash - dt * 3.2);
  const tone = e === "bottom" && fresh() && media.color ? PALETTES.from(media.color) : tones[e];
  const vec = (c) => c.split(",").map((v) => v / 255);
  gl.uniform2f(loc.res, cv.width, cv.height);
  gl.uniform1f(loc.px, PX);
  gl.uniform1f(loc.edge, EDGES.indexOf(e));
  gl.uniform1f(loc.p, p);
  gl.uniform1f(loc.q, q);
  gl.uniform1f(loc.t, still ? 0 : now / 1000);
  gl.uniform1f(loc.depth, d * (1 + 0.04 * Math.sin(now / 260)));
  gl.uniform1f(loc.speed, Math.min(1, Math.abs(vp) * 2.2));
  gl.uniform1f(loc.size, 0.35 + 0.8 * strength);
  gl.uniform1f(loc.power, Math.min(1, d * 1.3) * (0.4 + 0.75 * strength));
  gl.uniform1f(loc.shock, sw);
  gl.uniform1f(loc.flash, flash);
  gl.uniform3fv(loc.cMid, vec(tone.c));
  gl.uniform3fv(loc.cHi, vec(tone.hi));
  gl.uniform3fv(loc.cLo, vec(tone.lo));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  np.style.opacity = e === "bottom" && fresh() && media.title ? Math.min(1, d).toFixed(3) : 0;
  np.style.setProperty("--nc", tone.c);
  if (edge || d > 0.01 || Math.abs(vd) > 0.01 || flash > 0.01) raf = requestAnimationFrame(frame);
  else {
    cv.style.display = "none";
    np.style.opacity = 0;
    shown = null;
  }
}
const run = () => { if (!raf) raf = requestAnimationFrame(frame); };

function set(c) {
  if (c && typeof c.g === "number") strength = Math.min(1, Math.max(0.1, c.g));
  if (c && c.pal && c.pal !== pal) tones = PALETTES.get((pal = c.pal));
  if (c && EDGES.includes(c.edge)) {
    if (c.edge !== edge) {
      if (shown !== c.edge) { place(c.edge); d = 0; vd = 0; }
      p = q = along(c.edge, c.y);
      vp = 0;
      sw = 0;
    }
    edge = shown = c.edge;
    want = along(c.edge, c.y);
  } else edge = null;
  run();
}
function playing(info) {
  media = { ...info, at: performance.now() };
  np.querySelector("b").textContent = [info.title, info.artist].filter(Boolean).join(" · ");
  np.querySelector("span").textContent = info.app || "";
}

window.__TAURI__?.event.listen("vetro://glow", (e) => set(e.payload));
window.__TAURI__?.event.listen("vetro://media", (e) => { playing(e.payload); run(); });
window.__TAURI__?.event.listen("vetro://glow-bump", () => { flash = 1; run(); });
// Outside the app (previews): ?demo=right|left|top|bottom sweeps the light by itself.
const q_ = new URLSearchParams(location.search), demo = q_.get("demo");
if (demo) {
  if (q_.get("np")) playing({ title: "Midnight City", artist: "M83", app: "Google Chrome", color: "120,200,255" });
  const t0 = performance.now();
  setInterval(() => set({ edge: demo, y: 0.5 + 0.3 * Math.sin((performance.now() - t0) / 700), g: +(q_.get("g") || 0.5), pal: q_.get("pal") || "jewel" }), 33);
}
