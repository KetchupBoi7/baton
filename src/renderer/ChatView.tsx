import { useEffect, useRef, useState } from 'preact/hooks';
import type { Conversation, LiveState } from '../core/model';
import { providerName } from '../core/providers';
import { Markdown } from './Markdown';

export function ChatView({ conv, live }: { conv?: Conversation; live: LiveState }) {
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
  return (
    <div class="turns">
      {conv.turns.map((t) => (
        <div key={t.id} class={`turn ${t.role}`}>
          {t.role === 'assistant' && (
            <div class="via">
              via {providerName(t.provider)}
              {t.partial && <span class="tag">cut off, continued below</span>}
            </div>
          )}
          {t.role === 'user' ? <div class="plain">{t.text}</div> : <Markdown text={t.text} html={t.html} />}
        </div>
      ))}
      {streaming && (
        <div class="turn assistant live">
          <div class="via">{live.provider ? `${providerName(live.provider)} is answering…` : 'Choosing a provider…'}</div>
          {live.draft ? <Markdown text={live.draft} html={live.draftHtml} /> : <Dots />}
        </div>
      )}
      <div ref={end} />
    </div>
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
