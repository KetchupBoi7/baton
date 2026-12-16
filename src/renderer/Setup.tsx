import { useEffect, useRef } from 'preact/hooks';
import type { ProviderId } from '../adapters/types';
import type { ProviderStatus, Settings } from '../core/model';
import type { ProviderInfo } from '../core/providers';
import { command } from './useRelayState';

/**
 * First run: sign in to the AIs you want, in Baton's own windows. Baton never sees your passwords;
 * you sign in on each real site. The more you sign in to, the longer a chat can go on.
 */
export function Setup({ providers, settings, statuses }: {
  providers: ProviderInfo[];
  settings: Settings;
  statuses: Partial<Record<ProviderId, ProviderStatus>>;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  const list = settings.order.map((id) => providers.find((p) => p.id === id)!).filter((p) => p?.implemented);
  const signedIn = list.filter((p) => ['ready', 'limited', 'downgraded'].includes(statuses[p.id]?.state ?? ''));
  const finish = () => command({ type: 'save-settings', settings: { ...settings, setupDone: true } });

  return (
    <div class="overlay">
      <div class="dialog setup" role="dialog" aria-modal="true" aria-labelledby="setup-title">
        <h2 id="setup-title" ref={heading} tabIndex={-1}>Sign in to your AIs</h2>
        <p>
          Baton answers with the AIs you're signed in to, and moves your chat to the next one when one reaches its
          free limit. Sign in to at least two. Each opens in its own Baton window, on the real site, so Baton never sees
          your password.
        </p>
        <div class="progress" role="progressbar" aria-valuemin={0} aria-valuemax={list.length} aria-valuenow={signedIn.length}
          aria-label="AIs signed in">
          <div style={{ width: `${(signedIn.length / Math.max(1, list.length)) * 100}%` }} />
        </div>
        <p class="hint" aria-live="polite">{signedIn.length} of {list.length} signed in</p>
        <ul class="setup-list">
          {list.map((p) => {
            const state = statuses[p.id]?.state ?? 'unknown';
            const ok = signedIn.includes(p);
            return (
              <li key={p.id}>
                <span class={`dot ${ok ? 'ready' : state === 'not-signed-in' ? 'off' : state}`} aria-hidden="true" />
                <span class="pname">{p.name}</span>
                <span class="pstate">{ok ? 'signed in' : state === 'unknown' ? 'checking…' : 'not signed in'}</span>
                {!ok && (
                  <button class="ghost small" onClick={() => command({ type: 'open-provider', provider: p.id })}>
                    Sign in<span class="sr"> to {p.name}</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <p class="hint">After signing in, close that window and press Check again. You can come back to this from the Providers list at any time.</p>
        <div class="actions">
          <button class="ghost" onClick={() => command({ type: 'check-providers' })}>Check again</button>
          <button onClick={finish}>{signedIn.length ? 'Start chatting' : 'Skip for now'}</button>
        </div>
      </div>
    </div>
  );
}
