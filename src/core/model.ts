import type { ProviderId } from '../adapters/types';

export interface Turn {
  id: string;
  role: 'user' | 'assistant';
  /** Markdown: what handoffs carry. */
  text: string;
  /** The answer as the provider formatted it, cleaned; shown instead of `text` when present. */
  html?: string;
  provider?: ProviderId;
  /** The reply was cut off by a limit; the next provider was asked to finish it. */
  partial?: boolean;
  ts: number;
}

export interface ProviderSync {
  /** How many turns of this conversation this provider's chat has seen. */
  syncedTurns: number;
  /** URL of this provider's chat for this conversation, so we can detect it was lost. */
  chatUrl?: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  turns: Turn[];
  /** Provider that answered last. */
  lastProvider?: ProviderId;
  /** Provider to use next (set by "Switch now"). */
  preferredProvider?: ProviderId;
  sync: Partial<Record<ProviderId, ProviderSync>>;
  /** Kept at the top of the chat list. */
  pinned?: boolean;
}

export interface ConversationMeta {
  id: string;
  title: string;
  updatedAt: number;
  pinned?: boolean;
}

export type ProviderState = 'unknown' | 'ready' | 'not-signed-in' | 'limited' | 'broken' | 'downgraded';

export interface ProviderStatus {
  state: ProviderState;
  detail?: string;
  limitedUntil?: number;
  checkedAt: number;
}

export interface Settings {
  order: ProviderId[];
  enabled: Partial<Record<ProviderId, boolean>>;
  /** Turns carried in full when the history is too long. */
  carryTurns: number;
  /** Max characters of a handoff prompt (also capped by each site's own limit). */
  handoffBudget: number;
  replyTimeoutMs: number;
  /** Countdown before an automatic handoff is sent; you can cancel during it. */
  autoSendDelayMs: number;
  /** How long a limited provider is skipped when the site gives no reset time. */
  defaultCooldownMs: number;
  /** Look of the Baton window. */
  theme: 'system' | 'light' | 'dark';
  /** Text size of messages, in pixels. */
  textSize: number;
  /** Closing the window keeps Baton running in the notification area. */
  closeToTray: boolean;
  /** Keyboard shortcut that shows Baton from anywhere ('' = off). */
  hotkey: string;
  /** A Windows notification when an answer finishes while Baton isn't in front. */
  notifyDone: boolean;
  /** Start Baton when you sign in to Windows (it starts in the notification area). */
  startWithWindows: boolean;
  /** You finished (or skipped) the first-run setup. */
  setupDone?: boolean;
  /** Providers that had an adapter when settings were last saved (so new ones can start switched on). */
  knownProviders?: ProviderId[];
}

export type Notice =
  | { kind: 'countdown'; from?: ProviderId; to: ProviderId; reason: string; endsAt: number }
  | { kind: 'info'; text: string }
  | { kind: 'error'; text: string }
  | { kind: 'stuck'; provider: ProviderId }
  | { kind: 'downgraded'; provider: ProviderId; text: string }
  | { kind: 'all-limited'; text: string };

/** Short-lived state, kept in chrome.storage.session. */
export interface LiveState {
  busy: boolean;
  convId?: string;
  /** Provider currently answering. */
  provider?: ProviderId;
  /** Markdown streamed so far for the reply in progress. */
  draft?: string;
  /** The same reply as the provider formats it. */
  draftHtml?: string;
  notice?: Notice;
  /** A newer Baton has been downloaded and installs on restart. */
  updateReady?: string;
}
