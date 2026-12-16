export type ProviderId =
  | 'chatgpt' | 'claude' | 'gemini' | 'grok'
  | 'deepseek' | 'mistral' | 'copilot' | 'perplexity'
  | 'fake-a' | 'fake-b';

export type LimitState =
  | { kind: 'ok' }
  | { kind: 'not-signed-in' }
  | { kind: 'hard-limit'; message: string; resetsAt?: number }
  | { kind: 'downgraded'; message: string }
  | { kind: 'error'; message: string };

export interface HealthReport {
  ok: boolean;
  /** Selector keys that matched nothing, e.g. ["composer"]. */
  missing: string[];
}

/** `html`: the reply (or partial) as the site formatted it, cleaned; shown to you instead of the Markdown. */
export type ReplyResult =
  | { status: 'done'; text: string; html?: string }
  | { status: 'limited'; limit: LimitState; partial?: string; html?: string }
  | { status: 'timeout'; partial?: string; html?: string }
  | { status: 'error'; message: string; partial?: string; html?: string; /** A selector is broken. */ broken?: boolean };

/**
 * Everything a provider's site needs, as data. A site UI change should only
 * ever need an edit to one of these objects (src/adapters/<provider>/selectors.ts).
 * Every selector field is a list of fallbacks, tried in order.
 */
export interface SelectorConfig {
  id: ProviderId;
  /** Which page URLs this config handles. */
  urlPattern: RegExp;
  /** Where "new chat" lives. */
  newChatUrl: string;
  /** Path of this file, shown in error messages so you know where to fix it. */
  configFile: string;
  /** The prompt box (textarea or contenteditable). Required for the health check. */
  composer: string[];
  sendButton: string[];
  /** Present only while the site is generating a reply. */
  generating: string[];
  /** Every assistant message container; the last one is the newest. */
  assistantMessage: string[];
  /** Inside an assistant message, the element holding the rendered answer (optional). */
  assistantContent?: string[];
  userMessage: string[];
  /** Elements that exist only when you are signed out. */
  signedOutIndicators: string[];
  /** A visible link or button with exactly this text means "signed out", e.g. /^sign in$/i. */
  signedOutText?: RegExp;
  /** URL paths that mean "signed out", e.g. /^\/login/. */
  signedOutPaths: RegExp[];
  /** Extra provider-specific wording, checked before the shared patterns. */
  limitPatterns: RegExp[];
  downgradePatterns: RegExp[];
  /** Longest prompt we will paste into this site. */
  maxPromptChars: number;
}

export interface ProviderAdapter {
  config: SelectorConfig;
  healthCheck(): HealthReport;
  isLimited(): LimitState;
  isGenerating(): boolean;
  sendPrompt(text: string): Promise<void>;
  streamReply(
    onDelta: (markdown: string, html?: string) => void,
    opts: { timeoutMs: number; signal: AbortSignal; tick: (cb: () => void) => () => void },
  ): Promise<ReplyResult>;
  stopGenerating(): void;
}

export class SelectorError extends Error {
  constructor(public provider: ProviderId, public key: string, public configFile: string) {
    super(`${provider}: selector "${key}" matched nothing. Fix it in ${configFile}.`);
    this.name = 'SelectorError';
  }
}
