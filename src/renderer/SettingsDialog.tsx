import { useState } from 'preact/hooks';
import type { ProviderId } from '../adapters/types';
import type { Settings } from '../core/model';
import type { ProviderInfo } from '../core/providers';
import { command } from './useRelayState';

export function SettingsDialog({ providers, settings, onClose }: { providers: ProviderInfo[]; settings: Settings; onClose: () => void }) {
  const [s, setS] = useState<Settings>(structuredClone(settings));
  const move = (i: number, d: -1 | 1) => {
    const order = [...s.order];
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    setS({ ...s, order });
  };
  const toggle = (id: ProviderId) => setS({ ...s, enabled: { ...s.enabled, [id]: !s.enabled[id] } });
  const num = (key: keyof Settings, scale = 1) => ({
    value: String((s[key] as number) / scale),
    onInput: (e: Event) => setS({ ...s, [key]: Number((e.target as HTMLInputElement).value) * scale }),
  });

  return (
    <div class="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="dialog" role="dialog" aria-label="Settings">
        <h2>Settings</h2>
        <h3>Provider order</h3>
        <p class="hint">Baton uses the first one that's enabled and available, and moves down the list when one hits its limit.</p>
        <ol class="order">
          {s.order.map((id, i) => {
            const p = providers.find((x) => x.id === id)!;
            return (
              <li key={id}>
                <label>
                  <input type="checkbox" checked={!!s.enabled[id] && p.implemented} disabled={!p.implemented} onChange={() => toggle(id)} />
                  {p.name}
                  {!p.implemented && <span class="hint"> (coming later)</span>}
                </label>
                <span>
                  <button class="ghost small" onClick={() => move(i, -1)} aria-label={`Move ${p.name} up`}>↑</button>
                  <button class="ghost small" onClick={() => move(i, 1)} aria-label={`Move ${p.name} down`}>↓</button>
                </span>
              </li>
            );
          })}
        </ol>
        <h3>Handoff</h3>
        <label class="row">Recent messages carried in full <input type="number" min={1} max={50} {...num('carryTurns')} /></label>
        <label class="row">Max handoff size (characters) <input type="number" min={2000} step={1000} {...num('handoffBudget')} /></label>
        <label class="row">Countdown before switching (seconds) <input type="number" min={0} max={30} {...num('autoSendDelayMs', 1000)} /></label>
        <label class="row">Give up waiting for a reply after (seconds) <input type="number" min={30} {...num('replyTimeoutMs', 1000)} /></label>
        <label class="row">Skip a limited provider for (minutes, when the site gives no time) <input type="number" min={5} {...num('defaultCooldownMs', 60000)} /></label>
        <div class="actions">
          <button class="ghost" onClick={onClose}>Cancel</button>
          <button onClick={async () => { await command({ type: 'save-settings', settings: s }); onClose(); }}>Save</button>
        </div>
      </div>
    </div>
  );
}
