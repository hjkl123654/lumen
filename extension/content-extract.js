(() => {
  const MAX_MARKDOWN_CHARS = 200000;
  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG', 'CANVAS',
    'NAV', 'FOOTER', 'ASIDE', 'IFRAME', 'FORM', 'BUTTON', 'TEMPLATE',
  ]);

  function safeHttpUrl(raw) {
    if (!raw) return '';
    try {
      const u = new URL(raw, location.href);
      if (u.protocol === 'http:' || u.protocol === 'https:') {
        return u.href;
      }
    } catch {
      // ignore invalid URL
    }
    return '';
  }

  function isHidden(el) {
    if (el.nodeType !== 1) return false;
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return true;
    return false;
  }

  function escapeInlineText(str) {
    return String(str || '').replace(/\s+/g, ' ');
  }

  function renderInline(node) {
    if (node.nodeType === 3) {
      return escapeInlineText(node.textContent || '');
    }
    if (node.nodeType !== 1 || isHidden(node)) return '';

    const tag = node.tagName;
    if (tag === 'BR') return '\n';

    if (tag === 'CODE' && node.parentElement?.tagName !== 'PRE') {
      const code = (node.textContent || '').replace(/\s+/g, ' ').trim();
      return code ? `\`${code}\`` : '';
    }

    let inner = '';
    for (const child of node.childNodes) {
      inner += renderInline(child);
    }

    if (tag === 'STRONG' || tag === 'B') {
      const t = inner.trim();
      return t ? `**${t}**` : '';
    }
    if (tag === 'EM' || tag === 'I') {
      const t = inner.trim();
      return t ? `*${t}*` : '';
    }
    if (tag === 'A') {
      const href = safeHttpUrl(node.getAttribute('href'));
      const label = inner.replace(/\s+/g, ' ').trim();
      if (href && label) return `[${label}](${href})`;
      return label;
    }
    return inner;
  }

  function renderTable(table) {
    const rows = [];
    for (const tr of table.querySelectorAll('tr')) {
      const cells = [];
      for (const cell of tr.querySelectorAll('th, td')) {
        cells.push(renderInline(cell).replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|'));
      }
      if (cells.length > 0 && cells.some(Boolean)) {
        rows.push(cells);
      }
    }
    if (rows.length === 0) return '';
    const colCount = Math.max(...rows.map((r) => r.length));
    const padRow = (r) => {
      const padded = r.slice();
      while (padded.length < colCount) padded.push('');
      return `| ${padded.join(' | ')} |`;
    };
    const lines = [padRow(rows[0]), `| ${Array(colCount).fill('---').join(' | ')} |`];
    for (let i = 1; i < rows.length; i++) {
      lines.push(padRow(rows[i]));
    }
    return `\n\n${lines.join('\n')}\n\n`;
  }

  function renderBlock(node, listDepth = 0) {
    if (node.nodeType === 3) {
      const t = escapeInlineText(node.textContent || '').trim();
      return t ? `${t} ` : '';
    }
    if (node.nodeType !== 1 || isHidden(node)) return '';

    const tag = node.tagName;

    if (/^H[1-6]$/.test(tag)) {
      const level = Number(tag[1]);
      const text = renderInline(node).replace(/\s+/g, ' ').trim();
      return text ? `\n\n${'#'.repeat(level)} ${text}\n\n` : '';
    }

    if (tag === 'P') {
      const text = renderInline(node).trim();
      return text ? `\n\n${text}\n\n` : '';
    }

    if (tag === 'HR') {
      return '\n\n---\n\n';
    }

    if (tag === 'PRE') {
      const codeEl = node.querySelector('code');
      const rawCode = (codeEl || node).textContent || '';
      const langClass = codeEl?.className || '';
      const langMatch = String(langClass).match(/(?:language|lang)-([a-z0-9_+-]+)/i);
      const lang = langMatch ? langMatch[1] : '';
      return `\n\n\`\`\`${lang}\n${rawCode.replace(/\r\n?/g, '\n').replace(/\n+$/, '')}\n\`\`\`\n\n`;
    }

    if (tag === 'BLOCKQUOTE') {
      const inner = Array.from(node.childNodes).map((c) => renderBlock(c, listDepth)).join('').trim();
      if (!inner) return '';
      const quoted = inner
        .replace(/\n{3,}/g, '\n\n')
        .split('\n')
        .map((line) => (line.trim() ? `> ${line}` : '>'))
        .join('\n');
      return `\n\n${quoted}\n\n`;
    }

    if (tag === 'UL' || tag === 'OL') {
      const ordered = tag === 'OL';
      const items = [];
      let idx = 1;
      for (const child of node.children) {
        if (child.tagName !== 'LI' || isHidden(child)) continue;
        const indent = '  '.repeat(listDepth);
        const marker = ordered ? `${idx++}.` : '-';
        let inlinePart = '';
        let nestedPart = '';
        for (const sub of child.childNodes) {
          if (sub.nodeType === 1 && (sub.tagName === 'UL' || sub.tagName === 'OL')) {
            nestedPart += renderBlock(sub, listDepth + 1).replace(/^\n+|\n+$/g, '');
          } else {
            inlinePart += renderInline(sub);
          }
        }
        const cleaned = inlinePart.replace(/\s+/g, ' ').trim();
        if (cleaned || nestedPart) {
          let line = `${indent}${marker} ${cleaned}`.trimEnd();
          if (nestedPart) line += `\n${nestedPart}`;
          items.push(line);
        }
      }
      return items.length > 0 ? `\n\n${items.join('\n')}\n\n` : '';
    }

    if (tag === 'TABLE') {
      return renderTable(node);
    }

    let out = '';
    for (const child of node.childNodes) {
      out += renderBlock(child, listDepth);
    }
    return out;
  }

  function pickContentRoot() {
    const selectors = [
      'article',
      'main',
      '[role="main"]',
      '.markdown-body',
      '.post-content',
      '.article-content',
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && (el.innerText || '').trim().length > 120) {
        return el;
      }
    }
    return document.body;
  }

  const root = pickContentRoot();
  const rawMd = root ? renderBlock(root) : '';
  const markdown = rawMd
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_MARKDOWN_CHARS);

  const selection = (window.getSelection?.()?.toString() || '').trim();
  const title = (document.title || location.hostname || 'Web Clip').trim();
  const wordCount = markdown ? markdown.split(/\s+/).filter(Boolean).length : 0;

  return {
    title,
    url: location.href,
    markdown,
    selection,
    wordCount,
  };
})();
