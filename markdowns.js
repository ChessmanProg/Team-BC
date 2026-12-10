function renderMarkdownsPage(content) {
  const teamKey = activeTeamKey;
  const userId = activeUser.id;
  const queryMarkdowns = () => supabaseClient.from("team_irr_bc_markdowns");
  const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
  let editing = null;
  let draftId = null;
  let latestLoad = 0;

  content.innerHTML = `
    <div class="bc-markdowns-page">
      <section class="content-panel bc-markdown-editor" aria-label="Markdown form">
        <form>
          <div class="form-grid bc-markdown-fields">
            <fieldset class="bc-markdown-type">
              <legend>Review type</legend>
              <div class="bc-markdown-options">
                <label><input class="sr-only" type="radio" name="review_type" value="IRR" required><span>IRR</span></label>
                <label><input class="sr-only" type="radio" name="review_type" value="BC AI" checked><span>BC AI</span></label>
              </div>
            </fieldset>
            <label>Date<input type="date" name="review_date" required></label>
            <label>Description<textarea name="description" rows="4" maxlength="4000" placeholder="Enter the QA feedback…" required></textarea></label>
            <label>Team member
              <select name="team_member_name" disabled><option value="">Loading team members…</option></select>
            </label>
            <label>QA auditor<input type="text" name="qa_auditor" maxlength="120" placeholder="Enter auditor name" required></label>
            <label>Score (%)
              <span class="bc-markdown-score-field">
                <input type="number" name="score_pct" min="0" max="100" step="any" inputmode="decimal" required>
                <span aria-hidden="true">%</span>
              </span>
            </label>
            <label>Stage (optional)
              <input type="text" name="stage" list="bc-markdown-stages" maxlength="80" placeholder="Select or enter a stage" autocomplete="off">
            </label>
            <datalist id="bc-markdown-stages"></datalist>
          </div>
          <p class="notice" data-markdown-form-notice role="status"></p>
          <div class="form-actions bc-markdown-form-actions">
            <div class="desk-filed-feedback" data-markdown-filed aria-hidden="true" hidden></div>
            <button type="button" class="small-button" data-retry-markdown-members hidden>Reload team members</button>
            <button type="button" class="small-button" data-cancel-markdown hidden>Cancel edit</button>
            <button type="submit" class="primary action-button">Save markdown</button>
          </div>
        </form>
      </section>
      <section class="content-panel bc-markdown-records" aria-labelledby="bc-markdown-records-title">
        <h2 id="bc-markdown-records-title">Saved markdowns</h2>
        <p class="notice" data-markdown-list-notice role="status"></p>
        <div class="bc-markdown-list"></div>
      </section>
    </div>`;

  const panel = content.firstElementChild;
  const form = panel.querySelector("form");
  const fields = form.elements;
  const memberSelect = fields.team_member_name;
  const retryMembers = form.querySelector("[data-retry-markdown-members]");
  const reviewTypes = form.querySelectorAll('[name="review_type"]');
  const save = form.querySelector('[type="submit"]');
  const cancel = form.querySelector("[data-cancel-markdown]");
  const formNotice = form.querySelector("[data-markdown-form-notice]");
  const filed = form.querySelector("[data-markdown-filed]");
  const listNotice = panel.querySelector("[data-markdown-list-notice]");
  const list = panel.querySelector(".bc-markdown-list");
  const stages = panel.querySelector("#bc-markdown-stages");
  const isCurrent = () => panel.isConnected && activeTeamKey === teamKey && activeUser?.id === userId;

  function fillForm(entry = null) {
    filed.hidden = true;
    editing = entry;
    draftId = null;
    for (const input of reviewTypes) input.checked = input.value === (entry?.review_type || "BC AI");
    fields.review_date.value = entry?.review_date || "";
    fields.description.value = entry?.description || "";
    if (!memberSelect.disabled) memberSelect.value = entry?.team_member_name || "";
    fields.qa_auditor.value = entry?.qa_auditor || "";
    fields.score_pct.value = entry?.score_pct ?? "";
    fields.stage.value = entry?.stage || "";
    save.textContent = entry ? "Save changes" : "Save markdown";
    cancel.hidden = !entry;
    message(formNotice, "");
  }

  function entryVersion(request, entry) {
    return request.eq("team_key", teamKey).eq("id", entry.id).eq("updated_at", entry.updated_at);
  }

  function renderEntry(entry) {
    const date = new Date(entry.review_date + "T00:00:00Z");
    const displayDate = Number.isNaN(date.getTime()) ? entry.review_date : dateFormat.format(date);
    const ownEntry = entry.created_by === userId;
    const card = document.createElement("article");
    card.className = "bc-markdown-entry";
    card.innerHTML = `
      <div class="bc-markdown-entry-top">
        <div><span class="bc-template-category">${escapeHtml(entry.review_type)}</span>
          <time datetime="${escapeHtml(entry.review_date)}">${escapeHtml(displayDate)}</time></div>
        <strong class="bc-markdown-score" aria-label="Score ${escapeHtml(entry.score_pct)} percent">${escapeHtml(entry.score_pct)}%</strong>
      </div>
      <p class="bc-markdown-description">${escapeHtml(entry.description)}</p>
      <dl class="bc-markdown-entry-meta">
        ${entry.team_member_name ? "<div><dt>Team member</dt><dd>" + escapeHtml(entry.team_member_name) + "</dd></div>" : ""}
        <div><dt>QA auditor</dt><dd>${escapeHtml(entry.qa_auditor)}</dd></div>
        ${entry.stage ? "<div><dt>Stage</dt><dd>" + escapeHtml(entry.stage) + "</dd></div>" : ""}
      </dl>
      ${ownEntry ? '<div class="record-actions"><button type="button" class="small-button" data-edit-markdown>Edit</button><button type="button" class="small-button danger" data-delete-markdown>Delete</button></div>' : ""}`;

    if (ownEntry) {
      card.querySelector("[data-edit-markdown]").addEventListener("click", () => {
        if (save.disabled || !isCurrent()) return;
        fillForm(entry);
        fields.description.focus();
      });
      const remove = card.querySelector("[data-delete-markdown]");
      remove.addEventListener("click", async () => {
        if (save.disabled || !isCurrent() || !confirm("Delete this markdown?")) return;
        remove.disabled = true;
        try {
          const { data, error } = await entryVersion(queryMarkdowns().delete(), entry).select("id").maybeSingle();
          if (error) throw error;
          if (!isCurrent()) return;
          if (data && editing?.id === entry.id) fillForm();
          message(listNotice, data ? "Markdown deleted." : "This markdown changed. Check the latest entry.");
          await loadEntries();
        } catch (error) {
          message(listNotice, friendlyError(error));
        } finally {
          remove.disabled = false;
        }
      });
    }
    return card;
  }

  async function loadTeamMembers() {
    retryMembers.hidden = true;
    memberSelect.disabled = true;
    memberSelect.replaceChildren(new Option("Loading team members…", ""));
    try {
      const { data, error } = await supabaseClient.from("team_irr_bc_markdown_members")
        .select("display_name").eq("team_key", teamKey).order("position").order("display_name");
      if (!isCurrent()) return;
      if (error) throw error;
      memberSelect.replaceChildren(
        new Option(data.length ? "Select a team member" : "No team members configured", ""),
        ...data.map(({ display_name }) => new Option(display_name, display_name)),
      );
      memberSelect.disabled = !data.length;
      if (data.length) memberSelect.value = editing?.team_member_name || "";
    } catch (error) {
      if (!isCurrent()) return;
      memberSelect.replaceChildren(new Option("Could not load team members", ""));
      retryMembers.hidden = false;
    }
  }

  async function loadEntries() {
    if (!isCurrent()) return;
    const request = ++latestLoad;
    list.setAttribute("aria-busy", "true");
    list.innerHTML = '<p class="muted">Loading markdowns…</p>';
    try {
      const entries = [];
      const limit = 100;
      for (let offset = 0; ; offset += limit) {
        const { data, error } = await queryMarkdowns()
          .select("id,created_by,updated_at,review_type,review_date,description,team_member_name,qa_auditor,score_pct,stage")
          .eq("team_key", teamKey)
          .order("review_date", { ascending: false })
          .order("created_at", { ascending: false }).order("id")
          .range(offset, offset + limit - 1);
        if (!isCurrent() || request !== latestLoad) return;
        if (error) throw error;
        entries.push(...data);
        if (data.length < limit) break;
      }
      const labels = [...new Set(entries.map(entry => entry.stage).filter(Boolean))].sort((a, b) => a.localeCompare(b));
      stages.replaceChildren(...labels.map(label => new Option(label, label)));
      if (entries.length) {
        list.replaceChildren(...entries.map(renderEntry));
      } else {
        list.innerHTML = '<p class="empty-state">No markdowns saved yet.</p>';
      }
    } catch (error) {
      if (!isCurrent() || request !== latestLoad) return;
      list.innerHTML = '<div class="empty-state">Could not load markdowns. <button type="button" class="small-button">Try again</button></div>';
      list.querySelector("button").addEventListener("click", () => {
        message(listNotice, "");
        loadEntries();
      });
      message(listNotice, friendlyError(error));
    } finally {
      if (request === latestLoad) list.removeAttribute("aria-busy");
    }
  }

  retryMembers.addEventListener("click", loadTeamMembers);
  cancel.addEventListener("click", () => { if (!save.disabled) fillForm(); });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (save.disabled || !isCurrent()) return;
    filed.hidden = true;
    const score = fields.score_pct.value;
    const payload = {
      review_type: form.querySelector('[name="review_type"]:checked')?.value,
      review_date: fields.review_date.value,
      description: fields.description.value.trim(),
      team_member_name: (memberSelect.disabled ? editing?.team_member_name : memberSelect.value) || null,
      qa_auditor: fields.qa_auditor.value.trim(),
      score_pct: Number(score),
      stage: fields.stage.value.trim() || null,
    };
    if (!payload.review_type || !payload.review_date || !payload.description || !payload.qa_auditor
      || score === "" || !Number.isFinite(payload.score_pct) || payload.score_pct < 0 || payload.score_pct > 100) {
      message(formNotice, "Enter a review type, date, description, QA auditor, and score from 0 to 100.");
      return;
    }
    const entry = editing;
    save.disabled = true;
    cancel.disabled = true;
    try {
      if (!entry && !draftId) draftId = crypto.randomUUID();
      const request = entry
        ? entryVersion(queryMarkdowns().update(payload), entry)
        : queryMarkdowns().upsert({ ...payload, id: draftId, team_key: teamKey, created_by: userId }, {
            onConflict: "id", ignoreDuplicates: true,
          });
      const { data, error } = await request.select("id").maybeSingle();
      if (error) throw error;
      if (!isCurrent()) return;
      if (entry && !data) {
        message(formNotice, "This markdown changed. Open its latest entry to edit it.");
      } else {
        fillForm();
        message(formNotice, data ? "Markdown saved." : "This markdown was already saved.");
        paperDesk.stampFiled(filed);
      }
      message(listNotice, "");
      await loadEntries();
    } catch (error) {
      message(formNotice, "Could not save the markdown. " + friendlyError(error));
    } finally {
      save.disabled = false;
      cancel.disabled = false;
    }
  });
  loadTeamMembers();
  loadEntries();
}
