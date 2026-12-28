/**
 * Cliente de sincronización con Google Apps Script usando CLUB_TOKEN (SPEC-01).
 * - Lee #token=... del hash, lo persiste en localStorage y limpia la URL.
 * - Solo borra CLUB_TOKEN de localStorage ante error === "INVALID_TOKEN".
 * - Comprueba res.ok y lee res.text() antes de JSON.parse para tolerar HTML de error de Google.
 * - Usa Content-Type: text/plain;charset=utf-8 en POST para evitar preflights CORS.
 */
(function (global) {
  function getScriptUrl() {
    const cfg = global.BERSERK_SYNC_CONFIG || {};
    const url = String(cfg.WEB_APP_URL || cfg.SCRIPT_URL || "").trim();
    return url;
  }

  function getConfigStatus() {
    const url = getScriptUrl();
    const urlOk = url.startsWith("https://") && !url.includes("PON_AQUI") && !url.includes("REEMPLAZA_CON_TU_ID");
    return {
      ok: urlOk,
      url,
      missingFile: Boolean(global.__BERSERK_CONFIG_MISSING__)
    };
  }

  function createSyncClient(storagePrefix) {
    const tokenKey = `${storagePrefix}_club_token_v1`;

    function getToken() {
      try {
        return String(localStorage.getItem(tokenKey) || "").trim();
      } catch (_) {
        return "";
      }
    }

    function setToken(token) {
      const clean = String(token || "").trim();
      if (!clean) return;
      localStorage.setItem(tokenKey, clean);
    }

    function clearToken() {
      localStorage.removeItem(tokenKey);
    }

    function consumeTokenFromHash() {
      const rawHash = global.location.hash || "";
      if (!rawHash || !rawHash.includes("token=")) return false;
      const params = new URLSearchParams(rawHash.slice(1));
      const token = String(params.get("token") || "").trim();
      if (!token) return false;

      setToken(token);
      params.delete("token");
      const remaining = params.toString();
      const nextUrl = global.location.pathname + global.location.search + (remaining ? `#${remaining}` : "");
      try {
        global.history.replaceState(null, "", nextUrl);
      } catch (_) {
        global.location.hash = remaining;
      }
      return true;
    }

    async function parseJsonResponse(res) {
      const text = await res.text();
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status} al conectar con Apps Script`);
        err.code = "HTTP_ERROR";
        err.raw = text.slice(0, 200);
        throw err;
      }

      let data;
      try {
        data = JSON.parse(text);
      } catch (_) {
        const err = new Error("Apps Script devolvió una respuesta no válida (posible HTML de error o permiso).");
        err.code = "INVALID_RESPONSE";
        err.raw = text.slice(0, 200);
        throw err;
      }

      if (data && data.ok === false) {
        const code = String(data.error || "API_ERROR");
        if (code === "INVALID_TOKEN") {
          clearToken();
        }
        const err = new Error(code === "INVALID_TOKEN" ? "CLUB_TOKEN inválido. Introduce uno válido." : code);
        err.code = code;
        throw err;
      }

      return data;
    }

    async function fetchNotes() {
      const cfg = getConfigStatus();
      if (!cfg.ok) {
        const err = new Error("WEB_APP_URL no está configurada.");
        err.code = "NOT_CONFIGURED";
        throw err;
      }
      const token = getToken();
      if (!token) {
        const err = new Error("Falta CLUB_TOKEN.");
        err.code = "NO_TOKEN";
        throw err;
      }

      const sep = cfg.url.includes("?") ? "&" : "?";
      const url = `${cfg.url}${sep}token=${encodeURIComponent(token)}`;
      const res = await fetch(url, { method: "GET", cache: "no-store" });
      return parseJsonResponse(res);
    }

    async function postAction(payload) {
      const cfg = getConfigStatus();
      if (!cfg.ok) {
        const err = new Error("WEB_APP_URL no está configurada.");
        err.code = "NOT_CONFIGURED";
        throw err;
      }
      const token = getToken();
      if (!token) {
        const err = new Error("Falta CLUB_TOKEN.");
        err.code = "NO_TOKEN";
        throw err;
      }

      const res = await fetch(cfg.url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ ...payload, token })
      });
      return parseJsonResponse(res);
    }

    function ping() {
      return postAction({ action: "ping" });
    }

    function saveNote(note) {
      return postAction({ action: "saveNote", note });
    }

    function setVol(user, vol) {
      return postAction({ action: "setVol", user, vol });
    }

    function deleteNote(id) {
      return postAction({ action: "deleteNote", id });
    }

    return {
      getConfigStatus,
      getToken,
      setToken,
      clearToken,
      consumeTokenFromHash,
      fetchNotes,
      ping,
      saveNote,
      setVol,
      deleteNote
    };
  }

  global.ClubSync = {
    getConfigStatus,
    createSyncClient
  };
})(window);
