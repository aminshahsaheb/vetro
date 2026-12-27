// One light language for the edge glow and the HUD: each edge has a body colour, a highlight
// and a depth tone, as "r,g,b". Keep new colours here so the two never drift apart.
window.PALETTES = (() => {
  const t = (c, hi, lo) => ({ c, hi, lo });
  const jewel = { right: t("82,164,255", "204,231,255", "22,82,208"), left: t("238,193,100", "255,243,212", "172,114,36"), top: t("168,126,244", "236,222,255", "88,52,186"), bottom: t("238,108,144", "255,220,229", "158,32,86") };
  const neon = { right: t("0,200,255", "170,240,255", "0,90,210"), left: t("255,226,0", "255,250,170", "190,130,0"), top: t("200,60,255", "235,170,255", "100,20,190"), bottom: t("255,40,110", "255,170,200", "170,0,70") };
  const sunset = { right: t("255,120,80", "255,205,175", "190,50,40"), left: t("255,190,90", "255,236,185", "200,110,20"), top: t("255,90,150", "255,195,220", "170,30,110"), bottom: t("255,140,60", "255,212,165", "180,60,10") };
  const m = t("225,232,255", "255,255,255", "120,132,175");
  const mono = { right: m, left: m, top: m, bottom: m };
  // macOS's own accent colour, lightened and darkened for the other two tones.
  function accent() {
    const probe = document.body.appendChild(document.createElement("i"));
    probe.style.background = "AccentColor";
    const rgb = (getComputedStyle(probe).backgroundColor.match(/\d+/g) || [0, 122, 255]).slice(0, 3).map(Number);
    probe.remove();
    const a = from(rgb.join(","));
    return { right: a, left: a, top: a, bottom: a };
  }
  // Builds the three tones from one colour (used for the accent and for cover art).
  function from(c) {
    const rgb = c.split(",").map(Number), mix = (to, k) => rgb.map((v) => Math.round(v + (to - v) * k)).join(",");
    return t(c, mix(255, 0.62), mix(0, 0.45));
  }
  return { from, get: (name) => (name === "accent" ? accent() : { jewel, neon, sunset, mono }[name] || jewel) };
})();
