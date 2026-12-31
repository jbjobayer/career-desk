const ALLOWED_TAGS = new Set([
  'P',
  'DIV',
  'BR',
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'UL',
  'OL',
  'LI',
]);

const SKIP_SUBTREE_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'SVG',
  'MATH',
  'NOSCRIPT',
  'TEMPLATE',
]);

/**
 * Rebuilds rich-text HTML through a strict allowlist of formatting tags
 * with zero attributes allowed. Safe for Bengali and English UTF-8 text.
 */
export function sanitizeRichHtml(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  if (typeof DOMParser === 'undefined') {
    return rawHtml.replace(/<[^>]*>/g, '');
  }

  const parser = new DOMParser();
  const parsedDoc = parser.parseFromString(rawHtml, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('');
  const container = outDoc.createElement('div');

  const walk = (source: Node, targetParent: Node) => {
    for (const child of Array.from(source.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        targetParent.appendChild(outDoc.createTextNode(child.textContent ?? ''));
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;

      const el = child as Element;
      const tag = el.tagName.toUpperCase();
      if (SKIP_SUBTREE_TAGS.has(tag)) continue;

      if (ALLOWED_TAGS.has(tag)) {
        const cleanEl = outDoc.createElement(tag.toLowerCase());
        walk(el, cleanEl);
        targetParent.appendChild(cleanEl);
      } else {
        walk(el, targetParent);
      }
    }
  };

  walk(parsedDoc.body, container);
  return container.innerHTML;
}

/**
 * Converts rich-text HTML to clean plain text for search indexing and list snippets.
 */
export function htmlToPlainText(html: string): string {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const parser = new DOMParser();
  const parsedDoc = parser.parseFromString(html, 'text/html');
  return (parsedDoc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Converts plain text (e.g., legacy note content) into safe paragraph HTML.
 */
export function plainTextToRichHtml(text: string): string {
  if (!text.trim()) return '';
  const escape = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  return text
    .split(/\n/)
    .map((line) => (line.trim() ? `<p>${escape(line)}</p>` : '<p><br></p>'))
    .join('');
}
