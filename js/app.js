/**
 * Aplicación principal de guía de lectura sin spoilers y notas compartidas (SPEC-01).
 */
(function () {
  const { escapeHtml, renderMarkdown } = window.ClubMarkdown;

  let club = null;
  let characters = [];
  let arcs = [];
  let portraits = {};
  let glossary = [];
  let volumes = [];
  let volumeMap = {};
  let loadVolumeMarkdown = async () => "";
  let syncClient = null;

  let STORAGE_KEY = "";
  let NOTES_KEY = "";
  let USER_KEY = "";
  let GROUP_KEY = "";
  let SEEN_NOTES_KEY = "";

  let currentVol = 1;
  let currentTab = "characters";
  let notesFilter = "all"; // "all" | "vol"
  let editingNoteId = null;
  let syncBusy = false;
  let syncStatusMessage = "";
  let syncConnected = false;
  let lastSyncAt = 0;

  const volSelectEl = document.getElementById("volSelect");
  const prevVolBtn = document.getElementById("prevVol");
  const nextVolBtn = document.getElementById("nextVol");
  const searchInputEl = document.getElementById("searchInput");
  const statusBannerEl = document.getElementById("statusBanner");
  const contentAreaEl = document.getElementById("contentArea");
  const groupBarEl = document.getElementById("groupBar");
  const syncBarEl = document.getElementById("syncBar");
  const toastEl = document.getElementById("toast");

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.remove("show"), 2600);
  }

  function normalize(str) {
    return String(str || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function getUnitLabel() {
    return (club && club.unitLabel) || "Tomo";
  }

  function getTotalVolumes() {
    return volumes.length || (club && Number(club.totalVolumes)) || 1;
  }

  function getAllowedReaders() {
    const group = loadGroup();
    const names = group.map(g => String(g.name || "").trim()).filter(Boolean);
    if (names.length) return names;
    return ((club && club.defaultGroup) || []).map(g => g.name).filter(Boolean);
  }

  function hasSelectedUser() {
    const saved = String(localStorage.getItem(USER_KEY) || "").trim();
    if (!saved) return false;
    return getAllowedReaders().some(n => normalize(n) === normalize(saved));
  }

  function getUserName() {
    const saved = String(localStorage.getItem(USER_KEY) || "").trim();
    const allowed = getAllowedReaders();
    const matched = allowed.find(n => normalize(n) === normalize(saved));
    if (matched) return matched;
    return allowed[0] || "Lector";
  }

  function setUserName(name) {
    const allowed = getAllowedReaders();
    const matched = allowed.find(n => normalize(n) === normalize(name));
    if (!matched) return false;
    localStorage.setItem(USER_KEY, matched);
    return true;
  }

  function loadGroup(seedGroup) {
    try {
      const raw = localStorage.getItem(GROUP_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch (_) {}
    if (seedGroup && Array.isArray(seedGroup.grupo) && seedGroup.grupo.length) {
      return seedGroup.grupo.map(g => ({ name: g.name, vol: Number(g.vol) || 1 }));
    }
    return ((club && club.defaultGroup) || []).map(g => ({ name: g.name, vol: Number(g.vol) || 1 }));
  }

  function saveGroup(group) {
    localStorage.setItem(GROUP_KEY, JSON.stringify(group));
  }

  function normalizeNote(raw) {
    const vol = Math.max(1, Number(raw.volume !== undefined ? raw.volume : raw.vol) || 1);
    const spoilerUpTo = Math.max(vol, Number(raw.spoilerUpTo) || vol);
    return {
      id: String(raw.id || ("note_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6))),
      user: String(raw.user || raw.authorName || "Anónimo").trim(),
      volume: vol,
      spoilerUpTo,
      ref: String(raw.ref !== undefined ? raw.ref : (raw.chapter_or_page || "")).trim(),
      title: String(raw.title || "").trim(),
      text: String(raw.text !== undefined ? raw.text : (raw.body || "")).trim(),
      createdAt: raw.createdAt || raw.updatedAt || new Date().toISOString()
    };
  }

  function loadNotes() {
    try {
      const raw = localStorage.getItem(NOTES_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(normalizeNote) : [];
    } catch (_) {
      return [];
    }
  }

  function saveNotes(notes) {
    localStorage.setItem(NOTES_KEY, JSON.stringify(notes.map(normalizeNote)));
    updateNotesBadge();
  }

  function loadSeenNoteIds() {
    try {
      const raw = localStorage.getItem(SEEN_NOTES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch (_) {
      return new Set();
    }
  }

  function markVisibleNotesSeen() {
    if (!SEEN_NOTES_KEY) return;
    const seen = loadSeenNoteIds();
    for (const n of loadNotes()) {
      if (!isNoteSpoilerLocked(n)) seen.add(n.id);
    }
    localStorage.setItem(SEEN_NOTES_KEY, JSON.stringify(Array.from(seen)));
    updateNotesBadge();
  }

  function updateNotesBadge() {
    const notesBtn = document.querySelector('.tab-btn[data-tab="notes"] span');
    if (!notesBtn) return;
    if (!SEEN_NOTES_KEY || currentTab === "notes") {
      notesBtn.textContent = "Notas";
      return;
    }
    const seen = loadSeenNoteIds();
    const unseen = loadNotes().filter(n => !isNoteSpoilerLocked(n) && !seen.has(n.id)).length;
    notesBtn.textContent = unseen > 0 ? `Notas (${unseen})` : "Notas";
  }

  function isNoteSpoilerLocked(note) {
    const gate = Math.max(Number(note.spoilerUpTo) || 0, Number(note.volume) || 0);
    return gate > currentVol;
  }

  function formatDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("es-ES", { day: "2-digit", month: "short" });
  }

  function setSyncBusy(busy, message = "") {
    syncBusy = busy;
    syncStatusMessage = busy ? message : syncStatusMessage;
    volSelectEl.disabled = busy;
    prevVolBtn.disabled = busy || currentVol <= 1;
    nextVolBtn.disabled = busy || currentVol >= getTotalVolumes();
    renderSyncBar();
  }

  async function syncNotesFromCloud(silent = false) {
    if (!syncClient || !syncClient.getConfigStatus().ok || !syncClient.getToken() || syncBusy) return;
    setSyncBusy(true, "Sincronizando notas…");
    try {
      const data = await syncClient.fetchNotes();
      if (Array.isArray(data.group) && data.group.length) {
        saveGroup(data.group.map(g => ({ name: g.name, vol: Math.max(1, Number(g.vol) || 1) })));
        renderGroupBar();
      }
      if (Array.isArray(data.notes)) {
        saveNotes(data.notes);
      }
      syncConnected = true;
      lastSyncAt = Date.now();
      syncStatusMessage = `${loadNotes().length} notas`;
      if (!silent) showToast("Notas sincronizadas con Google Sheets");
      renderContent();
    } catch (err) {
      syncConnected = false;
      syncStatusMessage = err.code === "INVALID_TOKEN"
        ? "CLUB_TOKEN inválido. Vuelve a introducirlo."
        : `Sin conexión: ${err.message}`;
      if (!silent || err.code === "INVALID_TOKEN") {
        showToast(err.message);
      }
    } finally {
      setSyncBusy(false);
    }
  }

  async function pingCloud() {
    if (!syncClient || syncBusy) return;
    setSyncBusy(true, "Probando conexión…");
    try {
      const res = await syncClient.ping();
      syncConnected = true;
      syncStatusMessage = `Conexión OK (${res.notesCount ?? loadNotes().length} notas)`;
      showToast("Conexión verificada con Apps Script");
    } catch (err) {
      syncConnected = false;
      syncStatusMessage = err.message;
      showToast(err.message);
    } finally {
      setSyncBusy(false);
    }
  }

  function renderSyncBar() {
    if (!syncClient) return;
    const cfg = syncClient.getConfigStatus();
    const token = syncClient.getToken();
    const selected = hasSelectedUser();
    const activeUser = getUserName();
    const allowed = getAllowedReaders();

    if (!cfg.ok) {
      const reason = cfg.missingFile
        ? "No se encontró <strong>config.local.js</strong>."
        : "Revisa <strong>WEB_APP_URL</strong> en <code>config.local.js</code>.";
      syncBarEl.innerHTML = `
        <div class="sync-row">
          <span class="sync-status">Modo local: ${reason}</span>
        </div>
      `;
      return;
    }

    if (!token) {
      syncBarEl.innerHTML = `
        <div class="sync-row">
          <span class="sync-status">${syncStatusMessage ? escapeHtml(syncStatusMessage) : "Introduce el CLUB_TOKEN del grupo o abre el enlace mágico <code>#token=...</code>:"}</span>
          <form id="tokenForm" class="token-form">
            <input id="clubTokenInput" type="password" aria-label="Código de acceso del club (CLUB_TOKEN)" placeholder="CLUB_TOKEN" autocomplete="off" required />
            <button type="submit" class="sync-btn primary">Guardar token</button>
          </form>
        </div>
      `;
      document.getElementById("tokenForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const val = document.getElementById("clubTokenInput").value.trim();
        if (!val) return;
        syncClient.setToken(val);
        syncStatusMessage = "Token guardado. Elige quién eres:";
        renderSyncBar();
        await syncNotesFromCloud(true);
      });
      return;
    }

    if (!selected) {
      syncBarEl.innerHTML = `
        <div class="sync-row">
          <span class="sync-status">¿Quién eres? Elige tu lector para guardar el acceso en este dispositivo:</span>
          <div class="sync-controls">
            ${allowed.map(name => `
              <button type="button" class="sync-btn reader-pick-btn" data-pick-reader="${escapeHtml(name)}">${escapeHtml(name)}</button>
            `).join("")}
          </div>
        </div>
      `;
      syncBarEl.querySelectorAll("[data-pick-reader]").forEach(btn => {
        btn.addEventListener("click", () => {
          const picked = btn.dataset.pickReader;
          if (!setUserName(picked)) return;
          const group = loadGroup();
          const reader = group.find(g => normalize(g.name) === normalize(picked));
          if (reader) {
            currentVol = Math.min(getTotalVolumes(), Math.max(1, Number(reader.vol) || 1));
            localStorage.setItem(STORAGE_KEY, String(currentVol));
            volSelectEl.value = String(currentVol);
          }
          renderSyncBar();
          renderGroupBar();
          updateBanner();
          renderContent();
          showToast(`Sesión guardada como ${picked}`);
        });
      });
      return;
    }

    syncBarEl.innerHTML = `
      <div class="sync-row">
        <span class="sync-status">
          Conectado como <strong>${escapeHtml(activeUser)}</strong>${syncStatusMessage ? ` · ${escapeHtml(syncStatusMessage)}` : ""}
        </span>
        <div class="sync-controls">
          <button type="button" class="sync-btn" id="refreshCloudBtn" ${syncBusy ? "disabled" : ""}>Sincronizar</button>
        </div>
      </div>
    `;

    document.getElementById("refreshCloudBtn").addEventListener("click", () => syncNotesFromCloud(false));
  }

  function ensureCurrentUserInGroup(name, vol) {
    const group = loadGroup();
    const idx = group.findIndex(g => normalize(g.name) === normalize(name));
    if (idx >= 0) {
      group[idx].name = name;
      group[idx].vol = vol;
    } else {
      group.push({ name, vol });
    }
    saveGroup(group);
  }

  function getVisibleCharacterUpdates(char) {
    return (char.updates || [])
      .filter(u => Number(u.fromVol) <= currentVol)
      .sort((a, b) => Number(a.fromVol) - Number(b.fromVol));
  }

  function getCharacterUpdate(char) {
    const visible = getVisibleCharacterUpdates(char);
    return visible.length ? visible[visible.length - 1] : null;
  }

  function renderParagraphs(text) {
    return String(text || "")
      .split(/\n{2,}/)
      .map(p => p.trim())
      .filter(Boolean)
      .map(p => `<p>${escapeHtml(p)}</p>`)
      .join("");
  }

  function renderGroupBar() {
    const group = loadGroup();
    const activeName = getUserName();
    const unit = getUnitLabel();
    const unitShort = unit.charAt(0).toUpperCase();

    groupBarEl.innerHTML = `
      <span class="group-title">Grupo:</span>
      ${group.map((r) => {
        const isMe = normalize(r.name) === normalize(activeName);
        return `
          <div class="reader-pill ${isMe ? "active-reader" : ""}" data-reader-name="${escapeHtml(r.name)}">
            <button type="button" class="reader-name" title="Ver guía hasta el ${escapeHtml(unit.toLowerCase())} de ${escapeHtml(r.name)}">${escapeHtml(r.name)}</button>
            ${isMe ? `<button type="button" class="reader-step" data-delta="-1" aria-label="Bajar ${escapeHtml(unit.toLowerCase())}">−</button>` : ""}
            <span class="reader-vol">${escapeHtml(unitShort)}${r.vol}</span>
            ${isMe ? `<button type="button" class="reader-step" data-delta="1" aria-label="Subir ${escapeHtml(unit.toLowerCase())}">+</button>` : ""}
          </div>
        `;
      }).join("")}
    `;

    groupBarEl.querySelectorAll(".reader-name").forEach(el => {
      el.addEventListener("click", () => {
        const pill = el.closest(".reader-pill");
        const name = pill ? pill.dataset.readerName : "";
        const reader = group.find(g => g.name === name);
        if (!reader) return;
        currentVol = Math.min(getTotalVolumes(), Math.max(1, Number(reader.vol) || 1));
        localStorage.setItem(STORAGE_KEY, String(currentVol));
        volSelectEl.value = String(currentVol);
        renderSyncBar();
        renderGroupBar();
        updateBanner();
        renderContent();
        showToast(`Vista filtrada hasta el ${unit.toLowerCase()} de ${reader.name} (${unitShort}${currentVol})`);
      });
    });

    groupBarEl.querySelectorAll(".reader-step").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const delta = Number(btn.dataset.delta);
        const nextVol = Math.min(getTotalVolumes(), Math.max(1, currentVol + delta));
        if (nextVol === currentVol) return;
        volSelectEl.value = String(nextVol);
        volSelectEl.dispatchEvent(new Event("change"));
      });
    });
  }

  function updateBanner() {
    const volObj = volumeMap[currentVol];
    const total = getTotalVolumes();
    const pct = Math.round((currentVol / Math.max(1, total)) * 100);
    const label = volObj ? volObj.title : `${getUnitLabel()} ${currentVol}`;
    statusBannerEl.innerHTML = `
      <div class="banner-top">
        <span class="banner-text">Sin spoilers hasta <strong>${escapeHtml(label)}</strong></span>
        <span class="banner-pct">${currentVol}/${total} · ${pct}%</span>
      </div>
      <div class="progress-track" aria-hidden="true"><div class="progress-fill" style="transform:scaleX(${(pct / 100).toFixed(3)})"></div></div>
    `;
    prevVolBtn.disabled = syncBusy || currentVol <= 1;
    nextVolBtn.disabled = syncBusy || currentVol >= total;
  }

  function renderCharacters(q) {
    const unit = getUnitLabel();
    const list = characters.filter(c => {
      if (Number(c.introVol) > currentVol) return false;
      const visible = getVisibleCharacterUpdates(c);
      if (!visible.length) return false;
      if (!q) return true;
      const allUpdatesText = visible.map(u => u.text).join(" ");
      return normalize(`${c.name} ${c.aliases || ""} ${c.faction || ""} ${allUpdatesText}`).includes(q);
    });

    if (!list.length) {
      contentAreaEl.innerHTML = `<div class="empty">No hay personajes visibles hasta el ${escapeHtml(unit)} ${currentVol} que coincidan con la búsqueda.</div>`;
      return;
    }

    contentAreaEl.innerHTML = `<div class="grid">${list.map(c => {
      const visible = getVisibleCharacterUpdates(c);
      const upd = visible[visible.length - 1];
      const earlier = visible.slice(0, -1);
      const portraitSrc = portraits[c.name];
      const avatarHtml = portraitSrc
        ? `<img class="portrait" src="${portraitSrc}" alt="Retrato de ${escapeHtml(c.name)}" loading="lazy" />`
        : `<div class="portrait-placeholder">${escapeHtml(String(c.name || "?").charAt(0))}</div>`;
      const historyHtml = earlier.length
        ? `
          <details class="char-history">
            <summary>Ver evolución anterior (${earlier.length} ${earlier.length === 1 ? "hito" : "hitos"} · ${escapeHtml(unit)} ${earlier[0].fromVol}–${earlier[earlier.length - 1].fromVol})</summary>
            <ul class="char-history-list">
              ${earlier.map(u => `<li><span class="history-vol">${escapeHtml(unit)} ${u.fromVol}</span> ${escapeHtml(u.text)}</li>`).join("")}
            </ul>
          </details>
        `
        : "";
      return `
        <article class="card">
          <div class="card-top">
            ${avatarHtml}
            <div class="card-title-group">
              <div class="card-header">
                <h3>${escapeHtml(c.name)}</h3>
                <span class="badge">Desde ${escapeHtml(unit)} ${c.introVol}</span>
              </div>
              <div class="faction-tag">${escapeHtml(c.faction || "Personaje")}</div>
            </div>
          </div>
          <div class="aliases">${escapeHtml(c.aliases || "")}</div>
          <p>${escapeHtml(upd.text)}</p>
          ${historyHtml}
        </article>
      `;
    }).join("")}</div>`;
  }

  function renderSummaries(q) {
    const list = volumes
      .filter(v => Number(v.volume) <= currentVol)
      .filter(v => {
        if (!q) return true;
        return normalize(`${v.title} ${v.summary} ${(v.moments || []).map(m => m.title).join(" ")}`).includes(q);
      })
      .reverse();

    if (!list.length) {
      contentAreaEl.innerHTML = `<div class="empty">No hay resúmenes que coincidan.</div>`;
      return;
    }

    const timelineSteps = [
      { minVol: 2, badge: "Pasado", label: "Infancia de Guts y unión a la Banda del Halcón (T2–T3)" },
      { minVol: 4, badge: "Pasado", label: "Guerra de los Cien Años, Doldrey y caída del Halcón (T4–T5)" },
      { minVol: 6, badge: "Pasado", label: "El Eclipse y nacimiento de Femto (T6–T7)" },
      { minVol: 1, badge: "Presente", label: "El Espadachín Negro y el Conde (T1–T2)" },
      { minVol: 8, badge: "Presente", label: "Los Niños Perdidos y la Torre de la Condena (T8–T11)" },
      { minVol: 12, badge: "Presente", label: "El viaje con Schierke y la Armadura Berserker (T12–T13)" },
      { minVol: 14, badge: "Presente", label: "Guerra Kushan, Fantasía y travesía a Elfhelm (T14–T21)" }
    ].filter(s => currentVol >= s.minVol);

    const timelineHtml = timelineSteps.length > 1
      ? `
        <details class="timeline-details">
          <summary>Orden cronológico hasta ${escapeHtml(getUnitLabel())} ${currentVol}</summary>
          <ol class="timeline-list">
            ${timelineSteps.map(s => `<li><span class="timeline-tag">${escapeHtml(s.badge)}</span> ${escapeHtml(s.label)}</li>`).join("")}
          </ol>
        </details>
      `
      : "";

    contentAreaEl.innerHTML = timelineHtml + list.map(v => `
      <article class="list-card">
        <div class="list-meta">${escapeHtml(getUnitLabel())} ${v.volume}</div>
        <h3>${escapeHtml(v.title)}</h3>
        <div class="summary-body">${renderParagraphs(v.summary)}</div>
        <details class="md-details" data-md-vol="${v.volume}">
          <summary>Ver ficha editorial en Markdown (${escapeHtml(v.markdownFile || `volumes/${String(v.volume).padStart(2, "0")}.md`)})</summary>
          <div class="md-body">Cargando apuntes…</div>
        </details>
      </article>
    `).join("");

    contentAreaEl.querySelectorAll(".md-details").forEach(details => {
      details.addEventListener("toggle", async () => {
        if (!details.open || details.dataset.loaded === "1") return;
        const bodyEl = details.querySelector(".md-body");
        const volNum = Number(details.dataset.mdVol);
        const md = await loadVolumeMarkdown(volNum);
        bodyEl.innerHTML = md ? renderMarkdown(md) : `<p class="muted">Sin apuntes Markdown disponibles.</p>`;
        details.dataset.loaded = "1";
      });
    });
  }

  function renderArcs(q) {
    const unit = getUnitLabel();
    const list = arcs
      .filter(a => Number(a.vol) <= currentVol)
      .filter(a => !q || normalize(`${a.title} ${a.desc} ${(a.themes || []).join(" ")}`).includes(q))
      .reverse();

    if (!list.length) {
      contentAreaEl.innerHTML = `<div class="empty">No hay arcos que coincidan.</div>`;
      return;
    }

    const arcsHtml = list.map(a => {
      const rangeLabel = a.endVol && Number(a.endVol) <= currentVol && Number(a.endVol) > Number(a.vol)
        ? `${unit}s ${a.vol}–${a.endVol}`
        : `Inicio en ${unit} ${a.vol}`;
      const themesHtml = Array.isArray(a.themes) && a.themes.length
        ? `<div class="theme-tags">${a.themes.map(t => `<span class="theme-chip">${escapeHtml(t)}</span>`).join("")}</div>`
        : "";
      return `
        <article class="list-card">
          <div class="list-meta">${escapeHtml(rangeLabel)}</div>
          <h3>${escapeHtml(a.title)}</h3>
          ${themesHtml}
          <div class="summary-body">${renderParagraphs(a.desc)}</div>
        </article>
      `;
    }).join("");

    const visibleGlossary = glossary
      .filter(g => Number(g.introVol) <= currentVol)
      .map(g => {
        const upds = (g.updates || []).filter(u => Number(u.fromVol) <= currentVol).sort((a, b) => Number(a.fromVol) - Number(b.fromVol));
        const latest = upds.length ? upds[upds.length - 1] : null;
        return latest ? { ...g, text: latest.text, allText: upds.map(u => u.text).join(" ") } : null;
      })
      .filter(Boolean)
      .filter(g => !q || normalize(`${g.term} ${g.category} ${g.allText}`).includes(q));

    const glossaryHtml = visibleGlossary.length
      ? `
        <details class="glossary-details" ${q ? "open" : ""}>
          <summary>Glosario y lore hasta ${escapeHtml(unit)} ${currentVol} (${visibleGlossary.length} términos)</summary>
          <div class="glossary-grid">
            ${visibleGlossary.map(g => `
              <article class="glossary-item">
                <div class="glossary-head">
                  <strong>${escapeHtml(g.term)}</strong>
                  <span class="theme-chip">${escapeHtml(g.category || "Concepto")}</span>
                </div>
                <p>${escapeHtml(g.text)}</p>
              </article>
            `).join("")}
          </div>
        </details>
      `
      : "";

    contentAreaEl.innerHTML = arcsHtml + glossaryHtml;
  }

  function renderMoments(q) {
    const unit = getUnitLabel();
    const groups = [];
    for (const v of volumes) {
      const volNum = Number(v.volume);
      if (volNum > currentVol) continue;
      const items = (v.moments || [])
        .filter(m => !q || normalize(`${m.title} ${m.desc} ${volNum} ${v.title}`).includes(q));
      if (items.length) {
        groups.push({ volume: volNum, title: v.title, items });
      }
    }
    groups.reverse();

    if (!groups.length) {
      contentAreaEl.innerHTML = `<div class="empty">No hay momentos destacados que coincidan.</div>`;
      return;
    }

    contentAreaEl.innerHTML = groups.map(g => `
      <section class="moments-group">
        <h3 class="moments-group-title">${escapeHtml(g.title || `${unit} ${g.volume}`)}</h3>
        ${g.items.map(m => `
          <article class="list-card">
            <div class="list-meta">${escapeHtml(unit)} ${g.volume}</div>
            <h3>${escapeHtml(m.title)}</h3>
            <p>${escapeHtml(m.desc)}</p>
          </article>
        `).join("")}
      </section>
    `).join("");
  }

  function renderNotes(q) {
    const notes = loadNotes();
    const activeUser = getUserName();
    const unit = getUnitLabel();
    const total = getTotalVolumes();

    const options = [];
    for (let i = 1; i <= total; i++) {
      options.push(`<option value="${i}" ${i === currentVol ? "selected" : ""}>${escapeHtml(unit)} ${i}</option>`);
    }

    const formHtml = `
      <form id="noteForm" class="note-form">
        <div class="note-row note-row-2">
          <div class="note-field">
            <label for="noteUser">Lector</label>
            <input class="input-field" id="noteUser" type="text" value="${escapeHtml(activeUser)}" readonly />
          </div>
          <div class="note-field">
            <label for="noteVolume">${escapeHtml(unit)} de la nota</label>
            <select class="input-field" id="noteVolume">${options.join("")}</select>
          </div>
        </div>
        <div class="note-row note-row-2">
          <div class="note-field">
            <label for="noteTitle">Título o viñeta (opcional)</label>
            <input class="input-field" id="noteTitle" type="text" maxlength="140" placeholder="Ej. Duelo en la nieve" />
          </div>
          <div class="note-field">
            <label for="noteRef">Capítulo / pág. (opcional)</label>
            <input class="input-field" id="noteRef" type="text" maxlength="80" placeholder="Ej. Cap. 42, p. 118" />
          </div>
        </div>
        <div class="note-field">
          <label for="noteText">Comentario o teoría</label>
          <textarea class="input-field" id="noteText" rows="3" placeholder="Impresiones, teorías o detalles que quieras comentar sin spoilear a quien va más atrás..." required></textarea>
        </div>
        <div class="note-toolbar">
          <span class="subtitle" id="noteFormHint">${editingNoteId ? "Editando tu nota" : (syncClient && syncClient.getToken() && syncClient.getConfigStatus().ok ? "Se guardará en local y en Google Sheets." : "Sin CLUB_TOKEN: se guardará solo en este navegador.")}</span>
          <div class="note-actions">
            ${editingNoteId ? `<button type="button" class="action-btn" id="cancelNoteEditBtn">Cancelar</button>` : ""}
            <button type="submit" class="action-btn primary" id="publishNoteBtn" ${syncBusy ? "disabled" : ""}>${editingNoteId ? "Guardar cambios" : "Publicar nota"}</button>
          </div>
        </div>
      </form>
    `;

    const filtered = notes
      .filter(n => {
        if (notesFilter === "vol" && Number(n.volume) !== currentVol) return false;
        if (!q) return true;
        if (isNoteSpoilerLocked(n)) {
          return normalize(`${unit} ${n.spoilerUpTo} bloqueada ${n.user}`).includes(q);
        }
        return normalize(`${n.user} ${n.title} ${n.ref} ${n.text} ${n.volume}`).includes(q);
      })
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    const filterBarHtml = `
      <div class="notes-filter-bar" role="group" aria-label="Filtrar notas">
        <button type="button" class="filter-chip ${notesFilter === "all" ? "active" : ""}" data-notes-filter="all">Todas (${notes.length})</button>
        <button type="button" class="filter-chip ${notesFilter === "vol" ? "active" : ""}" data-notes-filter="vol">Solo ${escapeHtml(unit)} ${currentVol}</button>
      </div>
    `;

    const listHtml = filtered.length
      ? filtered.map(n => {
          const gate = Math.max(n.spoilerUpTo, n.volume);
          if (isNoteSpoilerLocked(n)) {
            return `
              <article class="list-card locked-card">
                <div class="list-meta">Bloqueada · Spoiler hasta ${escapeHtml(unit)} ${gate}</div>
                <h3>Nota protegida (${escapeHtml(unit)} ${gate})</h3>
                <p style="color:var(--muted);">Autor: ${escapeHtml(n.user)}. Sube tu progreso hasta el ${escapeHtml(unit.toLowerCase())} ${gate} para leerla.</p>
              </article>
            `;
          }
          const isMine = normalize(n.user) === normalize(activeUser);
          return `
            <article class="list-card">
              <div class="note-card-header">
                <div class="list-meta">${escapeHtml(unit)} ${n.volume}${n.ref ? ` · ${escapeHtml(n.ref)}` : ""}${n.spoilerUpTo > n.volume ? ` · Spoiler hasta ${n.spoilerUpTo}` : ""}${n.createdAt ? ` · ${escapeHtml(formatDate(n.createdAt))}` : ""}</div>
                <div class="note-header-actions">
                  <span class="author-badge">${escapeHtml(n.user)}</span>
                  ${isMine ? `
                    <button type="button" class="action-btn" data-edit-note="${escapeHtml(n.id)}" ${syncBusy ? "disabled" : ""}>Editar</button>
                    <button type="button" class="action-btn danger" data-del-note="${escapeHtml(n.id)}" ${syncBusy ? "disabled" : ""}>Borrar</button>
                  ` : ""}
                </div>
              </div>
              ${n.title ? `<h3>${escapeHtml(n.title)}</h3>` : ""}
              <p>${escapeHtml(n.text)}</p>
            </article>
          `;
        }).join("")
      : `<div class="empty">Aún no hay notas que coincidan. ¡Sé el primero en añadir una!</div>`;

    contentAreaEl.innerHTML = formHtml + filterBarHtml + listHtml;

    contentAreaEl.querySelectorAll("[data-notes-filter]").forEach(btn => {
      btn.addEventListener("click", () => {
        notesFilter = btn.dataset.notesFilter;
        renderContent();
      });
    });

    const noteVolEl = document.getElementById("noteVolume");
    const noteTitleEl = document.getElementById("noteTitle");
    const noteRefEl = document.getElementById("noteRef");
    const noteTextEl = document.getElementById("noteText");
    const cancelEditBtn = document.getElementById("cancelNoteEditBtn");

    if (cancelEditBtn) {
      cancelEditBtn.addEventListener("click", () => {
        editingNoteId = null;
        renderContent();
      });
    }

    contentAreaEl.querySelectorAll("[data-edit-note]").forEach(btn => {
      btn.addEventListener("click", () => {
        const target = loadNotes().find(n => n.id === btn.dataset.editNote);
        if (!target) return;
        editingNoteId = target.id;
        renderContent();
        document.getElementById("noteVolume").value = String(target.volume);
        document.getElementById("noteTitle").value = target.title || "";
        document.getElementById("noteRef").value = target.ref || "";
        document.getElementById("noteText").value = target.text || "";
        document.getElementById("noteText").focus();
      });
    });

    contentAreaEl.querySelectorAll("[data-del-note]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.delNote;
        if (!window.confirm("¿Seguro que quieres borrar esta nota?")) return;
        if (editingNoteId === id) editingNoteId = null;
        const remaining = loadNotes().filter(n => n.id !== id);
        saveNotes(remaining);
        renderContent();

        if (syncClient && syncClient.getConfigStatus().ok && syncClient.getToken()) {
          setSyncBusy(true, "Borrando nota en Sheets…");
          try {
            const data = await syncClient.deleteNote(id);
            if (Array.isArray(data.notes)) saveNotes(data.notes);
            syncConnected = true;
            syncStatusMessage = `${loadNotes().length} notas`;
            showToast("Nota borrada");
            renderContent();
          } catch (err) {
            syncConnected = false;
            syncStatusMessage = err.message;
            showToast(`Borrada en local; error en Sheets: ${err.message}`);
          } finally {
            setSyncBusy(false);
          }
        } else {
          showToast("Nota borrada");
        }
      });
    });

    document.getElementById("noteForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const user = getUserName();
      const volume = Math.max(1, Number(noteVolEl.value) || currentVol);
      const spoilerUpTo = volume;
      const title = noteTitleEl.value.trim();
      const ref = noteRefEl.value.trim();
      const text = noteTextEl.value.trim();
      if (!text && !title) return;

      const isEdit = Boolean(editingNoteId);
      const existing = isEdit ? loadNotes().find(n => n.id === editingNoteId) : null;
      const note = normalizeNote({
        id: isEdit ? editingNoteId : ("note_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6)),
        user,
        volume,
        spoilerUpTo,
        title,
        ref,
        text,
        createdAt: existing ? existing.createdAt : new Date().toISOString()
      });

      const localNotes = loadNotes();
      const idx = localNotes.findIndex(n => n.id === note.id);
      if (idx >= 0) localNotes[idx] = note;
      else localNotes.push(note);
      editingNoteId = null;
      saveNotes(localNotes);
      markVisibleNotesSeen();
      renderContent();

      if (syncClient && syncClient.getConfigStatus().ok && syncClient.getToken()) {
        setSyncBusy(true, isEdit ? "Actualizando nota en Sheets…" : "Guardando nota en Sheets…");
        try {
          const data = await syncClient.saveNote(note);
          if (Array.isArray(data.notes)) {
            saveNotes(data.notes);
            markVisibleNotesSeen();
          }
          syncConnected = true;
          syncStatusMessage = `${loadNotes().length} notas`;
          showToast(isEdit ? "Nota actualizada en Google Sheets" : "Nota publicada en Google Sheets");
          renderContent();
        } catch (err) {
          syncConnected = false;
          syncStatusMessage = err.message;
          showToast(`Guardada en local; error en Sheets: ${err.message}`);
        } finally {
          setSyncBusy(false);
        }
      } else {
        showToast(isEdit ? "Nota actualizada en este navegador" : "Nota guardada en este navegador");
      }
    });
  }

  function renderContent() {
    const q = normalize(searchInputEl.value.trim());
    const tabLabels = {
      characters: "Personajes",
      summaries: "Resúmenes",
      arcs: "Arcos",
      moments: "Momentos",
      notes: "Notas"
    };

    if (currentTab === "characters") renderCharacters(q);
    else if (currentTab === "summaries") renderSummaries(q);
    else if (currentTab === "arcs") renderArcs(q);
    else if (currentTab === "moments") renderMoments(q);
    else if (currentTab === "notes") {
      markVisibleNotesSeen();
      renderNotes(q);
    }

    const heading = tabLabels[currentTab];
    if (heading) {
      contentAreaEl.insertAdjacentHTML("afterbegin", `<h2 class="section-heading">${escapeHtml(heading)}</h2>`);
    }
  }

  function initVolumeSelector() {
    volSelectEl.innerHTML = volumes
      .map(v => `<option value="${v.volume}">${escapeHtml(v.title)}</option>`)
      .join("");
    volSelectEl.value = String(currentVol);
  }

  function bindGlobalEvents() {
    volSelectEl.addEventListener("change", async () => {
      currentVol = Math.min(getTotalVolumes(), Math.max(1, Number(volSelectEl.value) || 1));
      localStorage.setItem(STORAGE_KEY, String(currentVol));
      const user = getUserName();
      ensureCurrentUserInGroup(user, currentVol);
      renderGroupBar();
      updateBanner();
      renderContent();

      if (syncClient && syncClient.getConfigStatus().ok && syncClient.getToken()) {
        try {
          const data = await syncClient.setVol(user, currentVol);
          if (Array.isArray(data.group) && data.group.length) {
            saveGroup(data.group.map(g => ({ name: g.name, vol: Math.max(1, Number(g.vol) || 1) })));
            renderGroupBar();
          }
        } catch (_) {}
      }
    });

    prevVolBtn.addEventListener("click", () => {
      if (currentVol > 1) {
        volSelectEl.value = String(currentVol - 1);
        volSelectEl.dispatchEvent(new Event("change"));
      }
    });

    nextVolBtn.addEventListener("click", () => {
      if (currentVol < getTotalVolumes()) {
        volSelectEl.value = String(currentVol + 1);
        volSelectEl.dispatchEvent(new Event("change"));
      }
    });

    searchInputEl.addEventListener("input", renderContent);

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      if (!syncClient || !syncClient.getConfigStatus().ok || !syncClient.getToken()) return;
      if (Date.now() - lastSyncAt > 30000) {
        syncNotesFromCloud(true);
      }
    });

    document.querySelectorAll(".tab-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        currentTab = btn.dataset.tab;
        renderContent();
        if (window.innerWidth < 780) {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      });
    });
  }

  async function boot() {
    try {
      const data = await window.ClubContentLoader.loadClubData();
      club = data.club;
      characters = data.characters;
      arcs = data.arcs;
      portraits = data.portraits;
      glossary = Array.isArray(data.glossary) ? data.glossary : [];
      volumes = data.volumes;
      loadVolumeMarkdown = data.loadVolumeMarkdown;

      volumeMap = {};
      for (const v of volumes) volumeMap[Number(v.volume)] = v;

      const prefix = club.storagePrefix || club.bookId || "reading_club";
      STORAGE_KEY = `${prefix}_vol_v1`;
      NOTES_KEY = `${prefix}_notes_v1`;
      USER_KEY = `${prefix}_user_v1`;
      GROUP_KEY = `${prefix}_group_v1`;
      SEEN_NOTES_KEY = `${prefix}_seen_notes_v1`;

      // Asegurar semillas iniciales si aún no hay grupo en localStorage
      if (!localStorage.getItem(GROUP_KEY)) {
        saveGroup(loadGroup(data.seedGroup));
      }

      // Hidratar cabecera/pie desde club.json (reutilizable para otros clubes)
      document.title = club.title || document.title;
      const titleEl = document.getElementById("clubTitle");
      if (titleEl && club.titleHighlight && club.titleRest) {
        titleEl.innerHTML = `<span>${escapeHtml(club.titleHighlight)}</span> ${escapeHtml(club.titleRest)}`;
      } else if (titleEl && club.title) {
        titleEl.textContent = club.title;
      }
      const subtitleEl = document.getElementById("clubSubtitle");
      if (subtitleEl && club.subtitle) subtitleEl.textContent = club.subtitle;
      const unitLabelEl = document.getElementById("unitLabel");
      if (unitLabelEl) unitLabelEl.textContent = `${getUnitLabel()}:`;
      const footerEl = document.getElementById("clubFooter");
      if (footerEl && club.footerText) footerEl.textContent = club.footerText;

      currentVol = Math.min(
        getTotalVolumes(),
        Math.max(1, Number(localStorage.getItem(STORAGE_KEY)) || Number(club.defaultVolume) || 1)
      );

      syncClient = window.ClubSync.createSyncClient(prefix);
      const tokenFromHash = syncClient.consumeTokenFromHash();

      initVolumeSelector();
      bindGlobalEvents();
      renderSyncBar();
      renderGroupBar();
      updateBanner();
      updateNotesBadge();
      renderContent();

      if (tokenFromHash) {
        showToast("Token cargado desde enlace y URL limpiada");
      }
      if (syncClient.getToken() && syncClient.getConfigStatus().ok) {
        await syncNotesFromCloud(!tokenFromHash);
      }
    } catch (err) {
      contentAreaEl.innerHTML = `<div class="empty">${escapeHtml(err.message)}</div>`;
    }
  }

  boot();
})();
