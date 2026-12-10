const paperDesk = (() => {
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

  function render(content) {
    const account = scope();
    content.innerHTML = `
      <section class="paper-desk" aria-label="Paper Desk">
        <div class="desk-folders" role="group" aria-label="Open a folder">
          <button type="button" class="desk-folder" data-desk-page="bc-ai-comments">
            <span class="desk-folder-face"><span>BC AI Comments</span><span class="desk-folder-art desk-folder-chat" aria-hidden="true">•••</span><span class="desk-folder-arrow" aria-hidden="true">↗</span></span>
          </button>
          <button type="button" class="desk-folder" data-desk-page="official-brand-website">
            <span class="desk-folder-face"><span>Official Brand Website</span><span class="desk-folder-art desk-folder-browser" aria-hidden="true"></span><span class="desk-folder-arrow" aria-hidden="true">↗</span></span>
          </button>
          <button type="button" class="desk-folder" data-desk-page="irr-bc-markdowns">
            <span class="desk-folder-face"><span>IRR/BC Markdowns</span><span class="desk-folder-art desk-folder-checklist" aria-hidden="true"></span><span class="desk-folder-arrow" aria-hidden="true">↗</span></span>
          </button>
        </div>
        <div class="desk-board">
          <section class="desk-favorites" aria-labelledby="desk-favorites-title">
            <h2 id="desk-favorites-title" tabindex="-1">Favorites</h2>
            <p class="notice" data-desk-notice role="status"></p>
            <ul class="desk-notes"></ul>
          </section>
          <div class="desk-filing" aria-hidden="true">
            <div class="desk-filing-paper"><span class="desk-paper-rules"></span><span class="desk-file-stamp">FILED</span></div>
            <img src="./copy-cat.webp" alt="" width="240" height="240" decoding="async">
          </div>
        </div>
      </section>`;

    const desk = content.firstElementChild;
    const notes = desk.querySelector(".desk-notes");
    const notice = desk.querySelector("[data-desk-notice]");
    const favoritesTitle = desk.querySelector("#desk-favorites-title");
    const isOpen = () => desk.isConnected && isCurrent(account);
    for (const folder of desk.querySelectorAll("[data-desk-page]")) {
      folder.addEventListener("click", () => { if (isOpen()) openWorkspacePage(folder.dataset.deskPage); });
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
      notes.replaceChildren(emptyNote("Loading your favorites…"));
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
