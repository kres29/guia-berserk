# guia-berserk

Guía de lectura sin spoilers y notas compartidas para el club de lectura de *Maximum Berserk* (Panini), preparada para GitHub Pages y reutilizable como plantilla para otros clubes.

## Ficha de estado

- **Objetivo**: Guía sin spoilers por tomo con contenido editorial modular (JSON + Markdown) y notas ligeras sincronizadas con Google Sheets mediante `CLUB_TOKEN`.
- **Estado actual**: `SPEC-04` (evolución acumulativa de personajes, bloque editorial Tomos 1–7, 4 personajes nuevos, Arcos con temas, Momentos agrupados por tomo y recorte limpio de 8 retratos originales) implementada, verificada y publicada en `main` el 2026-12-29 (`docs/specs/SPEC-04-calidad-editorial-tomos-1-7.md`).
- **Despliegue y puerto**: GitHub Pages (estático, sin backend propio ni puerto local fijo).
- **Stack y datos**: HTML/CSS/JS vanilla sin build + PWA (`manifest.webmanifest`, iconos PNG) + `content/` (JSON y Markdown por tomo) + `assets/portraits/` + Google Apps Script (`apps-script/Code.gs`) + Google Sheets (`readers`, `notes_shared`, `notes_drafts`).
- **Pendiente / Próximos pasos**: Generar en estilo blanco y negro de línea limpia los retratos de **Rey de Midland**, **Adon Coborlwitz**, **General Boscogn** y **Wyald** (actualmente muestran su inicial) y continuar enriqueciendo el bloque de Tomos 8+ conforme avance la lectura.

## Estructura

```text
guia-berserk/
├── index.html                  # Shell ligero de la SPA
├── config.local.js             # URL /exec local (no sobrescribir en merges)
├── config.example.js           # Plantilla sin credenciales
├── css/styles.css              # Estilos (dark mode + móvil < 860px)
├── js/
│   ├── app.js                  # Estado, pestañas, notas y filtro anti-spoiler
│   ├── sync.js                 # Cliente CLUB_TOKEN (#token=..., localStorage, text/plain)
│   ├── content-loader.js       # Carga modular de club.json, volúmenes y Markdown
│   └── markdown.js             # Parser Markdown ligero y seguro
├── content/
│   ├── club.json               # Metadatos del club (reutilizable para otra obra)
│   ├── characters.json         # Personajes y evolución por tomo
│   ├── arcs.json               # Arcos narrativos
│   ├── portraits.json          # Retratos base64 extraídos de index.html
│   └── volumes/
│       ├── 01.json / 01.md     # Esquema común + apuntes editoriales por tomo
│       └── ... / 21.md
└── apps-script/
    └── Code.gs                 # Web App con doGet/doPost validados por CLUB_TOKEN
```

## Configuración de Apps Script (`SPEC-01`)

1. Abre el proyecto de Google Apps Script vinculado a tu hoja de cálculo.
2. Sustituye el código por [apps-script/Code.gs](apps-script/Code.gs).
3. En **Configuración del proyecto → Propiedades del script**, añade:
   - `CLUB_TOKEN` = `<tu-código-compartido-revocable>`
4. Implementa como **Aplicación web** (*Ejecutar como: Yo*, *Quién tiene acceso: Cualquier persona*).
5. Verifica que `config.local.js` apunta a la URL `/exec`:
   ```js
   window.BERSERK_SYNC_CONFIG = {
     WEB_APP_URL: "https://script.google.com/macros/s/.../exec"
   };
   ```
6. Comparte el enlace mágico con el club:
   `https://<usuario>.github.io/guia-berserk/#token=<CLUB_TOKEN>`
   Al abrirse, la web guarda el token en `localStorage` y limpia el hash de la URL.

## Cómo reutilizar para otro club de lectura

Solo hay que reemplazar la carpeta `content/` (`club.json`, `characters.json`, `arcs.json`, `portraits.json` y `volumes/NN.json` + `NN.md`) y crear una nueva hoja de cálculo con `apps-script/Code.gs`.
