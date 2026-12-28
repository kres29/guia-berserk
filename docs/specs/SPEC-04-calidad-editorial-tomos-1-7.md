# SPEC-04 — Calidad editorial (Tomos 1–7), evolución acumulativa, Arcos y Momentos

| Campo | Valor |
| --- | --- |
| **Proyecto** | `guia-berserk` |
| **Tipo de cambio** | Contenido editorial / UX de lectura |
| **Estado** | Implementado y verificado |
| **Fecha** | 2026-12-29 |
| **Rama** | `feat/calidad-editorial-tomos-1-7` |

## 1. Objetivo

Elevar la calidad editorial del primer bloque de lectura (**Tomos 1–7**) sin introducir spoilers: añadir evolución acumulativa desplegable en cada tarjeta de personaje, enriquecer sinopsis/momentos/preguntas de club en JSON y Markdown, incorporar 4 personajes relevantes de la Edad de Oro, mejorar **Arcos** y agrupar **Momentos** por tomo, y limpiar los 8 retratos originales con texto cortado abajo.

## 2. Alcance técnico y archivos afectados

- **UI (`js/app.js`, `css/styles.css`, `index.html`)**:
  - Tarjetas de **Personajes**: muestran el estado actual y un desplegable `<details class="char-history">` con los hitos anteriores en orden cronológico (`fromVol <= currentVol`). La búsqueda consulta todo el historial visible.
  - **Resúmenes** y **Arcos**: renderizado multipárrafo (`renderParagraphs`), rango de tomos sin spoilers (`endVol`) y chips de `themes` en Arcos.
  - **Momentos**: agrupados en `section.moments-group` con cabecera `Vol. N (JP …) — título`, del tomo más reciente al primero.
  - Actualizado cache busting en `index.html` a `?v=20261229`.
- **Contenido editorial (`content/`)**:
  - `content/characters.json`: nuevos hitos en Tomos 1–7 para 13 personajes existentes + 4 personajes nuevos (**Rey de Midland**, **Adon Coborlwitz**, **General Boscogn** y **Wyald**, mostrando su inicial hasta generar retratos B/N cuando vuelva la cuota de imagen).
  - `content/arcs.json`: descripciones de 2 párrafos en los 4 arcos de Tomos 1–7, `endVol` y `themes` en los 9 arcos.
  - `content/volumes/01..07.{json,md}`: resúmenes de 2 párrafos, 4 momentos clave nuevos en el **Tomo 6** (antes vacío) y sección `Preguntas para comentar en el club` en los 7 ficheros Markdown.
- **Retratos (`assets/portraits/`)**:
  - Restaurados los 8 retratos originales (`princesa-charlotte.jpg`, `el-conde-apostol.jpg`, `vargas.jpg`, `gambino.jpg`, `godo.jpg`, `erica.jpg`, `pippin.jpg`, `corkus.jpg`) y recortada la franja inferior con texto/números cortados.
- **Documentación**:
  - `README.md` y `docs/specs/SPEC-04-calidad-editorial-tomos-1-7.md`.

## 3. Plan de pruebas y verificación

- **TC-01 (Sintaxis y detector)**: `node --check js/app.js` y `detect.js --platform web` → **0 hallazgos**.
- **TC-02 (Contenido Tomos 1–7)**: validados los 7 pares JSON/MD con resúmenes multipárrafo, `>= 3` momentos y `>= 3` preguntas de club → **OK**.
- **TC-03 (UI en `http://127.0.0.1:8004/`, Tomo 6)**: desplegable acumulativo de Guts (5 hitos Tomos 1–5), Arcos con chips de temas y rango sin spoilers, Momentos agrupados por tomo y ficha `06.md` completa → **OK**.
- **TC-04 (Retratos)**: los 8 originales restaurados y recortados sin texto cortado; los 4 personajes nuevos quedan con su inicial limpia hasta regenerar sus retratos en blanco y negro (`HTTP 429` temporal en el generador de imágenes).
