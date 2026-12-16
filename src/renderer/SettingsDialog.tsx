import { useEffect, useRef, useState } from 'preact/hooks';
import type { ProviderId } from '../adapters/types';
import type { Settings } from '../core/model';
import type { ProviderInfo } from '../core/providers';
import { command } from './useRelayState';

export function SettingsDialog({ providers, settings, onClose }: { providers: ProviderInfo[]; settings: Settings; onClose: () => void }) {
  const [s, setS] = useState<Settings>(structuredClone(settings));
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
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
    <div class="overlay" onClick={(e) => e.target === e.currentTarget && onClose()} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <h2 id="settings-title" ref={title} tabIndex={-1}>Settings</h2>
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
        <h3>Look</h3>
        <label class="row">
          Theme
          <select value={s.theme} onChange={(e) => setS({ ...s, theme: (e.target as HTMLSelectElement).value as Settings['theme'] })}>
            <option value="system">Same as Windows</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
        <label class="row">
          Message text size
          <select value={String(s.textSize)} onChange={(e) => setS({ ...s, textSize: Number((e.target as HTMLSelectElement).value) })}>
            <option value="14">Small</option>
            <option value="16">Normal</option>
            <option value="18">Large</option>
            <option value="20">Larger</option>
          </select>
        </label>
        <h3>Desktop</h3>
        <label class="check">
          <input type="checkbox" checked={!!s.hotkey} onChange={() => setS({ ...s, hotkey: s.hotkey ? '' : 'CommandOrControl+Alt+B' })} />
          Ctrl+Alt+B shows Baton from any app
        </label>
        <label class="check">
          <input type="checkbox" checked={s.notifyDone} onChange={() => setS({ ...s, notifyDone: !s.notifyDone })} />
          Notify me when an answer finishes while Baton is in the background
        </label>
        <label class="check">
          <input type="checkbox" checked={s.closeToTray} onChange={() => setS({ ...s, closeToTray: !s.closeToTray })} />
          Keep running in the notification area when I close the window
        </label>
        <label class="check">
          <input type="checkbox" checked={s.startWithWindows} onChange={() => setS({ ...s, startWithWindows: !s.startWithWindows })} />
          Start Baton when I sign in to Windows (in the notification area)
        </label>
        <p class="hint">Shortcuts in Baton: Ctrl+N new chat, Ctrl+K search chats, Ctrl+Shift+S switch AI, Esc stop the answer, Ctrl+, settings.</p>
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
