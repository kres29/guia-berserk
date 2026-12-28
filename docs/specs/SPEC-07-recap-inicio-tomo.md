# SPEC-07 — Recordatorio «Cómo empieza este tomo» (Tomos 1–7)

| Campo | Valor |
| --- | --- |
| **Proyecto** | `guia-berserk` |
| **Tipo de cambio** | Contenido editorial / UX de lectura |
| **Estado** | Implementado y verificado |
| **Fecha** | 2026-12-29 |
| **Rama** | `feat/recap-inicio-tomo` |

## 1. Objetivo

Añadir un recordatorio rápido de 3 viñetas **«Cómo empieza este tomo»** en los Tomos 1–7 para refrescar la memoria sin spoilers al retomar la lectura tras varios días.

## 2. Alcance técnico y archivos afectados

- **`content/volumes/01..07.json` y `01..07.md`**: campo `recap` (3 viñetas sin spoilers del desenlace de ese tomo) y sección `## Cómo empieza este tomo` en cada Markdown.
- **`js/app.js`**: desplegable `<details class="recap-details">` en cada tarjeta de **Resúmenes** (abierto por defecto en el tomo seleccionado).
- **`css/styles.css`**: estilos de `.recap-details` y `.recap-list` con objetivo táctil `>= 44px` en móvil.
- **`index.html`**: cache busting actualizado a `?v=20261229e`.
- **Documentación**: `README.md` y `docs/specs/SPEC-07-recap-inicio-tomo.md`.

## 3. Plan de pruebas y verificación

- **TC-01 (Sintaxis y detector)**: `node --check js/app.js` y `detect.js --platform web` → **0 hallazgos**.
- **TC-02 (Contenido)**: validados los 7 `volumes/01..07.json` con `recap.length === 3` y sección en los 7 `.md` → **OK**.
