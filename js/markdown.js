/**
 * Parser Markdown mínimo y seguro (escapa HTML antes de formatear).
 * Soporta frontmatter YAML, encabezados h1-h3, citas, listas, párrafos,
 * negritas, cursivas y código en línea.
 */
(function (global) {
  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function stripFrontmatter(md) {
    const text = String(md || "").replace(/\r\n/g, "\n");
    if (!text.startsWith("---\n")) return text;
    const endIdx = text.indexOf("\n---\n", 4);
    if (endIdx === -1) return text;
    return text.slice(endIdx + 5);
  }

  function formatInline(line) {
    let out = escapeHtml(line);
    out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    out = out.replace(/_([^_]+)_/g, "<em>$1</em>");
    return out;
  }

  function renderMarkdown(md) {
    const body = stripFrontmatter(md);
    const lines = body.split("\n");
    const html = [];
    let inList = false;
    let paragraph = [];

    function flushParagraph() {
      if (!paragraph.length) return;
      html.push(`<p>${paragraph.map(formatInline).join(" ")}</p>`);
      paragraph = [];
    }

    function closeList() {
      if (!inList) return;
      html.push("</ul>");
      inList = false;
    }

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        flushParagraph();
        closeList();
        continue;
      }

      if (line.startsWith("### ")) {
        flushParagraph();
        closeList();
        html.push(`<h4>${formatInline(line.slice(4))}</h4>`);
      } else if (line.startsWith("## ")) {
        flushParagraph();
        closeList();
        html.push(`<h3>${formatInline(line.slice(3))}</h3>`);
      } else if (line.startsWith("# ")) {
        flushParagraph();
        closeList();
        html.push(`<h2>${formatInline(line.slice(2))}</h2>`);
      } else if (line.startsWith("- ") || line.startsWith("* ")) {
        flushParagraph();
        if (!inList) {
          html.push("<ul>");
          inList = true;
        }
        html.push(`<li>${formatInline(line.slice(2))}</li>`);
      } else if (line.startsWith("> ")) {
        flushParagraph();
        closeList();
        html.push(`<blockquote>${formatInline(line.slice(2))}</blockquote>`);
      } else {
        closeList();
        paragraph.push(line);
      }
    }

    flushParagraph();
    closeList();
    return html.join("\n");
  }

  global.ClubMarkdown = {
    escapeHtml,
    stripFrontmatter,
    renderMarkdown
  };
})(window);
