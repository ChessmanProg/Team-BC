/* A minute-accurate Eastern Time atmosphere, active only on the Paper Desk. */
const livingDesk = (() => {
  const eastern = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const DAY_START = 6;
  const NIGHT_START = 18;
  let dispose = null;

  function easternTime(now) {
    const parts = Object.fromEntries(eastern.formatToParts(now).map(({ type, value }) => [type, value]));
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

  function start(desk, isOpen) {
    stop();
    const ws = document.getElementById("workspace");
    const topbar = ws.querySelector(".desk-topbar");
    const heading = ws.querySelector(".page-head");
    const subtitle = document.getElementById("page-subtitle");
    const clock = document.createElement("time");
    clock.id = "desk-et-clock";
    clock.className = "desk-et-clock";
    clock.title = "Eastern Time · Day 6 AM–6 PM, night 6 PM–6 AM";
    topbar.append(clock);

    const scene = document.createElement("div");
    scene.className = "desk-daylight-window";
    scene.setAttribute("aria-hidden", "true");
    scene.innerHTML = '<img class="desk-window-day" src="./desk-window-day.webp" width="480" height="260" alt="" decoding="async">' +
      '<img class="desk-window-night" src="./desk-window-night.webp" width="480" height="260" alt="" decoding="async">';
    heading.append(scene);

    let timer;
    let stopped = false;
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
      const current = easternTime(now);
      if (ws.dataset.deskLight !== current.light) {
        ws.dataset.deskLight = current.light;
        subtitle.textContent = current.light === "night" ? "Night shift" : "Day desk";
      }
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
      cancelTimer();
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("pageshow", tick);
      window.removeEventListener("focus", tick);
      clock.remove();
      scene.remove();
      delete ws.dataset.deskLight;
      if (ws.dataset.workspacePage === "desk") subtitle.textContent = "";
    };
    tick();
  }

  return { start, stop, easternTime };
})();
