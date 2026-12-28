# SPEC-02 — Unslop UI y accesibilidad móvil (`unslop-anything`)

| Campo | Valor |
| --- | --- |
| **Proyecto** | `guia-berserk` |
| **Tipo de cambio** | UI / Accesibilidad y limpieza visual |
| **Estado** | Implementado y verificado |
| **Fecha** | 2026-12-28 |
| **Rama** | `feat/unslop-ui-accesibilidad` |

## 1. Objetivo

Pulir la interfaz existente con `unslop-anything` (tratamiento ligero) manteniendo la identidad visual oscura y tipografía serif de *Berserk*, corrigiendo fallos de accesibilidad (*web floor*) y eliminando tics visuales de plantilla generada.

## 2. Alcance técnico y archivos afectados

- **`index.html`**:
  - Añadido `aria-label` real a `#searchInput` (`placeholder-label`).
- **`js/app.js`**:
  - Añadido `aria-label` real a `#clubTokenInput` (`placeholder-label`).
  - Eliminado el punto decorativo `.status-dot` (`status-dot`).
  - Convertido `<span class="reader-name">` clicable en `<button type="button" class="reader-name">` para acceso por teclado y lector de pantalla.
- **`css/styles.css`**:
  - Añadidos `color-scheme: dark`, `::selection`, `caret-color`, `accent-color`, `:focus-visible` y `prefers-reduced-motion: reduce`.
  - Eliminadas todas las reglas `text-transform: uppercase` con tracking en etiquetas (`tracked-caps-label`).
  - Sustituida la franja lateral gruesa (`edge-stripe`) de `.status-banner` por un borde completo sutil (`1px solid #4d2f2d`).
  - Eliminadas las clases `.status-dot` y `.status-dot.ok`.
  - En móvil (`< 860px`): `.reader-step` a `44×44px`, `font-size: 1rem` en inputs/selects/textareas (evita auto-zoom en Safari iOS) y mayor `padding-bottom` en `body` para dar respiro al `footer` sobre la barra inferior fija.
- **Documentación y configuración**:
  - `.gitignore` (ignorar `.unslop-anything/`).
  - `README.md` y `docs/specs/SPEC-02-unslop-ui-accesibilidad.md`.

## 3. Plan de pruebas y verificación

- **TC-01 (Detector `unslop-anything`)**: `node detect.js index.html css js --platform web --json` → **0 hallazgos** (antes: 9).
- **TC-02 (Wiring)**: `node record.js --check` → **1/1 links, 1/1 handlers, 22/22 ids, 3/3 files intactos**.
- **TC-03 (Sintaxis)**: `node --check js/app.js` → **OK**.
- **TC-04 (UI móvil `375×812` en `http://127.0.0.1:8004/`)**: sin scroll horizontal, `0` errores de consola, `50/50` peticiones `200 OK`, `.status-banner` sin franja gruesa, `<button class="reader-name">` legible y `footer` despejado sobre la barra inferior fija → **OK**.
