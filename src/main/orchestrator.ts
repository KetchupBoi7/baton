import { configFor } from '../adapters';
import type { ProviderId, ReplyResult } from '../adapters/types';
import { PromptTooLongError } from '../core/handoffPrompt';
import type { TurnDown, TurnUp } from '../core/messages';
import type { Conversation, ProviderSync, Turn } from '../core/model';
import { providerName } from '../core/providers';
import { earliestReset, nextAfter, pendingRequest, pickProvider, planPrompt } from '../core/routing';
import {
  changes, getConversation, getLive, getSettings, getStatuses, patchLive, saveConversation, setStatus,
} from './store';
import { ipcMain } from 'electron';
import { applyReport, engineContents, ensureEngine, markLimited, newChat, sameUrl, type Engine } from './engines';

const uid = () => crypto.randomUUID();

/** The turn in progress, if any. One at a time: the provider tabs are shared. */
let current: { abort: AbortController; cancelCountdown?: () => void } | undefined;

export async function sendMessage(convId: string | undefined, text: string, provider?: ProviderId): Promise<string> {
  if (current || (await getLive()).busy) throw new Error('Baton is still busy with the last message.');
  let conv = convId ? await getConversation(convId) : undefined;
  if (!conv) {
    const now = Date.now();
    conv = { id: uid(), title: text.slice(0, 60).replace(/\s+/g, ' '), createdAt: now, updatedAt: now, turns: [], sync: {} };
  }
  if (pendingRequest(conv)) throw new Error('The last message has no answer yet. Press Retry, or Switch provider.');
  if (provider) conv.preferredProvider = provider;
  conv.turns.push({ id: uid(), role: 'user', text, ts: Date.now() });
  await saveConversation(conv);
  void runTurn(conv.id);
  return conv.id;
}

/**
 * Replace your last message (and the answers to it) with a new one, and send that.
 * AI chats that already saw the old message start fresh next time, with the corrected history.
 */
export async function editLast(convId: string, text: string, provider?: ProviderId) {
  if (current || (await getLive()).busy) throw new Error('Baton is still busy with the last message.');
  const conv = await getConversation(convId);
  if (!conv) throw new Error('That chat no longer exists.');
  let i = conv.turns.length - 1;
  while (i >= 0 && conv.turns[i].role !== 'user') i--;
  if (i < 0) throw new Error('There is no message to edit.');
  conv.turns = conv.turns.slice(0, i);
  for (const [p, sync] of Object.entries(conv.sync) as [ProviderId, ProviderSync | undefined][]) {
    if (sync && sync.syncedTurns > i) delete conv.sync[p];
  }
  if (provider) conv.preferredProvider = provider;
  conv.turns.push({ id: uid(), role: 'user', text, ts: Date.now() });
  await saveConversation(conv);
  void runTurn(conv.id);
}

export async function retry(convId: string) {
  if (current) throw new Error('Baton is busy.');
  void runTurn(convId);
}

export function stop() {
  current?.abort.abort();
}

export function cancelCountdown() {
  current?.cancelCountdown?.();
}

/** Pick the next provider for this conversation; if a message is waiting, send it there. */
export async function switchNow(convId: string) {
  if (current) throw new Error('Baton is busy.');
  const conv = await getConversation(convId);
  if (!conv) return;
  const [settings, statuses] = await Promise.all([getSettings(), getStatuses()]);
  const from = conv.preferredProvider ?? conv.lastProvider;
  const next = nextAfter(from, settings, statuses, Date.now());
  if (!next) {
    await patchLive({ notice: { kind: 'error', text: 'No other provider is available right now.' } });
    return;
  }
  conv.preferredProvider = next;
  await saveConversation(conv);
  if (pendingRequest(conv)) void runTurn(convId, `You switched from ${providerName(from)}`);
  else await patchLive({ notice: { kind: 'info', text: `Your next message goes to ${providerName(next)}.` } });
}

type Outcome = { next: true; reason: string } | { next: false };

async function runTurn(convId: string, firstReason?: string) {
  const abort = new AbortController();
  current = { abort };
  await patchLive({ busy: true, convId, draft: '', draftHtml: undefined, provider: undefined, notice: undefined });
  const tried = new Set<ProviderId>();
  const failures: string[] = [];
  let reason = firstReason;
  try {
    for (let i = 0; i < 12 && !abort.signal.aborted; i++) {
      const conv = await getConversation(convId);
      if (!conv || !pendingRequest(conv)) return;
      const [settings, statuses] = await Promise.all([getSettings(), getStatuses()]);
      const p = pickProvider(conv, settings, statuses, Date.now(), tried);
      if (!p) {
        const reset = earliestReset(await getStatuses(), Date.now());
        const when = reset ? ` The earliest reset is ${new Date(reset).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` : '';
        await patchLive({
          notice: {
            kind: 'all-limited',
            text: `No provider can answer right now.${when} Your message is kept; press Retry later.` +
              (failures.length ? `\n${failures.join('\n')}` : ''),
          },
        });
        return;
      }
      tried.add(p);

      const switching = conv.lastProvider && conv.lastProvider !== p;
      if (switching) {
        const why = reason ?? statuses[conv.lastProvider!]?.detail ?? `${providerName(conv.lastProvider)} is unavailable`;
        if (!(await countdown(conv.lastProvider, p, why, settings.autoSendDelayMs, abort.signal))) {
          await patchLive({ notice: { kind: 'info', text: 'Handoff cancelled. Your message is kept: press Retry or Switch provider.' } });
          return;
        }
      }
      await patchLive({ provider: p, draft: '', draftHtml: undefined, notice: undefined });
      const outcome = await attempt(conv, p, abort.signal);
      if (!outcome.next) return;
      reason = outcome.reason;
      failures.push(outcome.reason);
    }
  } catch (e) {
    await patchLive({ notice: { kind: 'error', text: String((e as Error).message ?? e) } });
  } finally {
    current = undefined;
    await patchLive({ busy: false, draft: undefined, draftHtml: undefined, provider: undefined });
  }
}

function countdown(from: ProviderId | undefined, to: ProviderId, reason: string, ms: number, signal: AbortSignal) {
  return new Promise<boolean>((resolve) => {
    if (signal.aborted) return resolve(false);
    void patchLive({ notice: { kind: 'countdown', from, to, reason, endsAt: Date.now() + ms } });
    const done = (go: boolean) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      if (current) current.cancelCountdown = undefined;
      resolve(go);
    };
    const onAbort = () => done(false);
    const timer = setTimeout(() => done(true), ms);
    signal.addEventListener('abort', onAbort);
    if (current) current.cancelCountdown = () => done(false);
  });
}

/** Try to get the pending message answered by provider `p`. */
async function attempt(conv: Conversation, p: ProviderId, signal: AbortSignal): Promise<Outcome> {
  const name = providerName(p);
  const settings = await getSettings();
  const cfg = configFor(p)!;

  let engine: Engine;
  try {
    engine = await ensureEngine(p);
  } catch (e) {
    await setStatus(p, { state: 'broken', detail: String((e as Error).message ?? e) });
    return { next: true, reason: `${name}: ${(e as Error).message}` };
  }
  const usable = async (e: Engine): Promise<Outcome | undefined> => {
    const state = await applyReport(e.report);
    if (state === 'broken') return { next: true, reason: `${name}: selector problem, see Providers.` };
    if (state === 'not-signed-in') return { next: true, reason: `${name}: not signed in.` };
    if (state === 'limited') return { next: true, reason: `${name} hit its limit.` };
    return undefined;
  };
  const bad = await usable(engine);
  if (bad) return bad;

  const sync = conv.sync[p];
  const chatStillOpen = !!sync?.chatUrl && sameUrl(engine.url, sync.chatUrl);
  let plan;
  try {
    plan = planPrompt(conv, p, {
      budget: Math.min(settings.handoffBudget, cfg.maxPromptChars),
      carryTurns: settings.carryTurns,
      chatStillOpen,
    });
  } catch (e) {
    if (e instanceof PromptTooLongError) {
      await patchLive({ notice: { kind: 'error', text: `${e.message} Shorten it and try again.` } });
      return { next: false };
    }
    throw e;
  }
  if (!plan) return { next: false };

  if (plan.newChat) {
    engine = await newChat(p, engine);
    const bad2 = await usable(engine);
    if (bad2) return bad2;
  }
  if (plan.built?.droppedTurns) {
    await patchLive({ notice: { kind: 'info', text: `History was long: ${plan.built.droppedTurns} older messages were left out for ${name}.` } });
  }

  const result = await runOnEngine(p, plan.prompt, settings.replyTimeoutMs, signal);
  const fresh = (await getConversation(conv.id)) ?? conv;
  const addAssistant = (text: string, partial: boolean) => {
    const t: Turn = { id: uid(), role: 'assistant', text, provider: p, ts: Date.now() };
    if (result.html) t.html = result.html;
    if (partial) t.partial = true;
    fresh.turns.push(t);
    fresh.sync[p] = { syncedTurns: fresh.turns.length, chatUrl: engine.url };
  };

  switch (result.status) {
    case 'done': {
      addAssistant(result.text, false);
      fresh.sync[p]!.chatUrl = result.url;
      fresh.lastProvider = p;
      fresh.preferredProvider = undefined;
      await saveConversation(fresh);
      changes.emit('answered', { convId: fresh.id, title: fresh.title, provider: p, text: result.text });
      const st = (await getStatuses())[p];
      if (st?.state === 'downgraded') {
        await patchLive({ notice: { kind: 'downgraded', provider: p, text: st.detail ?? `${name} switched to a weaker model.` } });
      }
      return { next: false };
    }
    case 'limited': {
      if (result.limit.kind === 'hard-limit') {
        await markLimited(p, result.limit.message, result.limit.resetsAt ?? Date.now() + settings.defaultCooldownMs);
      } else if (result.limit.kind === 'not-signed-in') {
        await setStatus(p, { state: 'not-signed-in', detail: `Sign in to ${name} in its tab.` });
      }
      if (result.partial) {
        addAssistant(result.partial, true);
        fresh.sync[p]!.chatUrl = result.url;
      }
      fresh.lastProvider = p;
      fresh.preferredProvider = undefined;
      await saveConversation(fresh);
      return { next: true, reason: `${name} hit its limit${result.partial ? ' mid-reply' : ''}.` };
    }
    case 'timeout': {
      if (result.partial) addAssistant(result.partial, true);
      fresh.lastProvider = p;
      fresh.preferredProvider = p;
      await saveConversation(fresh);
      await patchLive({ notice: { kind: 'stuck', provider: p } });
      return { next: false };
    }
    case 'error': {
      if (result.broken) {
        await setStatus(p, { state: 'broken', detail: result.message });
        return { next: true, reason: result.message };
      }
      if (result.partial) {
        // You pressed Stop: keep what arrived as a normal answer.
        addAssistant(result.partial, false);
        fresh.lastProvider = p;
        await saveConversation(fresh);
      }
      if (result.message !== 'Stopped.') await patchLive({ notice: { kind: 'error', text: `${name}: ${result.message}` } });
      return { next: false };
    }
  }
}

type Result = ReplyResult & { url: string };

/** Send one prompt to a provider page and stream its reply into the live draft. */
function runOnEngine(p: ProviderId, prompt: string, timeoutMs: number, signal: AbortSignal): Promise<Result> {
  return new Promise((resolve) => {
    const wc = engineContents(p);
    const turnId = uid();
    let settled = false;
    const post = (msg: TurnDown) => {
      if (!wc.isDestroyed()) wc.send('turn-down', { turnId, msg });
    };
    const onUp = (e: Electron.IpcMainEvent, m: { turnId: string; msg: TurnUp }) => {
      if (e.sender !== wc || m.turnId !== turnId) return;
      if (m.msg.type === 'delta') void patchLive({ draft: m.msg.markdown, draftHtml: m.msg.html });
      if (m.msg.type === 'result') finish({ ...m.msg.result, url: m.msg.url });
    };
    // A full page load (not an in-app route change) means the reply is lost.
    const onNav = (details: Electron.Event<Electron.WebContentsDidStartNavigationEventParams>) => {
      if (details.isMainFrame && !details.isSameDocument) {
        finish({ status: 'error', message: 'The provider page reloaded during the reply.', url: '' });
      }
    };
    const onGone = () => finish({ status: 'error', message: 'The provider window closed during the reply.', url: '' });
    // Ticks keep the page checking during quiet periods.
    const ticker = setInterval(() => post({ type: 'tick' }), 1000);
    const onAbort = () => post({ type: 'abort' });
    const finish = (r: Result) => {
      if (settled) return;
      settled = true;
      clearInterval(ticker);
      signal.removeEventListener('abort', onAbort);
      ipcMain.removeListener('turn-up', onUp);
      if (!wc.isDestroyed()) {
        wc.removeListener('did-start-navigation', onNav);
        wc.removeListener('destroyed', onGone);
      }
      resolve(r);
    };
    ipcMain.on('turn-up', onUp);
    wc.on('did-start-navigation', onNav);
    wc.once('destroyed', onGone);
    signal.addEventListener('abort', onAbort);
    post({ type: 'send', text: prompt, timeoutMs });
  });
}
