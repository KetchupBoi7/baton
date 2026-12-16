import { useEffect, useRef, useState } from 'preact/hooks';
import { sortChats } from '../core/chats';
import type { ConversationMeta } from '../core/model';
import { command } from './useRelayState';

/** The chat list: search, pin, rename, export and delete. */
export function ChatList({
  index, selected, onSelect, searchRef,
}: {
  index: ConversationMeta[];
  selected?: string;
  onSelect: (id: string | undefined) => void;
  searchRef: { current: HTMLInputElement | null };
}) {
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Set<string>>();
  const [renaming, setRenaming] = useState<string>();
  const [menu, setMenu] = useState<string>();
  const [saved, setSaved] = useState('');

  useEffect(() => {
    if (!query.trim()) return setMatches(undefined);
    let alive = true;
    const t = setTimeout(async () => {
      const res = await command({ type: 'search', query });
      if (alive && res.ok) setMatches(new Set(res.ids));
    }, 150);
    return () => { alive = false; clearTimeout(t); };
  }, [query, index]);

  // A click anywhere else, or Esc, closes the options menu.
  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as Element).closest('.menu, .more')) setMenu(undefined);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [menu]);

  const list = sortChats(index).filter((m) => !matches || matches.has(m.id));
  const exportAs = async (id: string, format: 'md' | 'json') => {
    setMenu(undefined);
    const res = await command({ type: 'export-conversation', convId: id, format });
    setSaved(res.ok ? (res.saved ? `Saved to ${res.saved}` : '') : res.error);
  };

  return (
    <>
      <input
        ref={searchRef}
        class="search"
        type="search"
        placeholder="Search chats (Ctrl+K)"
        aria-label="Search chats"
        value={query}
        onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
        onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
      />
      {saved && <div class="saved" role="status">{saved} <button class="ghost small" onClick={() => setSaved('')} aria-label="Dismiss">×</button></div>}
      <ul class="convs">
        {list.length === 0 && <li class="none">{query ? 'No chats match.' : 'No chats yet.'}</li>}
        {list.map((m) => (
          <li key={m.id} class={m.id === selected ? 'sel' : ''}>
            {renaming === m.id ? (
              <RenameBox meta={m} done={() => setRenaming(undefined)} />
            ) : (
              <button class="conv" onClick={() => onSelect(m.id)} onDblClick={() => setRenaming(m.id)} title={m.title}>
                {m.pinned && <span class="pin" aria-label="Pinned">● </span>}
                {m.title || 'Untitled'}
              </button>
            )}
            <button
              class="ghost small more"
              aria-label={`Options for ${m.title || 'Untitled'}`}
              aria-haspopup="menu"
              aria-expanded={menu === m.id}
              onClick={() => setMenu(menu === m.id ? undefined : m.id)}
            >⋯</button>
            {menu === m.id && (
              <div class="menu" role="menu" onKeyDown={(e) => e.key === 'Escape' && setMenu(undefined)}>
                <button role="menuitem" onClick={() => { setMenu(undefined); void command({ type: 'pin-conversation', convId: m.id, pinned: !m.pinned }); }}>
                  {m.pinned ? 'Unpin' : 'Pin to top'}
                </button>
                <button role="menuitem" onClick={() => { setMenu(undefined); setRenaming(m.id); }}>Rename</button>
                <button role="menuitem" onClick={() => exportAs(m.id, 'md')}>Export as Markdown</button>
                <button role="menuitem" onClick={() => exportAs(m.id, 'json')}>Export as JSON</button>
                <button
                  role="menuitem"
                  class="danger"
                  onClick={async () => {
                    setMenu(undefined);
                    if (!confirm('Delete this chat from Baton? This cannot be undone.')) return;
                    await command({ type: 'delete-conversation', convId: m.id });
                    if (m.id === selected) onSelect(undefined);
                  }}
                >Delete</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function RenameBox({ meta, done }: { meta: ConversationMeta; done: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  const save = async () => {
    const title = ref.current?.value.trim();
    if (title && title !== meta.title) await command({ type: 'rename-conversation', convId: meta.id, title });
    done();
  };
  return (
    <input
      ref={ref}
      class="rename"
      aria-label="Chat name"
      defaultValue={meta.title}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === 'Enter') void save();
        if (e.key === 'Escape') done();
      }}
    />
  );
}
