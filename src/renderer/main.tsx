import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ProviderId } from '../adapters/types';
import type { Snapshot } from '../core/messages';
import { providerName } from '../core/providers';
import { pendingRequest } from '../core/routing';
import { ChatList } from './ChatList';
import { ChatView } from './ChatView';
import { NoticeBar, UpdateBar } from './NoticeBar';
import { ProvidersPanel } from './ProvidersPanel';
import { SettingsDialog } from './SettingsDialog';
import { Setup } from './Setup';
import { command, useRelayState } from './useRelayState';

function App() {
  const [convId, setConvId] = useState<string | undefined>(localStorage.getItem('relay.conv') ?? undefined);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [editing, setEditing] = useState(false);
  const [pick, setPick] = useState<ProviderId | ''>('');
  const searchRef = useRef<HTMLInputElement>(null);
  const snap = useRelayState(convId);
  const snapRef = useRef<Snapshot | undefined>(undefined);

  const select = (id: string | undefined) => {
    setConvId(id);
    setEditing(false);
    if (id) localStorage.setItem('relay.conv', id);
    else localStorage.removeItem('relay.conv');
  };

  // Keyboard shortcuts for the whole window.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = snapRef.current;
      if (!s) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if (ctrl && !e.shiftKey && key === 'n') {
        e.preventDefault();
        select(undefined);
        document.querySelector<HTMLTextAreaElement>('.composer textarea')?.focus();
      } else if (ctrl && key === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (ctrl && e.shiftKey && key === 's') {
        e.preventDefault();
        if (s.conv && !s.live.busy) void command({ type: 'switch-now', convId: s.conv.id });
      } else if (ctrl && key === ',') {
        e.preventDefault();
        setShowSettings(true);
      } else if (key === 'escape' && s.live.busy && !document.querySelector('.overlay, .menu')) {
        void command({ type: 'stop' });
      }
    };
    window.addEventListener('keydown', onKey);
    const off = window.relay.onOpenChat((id) => select(id));
    return () => {
      window.removeEventListener('keydown', onKey);
      off();
    };
  }, []);
  snapRef.current = snap;
  useEffect(() => {
    if (snap) document.documentElement.style.setProperty('--text', `${snap.settings.textSize}px`);
  }, [snap?.settings.textSize]);

  if (!snap) return null;
  const { providers, settings, statuses, index, conv, live } = snap;
  const busy = live.busy;
  const waiting = !!conv && !busy && !!pendingRequest(conv);
  const current = busy && live.convId === conv?.id ? live.provider : (conv?.preferredProvider ?? conv?.lastProvider);

  const send = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setError('');
    const provider = pick || undefined;
    const res = editing && conv
      ? await command({ type: 'edit-last', convId: conv.id, text: t, provider })
      : await command({ type: 'send', convId: conv?.id, text: t, provider });
    if (res.ok) {
      setText('');
      setEditing(false);
      setPick('');
      if (res.convId) select(res.convId);
    } else setError(res.error);
  };

  return (
    <div class="app">
      <aside>
        <button class="new" onClick={() => select(undefined)}>+ New chat</button>
        <ChatList index={index} selected={convId} onSelect={select} searchRef={searchRef} />
        <ProvidersPanel providers={providers} settings={settings} statuses={statuses} />
        <button class="ghost settings" onClick={() => setShowSettings(true)}>Settings</button>
      </aside>

      <main>
        <header>
          <span class="title">{conv?.title ?? 'New chat'}</span>
          <span class="chip" title="Provider answering this chat">{current ? `On ${providerName(current)}` : 'No provider yet'}</span>
          {conv && !busy && (
            <button class="ghost small" onClick={() => command({ type: 'switch-now', convId: conv.id })}>Switch provider</button>
          )}
        </header>
        <UpdateBar version={live.updateReady} />
        <NoticeBar notice={live.notice} convId={conv?.id ?? live.convId} />
        <div class="scroll">
          <ChatView conv={conv} live={live} onEdit={(t) => { setText(t); setEditing(true); }} />
        </div>
        <footer>
          {error && <div class="notice error">{error}</div>}
          {waiting && (
            <div class="waiting">
              Your last message has no answer yet.
              <button onClick={() => command({ type: 'retry', convId: conv!.id })}>Retry</button>
            </div>
          )}
          {editing && (
            <div class="waiting">
              Editing your last message. Sending replaces it and its answer.
              <button class="ghost small" onClick={() => { setEditing(false); setText(''); }}>Cancel edit</button>
            </div>
          )}
          <div class="composer">
            <textarea
              rows={3}
              placeholder={waiting && !editing ? 'Retry or switch provider first' : 'Message… (Enter to send, Shift+Enter for a new line)'}
              aria-label="Message"
              value={text}
              disabled={waiting && !editing}
              onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
                  e.preventDefault();
                  void send();
                }
              }}
            />
            {busy ? (
              <button class="stop" onClick={() => command({ type: 'stop' })}>Stop</button>
            ) : (
              <>
                <select
                  class="pick"
                  aria-label="Which AI answers this message"
                  title="Which AI answers this message"
                  value={pick}
                  onChange={(e) => setPick((e.target as HTMLSelectElement).value as ProviderId | '')}
                >
                  <option value="">Auto</option>
                  {settings.order
                    .filter((id) => settings.enabled[id])
                    .map((id) => (
                      <option key={id} value={id} disabled={statuses[id]?.state === 'not-signed-in'}>
                        {providerName(id)}{statuses[id]?.state === 'not-signed-in' ? ' (signed out)' : statuses[id]?.state === 'limited' ? ' (at limit)' : ''}
                      </option>
                    ))}
                </select>
                <button onClick={send} disabled={!text.trim() || (waiting && !editing)}>{editing ? 'Send edit' : 'Send'}</button>
              </>
            )}
          </div>
          <div class="fine">Text only. Answers come from the sites you're signed in to, in Baton's provider windows.</div>
        </footer>
      </main>
      {showSettings && <SettingsDialog providers={providers} settings={settings} onClose={() => setShowSettings(false)} />}
      {!settings.setupDone && index.length === 0 && !showSettings && <Setup providers={providers} settings={settings} statuses={statuses} />}
    </div>
  );
}

render(<App />, document.getElementById('app')!);
