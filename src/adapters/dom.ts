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

let td: TurndownService | undefined;
/** The rendered answer as Markdown, so code blocks and lists survive. */
export function toMarkdown(el: Element): string {
  if (!td) {
    td = new TurndownService({ codeBlockStyle: 'fenced', headingStyle: 'atx', bulletListMarker: '-' });
    td.remove(['button', 'style', 'script']);
    td.remove((node) => node.nodeName.toLowerCase() === 'svg');
    td.addRule('fencedWithLanguage', {
      filter: (node) => node.nodeName === 'PRE' && !!node.querySelector('code'),
      replacement: (_content, node) => {
        const code = (node as Element).querySelector('code')!;
        const lang = (code.className.match(/language-([\w+-]+)/) ?? [])[1] ?? '';
        return `\n\n\`\`\`${lang}\n${code.textContent?.replace(/\n$/, '') ?? ''}\n\`\`\`\n\n`;
      },
    });
  }
  return td.turndown((el as HTMLElement).innerHTML ?? '').trim();
}
