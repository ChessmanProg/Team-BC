function renderOfficialBrandWebsite(content) {
  const teamKey = activeTeamKey;
  const userId = activeUser.id;
  const canManage = canManageActiveTeam();
  const brandTable = "team_bc_brand_references";
  const reportTable = "team_bc_brand_link_reports";
  const brandColumns = "id,brand_name,product_category,official_url,verified_at,link_report:team_bc_brand_link_reports(brand_id)";
  const queryBrands = () => supabaseClient.from(brandTable);
  const isCurrent = () => panel.isConnected && activeTeamKey === teamKey && activeUser?.id === userId;
  let brands = null;
  let selectedId = null;
  let latestLoad = 0;

  content.innerHTML = `
    <section class="bc-brand-directory" aria-label="Official brand websites">
      <div class="bc-brand-toolbar">
        <label class="bc-quicklinks-search">
          <span aria-hidden="true">⌕</span>
          <input type="search" placeholder="Search brands…" aria-label="Search brands">
        </label>
        <select aria-label="Filter by product category"><option value="">All categories</option></select>
        ${canManage ? '<button type="button" class="primary action-button" data-add-brand>+ Add website</button>' : ""}
      </div>
      <p class="notice" data-brand-notice role="status"></p>
      <p class="sr-only" data-brand-copy-status role="status" aria-atomic="true"></p>
      <div class="bc-brand-layout">
        <div class="bc-brand-list" role="group" aria-label="Brand results"></div>
        <section class="bc-brand-details" id="bc-brand-details" aria-label="Brand details" hidden></section>
      </div>
      <dialog class="bc-brand-dialog" aria-labelledby="bc-brand-dialog-title"></dialog>
    </section>`;

  const panel = content.firstElementChild;
  const search = panel.querySelector('input[type="search"]');
  const category = panel.querySelector("select");
  const notice = panel.querySelector("[data-brand-notice]");
  const copyStatus = panel.querySelector("[data-brand-copy-status]");
  const list = panel.querySelector(".bc-brand-list");
  const details = panel.querySelector(".bc-brand-details");
  const dialog = panel.querySelector("dialog");
  const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

  function productCategoryKey(brand) {
    return brand.product_category.toLocaleLowerCase();
  }

  async function loadBrands() {
    if (!isCurrent()) return false;
    const requestId = ++latestLoad;
    brands = null;
    list.innerHTML = '<p class="muted">Loading brands…</p>';
    details.hidden = true;
    try {
      const loaded = [];
      const pageSize = 100;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await queryBrands()
          .select(brandColumns)
          .eq("team_key", teamKey)
          .order("brand_name").order("product_category").order("id")
          .range(offset, offset + pageSize - 1);
        if (!isCurrent() || requestId !== latestLoad) return false;
        if (error) throw error;
        loaded.push(...data);
        if (data.length < pageSize) break;
      }
      brands = loaded;
      const selectedCategory = category.value;
      const categories = new Map(brands.map(brand => [productCategoryKey(brand), brand.product_category]));
      const options = [...categories.entries()].sort((a, b) => a[1].localeCompare(b[1]));
      category.replaceChildren(new Option("All categories", ""), ...options.map(([key, label]) => new Option(label, key)));
      category.value = categories.has(selectedCategory) ? selectedCategory : "";
      drawBrands();
      return true;
    } catch (error) {
      if (!isCurrent() || requestId !== latestLoad) return false;
      list.innerHTML = '<div class="empty-state">Could not load brands. <button type="button" class="small-button">Try again</button></div>';
      list.querySelector("button").addEventListener("click", () => {
        message(notice, "");
        loadBrands();
      });
      message(notice, friendlyError(error));
      return false;
    }
  }

  function drawBrands() {
    if (!brands) return;
    const term = search.value.trim().toLocaleLowerCase();
    const matching = brands.filter(brand =>
      (!category.value || productCategoryKey(brand) === category.value) &&
      brand.brand_name.toLocaleLowerCase().includes(term)
    );
    if (!matching.length) {
      list.innerHTML = '<div class="empty-state">' + (brands.length
        ? "No brands match your search."
        : "No brand websites have been added for this team.") + '</div>';
      details.hidden = true;
      return;
    }

    const selected = matching.find(brand => brand.id === selectedId) || matching[0];
    selectedId = selected.id;
    list.replaceChildren(...matching.map(brand => {
      const button = document.createElement("button");
      button.className = "bc-brand-result";
      button.type = "button";
      button.setAttribute("aria-controls", "bc-brand-details");
      button.setAttribute("aria-pressed", String(brand.id === selectedId));
      button.innerHTML = `
        <span><strong>${escapeHtml(brand.brand_name)}</strong><small>${escapeHtml(brand.product_category)}</small></span>
        <span aria-hidden="true">›</span>`;
      button.addEventListener("click", () => {
        selectedId = brand.id;
        for (const result of list.querySelectorAll("button")) {
          result.setAttribute("aria-pressed", String(result === button));
        }
        drawDetails(brand);
      });
      return button;
    }));
    drawDetails(selected);
  }

  function drawDetails(brand) {
    const website = httpHref(brand.official_url);
    const flagged = Boolean(brand.link_report?.brand_id);
    details.innerHTML = `
      <header class="bc-brand-heading">
        <h2>${escapeHtml(brand.brand_name)}</h2>
        ${flagged ? '<span class="bc-brand-flag">Link flagged</span>' : ""}
      </header>
      <dl>
        <div><dt>Product category</dt><dd>${escapeHtml(brand.product_category)}</dd></div>
        <div><dt>Official website</dt><dd class="bc-brand-website">${website
          ? '<a href="' + escapeHtml(website) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(website.replace(/^https?:\/\//, "").replace(/\/$/, "")) + ' <span aria-hidden="true">↗</span></a>'
            + '<button type="button" class="small-button bc-brand-copy" data-copy-website>Copy link</button>'
          : "Website unavailable"}</dd></div>
        <div><dt>Last updated</dt><dd><time datetime="${escapeHtml(brand.verified_at)}">${dateFormat.format(new Date(brand.verified_at))}</time></dd></div>
      </dl>
      <div class="bc-brand-actions">
        ${flagged ? "" : '<button type="button" class="small-button" data-flag-brand>Flag outdated link</button>'}
        ${canManage ? '<button type="button" class="small-button" data-edit-brand>Edit website</button>' : ""}
      </div>`;
    details.hidden = false;
    if (website) details.querySelector(".bc-brand-actions").prepend(paperDesk.pinButton("website", brand.id, brand.brand_name, notice));
    const copyLink = details.querySelector("[data-copy-website]");
    let copyAttempt = 0;
    let resetCopyLabel;
    copyLink?.addEventListener("click", async () => {
      const request = ++copyAttempt;
      const copied = await copyWorkspaceText(website);
      if (request !== copyAttempt || !isCurrent() || !details.contains(copyLink)) return;
      clearTimeout(resetCopyLabel);
      copyLink.textContent = copied ? "Copied" : "Copy link";
      message(copyStatus, copied ? "Website link copied." : "");
      message(notice, copied ? "" : "Could not copy the website link.");
      if (copied) resetCopyLabel = setTimeout(() => { copyLink.textContent = "Copy link"; }, 1600);
    });
    details.querySelector("[data-edit-brand]")?.addEventListener("click", () => showForm(brand));
    const flag = details.querySelector("[data-flag-brand]");
    flag?.addEventListener("click", async () => {
      if (!isCurrent()) return;
      flag.disabled = true;
      try {
        const { error } = await supabaseClient.from(reportTable).insert({
          team_key: teamKey,
          brand_id: brand.id,
          verified_at: brand.verified_at,
        });
        if (error && !["23503", "23505"].includes(error.code)) throw error;
        if (await loadBrands()) {
          message(notice, error?.code === "23503"
            ? "This brand changed. Check the current website before flagging it."
            : "Link flagged for review.");
        }
      } catch (error) {
        message(notice, friendlyError(error));
      } finally {
        flag.disabled = false;
      }
    });
  }

  function showForm(brand) {
    if (!canManage || !isCurrent()) return;
    dialog.innerHTML = `
      <div class="bc-brand-dialog-head">
        <h2 id="bc-brand-dialog-title">${brand ? "Edit website" : "Add website"}</h2>
        <button type="button" class="small-button" aria-label="Close dialog" data-close-brand>×</button>
      </div>
      <form class="bc-brand-form">
        <div class="form-grid">
          <label>Brand name<input name="brand_name" maxlength="120" required></label>
          <label>Product category (optional)<input name="product_category" maxlength="80"></label>
          <label class="bc-template-full">Official website<input name="official_url" type="text" inputmode="url" maxlength="2048" placeholder="https://…" required></label>
        </div>
        <div class="form-actions">
          <button type="submit" class="primary action-button">Save website</button>
          <button type="button" class="small-button" data-cancel-brand>Cancel</button>
          ${brand ? '<button type="button" class="small-button danger" data-delete-brand>Delete website</button>' : ""}
        </div>
        <p class="notice" data-brand-form-notice role="status"></p>
      </form>`;

    dialog.querySelector("[data-close-brand]").addEventListener("click", () => dialog.close());
    const form = dialog.querySelector("form");
    const submit = form.querySelector('[type="submit"]');
    const remove = form.querySelector("[data-delete-brand]");
    const status = form.querySelector("[data-brand-form-notice]");
    const fields = form.elements;
    fields.brand_name.value = brand?.brand_name || "";
    fields.product_category.value = brand && brand.product_category !== "Uncategorized" ? brand.product_category : "";
    fields.official_url.value = brand?.official_url || "";
    dialog.showModal();
    fields.brand_name.focus();
    form.querySelector("[data-cancel-brand]").addEventListener("click", () => dialog.close());

    const matchCurrentVersion = request => request.eq("team_key", teamKey)
      .eq("id", brand.id).eq("verified_at", brand.verified_at);

    async function saveChange(request, success, deleted = false) {
      if (submit.disabled || !isCurrent()) return;
      submit.disabled = true;
      if (remove) remove.disabled = true;
      try {
        const { data, error } = await request.select("id").maybeSingle();
        if (error) throw error;
        if (!isCurrent()) return;
        if (dialog.contains(form)) dialog.close();
        if (data && !deleted) {
          selectedId = data.id;
          search.value = "";
          category.value = "";
        }
        if (await loadBrands()) {
          message(notice, data ? success : "This brand changed. Reopen it to see the latest version.");
        }
      } catch (error) {
        message(status, error.code === "23505"
          ? "This website is already saved for that brand and category."
          : friendlyError(error));
      } finally {
        submit.disabled = false;
        if (remove) remove.disabled = false;
      }
    }

    form.addEventListener("submit", event => {
      event.preventDefault();
      const payload = {
        brand_name: fields.brand_name.value.trim(),
        product_category: fields.product_category.value.trim() || "Uncategorized",
        official_url: httpHref(fields.official_url.value),
      };
      if (!payload.brand_name || !payload.official_url || payload.official_url.length > 2048) {
        message(status, "Enter a brand name and a valid website URL.");
        return;
      }
      const request = brand ? matchCurrentVersion(queryBrands().update(payload))
        : queryBrands().insert({ ...payload, team_key: teamKey });
      saveChange(request, "Website saved.");
    });
    remove?.addEventListener("click", () => {
      if (confirm("Delete this brand website?")) {
        saveChange(matchCurrentVersion(queryBrands().delete()), "Website removed.", true);
      }
    });
  }

  search.addEventListener("input", drawBrands);
  category.addEventListener("change", drawBrands);
  panel.querySelector("[data-add-brand]")?.addEventListener("click", () => showForm());
  loadBrands();
}
