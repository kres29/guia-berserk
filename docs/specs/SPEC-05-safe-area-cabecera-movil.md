# SPEC-05 — Safe-area iOS, cabecera compacta móvil, título de sección y auto-sync

| Campo | Valor |
| --- | --- |
| **Proyecto** | `guia-berserk` |
| **Tipo de cambio** | Fix UX móvil / PWA iOS |
| **Estado** | Implementado y verificado |
| **Fecha** | 2026-12-29 |
| **Rama** | `feat/safe-area-cabecera-movil` |

## 1. Objetivo

Corregir el solapamiento de la barra de estado de iOS sobre el título en modo PWA, compactar la parte superior en móvil para que el contenido de cada pestaña sea visible de inmediato, diferenciar claramente cada pestaña con un título de sección y sincronizar automáticamente al volver la app a primer plano.

## 2. Alcance técnico y archivos afectados

- **`index.html`**: `apple-mobile-web-app-status-bar-style` cambiado de `black-translucent` a `black` y cache busting `?v=20261229b`.
- **`css/styles.css`**:
  - `padding-top: calc(env(safe-area-inset-top, 0px) + ...)` en `<header>`.
  - En móvil (`< 860px`): cabecera, `.sync-bar` (1 sola fila), `.group-bar` (pastillas compactas) y `.status-banner` (1 línea con elipsis) significativamente más compactos.
  - Estilo `.section-heading` para el título de cada pestaña.
- **`js/app.js`**:
  - Botones `−` / `+` mostrados **solo** en la pastilla del lector activo (`isMe`).
  - Banner `Sin spoilers hasta ...` más breve.
  - Encabezado `<h2 class="section-heading">` al inicio de `#contentArea` (`Personajes`, `Resúmenes`, `Arcos`, `Momentos`, `Notas`).
  - Sincronización silenciosa en `visibilitychange` si han pasado > 30 s desde el último sync.
- **Documentación**: `README.md` y `docs/specs/SPEC-05-safe-area-cabecera-movil.md`.

## 3. Plan de pruebas y verificación

- **TC-01 (Sintaxis y detector)**: `node --check js/app.js` y `detect.js --platform web` → **0 hallazgos**.
