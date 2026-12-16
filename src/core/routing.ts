import type { ProviderId } from '../adapters/types';
import { buildPrompt, type BuiltPrompt, type PromptRequest } from './handoffPrompt';
import type { Conversation, ProviderStatus, Settings } from './model';
import { providers } from './providers';

type Statuses = Partial<Record<ProviderId, ProviderStatus>>;

export function isUsable(id: ProviderId, settings: Settings, statuses: Statuses, now: number): boolean {
  const info = providers().find((p) => p.id === id);
  if (!info?.implemented || !settings.enabled[id]) return false;
  const st = statuses[id];
  return !(st?.state === 'limited' && (st.limitedUntil ?? Infinity) > now);
}

/**
 * Which provider answers next: the one you picked with "Switch now", else the
 * one that answered last, else the first usable one in your priority order.
 * `exclude` holds providers that already failed during this turn.
 */
export function pickProvider(
  conv: Conversation,
  settings: Settings,
  statuses: Statuses,
  now: number,
  exclude: ReadonlySet<ProviderId> = new Set(),
): ProviderId | undefined {
  const ok = (id?: ProviderId): id is ProviderId =>
    !!id && !exclude.has(id) && isUsable(id, settings, statuses, now);
  if (ok(conv.preferredProvider)) return conv.preferredProvider;
  if (ok(conv.lastProvider)) return conv.lastProvider;
  return settings.order.find(ok);
}

/** Next provider after `current` in priority order, wrapping round. */
export function nextAfter(
  current: ProviderId | undefined,
  settings: Settings,
  statuses: Statuses,
  now: number,
): ProviderId | undefined {
  const order = settings.order;
  const start = current ? order.indexOf(current) : -1;
  for (let i = 1; i <= order.length; i++) {
    const id = order[(start + i) % order.length];
    if (id !== current && isUsable(id, settings, statuses, now)) return id;
  }
  return undefined;
}

export function earliestReset(statuses: Statuses, now: number): number | undefined {
  const times = Object.values(statuses)
    .filter((s): s is ProviderStatus => s?.state === 'limited' && (s.limitedUntil ?? 0) > now)
    .map((s) => s.limitedUntil!);
  return times.length ? Math.min(...times) : undefined;
}

/** What the conversation is waiting for: a reply to a message, or the rest of a cut-off reply. */
export function pendingRequest(conv: Conversation): { request: PromptRequest; historyEnd: number } | undefined {
  const turns = conv.turns;
  const last = turns[turns.length - 1];
  if (!last) return undefined;
  if (last.role === 'user') return { request: { kind: 'message', text: last.text }, historyEnd: turns.length - 1 };
  if (last.partial) {
    const user = turns[turns.length - 2];
    if (user?.role !== 'user') return undefined;
    return {
      request: { kind: 'continue', userText: user.text, partial: last.text },
      historyEnd: turns.length - 2,
    };
  }
  return undefined;
}

export interface PromptPlan {
  newChat: boolean;
  prompt: string;
  built?: BuiltPrompt;
}

/**
 * Work out what to paste into `provider`. `chatStillOpen` says whether the
 * provider's tab is still on the chat it used for this conversation.
 */
export function planPrompt(
  conv: Conversation,
  provider: ProviderId,
  opts: { budget: number; carryTurns: number; chatStillOpen: boolean },
): PromptPlan | undefined {
  const pending = pendingRequest(conv);
  if (!pending) return undefined;
  const history = conv.turns.slice(0, pending.historyEnd);
  const sync = conv.sync[provider];
  const fresh = !sync || !opts.chatStillOpen;
  const missed = fresh ? history : history.slice(sync.syncedTurns);
  const base = { budget: opts.budget, carryTurns: opts.carryTurns, request: pending.request };

  if (missed.length === 0 && pending.request.kind === 'message') {
    if (pending.request.text.length > opts.budget) {
      buildPrompt({ ...base, mode: 'handoff', history: [] }); // throws PromptTooLongError
    }
    return { newChat: fresh, prompt: pending.request.text };
  }
  const built = buildPrompt({ ...base, mode: fresh ? 'handoff' : 'catch-up', history: missed });
  return { newChat: fresh, prompt: built.text, built };
}
