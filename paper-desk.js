const paperDesk = (() => {
  const folders = [
    { page: "bc-ai-comments", art: "chat", glyph: "•••" },
    { page: "official-brand-website", art: "browser" },
    { page: "irr-bc-markdowns", art: "checklist" },\n    { page: "irr-tips", art: "checklist", compact: true },
    { page: "bc-ai-comment-template", art: "checklist", compact: true },
    { page: "coaching", art: "calendar", glyph: "✓", compact: true },
    { page: "quick-links", art: "links", compact: true },
  ];
  const sources = {
    comment: { table: "team_bc_ai_comments", columns: "id,title,comment_text", title: "title", heading: "Comment", copy: "Copy" },
    template: { table: "team_bc_ai_comment_templates", columns: "id,title,comment_text", title: "title", heading: "Comment template", copy: "Copy" },
    website: { table: "team_bc_brand_references", columns: "id,brand_name,official_url", title: "brand_name", heading: "Brand link", copy: "Copy link" },
  };

  function scope() {
    const user = activeUser.id;
    const team = activeTeamKey;
    return { user, team, key: `teamBcDeskFavorites:${user}:${team}` };
  }

  function isCurrent(account) {
    return activeUser?.id === account.user && activeTeamKey === account.team;
  }

  function readPins(key) {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(saved) ? saved.filter(pin => pin
        && Object.hasOwn(sources, pin.kind)
        && typeof pin.id === "string" && /^[a-z0-9_-]{1,80}$/i.test(pin.id)) : [];
    } catch {
      return [];
    }
  }

  function matchesPin(pin, kind, id) {
    return pin.kind === kind && pin.id === id;
  }

  function savePin(key, kind, id, pinned) {
    const pins = readPins(key).filter(pin => !matchesPin(pin, kind, id));
    if (pinned) pins.unshift({ kind, id });
    localStorage.setItem(key, JSON.stringify(pins));
  }

  function pinButton(kind, recordId, title, notice) {
    const account = scope();
    const id = String(recordId);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "small-button desk-pin-button";
    button.setAttribute("aria-label", `Pin ${title} to Desk`);

    function refresh() {
      const pinned = readPins(account.key).some(pin => matchesPin(pin, kind, id));
      button.textContent = pinned ? "Pinned to Desk" : "Pin to Desk";
      button.setAttribute("aria-pressed", String(pinned));
      return pinned;
    }

    button.addEventListener("click", () => {
      if (!button.isConnected || !isCurrent(account)) return;
      const pinned = !refresh();
      try {
        savePin(account.key, kind, id, pinned);
        refresh();
        message(notice, pinned ? `Pinned “${title}” to your Desk.` : `Unpinned “${title}”.`);
      } catch {
        message(notice, "Could not save your favorites in this browser.");
      }
    });
    refresh();
    return button;
  }

  async function getPinnedRecords(pins, team) {
    const bySource = await Promise.all(Object.entries(sources).map(async ([kind, source]) => {
      const records = new Map();
      const ids = pins.filter(pin => pin.kind === kind).map(pin => pin.id);
      for (let start = 0; start < ids.length; start += 50) {
        const { data, error } = await supabaseClient.from(source.table)
          .select(source.columns).eq("team_key", team).in("id", ids.slice(start, start + 50));
        if (error) throw error;
        for (const row of data || []) records.set(String(row.id), row);
      }
      return [kind, records];
    }));
    return Object.fromEntries(bySource);
  }

  function bindHideAndSeek(desk, isOpen) {
    const grid = desk.querySelector(".desk-folders");
    const button = desk.querySelector(".desk-cat-button");
    const label = button.querySelector(".desk-cat-label");
    const [comments, website, markdowns] = grid.querySelectorAll(".desk-folder-face");
    let stop = null;
    const mascot = paperCat.bindMascot(button, isOpen, () => stop?.());

    button.addEventListener("click", () => {
      if (!isOpen()) return;
      if (mascot.wake()) return;
      if (stop) {
        stop();
        return;
      }

      const stage = grid.getBoundingClientRect();
      const first = comments.getBoundingClientRect();
      let last = markdowns.getBoundingClientRect();
      const size = Math.min(126, first.height, first.width * 0.48);
      if (size <= 0) return;
      const headerBottom = document.querySelector(".desk-topbar")?.getBoundingClientRect().bottom || 0;
      if (last.top - first.top + size + 27 > window.innerHeight - headerBottom) {
        last = website.getBoundingClientRect();
      }
      const top = Math.min(first.top, last.top) - size * 0.82;
      if (top < headerBottom + 8 || last.top + 25 > window.innerHeight) {
        window.scrollBy?.({ top: top - headerBottom - 8, behavior: "instant" });
      }

      const cat = document.createElement("img");
      cat.className = "desk-hiding-cat";
      cat.src = "./copy-cat-nudge.webp";
      cat.alt = "";
      cat.setAttribute("aria-hidden", "true");
      cat.style.width = `${size}px`;
      grid.append(cat);
      mascot.resetEyes();
      button.dataset.playing = "true";
      label.textContent = "Stop hide-and-seek";

      let animation;
      let timeout;
      const finish = () => {
        if (stop !== finish) return;
        stop = null;
        window.removeEventListener("resize", finish);
        if (timeout !== undefined) clearTimeout(timeout);
        animation?.cancel();
        cat.remove();
        delete button.dataset.playing;
        label.textContent = "Play hide-and-seek";
        mascot.activity();
      };
      stop = finish;
      window.addEventListener("resize", finish, { once: true });

      const pose = (left, top, offset, opacity = 1, rotation = 0, tail = false) => ({
        transform: `translate(${left - stage.left}px, ${top - stage.top}px) rotate(${rotation}deg)`,
        clipPath: tail ? "inset(0 0 0 72%)" : "inset(0)",
        opacity, offset, easing: "ease-in-out",
      });
      const inFolder = (box, lift, offset, opacity, rotation) =>
        pose(box.left + box.width * 0.53 - size * 0.5, box.top - size * lift, offset, opacity, rotation);
      const tail = (offset, opacity, rotation) =>
        pose(first.left + first.width * 0.81 - size * 0.67, first.top - size * 0.71, offset, opacity, rotation, true);

      if (paperMotion.enabled() && typeof cat.animate === "function") {
        cat.dataset.animated = "true";
        animation = cat.animate([
          inFolder(first, 0.12, 0, 0),
          inFolder(first, 0.83, 0.09, 1, -6),
          inFolder(first, 0.74, 0.18),
          inFolder(first, -0.07, 0.28, 0),
          tail(0.29, 0, 0),
          tail(0.34, 1, -9),
          tail(0.39, 1, 10),
          tail(0.44, 1, -9),
          tail(0.5, 0, 3),
          inFolder(last, -0.07, 0.53, 0),
          inFolder(last, 0.91, 0.65, 1, 7),
          inFolder(last, 0.78, 0.72),
          inFolder(last, 0.8, 0.86, 1, -4),
          inFolder(last, -0.07, 1, 0),
        ], { duration: 5200, fill: "both" });
        animation.finished.then(finish, finish);
      } else {
        cat.style.transform = inFolder(first, 0.8, 0).transform;
        timeout = setTimeout(finish, 1800);
      }
    });
    return mascot;
  }

  function render(content) {
    const account = scope();
    content.innerHTML = `
      <section class="paper-desk" aria-label="Paper Desk">
        <div class="desk-folders" role="group" aria-label="Open a folder">
          ${folders.map(({ page, art, glyph = "", compact }) => `
            <button type="button" class="desk-folder${compact ? " desk-folder-compact" : ""}" data-desk-page="${page}">
              <span class="desk-folder-face">
                <span>${escapeHtml(pageInfo[page][0])}</span>
                <span class="desk-folder-art desk-folder-${art}" aria-hidden="true">${glyph}</span>
                <span class="desk-folder-arrow" aria-hidden="true">↗</span>
              </span>
            </button>`).join("")}
        </div>
        <div class="desk-board">
          <section class="desk-favorites" aria-labelledby="desk-favorites-title">
            <h2 id="desk-favorites-title" tabindex="-1">Favorites</h2>
            <p class="notice" data-desk-notice role="status"></p>
            <ul class="desk-notes"></ul>
          </section>
          <div class="desk-filing">
            <div class="desk-filing-paper" aria-hidden="true"><span class="desk-paper-rules"></span><span class="desk-file-stamp">FILED</span></div>
            <button class="desk-cat-button" type="button">
              ${paperCat.mascotMarkup()}
              <span class="desk-cat-label">Play hide-and-seek</span>
            </button>
            <button class="desk-filing-lamp" type="button" aria-label="Desk lamp" aria-pressed="false" title="Turn desk lamp on"><img src="./desk-lamp.webp" width="256" height="319" alt="" decoding="async"><span class="desk-lamp-switch" aria-hidden="true"></span></button>
          </div>
        </div>
      </section>`;

    const desk = content.firstElementChild;
    const notes = desk.querySelector(".desk-notes");
    const notice = desk.querySelector("[data-desk-notice]");
    const favoritesTitle = desk.querySelector("#desk-favorites-title");
    const isOpen = () => desk.isConnected && isCurrent(account);
    const mascot = bindHideAndSeek(desk, isOpen);
    livingDesk.start(desk, isOpen, mascot);
    for (const folder of desk.querySelectorAll("[data-desk-page]")) {
      folder.addEventListener("click", () => { if (isOpen()) openWorkspacePage(folder.dataset.deskPage, folder); });
    }

    function emptyNote(text) {
      const note = document.createElement("li");
      note.className = "desk-note desk-note-empty";
      note.textContent = text;
      return note;
    }

    function createNote(pin, row) {
      const source = sources[pin.kind];
      const title = row?.[source.title] || "Unavailable favorite";
      const value = pin.kind === "website" ? httpHref(row?.official_url) : row?.comment_text;
      const note = document.createElement("li");
      note.className = "desk-note";
      note.dataset.kind = pin.kind;
      note.innerHTML = `<p class="desk-note-kind">${source.heading}</p><h3></h3><p class="desk-note-text"></p>
        <div class="desk-note-actions"><button type="button" class="small-button desk-note-copy">${source.copy}</button>
        <button type="button" class="small-button desk-note-unpin">Unpin</button></div>`;
      note.querySelector("h3").textContent = title;
      note.querySelector(".desk-note-text").textContent = value || "This item is unavailable.";
      const copy = note.querySelector(".desk-note-copy");
      copy.hidden = !value;
      copy.addEventListener("click", async () => {
        if (!isOpen()) return;
        const copied = await copyWorkspaceText(value);
        if (note.isConnected && isOpen()) message(notice, copied ? `Copied “${title}”.` : "Could not copy this favorite.");
      });
      const unpin = note.querySelector(".desk-note-unpin");
      unpin.setAttribute("aria-label", `Unpin ${title}`);
      unpin.addEventListener("click", () => {
        if (!isOpen()) return;
        try {
          savePin(account.key, pin.kind, pin.id, false);
          note.remove();
          if (!notes.childElementCount) notes.append(emptyNote("Pin a comment or brand link to add it here."));
          message(notice, `Unpinned “${title}”.`);
          favoritesTitle.focus({ preventScroll: true });
        } catch {
          message(notice, "Could not remove this favorite.");
        }
      });
      return note;
    }

    async function loadNotes() {
      const pins = readPins(account.key);
      if (!pins.length) {
        notes.replaceChildren(emptyNote("Pin a comment or brand link to add it here."));
        return;
      }
      notes.setAttribute("aria-busy", "true");
      const loading = emptyNote("");
      loading.innerHTML = paperCat.loading("Loading your favorites…");
      notes.replaceChildren(loading);
      try {
        const records = await getPinnedRecords(pins, account.team);
        if (isOpen()) notes.replaceChildren(...pins.map(pin => createNote(pin, records[pin.kind].get(pin.id))));
      } catch {
        if (!isOpen()) return;
        const note = emptyNote("Could not load your favorites.");
        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "small-button";
        retry.textContent = "Try again";
        retry.addEventListener("click", loadNotes);
        note.append(retry);
        notes.replaceChildren(note);
      } finally {
        notes.removeAttribute("aria-busy");
      }
    }

    loadNotes();
  }

  function stampFiled(feedback) {
    feedback.innerHTML = `<span class="desk-filed-paper"><span class="desk-file-stamp">FILED</span></span>
      <span class="desk-filed-walk"><span class="bc-template-copy-walk">
        <img class="bc-template-copy-cat" src="./copy-cat.webp" width="240" height="240" alt="">
      </span></span>`;
    feedback.hidden = false;
  }

  return { render, pinButton, stampFiled };
})();
