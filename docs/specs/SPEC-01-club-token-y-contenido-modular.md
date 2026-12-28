# SPEC-01 — CLUB_TOKEN, lector fijo y contenido editorial modular

| Campo | Valor |
| --- | --- |
| **Proyecto** | `guia-berserk` |
| **Tipo de cambio** | Refactor / Autenticación y arquitectura de contenidos |
| **Estado** | Implementado y verificado |
| **Fecha** | 2026-12-28 |
| **Rama** | `feat/club-token-y-contenido-modular` |

## 1. Objetivo

Sustituir el inicio de sesión inestable con Google Identity Services por un `CLUB_TOKEN` compartido validado en `PropertiesService` y persistido en `localStorage` (con soporte `#token=...` y limpieza de URL), reutilizar la hoja existente *Guia Berserk Datos* (`readers` y `notes_shared`) y desacoplar todo el contenido editorial de `index.html` a ficheros JSON y Markdown modulares reutilizables para futuros clubes de lectura.

## 2. Alcance técnico y archivos afectados

- **Backend Apps Script (`apps-script/Code.gs`)**:
  - `doGet(?token=...)` devuelve `{ ok: true, group, notes }` o `{ ok: false, error: "INVALID_TOKEN" }`.
  - `doPost` (`Content-Type: text/plain;charset=utf-8`) soporta `ping`, `setVol`, `saveNote` y `deleteNote`.
  - Validación de `CLUB_TOKEN` en tiempo constante contra `PropertiesService`.
  - Compatibilidad con scripts vinculados (`getActiveSpreadsheet()`) e independientes (`openById(SHEET_ID)`).
  - Reutiliza las pestañas existentes `readers` y `notes_shared` (añadiendo columna opcional `J` `spoiler_up_to`).
- **Cliente de sincronización y UI (`js/sync.js`, `js/app.js`, `js/content-loader.js`, `js/markdown.js`, `css/styles.css`, `index.html`)**:
  - Consumo y limpieza inmediata de `#token=...` con `history.replaceState`.
  - Limpieza de `CLUB_TOKEN` en `localStorage` únicamente ante `INVALID_TOKEN`; tolerancia a errores HTML de Google comprobando `res.ok` y `res.text()`.
  - Flujo de acceso en 3 estados: (1) pedir `CLUB_TOKEN`, (2) elegir lector solo entre los 3 del grupo (`Adri`, `Pablo`, `Ángel`) guardando ambos en `localStorage`, (3) barra compacta con botón `Sincronizar` (ocultando `Ping` y `Cambiar token`).
  - Lector fijo de solo lectura en el formulario de **Notas** y campo único **Tomo de la nota** (internamente `spoilerUpTo = volume`).
  - Restauración de todas las clases CSS originales (`grid`, `card`, `card-top`, `portrait`, `reader-pill`, `note-form`, `note-row`, `note-field`, `input-field`, `note-toolbar`, `action-btn`).
  - Parser Markdown seguro (escapado HTML previo + soporte frontmatter, encabezados, listas, citas y énfasis).
- **Contenido editorial modular (`content/`)**:
  - `content/club.json`: metadatos reutilizables del club.
  - `content/characters.json`: 34 personajes con evolución por tomo.
  - `content/arcs.json`: 9 arcos narrativos.
  - `content/portraits.json`: 34 retratos extraídos de `index.html`.
  - `content/volumes/01.json` … `21.json` y `content/volumes/01.md` … `21.md`: esquema común por tomo + apuntes editoriales en Markdown.
- **Configuración y documentación**:
  - `config.example.js`, `.gitignore`, `README.md` y `docs/specs/SPEC-01-club-token-y-contenido-modular.md`.
  - `config.local.js` se mantiene intacto sin cambios.

## 3. Plan de pruebas y verificación

- **TC-01 (Sintaxis y esquemas)**: `node --check` en todos los `.js`, `vm.Script` en `apps-script/Code.gs` y validación de los 21 pares JSON/MD + `characters.json`, `arcs.json`, `portraits.json` → **OK**.
- **TC-02 (Markdown XSS)**: `ClubMarkdown.renderMarkdown` escapa `<script>` antes de formatear Markdown → **OK**.
- **TC-03 (Token y hash)**: `#token=...` se guarda en `localStorage` y se limpia de la URL; error HTML no borra el token; `INVALID_TOKEN` sí borra el token → **OK**.
- **TC-04 (Verificación UI en `http://127.0.0.1:8004/`)**:
  - Carga de 34/34 recursos en `200 OK` y 0 errores en consola.
  - Grid oscuro de Personajes con retratos, pastillas `reader-pill` alineadas, ficha Markdown `content/volumes/05.md` desplegable y formulario oscuro de Notas con `Lector` fijo y solo `Tomo de la nota` → **OK**.
- **TC-05 (Privacidad)**: sin `.env`, `*.db`, `data/`, claves API ni correos personales añadidos en Git → **OK**.
