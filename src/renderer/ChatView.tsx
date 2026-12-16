import { useEffect, useRef, useState } from 'preact/hooks';
import type { Conversation, LiveState } from '../core/model';
import { providerName } from '../core/providers';
import { Markdown } from './Markdown';
import { command } from './useRelayState';

export function ChatView({ conv, live, onEdit }: { conv?: Conversation; live: LiveState; onEdit?: (text: string) => void }) {
  const end = useRef<HTMLDivElement>(null);
  const streaming = live.busy && live.convId === conv?.id;
  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [conv?.turns.length, live.draft, live.draftHtml]);

  if (!conv) {
    return (
      <div class="empty">
        <h2>One chat, many assistants</h2>
        <p>
          Type below. Baton sends it to the first provider you're signed in to, and moves the conversation to the
          next one when that provider hits its limit.
        </p>
      </div>
    );
  }
  const lastUser = conv.turns.map((t) => t.role).lastIndexOf('user');
  const lastAnswer = conv.turns.length - 1;
  return (
    <div class="turns" aria-live="polite" aria-busy={streaming}>
      {conv.turns.map((t, i) => (
        <div key={t.id} class={`turn ${t.role}`}>
          {t.role === 'assistant' && (
            <div class="via">
              via {providerName(t.provider)}
              {t.partial && <span class="tag">cut off, continued below</span>}
            </div>
          )}
          {t.role === 'user' ? <div class="plain">{t.text}</div> : <Markdown text={t.text} html={t.html} />}
          {t.role === 'assistant' && (
            <div class="turn-actions">
              <CopyButton text={t.text} label="Copy answer" />
              {i === lastAnswer && !streaming && lastUser >= 0 && (
                <button
                  type="button"
                  class="ghost small"
                  title="Send your last message again and replace this answer"
                  onClick={() => command({ type: 'edit-last', convId: conv.id, text: conv.turns[lastUser].text })}
                >Ask again</button>
              )}
            </div>
          )}
          {t.role === 'user' && i === lastUser && !streaming && onEdit && (
            <div class="turn-actions">
              <button type="button" class="ghost small" onClick={() => onEdit(t.text)}>Edit</button>
            </div>
          )}
        </div>
      ))}
      {streaming && (
        <div class="turn assistant live">
          <div class="via">{live.provider ? `${providerName(live.provider)} is answering…` : 'Choosing a provider…'}</div>
          {live.draft ? <Markdown text={live.draft} html={live.draftHtml} streaming /> : <Dots />}
        </div>
      )}
      <div ref={end} />
    </div>
  );
}

/** Copies text (Markdown for answers) to the clipboard, through the app. */
export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  return (
    <button
      type="button"
      class="ghost small"
      onClick={async () => {
        const res = await command({ type: 'copy-text', text });
        setState(res.ok ? 'done' : 'failed');
        setTimeout(() => setState('idle'), 1500);
      }}
    >
      {state === 'done' ? 'Copied' : state === 'failed' ? 'Copy failed' : label}
    </button>
  );
}

function Dots() {
  const [n, setN] = useState(1);
  useEffect(() => {
    const t = setInterval(() => setN((x) => (x % 3) + 1), 400);
    return () => clearInterval(t);
  }, []);
  return <div class="dots">{'•'.repeat(n)}</div>;
}
