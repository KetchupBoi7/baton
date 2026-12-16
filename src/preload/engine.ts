import { ipcRenderer } from 'electron';
import { adapterForUrl } from '../adapters';
import { queryFirst, waitFor } from '../adapters/dom';
import { SelectorError, type ProviderAdapter } from '../adapters/types';
import type { EngineReport, TurnDown, TurnUp } from '../core/messages';

/**
 * Runs inside each provider's page (isolated from the site's own scripts) and
 * drives it through that provider's adapter.
 */
const adapter = adapterForUrl(location.href);
if (adapter) {
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', () => start(adapter));
  else start(adapter);
}

function report(a: ProviderAdapter, initial = false): EngineReport {
  return { provider: a.config.id, url: location.href, health: a.healthCheck(), limit: a.isLimited(), initial };
}

async function start(a: ProviderAdapter) {
  // Wait for the app to render its prompt box (or show it is signed out).
  await waitFor(() => queryFirst(a.config.composer) || a.isLimited().kind === 'not-signed-in', 15000, 300);
  ipcRenderer.send('engine-report', report(a, true));

  // Tell the app when a limit banner appears or goes, even between turns.
  const key = () => {
    const r = report(a);
    return JSON.stringify([r.health.ok, r.limit.kind, 'message' in r.limit ? r.limit.message : '']);
  };
  let lastKey = key();
  let pending = false;
  new MutationObserver(() => {
    if (pending) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      const k = key();
      if (k !== lastKey) {
        lastKey = k;
        ipcRenderer.send('engine-report', report(a));
      }
    }, 1000);
  }).observe(document.body, { subtree: true, childList: true, characterData: true });

  ipcRenderer.on('engine-status', (_e, reqId: number) => {
    ipcRenderer.send('engine-status-reply', { reqId, report: report(a) });
  });

  const turns = new Map<string, { ctrl: AbortController; tickers: Set<() => void> }>();
  ipcRenderer.on('turn-down', async (_e, { turnId, msg }: { turnId: string; msg: TurnDown }) => {
    const up = (m: TurnUp) => ipcRenderer.send('turn-up', { turnId, msg: m });
    const t = turns.get(turnId);
    if (msg.type === 'tick') return t?.tickers.forEach((f) => f());
    if (msg.type === 'abort') {
      a.stopGenerating();
      return t?.ctrl.abort();
    }
    const turn = { ctrl: new AbortController(), tickers: new Set<() => void>() };
    turns.set(turnId, turn);
    try {
      await a.sendPrompt(msg.text);
    } catch (e) {
      turns.delete(turnId);
      const broken = e instanceof SelectorError;
      return up({ type: 'result', result: { status: 'error', message: String((e as Error).message ?? e), broken }, url: location.href });
    }
    up({ type: 'sent' });
    let lastPosted = 0;
    let queued: { markdown: string; html?: string } | undefined;
    const result = await a.streamReply(
      (markdown, html) => {
        // At most ~4 updates a second back to the Relay window.
        queued = { markdown, html };
        if (Date.now() - lastPosted > 250) {
          lastPosted = Date.now();
          up({ type: 'delta', ...queued });
          queued = undefined;
        }
      },
      {
        timeoutMs: msg.timeoutMs,
        signal: turn.ctrl.signal,
        tick: (cb) => {
          turn.tickers.add(cb);
          return () => turn.tickers.delete(cb);
        },
      },
    );
    turns.delete(turnId);
    if (queued !== undefined) up({ type: 'delta', ...queued });
    up({ type: 'result', result, url: location.href });
  });
}
