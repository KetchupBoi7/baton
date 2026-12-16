import { describe, expect, it } from 'vitest';
import { chatToMarkdown, exportFileName, searchChats, sortChats } from '../../src/core/chats';
import type { Conversation } from '../../src/core/model';

const conv = (id: string, title: string, texts: string[], extra: Partial<Conversation> = {}): Conversation => ({
  id, title, createdAt: Date.UTC(2026, 11, 16, 9, 30), updatedAt: 0, sync: {},
  turns: texts.map((text, i) => ({ id: `${id}${i}`, role: i % 2 ? 'assistant' : 'user', text, provider: i % 2 ? 'chatgpt' : undefined, ts: 0 })),
  ...extra,
});

describe('searchChats', () => {
  const chats = [conv('a', 'Café plans', ['Where to go?', 'Try the espresso bar.']), conv('b', 'Tax', ['How do I file?', 'Use the IRD site.'])];
  it('matches titles and messages, ignoring case and accents', () => {
    expect(searchChats(chats, 'cafe')).toEqual(['a']);
    expect(searchChats(chats, 'ESPRESSO')).toEqual(['a']);
    expect(searchChats(chats, 'ird file')).toEqual(['b']);
  });
  it('needs every word, and an empty query matches all', () => {
    expect(searchChats(chats, 'espresso ird')).toEqual([]);
    expect(searchChats(chats, '  ')).toEqual(['a', 'b']);
  });
});

describe('sortChats', () => {
  it('puts pinned chats first, then the newest', () => {
    const out = sortChats([
      { id: 'old', title: '', updatedAt: 1 },
      { id: 'new', title: '', updatedAt: 3 },
      { id: 'pin', title: '', updatedAt: 2, pinned: true },
    ]);
    expect(out.map((m) => m.id)).toEqual(['pin', 'new', 'old']);
  });
});

describe('export', () => {
  it('writes the chat as Markdown with who said what', () => {
    const md = chatToMarkdown(conv('a', 'Café plans', ['Where to go?', '**Try** the espresso bar.']));
    expect(md).toBe('# Café plans\n\n_Exported from Baton. Started 2026-12-16 09:30 UTC._\n\n## You\n\nWhere to go?\n\n## ChatGPT\n\n**Try** the espresso bar.\n');
  });
  it('makes a file name Windows accepts', () => {
    expect(exportFileName(conv('a', 'What is 1/2 + "x"?', []), 'md')).toBe('What is 1 2 + x.md');
    expect(exportFileName(conv('a', '', []), 'json')).toBe('Baton chat.json');
  });
});
