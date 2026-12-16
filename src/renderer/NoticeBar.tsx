import { useEffect, useState } from 'preact/hooks';
import type { Notice } from '../core/model';
import { providerName } from '../core/providers';
import { command } from './useRelayState';

/** Shown when a newer Baton has downloaded; it installs on restart (or next time you quit). */
export function UpdateBar({ version }: { version?: string }) {
  if (!version) return null;
  return (
    <div class="notice info" role="status">
      <span>Baton {version} is ready. It installs when you restart.</span>
      <button onClick={() => command({ type: 'install-update' })}>Restart now</button>
    </div>
  );
}

export function NoticeBar({ notice, convId }: { notice?: Notice; convId?: string }) {
  const [, force] = useState(0);
  useEffect(() => {
    if (notice?.kind !== 'countdown') return;
    const t = setInterval(() => force((x) => x + 1), 250);
    return () => clearInterval(t);
  }, [notice]);
  if (!notice) return null;

  const dismiss = <button class="ghost" onClick={() => command({ type: 'dismiss-notice' })}>Dismiss</button>;
  const switchBtn = (label = 'Switch provider') =>
    convId && <button onClick={() => command({ type: 'switch-now', convId })}>{label}</button>;

  switch (notice.kind) {
    case 'countdown': {
      const secs = Math.max(0, Math.ceil((notice.endsAt - Date.now()) / 1000));
      return (
        <div class="notice warn" role="status">
          <span>
            {notice.reason} Switching to <b>{providerName(notice.to)}</b> in {secs}s.
          </span>
          <button onClick={() => command({ type: 'cancel-countdown' })}>Cancel</button>
        </div>
      );
    }
    case 'stuck':
      return (
        <div class="notice warn" role="alert">
          <span>{providerName(notice.provider)} seems stuck: no finished answer in time.</span>
          {convId && <button onClick={() => command({ type: 'retry', convId })}>Retry</button>}
          {switchBtn()}
        </div>
      );
    case 'downgraded':
      return (
        <div class="notice warn" role="alert">
          <span>
            {providerName(notice.provider)} dropped to a weaker model: “{notice.text}”
          </span>
          {switchBtn('Switch')}
          <button class="ghost" onClick={() => command({ type: 'dismiss-notice' })}>Stay</button>
        </div>
      );
    case 'all-limited':
      return (
        <div class="notice error" role="alert">
          <span class="pre">{notice.text}</span>
          {dismiss}
        </div>
      );
    case 'error':
      return (
        <div class="notice error" role="alert">
          <span class="pre">{notice.text}</span>
          {dismiss}
        </div>
      );
    case 'info':
      return (
        <div class="notice info" role="status">
          <span>{notice.text}</span>
          {dismiss}
        </div>
      );
  }
}
