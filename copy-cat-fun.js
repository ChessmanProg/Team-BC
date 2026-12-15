/* Paper-cutout reactions. No timers or pointer listeners survive leaving the Desk. */
const paperCat = (() => {
  const NAP_DELAY = 3 * 60 * 1000;
  const root = document.documentElement;
  let disposeDesk = null;
  const effects = new Map();

  function mascotMarkup() {
    return `<span class="desk-cat-stage" aria-hidden="true">
      <img class="desk-cat-original" src="./copy-cat.webp" width="240" height="240" alt="" decoding="async">
      <img class="desk-cat-curious" src="./copy-cat-curious.webp" width="320" height="320" alt="" decoding="async">
      <img class="desk-cat-night-curious" src="./copy-cat-night-curious.webp" width="320" height="320" alt="" decoding="async">
      <span class="desk-cat-eyes"><i class="desk-cat-eye"><i></i></i><i class="desk-cat-eye"><i></i></i></span>
      <img class="desk-cat-sleep" src="./copy-cat-sleep.webp" width="320" height="320" alt="" decoding="async">
      <img class="desk-cat-night-sleep" src="./copy-cat-night-sleep.webp" width="320" height="320" alt="" decoding="async">
      <span class="desk-cat-zzz"><i>z</i><i>z</i><i>Z</i></span>
      <img class="desk-cat-startled" src="./copy-cat-startled.webp" width="320" height="320" alt="" decoding="async">
      <img class="desk-cat-night-startled" src="./copy-cat-night-startled.webp" width="320" height="320" alt="" decoding="async">
    </span>`;
  }

  function clearDesk() {
    const dispose = disposeDesk;
    disposeDesk = null;
    dispose?.();
  }

  function bindMascot(button, isOpen, stopPlaying) {
    clearDesk();
    const stage = button.querySelector(".desk-cat-stage");
    const label = button.querySelector(".desk-cat-label");
    const listeners = [];
    let idle, waking, frame;
    let disposed = false;
    let lampTask = false;
    let pointer = null;
    const visible = () => !disposed && isOpen() && !document.hidden;
    const active = () => visible() && paperMotion.enabled() && !lampTask;

    function listen(node, type, handler, options) {
      node.addEventListener(type, handler, options);
      listeners.push(() => node.removeEventListener(type, handler, options));
    }
    function mood(value, caption = "Play hide-and-seek") {
      button.dataset.catMood = value;
      if (!button.dataset.playing && !lampTask) label.textContent = caption;
    }
    function cancelIdle() {
      if (idle !== undefined) clearTimeout(idle);
      idle = undefined;
    }
    function resetEyes() {
      if (frame !== undefined) window.cancelAnimationFrame?.(frame);
      frame = undefined;
      pointer = null;
      stage.style.removeProperty("--cat-look-x");
      stage.style.removeProperty("--cat-look-y");
    }
    function restartIdle() {
      cancelIdle();
      if (!active() || button.dataset.catMood !== "awake" || button.dataset.playing) return;
      idle = setTimeout(() => {
        idle = undefined;
        if (active() && button.dataset.catMood === "awake" && !button.dataset.playing) {
          resetEyes();
          mood("sleeping", "Wake Copy Cat");
        }
      }, NAP_DELAY);
    }
    function activity() {
      if (button.dataset.catMood === "awake") restartIdle();
    }
    function pointEyes() {
      frame = undefined;
      if (!pointer || !active() || button.dataset.catMood !== "awake" || button.dataset.playing) return;
      const box = stage.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const dx = pointer.x - (box.left + box.width * .51);
      const dy = pointer.y - (box.top + box.height * .335);
      const distance = Math.hypot(dx, dy);
      // Limit travel to a small part of each eye, irrespective of screen size.
      const travel = box.width * .018 / Math.max(distance, 30);
      stage.style.setProperty("--cat-look-x", (dx * travel).toFixed(2) + "px");
      stage.style.setProperty("--cat-look-y", (dy * travel * 1.15).toFixed(2) + "px");
    }
    function move(event) {
      activity();
      if (!active() || event.pointerType === "touch" ||
          button.dataset.catMood !== "awake" || button.dataset.playing) return;
      pointer = { x: event.clientX, y: event.clientY };
      if (frame === undefined) {
        if (window.requestAnimationFrame) frame = window.requestAnimationFrame(pointEyes);
        else pointEyes();
      }
    }
    function wake() {
      if (lampTask) return true;
      if (button.dataset.catMood === "awake") return false;
      if (!active()) {
        mood("awake");
        return false;
      }
      if (button.dataset.catMood === "waking") return true;
      const reactions = ["Huh?! I'm awake!", "Oh! You found me.", "I wasn't sleeping!"];
      mood("waking", reactions[Math.floor(Math.random() * reactions.length)]);
      waking = setTimeout(() => {
        waking = undefined;
        if (!isOpen()) return;
        mood("awake");
        restartIdle();
      }, 1200);
      return true;
    }
    function beginLampTask() {
      if (!active()) return false;
      stopPlaying?.();
      cancelIdle();
      if (waking !== undefined) clearTimeout(waking);
      waking = undefined;
      resetEyes();
      lampTask = true;
      mood("awake");
      button.dataset.catTask = "lamp";
      button.setAttribute("aria-disabled", "true");
      label.textContent = "At the lamp…";
      return true;
    }
    function endLampTask() {
      if (!lampTask) return;
      lampTask = false;
      delete button.dataset.catTask;
      button.removeAttribute("aria-disabled");
      mood("awake");
      if (!disposed) restartIdle();
    }
    function sync() {
      if (!paperMotion.enabled() || !isOpen()) {
        cancelIdle();
        if (waking !== undefined) clearTimeout(waking);
        waking = undefined;
        resetEyes();
        mood("awake");
      } else if (document.hidden) {
        cancelIdle();
        resetEyes();
      } else restartIdle();
    }
    mood("awake");
    for (const pose of ["curious", "sleep", "startled", "night-curious", "night-sleep", "night-startled"]) {
      const image = stage.querySelector(".desk-cat-" + pose);
      const ready = () => {
        if (image.complete && image.naturalWidth) stage.setAttribute("data-" + pose + "-ready", "");
      };
      ready();
      listen(image, "load", ready);
    }
    listen(document, "pointermove", move, { passive: true });
    listen(document, "pointerdown", activity, { passive: true });
    listen(document, "keydown", () => { resetEyes(); activity(); });
    listen(document, "scroll", activity, { capture: true, passive: true });
    listen(document, "pointerleave", resetEyes);
    listen(window, "blur", resetEyes);
    listen(document, "visibilitychange", sync);
    const observer = typeof MutationObserver === "function" ? new MutationObserver(sync) : null;
    observer?.observe(root, { attributes: true, attributeFilter: ["data-bc-motion", "data-nexus-focus"] });
    restartIdle();

    disposeDesk = () => {
      disposed = true;
      listeners.forEach(remove => remove());
      observer?.disconnect?.();
      cancelIdle();
      if (waking !== undefined) clearTimeout(waking);
      resetEyes();
      stopPlaying?.();
      endLampTask();
    };
    return { wake, activity, resetEyes, beginLampTask, endLampTask };
  }

  function loading(text) {
    return `<div class="paper-cat-loading" role="status"><p class="muted">${escapeHtml(text)}</p>
      <span class="paper-cat-load-scene" aria-hidden="true">
        <span class="paper-cat-load-folder"></span><span class="paper-cat-load-paper"></span>
        <span class="paper-cat-load-flap"></span>
        <img class="paper-cat-load-tug" src="./copy-cat-nudge.webp" width="320" height="320" alt="" decoding="async">
        <span class="paper-cat-load-sweat"></span>
      </span></div>`;
  }

  function clearEffect(host) {
    const prior = effects.get(host);
    if (!prior) return;
    effects.delete(host);
    clearTimeout(prior.timeout);
    prior.node.remove();
  }
  function clearEffects() {
    for (const host of effects.keys()) clearEffect(host);
  }
  function popEffect(host, name, scene, caption, duration) {
    if (!host?.isConnected || !paperMotion.enabled() || document.hidden) return;
    clearEffect(host);
    const node = document.createElement("div");
    node.className = "paper-cat-pop paper-cat-" + name;
    node.setAttribute("aria-hidden", "true");
    node.innerHTML = '<div class="paper-cat-pop-scene">' + scene + '</div><strong class="paper-cat-pop-title">' + caption + '</strong>';
    host.append(node);
    const timeout = setTimeout(() => clearEffect(host), duration);
    effects.set(host, { node, timeout });
  }

  const confettiColors = ["#a5b78c", "#d09d60", "#c56a54", "#aac4d5", "#c3a9d6", "#e1d19b"];
  function fragments(kind) {
    const count = kind === "shred" ? 12 : 18;
    return Array.from({ length: count }, (_, i) => {
      const spread = i / (count - 1) * 2 - 1;
      const x = Math.round(spread * (kind === "shred" ? 70 : 86));
      const y = kind === "shred" ? 22 + (i % 4) * 6 : -30 - (i % 5) * 10;
      const spin = Math.round(spread * 280 + (i % 3) * 50);
      return `<i class="paper-cat-fragment" style="--piece-x:${x}px;--piece-y:${y}px;--piece-spin:${spin}deg;--piece-color:${confettiColors[i % confettiColors.length]};--piece-delay:${(i % 5) * 26}ms"></i>`;
    }).join("");
  }
  function shred(host) {
    popEffect(host, "shred", '<span class="paper-cat-shred-card"></span><span class="paper-cat-shred-machine"><i></i></span>' +
      '<span class="paper-cat-shred-bin"></span>' + fragments("shred"), "Shredded!", 2100);
  }
  function celebrate(host) {
    popEffect(host, "party", '<img class="paper-cat-party-cat" src="./copy-cat.webp" width="240" height="240" alt="" decoding="async">' +
      fragments("party"), "Target reached!", 2450);
  }

  return { mascotMarkup, bindMascot, clearDesk, loading, shred, celebrate, clearEffects };
})();
