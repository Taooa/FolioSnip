export function extractMarkdown(selectedOnly) {
  const selection = document.getSelection();
  if (selectedOnly && (!selection?.rangeCount || selection.isCollapsed)) return null;
  const range = selectedOnly ? selection.getRangeAt(0) : null;
  const skip = 'script,style,link,form,button,noscript,iframe,svg,template,[hidden],[aria-hidden="true"]' +
    (range ? '' : ',nav,footer,aside,#js_pc_qr_code,#js_tags,#js_sponsor_ad');
  const ordinals = new WeakMap();
  function copyVisible(node) {
    if (range && !range.intersectsNode(node)) return null;
    if (node.nodeType === Node.TEXT_NODE) {
      const start = node === range?.startContainer ? range.startOffset : 0;
      const end = node === range?.endContainer ? range.endOffset : node.length;
      return document.createTextNode(node.data.slice(start, end));
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.matches(skip)) return null;
    const style = getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden' || style.contentVisibility === 'hidden') return null;
    const copy = node.cloneNode(false);
    if (node.tagName === 'IMG' && node.currentSrc) copy.setAttribute('data-current-src', node.currentSrc);
    // Count source items even when the selection starts halfway through a list.
    const ordered = node.tagName === 'OL';
    let ordinal = ordered && node.reversed && !node.hasAttribute('start')
      ? [...node.children].filter(child => child.tagName === 'LI').length : ordered ? node.start : 0;
    for (const child of node.childNodes) {
      const visible = copyVisible(child);
      if (ordered && child.tagName === 'LI') {
        if (child.hasAttribute('value')) ordinal = child.value;
        if (visible) ordinals.set(visible, ordinal);
        ordinal += node.reversed ? -1 : 1;
      }
      if (visible) copy.appendChild(visible);
    }
    return copy;
  }

  const root = document.body && copyVisible(document.body);
  if (!root) return null;
  function findArticle() {
    const wechat = root.querySelector('#js_content');
    if (wechat) return wechat;
    let best = root, highest = -Infinity;
    for (const node of root.querySelectorAll('article, main, [role="main"], .markdown-body, #content, #main-content')) {
      const length = node.textContent.trim().length;
      if (!length && !node.querySelector('img')) continue;
      const links = [...node.querySelectorAll('a')].reduce((sum, link) => sum + link.textContent.trim().length, 0);
      const score = length - links + node.querySelectorAll('p').length * 12 + (node.matches('article,.markdown-body') ? 24 : 0);
      if (score > highest) { highest = score; best = node; }
    }
    return best;
  }
  const content = range ? root : findArticle();
  const title = (document.querySelector('#activity-name')?.textContent ||
    document.querySelector('meta[property="og:title"]')?.content || document.title).trim() || chrome.i18n.getMessage('webpage');

  const escape = value => value.replace(/[\\`*_[\]<>~]/g, '\\$&');
  function url(value) {
    if (!value) return '';
    try {
      const target = new URL(value, document.baseURI);
      return ['http:', 'https:', 'mailto:'].includes(target.protocol)
        ? target.href.replace(/[()<>\s]/g, character => encodeURIComponent(character).replace('(', '%28').replace(')', '%29'))
        : '';
    } catch {
      return '';
    }
  }

  const children = node => [...node.childNodes].map(convert).join('');
  // Mark only destinations emitted by IMG nodes. Code examples and ordinary links stay literal.
  const marker = 'webpage-saver-' + crypto.getRandomValues(new Uint32Array(4)).join('-') + ':';
  const targets = [];
  const block = text => '\n\n' + text.trim() + '\n\n';
  const codeFence = (value, minimum) => '`'.repeat(Math.max(minimum,
    ...[...value.matchAll(/`+/g)].map(match => match[0].length + 1)));

  // Some pages put a second, literal marker inside the LI, often in a styled span.
  // Remove it on the detached copy before escaping or adding Markdown formatting.
  function removeLiteralMarker(item, ordinal) {
    const walker = document.createTreeWalker(item, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let part = walker.nextNode(); part; part = walker.nextNode()) {
      if (part.nodeType === Node.ELEMENT_NODE) {
        if (part.matches('ol,ul,code,pre,a,img,br,hr,table,blockquote')) return;
        continue;
      }
      if (!part.data.trim()) continue;
      const match = ordinal === undefined
        ? /^\s*(?:[•●◦▪‣]\s*|[-+*·](?:\s+|$))/.exec(part.data)
        : /^\s*(\d{1,9})[.)．、](?:\s+|$)/.exec(part.data);
      if (match && (ordinal === undefined || match[1] === String(ordinal))) {
        part.deleteData(0, match[0].length);
      }
      return;
    }
  }

  function convert(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return escape(node.textContent.replace(/\s+/g, ' '))
        .replace(/^(\s*)(#{1,6}|[-+])(?=\s)/, '$1\\$2')
        .replace(/^(\s*\d{1,9})([.)])(?=\s)/, '$1\\$2');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const tag = node.tagName;
    if (tag === 'PRE') {
      const code = node.querySelector('code') || node;
      const plain = code.textContent.replace(/\n$/, '');
      const language = /(?:^|\s)language-([\w+-]+)/.exec(code.className)?.[1] || '';
      const fence = codeFence(plain, 3);
      return '\n\n' + fence + language + '\n' + plain + '\n' + fence + '\n\n';
    }
    if (tag === 'IMG') {
      const value = node.getAttribute('data-src') || node.getAttribute('data-original') ||
        node.getAttribute('data-current-src') || node.getAttribute('src') || '';
      const target = /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[a-z0-9+/=]+$/i.test(value)
        ? value : url(value);
      if (!target || target.startsWith('mailto:')) return '';
      const index = targets.push(target) - 1;
      return '![' + escape(node.alt || '') + '](' + marker + index + ')';
    }
    if (tag === 'TABLE') {
      const rows = [...node.rows].map(row => [...row.cells].map(cell =>
        children(cell).trim().replace(/\s+/g, ' ').replace(/\|/g, '\\|')));
      if (!rows.length) return '';
      const width = Math.max(...rows.map(row => row.length));
      rows.splice(1, 0, Array(width).fill('---'));
      return block(rows.map(row => '| ' + Array.from({length: width}, (_, i) =>
        row[i] || '').join(' | ') + ' |').join('\n'));
    }
    if (tag === 'UL' || tag === 'OL') {
      return block([...node.children].filter(item => item.tagName === 'LI').map(item => {
        const ordinal = ordinals.get(item);
        removeLiteralMarker(item, ordinal);
        const prefix = ordinal === undefined ? '- ' : ordinal + '. ';
        return prefix + children(item).trim()
          .replace(/\n/g, '\n' + ' '.repeat(prefix.length));
      }).join('\n'));
    }
    const inner = children(node);
    const trimmed = inner.trim();
    if (/^H[1-6]$/.test(tag)) {
      if (!range && tag === 'H1' && node.textContent.trim() === title) return '';
      return block('#'.repeat(Number(tag[1])) + ' ' + trimmed);
    }
    if (tag === 'A') {
      const target = url(node.getAttribute('href'));
      return target && trimmed ? '[' + trimmed + '](' + target + ')' : inner;
    }
    if (tag === 'CODE') {
      const fence = codeFence(node.textContent, 1);
      const padding = node.textContent.includes('`') ? ' ' : '';
      return fence + padding + node.textContent + padding + fence;
    }
    if (tag === 'BR') return '  \n';
    if (tag === 'HR') return block('---');
    if (tag === 'BLOCKQUOTE') return block(trimmed.split('\n').map(line => '> ' + line).join('\n'));
    if (['STRONG', 'B', 'EM', 'I', 'DEL', 'S'].includes(tag) && trimmed) {
      const mark = ['STRONG', 'B'].includes(tag) ? '**' : ['DEL', 'S'].includes(tag) ? '~~' : '*';
      return inner.replace(trimmed, () => mark + trimmed + mark);
    }
    if (['P', 'DIV', 'SECTION', 'ARTICLE', 'FIGURE', 'FIGCAPTION', 'MAIN'].includes(tag)) {
      return trimmed ? block(inner) : '';
    }
    return inner;
  }

  // Collapse separators outside fenced code while keeping source indentation inside.
  let fence = '';
  const lines = children(content).trim().split('\n');
  const normalized = [];
  for (const line of lines) {
    const marker = /^(\s*)(`{3,})/.exec(line)?.[2];
    if (marker && !fence) fence = marker;
    else if (marker === fence) fence = '';
    if (fence || line.trim() || normalized.at(-1) !== '') normalized.push(line.trim() ? line : fence ? line : '');
  }
  const body = normalized.join('\n').trim();
  if (!body) return null;
  const template = '# ' + escape(title.replace(/\s+/g, ' ')) +
    '\n\n' + chrome.i18n.getMessage('sourceLabel') + '<' + location.href + '>\n\n' + body + '\n';
  const images = [];
  let shift = 0;
  const text = template.replace(new RegExp(marker + '(\\d+)', 'g'), (match, index, offset) => {
    const url = targets[Number(index)];
    images.push({start: offset + shift, url});
    shift += url.length - match.length;
    return url;
  });
  return {title, text, images};
}
