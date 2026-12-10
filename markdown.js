const heading = /^(#{1,6})\s+(.+)$/u;
const orderedItem = /^\s*\d+\.\s+(.+)$/u;
const unorderedItem = /^\s*[-*+]\s+(.+)$/u;
const tableDivider = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/u;

function escapeHtml(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

function inline(text) {
  let end = 0;
  let html = '';
  for (const match of text.matchAll(/`([^`]+)`|\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^\s)]+)\)/gu)) {
    const [token, code, bold, label, href] = match;
    html += escapeHtml(text.slice(end, match.index));
    if (code) html += `<code>${escapeHtml(code)}</code>`;
    else if (bold) html += `<strong>${escapeHtml(bold)}</strong>`;
    else if (/^https?:\/\//iu.test(href) && URL.canParse(href)) {
      html += `<a href="${escapeHtml(href)}">${escapeHtml(label)}</a>`;
    } else html += escapeHtml(token);
    end = match.index + token.length;
  }
  return html + escapeHtml(text.slice(end));
}

function tableRow(line, tag) {
  const cells = line.trim().replace(/^\||\|$/g, '').split('|');
  return `<tr>${cells.map(cell => `<${tag}>${inline(cell.trim())}</${tag}>`).join('')}</tr>`;
}

export function renderMarkdown(markdown) {
  const lines = markdown.split(/\r?\n/);
  const blocks = [];
  let i = 0;
  const atTable = () => lines[i]?.includes('|') && tableDivider.test(lines[i + 1] ?? '');

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
    } else if (line.startsWith('```')) {
      const code = [];
      for (i++; i < lines.length && !/^```\s*$/.test(lines[i]); i++) code.push(lines[i]);
      if (i < lines.length) i++;
      blocks.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
    } else if (heading.test(line)) {
      const [, marks, text] = heading.exec(line);
      const tag = `h${marks.length}`;
      blocks.push(`<${tag}>${inline(text)}</${tag}>`);
      i++;
    } else if (atTable()) {
      const header = tableRow(line, 'th');
      const rows = [];
      for (i += 2; lines[i]?.includes('|'); i++) rows.push(tableRow(lines[i], 'td'));
      blocks.push(`<div class="readme-table" role="region" aria-label="README table" tabindex="0"><table><thead>${header}</thead><tbody>${rows.join('')}</tbody></table></div>`);
    } else if (orderedItem.test(line) || unorderedItem.test(line)) {
      const [tag, pattern] = orderedItem.test(line) ? ['ol', orderedItem] : ['ul', unorderedItem];
      const items = [];
      for (; i < lines.length; i++) {
        const item = pattern.exec(lines[i]);
        if (!item) break;
        items.push(`<li>${inline(item[1])}</li>`);
      }
      blocks.push(`<${tag}>${items.join('')}</${tag}>`);
    } else {
      const paragraph = [line.trim()];
      for (i++; lines[i]?.trim() && !heading.test(lines[i]) && !lines[i].startsWith('```') &&
          !orderedItem.test(lines[i]) && !unorderedItem.test(lines[i]) && !atTable(); i++) {
        paragraph.push(lines[i].trim());
      }
      blocks.push(`<p>${inline(paragraph.join(' '))}</p>`);
    }
  }
  return blocks.join('\n');
}
