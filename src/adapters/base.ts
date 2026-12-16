import {
  composerText, queryAllFirst, queryFirst, sleep, toCleanHtml, toMarkdown, typeInto, waitFor,
} from './dom';
import { SHARED_DOWNGRADE_PATTERNS, SHARED_LIMIT_PATTERNS, firstMatch, parseResetTime } from '../core/limitPatterns';
import {
  SelectorError, type HealthReport, type LimitState, type ProviderAdapter, type ReplyResult, type SelectorConfig,
} from './types';

/** How long the reply must stay unchanged, with generation finished, to count as done. */
const SETTLE_MS = 1200;

/**
 * A provider adapter driven entirely by its SelectorConfig. Providers whose
 * site needs special handling subclass this and override one method.
 */
export class BaseAdapter implements ProviderAdapter {
  private assistantCountAtSend = 0;

  constructor(public config: SelectorConfig) {}

  protected need(key: keyof SelectorConfig & string): Element {
    const el = queryFirst(this.config[key] as string[]);
    if (!el) throw new SelectorError(this.config.id, key, this.config.configFile);
    return el;
  }

  healthCheck(): HealthReport {
    const missing = queryFirst(this.config.composer) ? [] : ['composer'];
    return { ok: missing.length === 0, missing };
  }

  /** Text of the page outside the chat messages and the prompt box, so a chat about limits doesn't trigger a handoff. */
  protected chromeText(): string {
    const skip = [...this.config.assistantMessage, ...this.config.userMessage, ...this.config.composer].join(',');
    const parts: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent?.trim();
      if (!text || text.length > 600) continue;
      const parent = n.parentElement;
      if (!parent || parent.closest('script,style,noscript,template')) continue;
      try {
        if (skip && parent.closest(skip)) continue;
      } catch {
        /* bad selector: don't skip */
      }
      parts.push(text);
    }
    return parts.join('\n');
  }

  isLimited(): LimitState {
    const c = this.config;
    if (c.signedOutPaths.some((re) => re.test(location.pathname)) || queryFirst(c.signedOutIndicators) || this.hasSignInButton()) {
      return { kind: 'not-signed-in' };
    }
    const text = this.chromeText();
    // Downgrade first: "you hit the limit for model X, answers will use another model"
    // still gets you answers, so it is not a hard limit.
    const down = firstMatch(text, [...c.downgradePatterns, ...SHARED_DOWNGRADE_PATTERNS]);
    if (down) return { kind: 'downgraded', message: lineAround(text, down.pattern) };
    const limit = firstMatch(text, [...c.limitPatterns, ...SHARED_LIMIT_PATTERNS]);
    if (limit) {
      const line = lineAround(text, limit.pattern);
      return { kind: 'hard-limit', message: line, resetsAt: parseResetTime(line) };
    }
    return { kind: 'ok' };
  }

  /** A visible "Sign in" link or button, for sites that let you chat signed out. */
  protected hasSignInButton(): boolean {
    const re = this.config.signedOutText;
    if (!re) return false;
    return [...document.querySelectorAll('a, button')].some(
      (el) => re.test(el.textContent?.trim() ?? '') && (el as HTMLElement).offsetParent !== null,
    );
  }

  isGenerating(): boolean {
    return !!queryFirst(this.config.generating);
  }

  protected assistantMessages(): Element[] {
    return queryAllFirst(this.config.assistantMessage);
  }

  protected userMessages(): Element[] {
    return queryAllFirst(this.config.userMessage);
  }

  /** The newest assistant message's content element, if it arrived after our prompt. */
  protected latestReplyElement(): Element | undefined {
    const all = this.assistantMessages();
    if (all.length <= this.assistantCountAtSend) return undefined;
    const msg = all[all.length - 1];
    return (this.config.assistantContent && queryFirst(this.config.assistantContent, msg)) || msg;
  }

  /** Markdown of the newest assistant message (what handoffs carry to the next provider). */
  latestReply(): string | undefined {
    const el = this.latestReplyElement();
    return el ? toMarkdown(el) : undefined;
  }

  /** The newest assistant message as the site formats it, cleaned (what Baton shows you). */
  latestReplyHtml(): string | undefined {
    const el = this.latestReplyElement();
    return el ? toCleanHtml(el) : undefined;
  }

  async sendPrompt(text: string): Promise<void> {
    const composer = await waitFor(() => queryFirst(this.config.composer), 15000);
    if (!composer) throw new SelectorError(this.config.id, 'composer', this.config.configFile);
    if (this.isGenerating()) throw new Error(`${this.config.id}: the site is still answering something else.`);

    this.assistantCountAtSend = this.assistantMessages().length;
    const usersBefore = this.userMessages().length;

    if (!typeInto(composer, text)) {
      throw new Error(`${this.config.id}: could not type into the prompt box. Check "composer" in ${this.config.configFile}.`);
    }
    await sleep(150);

    const button = await waitFor(() => {
      const b = queryFirst(this.config.sendButton) as HTMLButtonElement | null;
      return b && !b.disabled && b.getAttribute('aria-disabled') !== 'true' ? b : null;
    }, 5000);
    if (button) {
      button.click();
    } else {
      // No usable send button: press Enter in the prompt box, as a person would.
      composer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    }

    const sent = await waitFor(
      () =>
        this.userMessages().length > usersBefore ||
        this.isGenerating() ||
        composerText(queryFirst(this.config.composer) ?? composer).trim() === '',
      8000,
    );
    if (!sent) {
      throw new SelectorError(this.config.id, button ? 'sendButton' : 'sendButton (not found, Enter fallback failed)', this.config.configFile);
    }
  }

  streamReply(
    onDelta: (markdown: string, html?: string) => void,
    opts: { timeoutMs: number; signal: AbortSignal; tick: (cb: () => void) => () => void },
  ): Promise<ReplyResult> {
    return new Promise((resolve) => {
      const started = Date.now();
      let last = '';
      let lastHtml: string | undefined;
      let lastChange = Date.now();
      let finished = false;

      const finish = (r: ReplyResult) => {
        if (finished) return;
        finished = true;
        observer.disconnect();
        untick();
        opts.signal.removeEventListener('abort', onAbort);
        resolve(lastHtml ? { ...r, html: lastHtml } : r);
      };

      const check = () => {
        if (finished) return;
        const reply = this.latestReply() ?? '';
        const html = reply ? this.latestReplyHtml() : undefined;
        if (reply !== last || html !== lastHtml) {
          if (reply !== last) lastChange = Date.now();
          last = reply;
          lastHtml = html;
          onDelta(reply, html);
        }
        const limit = this.isLimited();
        if (limit.kind === 'hard-limit' || limit.kind === 'not-signed-in') {
          // Give a streaming reply a moment to settle so the partial is as complete as possible.
          return finish({ status: 'limited', limit, partial: reply || undefined });
        }
        const generating = this.isGenerating();
        if (reply && !generating && Date.now() - lastChange >= SETTLE_MS) {
          return finish({ status: 'done', text: reply });
        }
        if (Date.now() - started > opts.timeoutMs) finish({ status: 'timeout', partial: reply || undefined });
      };

      const onAbort = () => {
        finish({ status: 'error', message: 'Stopped.', partial: last || undefined });
      };
      opts.signal.addEventListener('abort', onAbort);

      // Page changes drive most checks. Ticks from the service worker cover quiet
      // periods, because timers in background tabs are heavily throttled.
      const observer = new MutationObserver(() => check());
      observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
      const untick = opts.tick(check);
      check();
    });
  }

  stopGenerating(): void {
    for (const s of this.config.generating) {
      const el = document.querySelector(s);
      const button = el?.closest('button') ?? (el?.matches('button') ? el : null);
      if (button instanceof HTMLButtonElement) return button.click();
    }
  }
}

function lineAround(text: string, re: RegExp): string {
  const line = text.split('\n').find((l) => re.test(l)) ?? '';
  return line.slice(0, 300);
}
