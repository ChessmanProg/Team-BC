/* Local productivity tools carried over from the former assistant panel. */
function createShiftTools(owner, isActive) {
  // Keep the existing per-user, per-team key so saved batches and schedules carry over.
  const storageKey = "bc-nexus-v1:" + owner;
  const state = {
    target: 120, ic: 0, batches: [], day: "", celebratedDay: "",
    start: "22:00", end: "09:00", days: [1, 2, 3, 4], breakEnd: 0
  };
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const easternDate = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
    weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
  });
  const easternClock = makeClock("America/New_York");
  const manilaClock = makeClock("Asia/Manila");
  let view = null;
  let startedAt = 0;
  let storageWarning = false;
  let needsRedraw = false;

  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (saved) {
      for (const key of Object.keys(state)) {
        if (typeof saved[key] === typeof state[key] && (!Array.isArray(state[key]) || Array.isArray(saved[key]))) {
          state[key] = saved[key];
        }
      }
    }
  } catch { storageWarning = true; }

  function makeClock(timeZone) {
    return new Intl.DateTimeFormat("en-US", {
      timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true
    });
  }

  function duration(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60]
      .map((part) => String(part).padStart(2, "0")).join(":");
  }

  function minutes(time) {
    const [hours, mins] = time.split(":").map(Number);
    return hours * 60 + mins;
  }

  function nowEastern(date) {
    return Object.fromEntries(easternDate.formatToParts(date).map(({ type, value }) => [type, value]));
  }

  function showNotice(text) {
    const node = view?.querySelector(".shift-notice");
    if (node) node.textContent = storageWarning ? "Browser storage unavailable. Changes are temporary." : text;
  }

  function save() {
    if (!isActive()) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      storageWarning = true;
      showNotice("");
    }
  }

  function rollover(clock) {
    const isOvernight = minutes(state.start) > minutes(state.end);
    const yesterday = isOvernight && minutes(clock.hour + ":" + clock.minute) < minutes(state.end);
    const shiftDay = new Date(Date.UTC(
      Number(clock.year), Number(clock.month) - 1, Number(clock.day) - Number(yesterday)
    )).toISOString().slice(0, 10);
    if (state.day === shiftDay) return;
    state.day = shiftDay;
    state.batches = [];
    state.ic = 0;
    needsRedraw = true;
    save();
  }

  function totals() {
    const items = state.batches.reduce((sum, batch) => sum + Number(batch.items || 0), 0);
    const seconds = state.batches.reduce((sum, batch) => sum + Number(batch.seconds || 0), 0);
    const productive = Math.max(0, seconds - state.ic * 60);
    return { items, seconds, productive, pph: productive ? items * 3600 / productive : 0 };
  }

  function targetReached(stats = totals()) {
    return Number.isFinite(state.target) && state.target > 0 &&
      stats.productive > 0 && Number.isFinite(stats.pph) && stats.pph >= state.target;
  }

  // Only celebrate a newly earned target, once per shift and per local account/team.
  function earnTarget(wasReached) {
    if (wasReached || !targetReached() || state.celebratedDay === state.day) return false;
    state.celebratedDay = state.day;
    return true;
  }

  function summary() {
    const { pph, productive } = totals();
    return {
      pph: productive ? pph.toFixed(1) : "No batches yet",
      schedule: state.start + " – " + state.end,
      batchCount: state.batches.length,
      breakEnd: state.breakEnd
    };
  }

  function renderProductivity() {
    view.innerHTML = '<div class="shift-metric"><span>Items per hour</span><strong data-pph>—</strong>' +
      '<progress max="100" value="0" aria-label="Progress toward target PPH"></progress><span class="paper-cat-target" data-pph-target-reached hidden>Target reached!</span><small data-pph-totals></small></div>' +
      '<form data-batch><label>Items completed<input name="items" type="number" min="0" max="1000000" required></label>' +
      '<div class="shift-grid"><label>Minutes<input name="minutes" type="number" min="0" max="1440" value="0" required></label>' +
      '<label>Seconds<input name="seconds" type="number" min="0" max="59" value="0" required></label></div>' +
      '<div class="shift-actions"><button type="button" data-stopwatch>Start batch timer</button><button type="submit">Add batch</button></div></form>' +
      '<form data-pph-settings><div class="shift-grid"><label>Target PPH<input name="target" type="number" min="1" max="100000" required></label>' +
      '<label>IC minutes (excluded)<input name="ic" type="number" min="0" max="1440" step="0.1" required></label></div>' +
      '<button type="submit">Save settings</button></form>' +
      '<div data-batches></div><button type="button" data-clear-batches>Clear shift batches</button>' +
      '<p class="shift-notice" role="status"></p>';

    const form = view.querySelector("[data-batch]");
    const fields = form.elements;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!isActive()) return;
      const items = Number(fields.items.value);
      const seconds = Number(fields.minutes.value) * 60 + Number(fields.seconds.value);
      if (!Number.isInteger(items) || items < 0 || seconds <= 0) {
        showNotice("Enter an item count and a batch duration greater than zero.");
        return;
      }
      rollover(nowEastern(new Date()));
      const wasReached = targetReached();
      state.batches.push({ id: Date.now() + ":" + Math.random(), items, seconds });
      const achieved = earnTarget(wasReached);
      save();
      startedAt = 0;
      form.reset();
      drawProductivity();
      tick();
      showNotice(achieved ? "Batch saved. PPH target reached!" : "Batch saved.");
      if (achieved) paperCat.celebrate(view);
    });

    view.querySelector("[data-stopwatch]").addEventListener("click", () => {
      if (!isActive()) return;
      if (startedAt) {
        const seconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
        fields.minutes.value = Math.floor(seconds / 60);
        fields.seconds.value = seconds % 60;
        startedAt = 0;
      } else {
        startedAt = Date.now();
      }
      tick();
    });

    const settings = view.querySelector("[data-pph-settings]");
    settings.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!isActive()) return;
      rollover(nowEastern(new Date()));
      const wasReached = targetReached();
      const priorTarget = state.target;
      state.target = Number(settings.elements.target.value);
      state.ic = Number(settings.elements.ic.value);
      // IC adjustments can earn the milestone; lowering a target alone cannot trigger confetti.
      const achieved = state.target === priorTarget && earnTarget(wasReached);
      save();
      drawProductivity();
      showNotice(achieved ? "PPH settings saved. Target reached!" : "PPH settings saved.");
      if (achieved) paperCat.celebrate(view);
    });
    view.querySelector("[data-clear-batches]").addEventListener("click", () => {
      if (!isActive() || !confirm("Clear the personal batches for this shift?")) return;
      state.batches = [];
      state.ic = 0;
      save();
      drawProductivity();
      showNotice("Shift batches cleared.");
    });
    drawProductivity();
  }

  function drawProductivity() {
    const metric = view?.querySelector("[data-pph]");
    if (!metric) return;
    const { items, seconds, productive, pph } = totals();
    metric.textContent = productive ? pph.toFixed(1) : "—";
    view.querySelector("progress").value = Math.min(100, pph / state.target * 100);
    view.querySelector("[data-pph-target-reached]").hidden = !targetReached({ productive, pph });
    view.querySelector("[data-pph-totals]").textContent =
      items + " items · " + duration(seconds) + " logged · " + duration(productive) + " productive";
    const fields = view.querySelector("[data-pph-settings]").elements;
    fields.target.value = state.target;
    fields.ic.value = state.ic;
    const history = view.querySelector("[data-batches]");
    history.replaceChildren();
    for (const batch of state.batches.slice().reverse()) {
      const row = document.createElement("div");
      row.className = "bc4-row";
      const label = document.createElement("span");
      label.textContent = batch.items + " items · " + duration(batch.seconds);
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", "Remove batch, " + label.textContent);
      remove.addEventListener("click", () => {
        if (!isActive()) return;
        state.batches = state.batches.filter((entry) => entry.id !== batch.id);
        save();
        drawProductivity();
      });
      row.append(label, remove);
      history.append(row);
    }
    needsRedraw = false;
  }

  function renderSchedule() {
    view.innerHTML = '<div class="shift-grid"><div class="shift-metric"><span>Eastern Time</span><strong data-et></strong></div>' +
      '<div class="shift-metric"><span>Philippine Time</span><strong data-ph></strong></div></div>' +
      '<div class="shift-metric"><span>Shift remaining</span><strong data-remaining>—</strong><small data-shift-status></small></div>' +
      '<form data-shift><div class="shift-grid"><label>Start (ET)<input type="time" name="start" required></label>' +
      '<label>End (ET)<input type="time" name="end" required></label></div>' +
      '<fieldset><legend>Shift start days (ET)</legend><div class="shift-days"></div></fieldset><button type="submit">Save shift</button></form>' +
      '<form data-break><label>Break minutes<input name="minutes" type="number" min="1" max="180" value="15" required></label>' +
      '<div class="shift-actions"><button type="submit">Start break</button><button type="button" data-cancel-break>Cancel break</button></div></form>' +
      '<p data-break-status role="status"></p><p class="shift-notice" role="status"></p>';

    const form = view.querySelector("[data-shift]");
    form.elements.start.value = state.start;
    form.elements.end.value = state.end;
    const days = form.querySelector(".shift-days");
    weekdays.forEach((day, index) => {
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = index;
      input.checked = state.days.includes(index);
      label.append(input, " " + day);
      days.append(label);
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!isActive()) return;
      const { start, end } = form.elements;
      if (start.value === end.value) {
        showNotice("Start and end times must differ.");
        return;
      }
      state.start = start.value;
      state.end = end.value;
      state.days = [...days.querySelectorAll("input:checked")].map((day) => Number(day.value));
      save();
      tick();
      showNotice("Shift schedule saved.");
    });

    view.querySelector("[data-break]").addEventListener("submit", (event) => {
      event.preventDefault();
      if (!isActive()) return;
      state.breakEnd = Date.now() + Number(event.currentTarget.elements.minutes.value) * 60000;
      save();
      tick();
    });
    view.querySelector("[data-cancel-break]").addEventListener("click", () => {
      if (!isActive()) return;
      state.breakEnd = 0;
      save();
      tick();
    });
  }

  function tick() {
    if (!isActive()) return;
    const date = new Date();
    const clock = nowEastern(date);
    rollover(clock);
    if (!view?.isConnected || view.closest("[hidden]")) return;
    const stopwatch = view.querySelector("[data-stopwatch]");
    if (stopwatch) {
      if (needsRedraw) drawProductivity();
      stopwatch.textContent = startedAt ? "Stop batch timer · " + duration((date - startedAt) / 1000) : "Start batch timer";
      return;
    }

    const start = minutes(state.start);
    const end = minutes(state.end);
    const now = Number(clock.hour) * 60 + Number(clock.minute);
    const day = weekdays.indexOf(clock.weekday);
    let remaining = 0;
    if (start < end && state.days.includes(day) && now >= start && now < end) {
      remaining = end - now;
    } else if (start > end && state.days.includes(day) && now >= start) {
      remaining = 1440 - now + end;
    } else if (start > end && state.days.includes((day + 6) % 7) && now < end) {
      remaining = end - now;
    }
    view.querySelector("[data-et]").textContent = easternClock.format(date);
    view.querySelector("[data-ph]").textContent = manilaClock.format(date);
    view.querySelector("[data-remaining]").textContent = remaining ? duration(remaining * 60 - Number(clock.second)) : "—";
    view.querySelector("[data-shift-status]").textContent = remaining ? "Scheduled shift active" : "Outside scheduled shift";
    const breakRemaining = (state.breakEnd - date) / 1000;
    view.querySelector("[data-break-status]").textContent = state.breakEnd
      ? (breakRemaining > 0 ? "Break remaining " + duration(breakRemaining) : "Break complete")
      : "No active break";
  }

  function render(container, page) {
    view = document.createElement("div");
    view.className = "bc-shift-tools";
    container.append(view);
    if (page === "PPH") renderProductivity();
    else renderSchedule();
    if (storageWarning) showNotice("");
    tick();
  }

  tick();
  return { render, summary, tick };
}
