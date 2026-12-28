/**
 * Backend ligero de Google Apps Script para "Guia Berserk Datos" (sin Google Login).
 * Reutiliza las pestañas existentes de la hoja:
 *   - readers:      email | name | vol | updated_at
 *   - notes_shared: id | author_email | author_name | vol | chapter_or_page | title | body | created_at | updated_at | (spoiler_up_to)
 *   - notes_drafts: se conserva intacta (opcional, los borradores no se pierden)
 *
 * Configuración en Apps Script:
 * 1. En Configuración del proyecto -> Propiedades del script, añade:
 *    CLUB_TOKEN = <tu-token-secreto-del-club>
 * 2. Despliega como "Aplicación web":
 *    - Ejecutar como: Yo
 *    - Quién tiene acceso: Cualquier persona
 *
 * Contratos API (/exec):
 * - GET  ?token=...
 *   -> { ok: true, group: [...], notes: [...] } | { ok: false, error: "INVALID_TOKEN" }
 * - POST (Content-Type: text/plain;charset=utf-8)
 *   Body JSON: { action: "ping" | "saveNote" | "setVol" | "deleteNote", token, ... }
 *   -> { ok: true, ... } | { ok: false, error }
 */

const SHEET_READERS = "readers";
const SHEET_NOTES = "notes_shared";

const READERS_HEADERS = ["email", "name", "vol", "updated_at"];
const NOTES_HEADERS = [
  "id",
  "author_email",
  "author_name",
  "vol",
  "chapter_or_page",
  "title",
  "body",
  "created_at",
  "updated_at",
  "spoiler_up_to"
];

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function constantTimeEquals(a, b) {
  const strA = String(a || "");
  const strB = String(b || "");
  if (strA.length !== strB.length || strA.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < strA.length; i++) {
    diff |= strA.charCodeAt(i) ^ strB.charCodeAt(i);
  }
  return diff === 0;
}

function isValidToken(providedToken) {
  const expected = PropertiesService.getScriptProperties().getProperty("CLUB_TOKEN");
  if (!expected) return false;
  return constantTimeEquals(String(providedToken || "").trim(), String(expected).trim());
}

function getSpreadsheet() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  const sheetId = PropertiesService.getScriptProperties().getProperty("SHEET_ID");
  if (!sheetId) {
    throw new Error("MISSING_SHEET_ID: Vincula el script a tu hoja o define SHEET_ID en Propiedades del script.");
  }
  return SpreadsheetApp.openById(String(sheetId).trim());
}

function getOrCreateSheet(name, headers) {
  const ss = getSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
  }
  return sheet;
}

function normalizeName(str) {
  return String(str || "").trim().toLowerCase();
}

function toIso(val) {
  if (val instanceof Date) return val.toISOString();
  return String(val || "");
}

function readReaders() {
  const sheet = getOrCreateSheet(SHEET_READERS, READERS_HEADERS);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const values = sheet.getRange(2, 1, lastRow - 1, READERS_HEADERS.length).getValues();
  return values
    .filter(function (row) { return String(row[1] || "").trim(); })
    .map(function (row) {
      return {
        name: String(row[1] || "").trim(),
        vol: Math.max(1, Number(row[2]) || 1),
        updatedAt: toIso(row[3])
      };
    });
}

function readSharedNotes() {
  const sheet = getOrCreateSheet(SHEET_NOTES, NOTES_HEADERS);
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const numCols = Math.max(NOTES_HEADERS.length, sheet.getLastColumn());
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();

  return values
    .filter(function (row) { return row[0] || row[5] || row[6]; })
    .map(function (row) {
      const vol = Math.max(1, Number(row[3]) || 1);
      const spoilerCol = row[9];
      const spoilerUpTo = Math.max(vol, Number(spoilerCol) || vol);
      const createdAt = toIso(row[7]);
      const updatedAt = toIso(row[8]) || createdAt;
      const authorName = String(row[2] || "Anónimo").trim();
      const body = String(row[6] || "").trim();

      return {
        id: String(row[0] || ""),
        user: authorName,
        authorName: authorName,
        volume: vol,
        vol: vol,
        spoilerUpTo: spoilerUpTo,
        ref: String(row[4] || "").trim(),
        title: String(row[5] || "").trim(),
        text: body,
        body: body,
        createdAt: createdAt,
        updatedAt: updatedAt
      };
    });
}

function buildState() {
  return {
    ok: true,
    group: readReaders(),
    notes: readSharedNotes()
  };
}

function doGet(e) {
  try {
    const token = e && e.parameter ? e.parameter.token : "";
    if (!isValidToken(token)) {
      return jsonResponse({ ok: false, error: "INVALID_TOKEN" });
    }
    return jsonResponse(buildState());
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : "";
    if (!raw) {
      return jsonResponse({ ok: false, error: "EMPTY_BODY" });
    }

    let payload;
    try {
      payload = JSON.parse(raw);
    } catch (_) {
      return jsonResponse({ ok: false, error: "INVALID_JSON" });
    }

    if (!isValidToken(payload.token)) {
      return jsonResponse({ ok: false, error: "INVALID_TOKEN" });
    }

    const action = String(payload.action || "").trim();

    if (action === "ping") {
      return jsonResponse({
        ok: true,
        message: "pong",
        notesCount: readSharedNotes().length,
        readersCount: readReaders().length
      });
    }

    if (action === "setVol") {
      const name = String(payload.user || payload.name || "").trim().slice(0, 60);
      const vol = Math.max(1, Number(payload.vol || payload.volume) || 1);
      if (!name) return jsonResponse({ ok: false, error: "EMPTY_USER" });

      const sheet = getOrCreateSheet(SHEET_READERS, READERS_HEADERS);
      const lastRow = sheet.getLastRow();
      const now = new Date().toISOString();
      let foundRow = -1;

      if (lastRow > 1) {
        const names = sheet.getRange(2, 2, lastRow - 1, 1).getValues();
        for (let i = 0; i < names.length; i++) {
          if (normalizeName(names[i][0]) === normalizeName(name)) {
            foundRow = i + 2;
            break;
          }
        }
      }

      if (foundRow > 0) {
        sheet.getRange(foundRow, 2, 1, 3).setValues([[name, vol, now]]);
      } else {
        sheet.appendRow(["", name, vol, now]);
      }

      return jsonResponse(buildState());
    }

    if (action === "saveNote") {
      const n = payload.note || payload;
      const body = String(n.text !== undefined ? n.text : (n.body || "")).trim();
      const title = String(n.title || "").trim().slice(0, 140);
      const ref = String(n.ref !== undefined ? n.ref : (n.chapter_or_page || "")).trim().slice(0, 80);
      const authorName = String(n.user || n.authorName || "Anónimo").trim().slice(0, 60);
      const vol = Math.max(1, Number(n.volume !== undefined ? n.volume : n.vol) || 1);
      const spoilerUpTo = Math.max(vol, Number(n.spoilerUpTo) || vol);

      if (!body && !title) {
        return jsonResponse({ ok: false, error: "EMPTY_TEXT" });
      }

      const id = String(n.id || ("note_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6)));
      const now = new Date().toISOString();
      const createdAt = n.createdAt ? String(n.createdAt) : now;

      const sheet = getOrCreateSheet(SHEET_NOTES, NOTES_HEADERS);
      // Asegurar cabecera opcional en columna J si la hoja venía con 9 columnas
      if (sheet.getLastColumn() < 10) {
        sheet.getRange(1, 10).setValue("spoiler_up_to");
      }

      const lastRow = sheet.getLastRow();
      let foundRow = -1;
      let existingEmail = "";
      let existingCreated = createdAt;

      if (lastRow > 1) {
        const rows = sheet.getRange(2, 1, lastRow - 1, 8).getValues();
        for (let i = 0; i < rows.length; i++) {
          if (String(rows[i][0] || "") === id) {
            foundRow = i + 2;
            existingEmail = String(rows[i][1] || "");
            existingCreated = toIso(rows[i][7]) || createdAt;
            break;
          }
        }
      }

      const record = [id, existingEmail, authorName, vol, ref, title, body, existingCreated, now, spoilerUpTo];
      if (foundRow > 0) {
        sheet.getRange(foundRow, 1, 1, record.length).setValues([record]);
      } else {
        sheet.appendRow(record);
      }

      return jsonResponse(buildState());
    }

    if (action === "deleteNote") {
      const id = String(payload.id || "").trim();
      if (!id) return jsonResponse({ ok: false, error: "EMPTY_ID" });

      const sheet = getOrCreateSheet(SHEET_NOTES, NOTES_HEADERS);
      const lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
        for (let i = 0; i < ids.length; i++) {
          if (String(ids[i][0] || "") === id) {
            sheet.deleteRow(i + 2);
            break;
          }
        }
      }

      return jsonResponse(buildState());
    }

    return jsonResponse({ ok: false, error: "UNKNOWN_ACTION" });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
