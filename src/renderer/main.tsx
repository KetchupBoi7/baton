import { render } from 'preact';
import { useState } from 'preact/hooks';
import { providerName } from '../core/providers';
import { pendingRequest } from '../core/routing';
import { ChatView } from './ChatView';
import { NoticeBar, UpdateBar } from './NoticeBar';
import { ProvidersPanel } from './ProvidersPanel';
import { SettingsDialog } from './SettingsDialog';
import { command, useRelayState } from './useRelayState';

function App() {
  const [convId, setConvId] = useState<string | undefined>(localStorage.getItem('relay.conv') ?? undefined);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const snap = useRelayState(convId);

  const select = (id: string | undefined) => {
    setConvId(id);
    if (id) localStorage.setItem('relay.conv', id);
    else localStorage.removeItem('relay.conv');
  };

  if (!snap) return null;
  const { providers, settings, statuses, index, conv, live } = snap;
  const busy = live.busy;
  const waiting = !!conv && !busy && !!pendingRequest(conv);
  const current = busy && live.convId === conv?.id ? live.provider : (conv?.preferredProvider ?? conv?.lastProvider);

  const send = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setError('');
    const res = await command({ type: 'send', convId: conv?.id, text: t });
    if (res.ok) {
      setText('');
      if (res.convId) select(res.convId);
    } else setError(res.error);
  };

  return (
    <div class="app">
      <aside>
        <button class="new" onClick={() => select(undefined)}>+ New chat</button>
        <ul class="convs">
          {index.map((m) => (
            <li key={m.id} class={m.id === convId ? 'sel' : ''}>
              <button class="conv" onClick={() => select(m.id)} title={m.title}>{m.title || 'Untitled'}</button>
              <button
                class="ghost small del"
                aria-label="Delete chat"
                onClick={async () => {
                  if (!confirm('Delete this chat from Baton? This cannot be undone.')) return;
                  await command({ type: 'delete-conversation', convId: m.id });
                  if (m.id === convId) select(undefined);
                }}
              >×</button>
            </li>
          ))}
        </ul>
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
          <ChatView conv={conv} live={live} />
        </div>
        <footer>
          {error && <div class="notice error">{error}</div>}
          {waiting && (
            <div class="waiting">
              Your last message has no answer yet.
              <button onClick={() => command({ type: 'retry', convId: conv!.id })}>Retry</button>
            </div>
          )}
          <div class="composer">
            <textarea
              rows={3}
              placeholder={waiting ? 'Retry or switch provider first' : 'Message… (Enter to send, Shift+Enter for a new line)'}
              value={text}
              disabled={waiting}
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
              <button onClick={send} disabled={!text.trim() || waiting}>Send</button>
            )}
          </div>
          <div class="fine">Text only. Answers come from the sites you're signed in to, in Baton's provider windows.</div>
        </footer>
      </main>
      {showSettings && <SettingsDialog providers={providers} settings={settings} onClose={() => setShowSettings(false)} />}
    </div>
  );
}

render(<App />, document.getElementById('app')!);
