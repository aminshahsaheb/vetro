// Light studio: a small picture of the screen with its four lights, and a control for every
// part of them. Changes are saved as they're made, and Vetro shows them on the real screen.
(() => {
  const box = document.getElementById("studio");
  const EDGES = ["right", "left", "top", "bottom"];
  const NAMES = { all: "All", right: "Right", left: "Left", top: "Top", bottom: "Bottom" };
  const SWATCHES = ["82,164,255", "0,220,205", "80,220,110", "238,193,100", "255,140,60", "255,82,86", "238,108,144", "255,70,200", "168,126,244", "110,110,255", "226,232,255"];
  const PRESETS = { jewel: "Jewel", neon: "Neon", sunset: "Sunset", mono: "Mono", accent: "Accent" };
  let pick = "all";
  const buttons = (map, attr) => Object.entries(map).map(([k, v]) => `<button data-${attr}="${k}">${v}</button>`).join("");
  box.innerHTML = `<div class="txt"><b>Light studio</b><span>Colour, strength and length of the edge light</span></div>
    <div class="mini">${EDGES.map((e) => `<i class="m-${e}"></i>`).join("")}<b>Vetro</b></div>
    <div class="seg picks">${buttons(NAMES, "e")}</div>
    <div class="swatches">${SWATCHES.map((c) => `<button data-c="${c}"></button>`).join("")}</div>
    <input type="range" class="hue" min="0" max="359" aria-label="Hue">
    <label class="rng"><span>Strength</span><input type="range" data-k="edgeGlowLevel" min="0.2" max="1" step="0.05"></label>
    <label class="rng"><span>Length</span><input type="range" data-k="glowLength" min="0.2" max="1" step="0.05"></label>
    <div class="seg presets">${buttons(PRESETS, "p")}</div>
    <div class="studio-actions"><button class="pill-btn show">Preview on screen</button><button class="pill-btn quiet reset">Reset light</button></div>`;
  box.querySelectorAll("[data-c]").forEach((b) => b.style.setProperty("--s", b.dataset.c));

  const current = () => {
    const s = state.settings;
    if (s.glowColors?.length === 4) return [...s.glowColors];
    const set = window.PALETTES.get(s.glowPalette);
    return EDGES.map((e) => set[e].c);
  };
  function render(colors = current()) {
    const s = state.settings;
    EDGES.forEach((e, i) => box.querySelector(`.m-${e}`).style.setProperty("--c", colors[i]));
    const mini = box.querySelector(".mini").style;
    mini.setProperty("--g", box.querySelector('[data-k="edgeGlowLevel"]').value);
    mini.setProperty("--l", box.querySelector('[data-k="glowLength"]').value);
    box.querySelectorAll("[data-e]").forEach((b) => b.classList.toggle("on", b.dataset.e === pick));
    box.querySelectorAll("[data-p]").forEach((b) => b.classList.toggle("on", !(s.glowColors?.length === 4) && b.dataset.p === (s.glowPalette || "jewel")));
  }
  function sync() {
    for (const input of box.querySelectorAll("[data-k]")) input.value = state.settings[input.dataset.k] ?? 0.5;
    render();
  }
  const save = (change) => patch(change).then(sync);
  const withColor = (c) => {
    const list = current();
    if (pick === "all") list.fill(c);
    else list[EDGES.indexOf(pick)] = c;
    return list;
  };
  // Hue to a bright, soft light colour.
  const hue = (h) => [0, 8, 4].map((n) => Math.round(255 * (0.64 - 0.36 * Math.max(-1, Math.min(((n + h / 30) % 12) - 3, 9 - ((n + h / 30) % 12), 1))))).join(",");

  box.addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    if (b.dataset.e) { pick = b.dataset.e; render(); }
    else if (b.dataset.c) save({ glowColors: withColor(b.dataset.c) });
    else if (b.dataset.p) save({ glowPalette: b.dataset.p, glowColors: [] });
    else if (b.classList.contains("reset")) save({ glowPalette: "jewel", glowColors: [], edgeGlowLevel: 0.5, glowLength: 0.5 });
    else if (b.classList.contains("show")) window.__TAURI__?.core.invoke("preview_glow");
  });
  box.addEventListener("input", (ev) => render(ev.target.classList.contains("hue") ? withColor(hue(+ev.target.value)) : current()));
  box.addEventListener("change", (ev) => {
    const t = ev.target;
    save(t.classList.contains("hue") ? { glowColors: withColor(hue(+t.value)) } : { [t.dataset.k]: +t.value });
  });
  document.addEventListener("click", (ev) => ev.target.closest('[data-action="settings"]') && setTimeout(sync, 60));
  setTimeout(sync, 800);

  // Everything needed to look into a problem, on the clipboard.
  document.getElementById("diag")?.addEventListener("click", (ev) => {
    const report = [`Vetro ${state.version}`, navigator.userAgent, `Accessibility: ${state.trusted}`, `Settings: ${JSON.stringify(state.settings)}`].join("\n");
    navigator.clipboard.writeText(report).then(() => {
      ev.target.textContent = "Copied";
      setTimeout(() => (ev.target.textContent = "Copy diagnostics"), 1500);
    });
  });
})();
