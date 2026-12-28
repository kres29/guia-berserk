# SPEC-03 — PWA iOS, retratos ligeros, edición/borrado de notas y selector de tomo en móvil

| Campo | Valor |
| --- | --- |
| **Proyecto** | `guia-berserk` |
| **Tipo de cambio** | Feature / PWA y UX móvil |
| **Estado** | Implementado y verificado |
| **Fecha** | 2026-12-28 |
| **Rama** | `feat/pwa-retratos-edicion-notas` |

## 1. Objetivo

Completar la experiencia móvil y de uso diario en `guia-berserk`: añadir soporte PWA/iOS con iconos PNG reales, extraer los 34 retratos base64 a ficheros `.jpg` con `loading="lazy"`, habilitar edición/borrado de las notas del lector activo con contador discreto de no leídas, y corregir el selector de tomo en móvil para que quede siempre en una sola línea.

## 2. Alcance técnico y archivos afectados

- **PWA iOS (`manifest.webmanifest`, `assets/icons/`, `index.html`)**:
  - Generados 3 iconos PNG reales (`apple-touch-icon.png` 180×180, `icon-192.png` 192×192, `icon-512.png` 512×512).
  - Creado `manifest.webmanifest` (`display: "standalone"`, tema oscuro `#0f0e0d`).
  - Añadidos meta tags y `<link>` de iOS/manifest en `index.html`.
- **Retratos ligeros (`assets/portraits/*.jpg`, `content/portraits.json`)**:
  - Extraídos los 34 retratos desde base64 a `assets/portraits/*.jpg`.
  - `content/portraits.json` pasa de **411.755 bytes → 1.729 bytes**.
- **Notas y badge (`js/app.js`, `css/styles.css`)**:
  - Botones `Editar` y `Borrar` en las notas propias del lector activo (`>= 44px` en móvil), reutilizando el formulario (`Guardar cambios` / `Cancelar`) y `syncClient.deleteNote(id)`.
  - Contador discreto `Notas (N)` en la pestaña inferior cuando hay notas visibles no leídas desde la última visita.
- **Selector de tomo en móvil (`css/styles.css`)**:
  - `.vol-selector` en `flex-wrap: nowrap`, flechas `«` y `»` cuadradas de `44×44px`, y `select#volSelect` con `flex: 1 1 auto; min-width: 0; height: 44px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;` para mantener todo en una sola línea en `375px`.
- **Documentación**:
  - `README.md` y `docs/specs/SPEC-03-pwa-retratos-edicion-notas.md`.

## 3. Plan de pruebas y verificación

- **TC-01 (Detector `unslop-anything`)**: `node detect.js index.html css js --platform web --json` → **0 hallazgos**.
- **TC-02 (Manifest, iconos y retratos)**: `manifest.webmanifest` válido (`200 OK`), 3 PNG existentes y los 34 `.jpg` verificados en disco y en navegador sin base64 ni errores de carga.
- **TC-03 (Notas propias)**: `Editar` carga los datos de la nota propia y muestra `Guardar cambios` / `Cancelar`; `Cancelar` limpia el formulario sin modificar la nota → **OK**.
- **TC-04 (Selector de tomo en `375×812`)**: `.vol-label`, `#prevVol`, `#volSelect` y `#nextVol` en una única fila horizontal sin desborde (`right = 375`) → **OK**.
