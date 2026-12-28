/**
 * Cargador modular del contenido editorial (JSON + Markdown).
 * Diseñado para reutilizarse en otros clubes de lectura cambiando solo content/.
 */
(function (global) {
  async function fetchJson(url, fallback) {
    try {
      const res = await fetch(url, { cache: "no-cache" });
      if (!res.ok) return fallback;
      return await res.json();
    } catch (_) {
      return fallback;
    }
  }

  async function fetchText(url) {
    try {
      const res = await fetch(url, { cache: "no-cache" });
      if (!res.ok) return "";
      return await res.text();
    } catch (_) {
      return "";
    }
  }

  async function loadClubData() {
    const club = await fetchJson("content/club.json", null);
    if (!club) {
      throw new Error("No se pudo cargar content/club.json. Abre la web mediante un servidor HTTP (o GitHub Pages).");
    }

    const total = Number(club.totalVolumes) || 0;
    const [characters, arcs, portraits, glossary, seedGroup] = await Promise.all([
      fetchJson("content/characters.json", []),
      fetchJson("content/arcs.json", []),
      fetchJson("content/portraits.json", {}),
      fetchJson("content/glossary.json", []),
      fetchJson("datos_grupo.json", { grupo: [], notas: [] })
    ]);

    const volumeNumbers = [];
    for (let i = 1; i <= total; i++) volumeNumbers.push(i);

    const volumes = await Promise.all(
      volumeNumbers.map(async (num) => {
        const padded = String(num).padStart(2, "0");
        const data = await fetchJson(`content/volumes/${padded}.json`, {
          bookId: club.bookId,
          volume: num,
          title: `${club.unitLabel || "Tomo"} ${num}`,
          summary: "",
          moments: [],
          charactersIntro: [],
          arcStarts: [],
          markdownFile: `content/volumes/${padded}.md`
        });
        return data;
      })
    );

    const markdownCache = {};

    async function loadVolumeMarkdown(volNum) {
      const key = Number(volNum);
      if (Object.prototype.hasOwnProperty.call(markdownCache, key)) {
        return markdownCache[key];
      }
      const volObj = volumes.find(v => Number(v.volume) === key);
      const mdPath = volObj && volObj.markdownFile
        ? volObj.markdownFile
        : `content/volumes/${String(key).padStart(2, "0")}.md`;
      const md = await fetchText(mdPath);
      markdownCache[key] = md;
      return md;
    }

    return {
      club,
      characters,
      arcs,
      portraits,
      glossary,
      volumes,
      seedGroup,
      loadVolumeMarkdown
    };
  }

  global.ClubContentLoader = {
    loadClubData
  };
})(window);
