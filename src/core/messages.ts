import type { HealthReport, LimitState, ProviderId, ReplyResult } from '../adapters/types';
import type { Conversation, ConversationMeta, LiveState, ProviderStatus, Settings } from './model';
import type { ProviderInfo } from './providers';

/** Relay window → main process. */
export type UiCommand =
  | { type: 'send'; convId?: string; text: string }
  | { type: 'retry'; convId: string }
  | { type: 'stop' }
  | { type: 'cancel-countdown' }
  | { type: 'switch-now'; convId: string }
  | { type: 'dismiss-notice' }
  | { type: 'open-provider'; provider: ProviderId }
  | { type: 'check-providers' }
  | { type: 'save-settings'; settings: Settings }
  | { type: 'delete-conversation'; convId: string }
  | { type: 'install-update' };

export type UiResponse = { ok: true; convId?: string } | { ok: false; error: string };

/** Everything the Relay window shows. */
export interface Snapshot {
  providers: ProviderInfo[];
  settings: Settings;
  statuses: Partial<Record<ProviderId, ProviderStatus>>;
  index: ConversationMeta[];
  conv?: Conversation;
  live: LiveState;
}

/** The API the Relay window's preload exposes as window.relay. */
export interface RelayApi {
  command(cmd: UiCommand): Promise<UiResponse>;
  snapshot(convId?: string): Promise<Snapshot>;
  onChange(cb: () => void): () => void;
}

/** Provider page (engine preload) → main process. */
export interface EngineReport {
  provider: ProviderId;
  url: string;
  health: HealthReport;
  limit: LimitState;
  /** First report after the page loaded. */
  initial?: boolean;
}

/** One prompt and its reply, main ⇄ engine, on channels "turn-down" / "turn-up". */
export type TurnDown =
  | { type: 'send'; text: string; timeoutMs: number }
  | { type: 'tick' }
  | { type: 'abort' };
export type TurnUp =
  | { type: 'sent' }
  | { type: 'delta'; markdown: string; html?: string }
  | { type: 'result'; result: ReplyResult; url: string };
