/* A minute-accurate Philippine Time atmosphere, active only on the Paper Desk. */
const livingDesk = (() => {
  const philippine = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const DAY_START = 6;
  const NIGHT_START = 18;
  let dispose = null;

  function philippineTime(now) {
    const parts = Object.fromEntries(philippine.formatToParts(now).map(({ type, value }) => [type, value]));
    const hour = Number(parts.hour);
    return {
      light: hour >= DAY_START && hour < NIGHT_START ? "day" : "night",
      clock: (hour % 12 || 12) + ":" + parts.minute + (hour < 12 ? " AM" : " PM") + " ET",
    };
  }

  function stop() {
    const previous = dispose;
    dispose = null;
    previous?.();
  }

  function start(desk, isOpen, mascot) {
    stop();
    const ws = document.getElementById("workspace");
    const topbar = ws.querySelector(".desk-topbar");
    const heading = ws.querySelector(".page-head");
    const subtitle = document.getElementById("page-subtitle");
    const lamp = desk.querySelector(".desk-filing-lamp");
    const filing = desk.querySelector(".desk-filing");
    const home = desk.querySelector(".desk-cat-stage");
    const lampSwitch = lamp.querySelector(".desk-lamp-switch");
    // Preload small, aligned three-frame sprite sheets once, with no forced delay.
    const sheets = Object.fromEntries(["day", "night"].map(light => {
      const image = document.createElement("img");
      image.src = "./copy-cat-lamp-" + light + ".webp";
      image.decoding = "async";
      return [light, image];
    }));
    const clock = document.createElement("time");
    clock.id = "desk-et-clock";
    clock.className = "desk-et-clock";
    clock.title = "Philippine Time · Day 6 AM–6 PM, night 6 PM–6 AM";
    topbar.append(clock);

    const scene = document.createElement("div");
    scene.className = "desk-daylight-window";
    scene.setAttribute("aria-hidden", "true");
    // Small decorative layers over the existing paper artwork, not new panels.
    const cloud = '<svg class="desk-drifting-cloud" viewBox="0 0 96 40" focusable="false"><path d="M14 35a12 12 0 0 1-1-24 15 15 0 0 1 28-3 18 18 0 0 1 32 9 11 11 0 1 1 8 21H14Z"/></svg>';
    scene.innerHTML = '<img class="desk-window-day" src="./desk-window-day.webp" width="480" height="260" alt="" decoding="async">' +
      '<img class="desk-window-night" src="./desk-window-night.webp" width="480" height="260" alt="" decoding="async">' +
      '<span class="desk-window-weather" aria-hidden="true"><span class="desk-sky-pane desk-sky-left">' + cloud +
      '</span><span class="desk-sky-pane desk-sky-right">' + cloud + '</span></span>' +
      '<span class="desk-window-starlight" aria-hidden="true"><i class="desk-star desk-star-one"></i><i class="desk-star desk-star-two"></i><i class="desk-star desk-star-three"></i>' +
      '<span class="desk-sky-pane desk-sky-left"><i class="desk-meteor"></i></span></span>';
    heading.append(scene);

    let timer;
    let stopped = false;
    let desiredLampOn = false;
    let errand = null;
    const lampIsOn = () => desk.dataset.lampOn === "true";
    function setLamp(on) {
      desk.dataset.lampOn = String(on);
      lamp.setAttribute("aria-pressed", String(on));
      lamp.title = on ? "Turn desk lamp off" : "Turn desk lamp on";
    }
    function finishErrand(applyLatest) {
      const trip = errand;
      if (!trip) return;
      errand = null;
      trip.animation?.cancel();
      trip.runner.remove();
      delete lamp.dataset.tapping;
      lamp.removeAttribute("aria-busy");
      if (applyLatest && !stopped && isOpen()) setLamp(desiredLampOn);
      mascot.endLampTask();
    }

    function translate(x, y, tilt = 0) {
      return `translate(${x}px, ${y}px) rotate(${tilt}deg)`;
    }

    function steps(from, to, duration, size) {
      const count = Math.max(4, Math.round(duration / 130) * 2);
      return Array.from({ length: count + 1 }, (_, i) => {
        const progress = i / count;
        const lifting = i % 2 === 1 && i !== count;
        return {
          offset: progress,
          transform: translate(
            from.x + (to.x - from.x) * progress,
            from.y + (to.y - from.y) * progress - (lifting ? Math.min(4.5, size * .035) : 0),
            i === 0 || i === count ? 0 : lifting ? -2.5 : 1.5
          ),
        };
      });
    }

    async function move(trip, frames, duration, easing = "linear") {
      if (errand !== trip) return false;
      try {
        const animation = trip.runner.animate(frames, { duration, easing, fill: "both" });
        trip.animation = animation;
        await animation.finished;
        if (errand !== trip) return false;
        trip.runner.style.transform = frames.at(-1).transform;
        trip.animation = null;
        animation.cancel();
        return true;
      } catch {
        if (errand === trip) finishErrand(true);
        return false;
      }
    }

    async function walkToLamp() {
      if (errand || stopped || !isOpen()) return;
      // If motion is disabled or the artwork has not decoded, the lamp still works.
      const light = ws.dataset.deskLight === "night" ? "night" : "day";
      const sheet = sheets[light];
      if (!paperMotion.enabled() || document.hidden || !sheet.complete || !sheet.naturalWidth) {
        setLamp(desiredLampOn);
        return;
      }
      const runner = document.createElement("span");
      if (typeof runner.animate !== "function" || !mascot.beginLampTask()) {
        setLamp(desiredLampOn);
        return;
      }
      // Measure after the cat has left hide-and-seek/sleep and its label has settled.
      const deskBox = filing.getBoundingClientRect();
      const catBox = home.getBoundingClientRect();
      const switchBox = lampSwitch.getBoundingClientRect();
      const size = Math.min(catBox.width, catBox.height);
      const originX = catBox.left + (catBox.width - size) / 2;
      const originY = catBox.top + (catBox.height - size) / 2;
      // The extended paw is at 90% x and 47% y in the normalized reach frame.
      const touch = {
        x: switchBox.left + switchBox.width / 2 - originX - size * .90,
        y: switchBox.top + switchBox.height / 2 - originY - size * (light === "night" ? .467 : .474),
      };
      if (!deskBox.width || !switchBox.width || !(size >= 24) ||
          !Number.isFinite(touch.x) || !Number.isFinite(touch.y) ||
          Math.abs(touch.x) > deskBox.width || Math.abs(touch.y) > size) {
        mascot.endLampTask();
        setLamp(desiredLampOn);
        return;
      }

      runner.className = "desk-lamp-runner";
      runner.setAttribute("aria-hidden", "true");
      runner.dataset.phase = "walk";
      runner.style.width = `${size}px`;
      runner.style.height = `${size}px`;
      runner.style.left = `${originX - deskBox.left}px`;
      runner.style.top = `${originY - deskBox.top}px`;
      runner.style.setProperty("--lamp-cat-sheet", `url("./copy-cat-lamp-${light}.webp")`);
      runner.innerHTML = '<span class="desk-lamp-cat-art"></span>';
      filing.append(runner);
      lamp.setAttribute("aria-busy", "true");
      const trip = { runner, animation: null };
      errand = trip;

      const start = { x: 0, y: 0 };
      const approach = { x: touch.x - Math.min(9, size * .06), y: touch.y * .86 };
      const duration = Math.min(680, Math.max(400, 290 + Math.hypot(touch.x, touch.y) * 4));
      if (!await move(trip, steps(start, approach, duration, size), duration)) return;

      runner.dataset.phase = "reach";
      if (!await move(trip, [
        { transform: translate(approach.x, approach.y) },
        { transform: translate(touch.x, touch.y) },
      ], 160, "ease-out")) return;

      // Change the actual (and accessible) lamp state only on paw contact.
      lamp.dataset.tapping = "true";
      setLamp(desiredLampOn);
      if (!await move(trip, [
        { transform: translate(touch.x, touch.y) },
        { transform: translate(touch.x, touch.y) },
      ], 200)) return;

      delete lamp.dataset.tapping;
      runner.dataset.phase = "walk";
      runner.dataset.direction = "back";
      if (!await move(trip, steps(touch, start, duration, size), duration)) return;
      finishErrand(false);
      // Rapid clicks are combined into the final requested state, never stacked cats.
      if (desiredLampOn !== lampIsOn()) walkToLamp();
    }

    function toggleLamp() {
      if (stopped || !isOpen() || ws.dataset.workspacePage !== "desk") return;
      desiredLampOn = errand ? !desiredLampOn : !lampIsOn();
      if (errand) {
        if (!paperMotion.enabled()) finishErrand(true);
      } else walkToLamp();
    }
    function interruptErrand() {
      finishErrand(true);
    }
    function syncMotion() {
      if (!paperMotion.enabled()) finishErrand(true);
    }
    lamp.addEventListener("click", toggleLamp);
    window.addEventListener("resize", interruptErrand);
    const motionObserver = typeof MutationObserver === "function" ? new MutationObserver(syncMotion) : null;
    motionObserver?.observe(document.documentElement, {
      attributes: true, attributeFilter: ["data-bc-motion", "data-nexus-focus"],
    });
    function cancelTimer() {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
    }
    function tick() {
      cancelTimer();
      if (stopped) return;
      if (!desk.isConnected || !isOpen() || ws.dataset.workspacePage !== "desk" ||
          ws.classList.contains("hidden") || ws.style.display === "none") {
        stop();
        return;
      }
      const now = new Date();
      const current = philippineTime(now);
      if (ws.dataset.deskLight !== current.light) {
        ws.dataset.deskLight = current.light;
        subtitle.textContent = current.light === "night" ? "Night shift" : "Day desk";
        // Temporary manual choices last until the next automatic day/night change.
        finishErrand(false);
        desiredLampOn = current.light === "night";
        setLamp(desiredLampOn);
      } else if (document.hidden) finishErrand(true);
      scene.toggleAttribute("data-paused", Boolean(document.hidden));
      clock.textContent = current.clock;
      clock.setAttribute("datetime", now.toISOString());
      // Wake just past the next minute boundary, not every second.
      // Refresh immediately when a suspended tab returns to the foreground.
      if (!document.hidden) timer = setTimeout(tick, 60000 - now.getTime() % 60000 + 30);
    }
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("pageshow", tick);
    window.addEventListener("focus", tick);
    dispose = () => {
      stopped = true;
      finishErrand(false);
      cancelTimer();
      window.removeEventListener("resize", interruptErrand);
      motionObserver?.disconnect?.();
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("pageshow", tick);
      window.removeEventListener("focus", tick);
      lamp.removeEventListener("click", toggleLamp);
      delete desk.dataset.lampOn;
      clock.remove();
      scene.remove();
      delete ws.dataset.deskLight;
      if (ws.dataset.workspacePage === "desk") subtitle.textContent = "";
    };
    tick();
  }

  return { start, stop, philippineTime };
})();
