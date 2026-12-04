/* Page transitions respect the user's saved preference and system setting. */
(() => {
  "use strict";
  const root = document.documentElement;
  const button = document.getElementById("bc-motion-toggle");
  const content = document.getElementById("page-content");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let preference = "on";
  try {
    if (localStorage.getItem("teamBcAmbientMotion") === "off") preference = "off";
  } catch {}

  function syncMotion() {
    const enabled = preference === "on" && !reduced.matches;
    root.dataset.bcMotion = enabled ? "on" : "off";
    button.setAttribute("aria-pressed", String(enabled));
    button.querySelector(".bc-motion-text").textContent = enabled ? "Motion on" : "Motion off";
    button.disabled = reduced.matches;
    button.title = reduced.matches ? "Reduced motion is enabled in your device settings" : "Toggle page transitions";
  }

  button.addEventListener("click", () => {
    preference = preference === "on" ? "off" : "on";
    try { localStorage.setItem("teamBcAmbientMotion", preference); } catch {}
    syncMotion();
  });
  reduced.addEventListener("change", syncMotion);
  syncMotion();

  new MutationObserver(() => {
    const section = content.firstElementChild;
    if (section && section.textContent.trim() !== "Loading…") section.classList.add("bc-reveal");
  }).observe(content, { childList: true });
})();
