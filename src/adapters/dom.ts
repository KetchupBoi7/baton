import TurndownService from 'turndown';

export function queryFirst(selectors: string[], root: ParentNode = document): Element | null {
  for (const s of selectors) {
    try {
      const el = root.querySelector(s);
      if (el) return el;
    } catch {
      /* invalid selector in config: treat as no match */
    }
  }
  return null;
}

/** All matches of the first selector that matches anything. */
export function queryAllFirst(selectors: string[], root: ParentNode = document): Element[] {
  for (const s of selectors) {
    try {
      const els = Array.from(root.querySelectorAll(s));
      if (els.length) return els;
    } catch {
      /* ignore */
    }
  }
  return [];
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function waitFor<T>(fn: () => T | null | undefined | false, timeoutMs: number, everyMs = 200): Promise<T | undefined> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() > end) return undefined;
    await sleep(everyMs);
  }
}

const normalize = (s: string) => s.replace(/\s+/g, ' ').trim();

function composerText(el: Element): string {
  return el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement ? el.value : (el as HTMLElement).innerText ?? el.textContent ?? '';
}

/** Put `text` into a textarea or a rich-text (contenteditable) prompt box, the way a person typing would. */
export function typeInto(el: Element, text: string): boolean {
  const html = el as HTMLElement;
  html.focus();
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return el.value === text;
  }
  const want = normalize(text).slice(0, 40);
  const landed = () => normalize(composerText(el)).includes(want);

  // Clear whatever is there.
  const sel = window.getSelection();
  const range = document.createRange();
  range.selectNodeContents(el);
  sel?.removeAllRanges();
  sel?.addRange(range);
  document.execCommand?.('delete');

  // 1. A synthetic paste: rich editors (ProseMirror etc.) handle these and keep line breaks.
  try {
    const dt = new DataTransfer();
    dt.setData('text/plain', text);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  } catch {
    /* ignore */
  }
  if (landed()) return true;
  // 2. execCommand insertText.
  document.execCommand?.('insertText', false, text);
  if (landed()) return true;
  // 3. beforeinput event.
  el.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: text, bubbles: true, cancelable: true }));
  return landed();
}

export { composerText };

/**
 * Some sites draw code blocks with a code editor (CodeMirror: one div per line) instead
 * of <pre><code>. Rewrite those as plain <pre><code class="language-x">, with the
 * language as a label line, so both the display and the Markdown keep them as code.
 * Works on a copy: never call this on the live page.
 */
function normalizeCodeBlocks(root: Element): void {
  const doc = root.ownerDocument;
  const editors = new Set<Element>();
  root.querySelectorAll('[data-code-block], .cm-editor').forEach((el) => {
    if (el.closest('pre')) return;
    // The outermost wrapper of this block (ChatGPT keeps the whole code in data-chatgpt-copy-code).
    const box = el.closest('[data-chatgpt-copy-code]') ?? el.closest('[data-code-block]') ?? el;
    if (root.contains(box) && box !== root) editors.add(box);
  });
  for (const box of editors) {
    if (!box.isConnected && !root.contains(box)) continue;
    const lines = [...box.querySelectorAll('.cm-line')];
    const text = lines.length
      ? lines.map((l) => l.textContent ?? '').join('\n')
      : (box.getAttribute('data-chatgpt-copy-code') ?? box.textContent ?? '');
    const lang = (
      box.getAttribute('data-language') ??
      box.querySelector('[data-language]')?.getAttribute('data-language') ??
      ''
    ).toLowerCase().replace(/[^\w+-]/g, '');
    const pre = doc.createElement('pre');
    if (lang) {
      const label = doc.createElement('div');
      label.textContent = lang;
      pre.appendChild(label);
    }
    const code = doc.createElement('code');
    if (lang) code.className = `language-${lang}`;
    code.textContent = text.replace(/\n+$/, '');
    pre.appendChild(code);
    box.replaceWith(pre);
  }
  // A <pre> with no <code> inside (DeepSeek): keep its text as one code element, so it is shown
  // and handed over as a code block. A one-word label just before it is taken as the language.
  root.querySelectorAll('pre').forEach((pre) => {
    if (pre.querySelector('code')) return;
    const code = doc.createElement('code');
    code.textContent = (pre.textContent ?? '').replace(/\n+$/, '');
    const label = labelBefore(pre);
    if (label) code.className = `language-${label}`;
    pre.replaceChildren(code);
  });
}

/** The language label a site shows above a code block, e.g. "python", if there is one. */
function labelBefore(pre: Element): string | undefined {
  for (let el: Element | null = pre; el && el.parentElement; el = el.parentElement) {
    const prev = el.previousElementSibling;
    if (prev) {
      const words = (prev.textContent ?? '').trim().split(/\s+/);
      const word = words.length === 1 ? words[0].toLowerCase() : '';
      return word && word.length <= 20 && /^[a-z][\w+#.-]*$/.test(word) ? word.replace(/[^\w+-]/g, '') : undefined;
    }
  }
  return undefined;
}

/** Removes the site's controls and framework comments from a copy of an answer. */
function stripControls(root: Element): void {
  const comments = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
  const dead: Node[] = [];
  for (let c = comments.nextNode(); c; c = comments.nextNode()) dead.push(c);
  dead.forEach((c) => c.parentNode?.removeChild(c));
  root.querySelectorAll(DROP).forEach((n) => {
    // KaTeX hides its drawn maths from screen readers and keeps the MathML: keep the MathML.
    if (n.closest('math')) return;
    n.remove();
  });
}

let td: TurndownService | undefined;
/** The rendered answer as Markdown, so code blocks and lists survive. */
export function toMarkdown(el: Element): string {
  if (!td) {
    td = new TurndownService({ codeBlockStyle: 'fenced', headingStyle: 'atx', bulletListMarker: '-' });
    td.remove(['button', 'style', 'script']);
    td.remove((node) => node.nodeName.toLowerCase() === 'svg');
    // Tables as Markdown pipe tables (turndown alone flattens them into one cell per line).
    td.addRule('table', {
      filter: 'table',
      replacement: (_content, node) => {
        const cell = (c: Element) => (c.textContent ?? '').replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|');
        const rows = Array.from((node as Element).querySelectorAll('tr')).map((tr) =>
          Array.from(tr.querySelectorAll('th, td')).map(cell),
        );
        if (!rows.length) return '';
        const width = Math.max(...rows.map((r) => r.length));
        const line = (r: string[]) => '| ' + Array.from({ length: width }, (_, i) => r[i] ?? '').join(' | ') + ' |';
        const [head, ...body] = rows;
        return '\n\n' + [line(head), line(Array(width).fill('---')), ...body.map(line)].join('\n') + '\n\n';
      },
    });
    td.addRule('fencedWithLanguage', {
      filter: (node) => node.nodeName === 'PRE' && !!node.querySelector('code'),
      replacement: (_content, node) => {
        const code = (node as Element).querySelector('code')!;
        const lang = (code.className.match(/language-([\w+-]+)/) ?? [])[1] ?? '';
        return `\n\n\`\`\`${lang}\n${code.textContent?.replace(/\n$/, '') ?? ''}\n\`\`\`\n\n`;
      },
    });
  }
  const copy = el.cloneNode(true) as Element;
  stripControls(copy);
  normalizeCodeBlocks(copy);
  // Pass the element itself, never its HTML as a string: turndown would parse the string with
  // document.write, which sites using Trusted Types (Gemini) block, so no reply would ever arrive.
  return td.turndown(copy as HTMLElement).trim();
}

/** Tags that carry an answer's structure; anything else is unwrapped (its text kept). */
const KEEP_TAGS = new Set([
  'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'b', 'em', 'i', 'u', 's', 'del', 'sub', 'sup',
  'a', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
  'caption', 'span', 'div', 'details', 'summary', 'kbd', 'mark',
]);
/** Removed with their contents: controls, decoration and anything that loads from elsewhere. */
const DROP = 'button, svg, img, picture, video, audio, iframe, canvas, script, style, noscript, template, form, input, textarea, select, [aria-hidden="true"], [hidden], [role="button"], [role="toolbar"]';

/**
 * The answer as the site shows it (headings, lists, tables, code, maths, links),
 * stripped to plain structure: no site classes, styles, scripts, controls or images.
 * Maths keeps its MathML, which Chromium draws by itself.
 */
export function toCleanHtml(el: Element): string {
  const root = el.cloneNode(true) as Element;
  stripControls(root);
  normalizeCodeBlocks(root);
  const walk = (node: Element) => {
    for (const child of Array.from(node.children)) {
      const tag = child.tagName.toLowerCase();
      if (child.closest('math')) {
        // MathML: keep tags and their attributes as they are, minus anything active.
        for (const a of Array.from(child.attributes)) if (/^on|href/i.test(a.name)) child.removeAttribute(a.name);
        continue;
      }
      if (tag === 'math') {
        child.removeAttribute('style');
        walk(child);
        continue;
      }
      walk(child);
      if (!KEEP_TAGS.has(tag)) {
        child.replaceWith(...Array.from(child.childNodes));
        continue;
      }
      const lang = tag === 'code' ? (child.className.match(/language-[\w+-]+/) ?? [])[0] : undefined;
      for (const a of Array.from(child.attributes)) {
        const keep =
          (tag === 'a' && a.name === 'href' && /^https?:/i.test(a.value)) ||
          ((tag === 'td' || tag === 'th') && /^(colspan|rowspan)$/.test(a.name)) ||
          (tag === 'ol' && a.name === 'start');
        if (!keep) child.removeAttribute(a.name);
      }
      if (lang) child.className = lang;
      // Syntax colouring spans are the site's styling; keep the code as plain text.
      if (tag === 'code') child.textContent = child.textContent ?? '';
    }
  };
  walk(root);
  return root.innerHTML.replace(/\s*\n\s*\n+/g, '\n').trim();
}
