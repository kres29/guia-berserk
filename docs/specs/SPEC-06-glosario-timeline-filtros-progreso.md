# SPEC-06 — Glosario desbloqueable, línea temporal, filtro de Notas y barra de progreso

| Campo | Valor |
| --- | --- |
| **Proyecto** | `guia-berserk` |
| **Tipo de cambio** | Feature / Utilidad de lectura sin spoilers |
| **Estado** | Implementado y verificado |
| **Fecha** | 2026-12-29 |
| **Rama** | `feat/glosario-timeline-filtros-progreso` |

## 1. Objetivo

Completar la guía como herramienta real de lectura sin alterar la navegación inferior móvil: añadir un glosario/lore progresivo por tomo (Tomos 1–7), un esquema cronológico *Pasado vs. Presente*, un filtro rápido `Todas / Solo Tomo N` en **Notas** y una barra discreta de progreso de lectura.

## 2. Alcance técnico y archivos afectados

- **`content/glossary.json`**: 10 términos clave de los Tomos 1–7 (`Behelit`, `Apóstol`, `La Matadragones`, `Mano de Dios`, `Causalidad`, `Banda del Halcón`, `Behelit Carmesí`, `Guerra de los Cien Años`, `Eclipse`, `Marca del Sacrificio`) con `introVol`, `category` y `updates[]` por `fromVol`.
- **`js/content-loader.js`**: carga paralela de `content/glossary.json`.
- **`js/app.js`**:
  - Barra de progreso (`vol / total · %`) en `.status-banner` usando `transform: scaleX(...)` (sin reflow).
  - Desplegable `Orden cronológico hasta Tomo N` en **Resúmenes**.
  - Desplegable `Glosario y lore hasta Tomo N` en **Arcos** (se abre automáticamente si hay búsqueda activa).
  - Filtro rápido `Todas` / `Solo Tomo N` en **Notas**.
- **`css/styles.css`**: estilos de `.progress-track`, `.progress-fill`, `.timeline-details`, `.glossary-details`, `.glossary-grid`, `.notes-filter-bar` y `.filter-chip` (`>= 44px` en móvil).
- **`index.html`**: cache busting actualizado a `?v=20261229c`.
- **Documentación**: `README.md` y `docs/specs/SPEC-06-glosario-timeline-filtros-progreso.md`.

## 3. Plan de pruebas y verificación

- **TC-01 (Sintaxis y JSON)**: `node --check js/content-loader.js js/app.js` y `content/glossary.json` válido → **OK**.
- **TC-02 (Detector `unslop-anything`)**: `node detect.js index.html css js --platform web --json` → **0 hallazgos** (corregido `animate-layout` usando `scaleX`).
