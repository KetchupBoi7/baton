import type { ProviderId } from '../adapters/types';
import type { ProviderStatus, Settings } from '../core/model';
import type { ProviderInfo } from '../core/providers';
import { command } from './useRelayState';

const LABEL: Record<ProviderStatus['state'], string> = {
  unknown: 'not checked',
  ready: 'ready',
  'not-signed-in': 'not signed in',
  limited: 'limited',
  broken: 'broken',
  downgraded: 'weaker model',
};

export function ProvidersPanel({ providers, settings, statuses }: {
  providers: ProviderInfo[];
  settings: Settings;
  statuses: Partial<Record<ProviderId, ProviderStatus>>;
}) {
  const ordered = settings.order.map((id) => providers.find((p) => p.id === id)!).filter(Boolean);
  return (
    <section class="providers">
      <div class="side-head">
        <h3>Providers</h3>
        <button class="ghost small" title="Re-check provider pages" aria-label="Re-check providers" onClick={() => command({ type: 'check-providers' })}>↻</button>
      </div>
      <ul>
        {ordered.map((p) => {
          const st = statuses[p.id];
          const enabled = !!settings.enabled[p.id] && p.implemented;
          let state = st?.state ?? 'unknown';
          if (state === 'limited' && (st?.limitedUntil ?? 0) < Date.now()) state = 'unknown';
          const until = state === 'limited' && st?.limitedUntil
            ? ` until ${new Date(st.limitedUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
            : '';
          return (
            <li key={p.id} class={enabled ? '' : 'off'} title={st?.detail ?? ''}>
              <span class={`dot ${enabled ? state : 'off'}`} aria-hidden="true" />
              <span class="pname">{p.name}</span>
              <span class="pstate">
                {!p.implemented ? 'coming later' : !enabled ? 'off' : LABEL[state] + until}
              </span>
              {p.implemented && (
                <button class="ghost small" onClick={() => command({ type: 'open-provider', provider: p.id })}>Open<span class="sr"> {p.name}</span></button>
              )}
              {enabled && state === 'broken' && st?.detail && <div class="pdetail">{st.detail}</div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
