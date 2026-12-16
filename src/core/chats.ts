import type { Conversation, ConversationMeta } from './model';
import { providerName } from './providers';

/** Chats whose title or any message contains every word of the query (case and accents ignored). */
export function searchChats(convs: Conversation[], query: string): string[] {
  const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return convs.map((c) => c.id);
  return convs
    .filter((c) => {
      const hay = fold([c.title, ...c.turns.map((t) => t.text)].join('\n'));
      return words.every((w) => hay.includes(w));
    })
    .map((c) => c.id);
}

/** Pinned chats first, then newest first. */
export function sortChats(index: ConversationMeta[]): ConversationMeta[] {
  return [...index].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt - a.updatedAt);
}

/** A chat as a Markdown file: title, then each message with who wrote it. */
export function chatToMarkdown(c: Conversation): string {
  const when = (ts: number) => new Date(ts).toISOString().slice(0, 16).replace('T', ' ');
  const parts = [`# ${c.title || 'Untitled'}`, `_Exported from Baton. Started ${when(c.createdAt)} UTC._`];
  for (const t of c.turns) {
    const who = t.role === 'user' ? 'You' : providerName(t.provider);
    parts.push(`## ${who}${t.partial ? ' (cut off)' : ''}`, t.text.trim());
  }
  return parts.join('\n\n') + '\n';
}

/** A file name made from the chat's title that Windows accepts. */
export function exportFileName(c: Conversation, ext: 'md' | 'json'): string {
  const base = (c.title || 'Baton chat').replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Baton chat';
  return `${base}.${ext}`;
}
