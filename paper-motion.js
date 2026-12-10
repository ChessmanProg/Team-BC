const paperMotion = (() => {
  const root = document.documentElement;
  const panelTimers = new WeakMap();
  let flight = null;

  function enabled() {
    return root.dataset.bcMotion === "on" && root.dataset.nexusFocus !== "on"
      && !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  }

  function resetPanel(panel) {
    if (panelTimers.has(panel)) clearTimeout(panelTimers.get(panel));
    panelTimers.delete(panel);
    delete panel.dataset.paperMotion;
  }

  function enterPanel(panel) {
    resetPanel(panel);
    if (!enabled()) return;
    panel.dataset.paperMotion = "opening";
    panelTimers.set(panel, setTimeout(() => resetPanel(panel), 235));
  }

  function exitPanel(panel, finish, milliseconds = 230) {
    if (!enabled()) {
      resetPanel(panel);
      finish();
      return;
    }
    if (panel.dataset.paperMotion === "closing") return;
    resetPanel(panel);
    panel.dataset.paperMotion = "closing";
    panelTimers.set(panel, setTimeout(() => {
      resetPanel(panel);
      finish();
    }, milliseconds));
  }

  function toolBounds(outlet) {
    const rect = outlet.getBoundingClientRect();
    const header = document.querySelector(".desk-topbar")?.getBoundingClientRect().bottom || 0;
    const top = Math.min(Math.max(rect.top, header + 14), header + 105);
    return { left: rect.left, top, width: rect.width, height: Math.min(310, window.innerHeight - top - 18) };
  }

  function cancelFlight() {
    if (!flight) return;
    const current = flight;
    flight = null;
    if (current.swap !== undefined) clearTimeout(current.swap);
    current.animation.cancel();
    current.sheet.remove();
    delete current.folder.dataset.paperFold;
  }

  function flySheet(folder, tool, closing) {
    if (!enabled() || typeof root.animate !== "function" || !folder || !(tool.width > 0 && tool.height > 48)) return null;
    const face = folder.querySelector(".desk-folder-face").getBoundingClientRect();
    if (face.width <= 0 || face.height <= 0) return null;

    const note = {
      left: face.left + face.width * 0.28,
      top: face.top + 8,
      width: face.width * 0.62,
      height: Math.min(84, face.height),
    };
    const raised = { ...note, top: Math.max(0, note.top - 33) };
    const sheet = document.createElement("div");
    sheet.className = "paper-motion-sheet";
    sheet.setAttribute("aria-hidden", "true");
    sheet.style.width = `${tool.width}px`;
    sheet.style.height = `${tool.height}px`;
    sheet.style.setProperty("--paper-motion-edge", getComputedStyle(folder).getPropertyValue("--folder-border").trim());
    document.body.append(sheet);
    folder.dataset.paperFold = closing ? "closing" : "opening";

    function frame(rect, tilt, opacity, offset) {
      const scaleX = rect.width / tool.width;
      const scaleY = rect.height / tool.height;
      return {
        transform: `translate(${rect.left}px, ${rect.top}px) scale(${scaleX}, ${scaleY}) rotate(${tilt}deg)`,
        opacity, offset,
      };
    }

    const frames = closing
      ? [frame(tool, 0, 0.95, 0), frame(raised, -6, 1, 0.68), frame(note, 0, 0, 1)]
      : [frame(note, 0, 0.9, 0), frame(raised, -6, 1, 0.34), frame(tool, 0, 0.93, 0.77), frame(tool, 0, 0, 1)];
    const animation = sheet.animate(frames, { duration: 265, easing: "cubic-bezier(.32,.05,.25,1)", fill: "both" });
    const current = { folder, sheet, animation };
    flight = current;
    animation.finished.then(() => {
      if (flight !== current) return;
      const navigate = current.navigate;
      cancelFlight();
      navigate?.();
    }, () => {});
    return current;
  }

  function openFolder(folder, outlet, navigate) {
    const current = enabled() ? flySheet(folder, toolBounds(outlet), false) : null;
    if (!current) {
      navigate();
      return;
    }
    current.navigate = navigate;
    current.swap = setTimeout(() => {
      if (flight !== current) return;
      current.navigate = null;
      navigate();
    }, 90);
  }

  function closeFolder(folder, tool) {
    flySheet(folder, tool, true);
  }

  return { enabled, enterPanel, exitPanel, resetPanel, toolBounds, cancelFlight, openFolder, closeFolder };
})();
