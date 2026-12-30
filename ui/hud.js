// Vetro's level HUD: a glass capsule that fills with liquid, sloshing with the speed of the
// slide. Vetro sends { kind, level 0..1, muted, secs } on every step.
const $ = (s) => document.querySelector(s);

const SPEAKER = '<path class="f" d="M4.3 9.7h3L12 5.7v12.6l-4.7-4H4.3z"/>';
const svg = (body) => `<svg viewBox="0 0 24 24">${body}</svg>`;
const ICONS = {
  volume: svg(`${SPEAKER}<path class="w1" d="M15.4 9.4a3.7 3.7 0 0 1 0 5.2"/><path class="w2" d="M18.1 6.7a7.4 7.4 0 0 1 0 10.6"/><path class="w3" d="M20.7 4a11 11 0 0 1 0 16"/>`),
  muted: svg(`${SPEAKER}<path class="x" d="m16 9.6 4.4 4.8"/><path class="x" d="m20.4 9.6-4.4 4.8"/>`),
  brightness: svg('<circle class="f" cx="12" cy="12" r="3.9"/><path class="sun" d="M12 2.9v2.1M12 19v2.1M2.9 12H5M19 12h2.1M5.6 5.6l1.5 1.5M16.9 16.9l1.5 1.5M5.6 18.4l1.5-1.5M16.9 7.1l1.5-1.5"/>'),
  keyboard: svg('<rect x="3" y="9" width="18" height="11" rx="2.6"/><path d="M7.4 12.4h.01M10.5 12.4h.01M13.5 12.4h.01M16.6 12.4h.01M8.6 16.2h6.8"/><path class="k k1" d="m6.6 4.2.9 1.7"/><path class="k k2" d="M12 3.2v2.5"/><path class="k k3" d="m17.4 4.2-.9 1.7"/>'),
  monitor: svg('<rect x="3" y="4" width="18" height="12.6" rx="2.2"/><path d="M9 20h6M12 16.6V20"/><circle class="f k k1" cx="12" cy="10.3" r="2.1"/>'),
  back: svg('<path class="f c2" d="M11.2 7.4v9.2L5.7 12z"/><path class="f c1" d="M18.6 7.4v9.2L13.1 12z"/>'),
  forward: svg('<path class="f c2" d="M12.8 7.4v9.2l5.5-4.6z"/><path class="f c1" d="M5.4 7.4v9.2L10.9 12z"/>'),
  scrub: svg('<path class="f c1" d="M8.6 6.8v10.4L17.6 12z"/>'),
};

// Seconds as the HUD shows them: "+15 s", "−1:30".
function jump(t) {
  const a = Math.round(Math.abs(t));
  const sign = t < 0 ? "\u2212" : "+";
  return a < 60 ? `${sign}${a} s` : `${sign}${Math.floor(a / 60)}:${String(a % 60).padStart(2, "0")}`;
}

// A playhead time: "4:05", "1:02:09".
function clock(t) {
  const a = Math.max(0, Math.round(t));
  const h = Math.floor(a / 3600), m = Math.floor((a % 3600) / 60), s = String(a % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

const LABELS = {
  en: { volume: "Volume", muted: "Sound", brightness: "Brightness", monitor: "Display", keyboard: "Keys", back: "Rewind", forward: "Forward", scrub: "Seek" },
  fa: { volume: "صدا", muted: "صدا", brightness: "روشنایی", monitor: "نمایشگر", keyboard: "نور کیبورد", back: "عقب", forward: "جلو", scrub: "پخش" },
};
let lang = "en", palName = "jewel", sparks = [], colors = [], langAt = -1e9, lastTone = "", frames = 0;
const EDGE_OF = { volume: "right", brightness: "left", monitor: "left", keyboard: "top", back: "bottom", forward: "bottom", scrub: "bottom" };
const readLang = () =>
  performance.now() - langAt > 4000 && (langAt = performance.now()) &&
  window.__TAURI__?.core.invoke("get_state").then((s) => {
    lang = s.settings.language || "en";
    palName = s.settings.glowPalette || "jewel";
    colors = s.settings.glowColors || [];
    lastTone = "";
  }).catch(() => {});
readLang();

const W = 320, H = 72, cv = $("#liq"), c = cv.getContext("2d");
const dpr = window.devicePixelRatio || 1;
cv.width = W * dpr;
cv.height = H * dpr;
c.scale(dpr, dpr);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const bubbles = Array.from({ length: 11 }, () => ({ x: Math.random(), y: Math.random(), r: 0.7 + Math.random() * 1.8, s: 0.4 + Math.random() }));
let target = 0, level = 0, vel = 0, slosh = 0, phase = 0, raf = 0, until = 0;
let tones = ["204,231,255", "82,164,255", "22,82,208"];

// The liquid's surface: two waves of different length, so it never looks mechanical.
const surface = (y, off, amp) => level * W + Math.sin(y / 11 + phase + off) * amp + Math.sin(y / 5.5 - phase * 1.7 + off) * amp * 0.4;

function liquid(off, extra, alpha, amp) {
  const [hi, mid, deep] = tones, g = c.createLinearGradient(0, 0, Math.max(level * W, 1), 0);
  g.addColorStop(0, `rgba(${deep},${alpha})`);
  g.addColorStop(0.65, `rgba(${mid},${alpha * 0.9})`);
  g.addColorStop(1, `rgba(${hi},${alpha})`);
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, 0);
  for (let y = 0; y <= H; y += 3) c.lineTo(surface(y, off, amp) + extra, y);
  c.lineTo(0, H);
  c.closePath();
  c.fill();
}

function draw() {
  raf = 0;
  // Once the liquid is still, half the frame rate is plenty.
  if (Math.abs(target - level) < 0.002 && slosh < 0.03 && !sparks.length && frames++ & 1) {
    if (performance.now() < until) raf = requestAnimationFrame(draw);
    return;
  }
  vel = vel * 0.8 + (target - level) * 0.14;
  level = still ? target : level + vel;
  slosh = Math.max(slosh * 0.94, Math.min(1, Math.abs(vel) * 14));
  phase += 0.11 + slosh * 0.12;
  c.clearRect(0, 0, W, H);
  if (level > 0.004) {
    const amp = still ? 0 : 1.6 + slosh * 10;
    liquid(2.1, 7, 0.36, amp); // the far side of the liquid
    liquid(0, 0, 0.88, amp);
    c.save(); // caustics drifting inside the liquid
    c.beginPath();
    c.rect(0, 0, Math.max(0, level * W - 6), H);
    c.clip();
    c.lineWidth = 6;
    for (let k = 0; k < 3; k++) {
      c.beginPath();
      for (let x = 0; x <= level * W; x += 7) {
        const y = H * (0.34 + 0.2 * k) + Math.sin(x / 23 + phase * (1 + k * 0.3) + k * 2) * 7 + Math.sin(x / 11 - phase * 1.4) * 3;
        c[x ? "lineTo" : "moveTo"](x, y);
      }
      c.strokeStyle = "rgba(255,255,255,.065)";
      c.stroke();
    }
    c.restore();
    for (const [dx, col] of [[2.4, "rgba(255,110,170,.55)"], [-2.4, "rgba(100,210,255,.55)"]]) {
      c.beginPath(); // the surface splits light into its colours
      for (let y = 0; y <= H; y += 3) c[y ? "lineTo" : "moveTo"](surface(y, 0, amp) + dx, y);
      c.strokeStyle = col;
      c.lineWidth = 1.4;
      c.stroke();
    }
    c.beginPath(); // light caught on the surface
    for (let y = 0; y <= H; y += 3) c[y ? "lineTo" : "moveTo"](surface(y, 0, amp), y);
    c.strokeStyle = "rgba(255,255,255,.85)";
    c.lineWidth = 1.6;
    c.stroke();
    c.strokeStyle = `rgba(${tones[0]},.22)`; // a soft halo without the cost of a blurred shadow
    c.lineWidth = 7;
    c.stroke();
    const shine = c.createLinearGradient(0, 4, 0, H * 0.4);
    shine.addColorStop(0, "rgba(255,255,255,.4)");
    shine.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = shine;
    c.beginPath();
    c.roundRect(20, 4, Math.max(0, level * W - 34), H * 0.3, H * 0.15);
    c.fill();
    for (const b of bubbles) {
      b.y -= b.s * 0.006 * (1 + slosh * 4);
      if (b.y < 0.08) { b.y = 0.95; b.x = Math.random(); }
      const x = b.x * (level * W - 12);
      if (x < 6) continue;
      c.beginPath();
      c.arc(x, b.y * H, b.r, 0, 7);
      c.fillStyle = "rgba(255,255,255,.42)";
      c.fill();
    }
  }
  sparks = sparks.filter((k) => k.life > 0);
  for (const k of sparks) {
    k.x += k.vx;
    k.y += k.vy;
    k.life -= 0.03;
    c.beginPath();
    c.arc(k.x, k.y, 0.4 + 1.8 * Math.max(0, k.life), 0, 7);
    c.fillStyle = `rgba(255,255,255,${Math.max(0, k.life)})`;
    c.fill();
  }
  if (performance.now() < until) raf = requestAnimationFrame(draw);
}

let shown = "", last = -1e9, lastHit = -1e9, idle = 0;

// Shows one state. A new appearance pours the liquid in; the icon's own motion replays at most
// every 260 ms, so a continuous slide stays calm.
function paint(key, classes, value, text) {
  if (key !== shown) {
    $("#icon").innerHTML = ICONS[key] || ICONS.volume;
    shown = key;
  }
  const body = document.body, now = performance.now();
  clearTimeout(idle);
  // The window fades out 1.3 s after the last step; then nothing should keep animating.
  idle = setTimeout(() => body.classList.remove("hit", "enter"), 1900);
  const fresh = now - last > 1400;
  last = now;
  body.style.setProperty("--v", value.toFixed(3));
  $("#label").textContent = LABELS[lang]?.[key] ?? "";
  $("#pct").textContent = text;
  $("#pct").style.fontSize = text.length > 5 ? "17px" : "";
  if (fresh || now - lastHit > 260) {
    body.className = classes;
    void body.offsetWidth;
    body.className = `${classes} hit${fresh ? " enter" : ""}`;
    lastHit = now;
  } else {
    const keep = ["hit", "enter"].filter((k) => body.classList.contains(k));
    body.className = [classes, ...keep].join(" ");
  }
  // Follow the edge light's colours, so the pill and the light always match.
  const toneKey = `${key}|${palName}|${colors}`;
  if (toneKey !== lastTone) {
    lastTone = toneKey;
    const side = EDGE_OF[key];
    const own = !side ? null
      : colors.length === 4 ? window.PALETTES.from(colors[["right", "left", "top", "bottom"].indexOf(side)])
      : palName !== "jewel" ? window.PALETTES.get(palName)[side] : null;
    for (const [name, value_] of [["--hi", own?.hi], ["--mid", own?.c], ["--deep", own?.lo]])
      value_ ? body.style.setProperty(name, value_) : body.style.removeProperty(name);
    const style = getComputedStyle(body);
    tones = ["--hi", "--mid", "--deep"].map((v) => style.getPropertyValue(v).trim());
  }
  if (value >= 0.995 && key !== "muted" && !sparks.length)
    sparks = Array.from({ length: 20 }, () => ({ x: W - 40 - Math.random() * 40, y: H / 2, vx: (Math.random() - 0.5) * 3.4, vy: (Math.random() - 0.5) * 2.6, life: 0.6 + Math.random() * 0.4 }));
  if (fresh) {
    readLang();
    level = value * 0.5;
    vel = 0;
  }
  target = value;
  until = now + 1900;
  if (!raf) raf = requestAnimationFrame(draw);
}

function render(h) {
  const clamp = (v) => Math.max(0, Math.min(1, v));
  if (h.kind === "seek" && h.level >= 0) return paint("scrub", "seek scrub", clamp(h.level), clock(h.secs));
  if (h.kind === "seek") {
    const key = h.secs < 0 ? "back" : "forward";
    return paint(key, `seek ${key}`, clamp(Math.abs(h.secs) / 60), jump(h.secs));
  }
  if (h.kind === "volume" && h.muted) return paint("muted", "muted", 0, "Muted");
  const level = clamp(h.level);
  const a = level > 0.72 ? " a1 a2 a3" : level > 0.38 ? " a1 a2" : level > 0.02 ? " a1" : "";
  const limit = level >= 0.995 || level <= 0.005 ? " limit" : "";
  paint(h.kind, h.kind + a + limit, level, `${Math.round(level * 100)}%`);
}

window.__TAURI__?.event.listen("vetro://hud", (e) => render(e.payload));

// Browser preview: hud.html?demo=volume&level=0.62[&muted]
const q = new URLSearchParams(location.search);
render({ kind: q.get("demo") || "volume", level: Number(q.get("level") ?? 0.5), muted: q.has("muted"), secs: Number(q.get("secs") ?? 0) });
