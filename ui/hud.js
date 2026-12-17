// Vetro's level HUD. Vetro sends { kind, level 0..1, muted, secs } on every step.
const $ = (s) => document.querySelector(s);

const SPEAKER = '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>';
const svg = (body) => `<svg viewBox="0 0 24 24">${body}</svg>`;
const ICONS = {
  volume: svg(`${SPEAKER}<path class="w1" d="M15.5 9a4 4 0 0 1 0 6"/><path class="w2" d="M18 6.5a7.5 7.5 0 0 1 0 11"/>`),
  muted: svg(`${SPEAKER}<path class="x" d="m16 9.5 5 5"/><path class="x" d="m21 9.5-5 5"/>`),
  brightness: svg('<circle cx="12" cy="12" r="3.6"/><path class="sun" d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M5.5 18.5l1.4-1.4M17.1 6.9l1.4-1.4"/>'),
  keyboard: svg('<rect x="3" y="9" width="18" height="11" rx="2.5"/><path d="M8 16.5h8"/><path class="k k1" d="m6.5 4 1 1.8"/><path class="k k2" d="M12 3v2.6"/><path class="k k3" d="m17.5 4-1 1.8"/>'),
  monitor: svg('<rect x="3" y="4" width="18" height="12.5" rx="2"/><path d="M9 20h6M12 16.5V20"/><circle class="k k1" cx="12" cy="10.2" r="2.2"/>'),
  back: svg('<path class="c2" d="M11.5 7 6 12l5.5 5z"/><path class="c1" d="M19 7l-5.5 5 5.5 5z"/>'),
  forward: svg('<path class="c2" d="M12.5 7 18 12l-5.5 5z"/><path class="c1" d="M5 7l5.5 5L5 17z"/>'),
  scrub: svg('<path class="c1" d="M8.5 6.5v11L18 12z"/>'),
};

const SPAN = 146; // the fill's travel inside the track
let shown = "", last = -1e9, lastHit = -1e9;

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

// Shows one state. A new appearance plays the entrance; the action's own motion replays at most
// every 260 ms, so a continuous slide stays calm and costs nothing.
function paint(key, classes, level, text) {
  if (key !== shown) {
    $("#icon").innerHTML = ICONS[key] || ICONS.volume;
    shown = key;
  }
  const body = document.body, now = performance.now();
  const fresh = now - last > 1400; // the window has faded out since the last step
  last = now;
  body.style.setProperty("--v", level.toFixed(3));
  $("#thumb").style.width = `${Math.round(level * SPAN)}px`;
  $("#pct").textContent = text;
  $("#pct").style.fontSize = text.length > 5 ? "11px" : "";
  if (fresh || now - lastHit > 260) {
    body.className = classes;
    void body.offsetWidth; // restart the CSS animations
    body.className = `${classes} hit${fresh ? " enter" : ""}`;
    lastHit = now;
  } else {
    const keep = ["hit", "enter"].filter((c) => body.classList.contains(c));
    body.className = [classes, ...keep].join(" ");
  }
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
  const low = h.kind === "volume" && level < 0.4 ? " low" : "";
  paint(h.kind, h.kind + low, level, `${Math.round(level * 100)}%`);
}

window.__TAURI__?.event.listen("vetro://hud", (e) => render(e.payload));

// Browser preview: hud.html?demo=volume&level=0.62[&muted]
const q = new URLSearchParams(location.search);
render({ kind: q.get("demo") || "volume", level: Number(q.get("level") ?? 0.5), muted: q.has("muted"), secs: Number(q.get("secs") ?? 0) });
