import { BaseAdapter } from './base';
import { chatgptSelectors } from './chatgpt/selectors';
import { claudeSelectors } from './claude/selectors';
import { copilotSelectors } from './copilot/selectors';
import { deepseekSelectors } from './deepseek/selectors';
import { fakeA, fakeB } from './fake/selectors';
import { geminiSelectors } from './gemini/selectors';
import { grokSelectors } from './grok/selectors';
import { mistralSelectors } from './mistral/selectors';
import { perplexitySelectors } from './perplexity/selectors';
import type { ProviderAdapter, ProviderId, SelectorConfig } from './types';

/** Fake configs only match http://localhost:4719 test pages, so they are harmless in normal use. */
export const CONFIGS: SelectorConfig[] = [
  chatgptSelectors, claudeSelectors, geminiSelectors, deepseekSelectors,
  mistralSelectors, copilotSelectors, perplexitySelectors, grokSelectors,
  fakeA, fakeB,
];

export const configFor = (id: ProviderId) => CONFIGS.find((c) => c.id === id);

/** Adapter for the page at `url`, if Baton supports that site. */
export function adapterForUrl(url: string): ProviderAdapter | undefined {
  const config = CONFIGS.find((c) => c.urlPattern.test(url));
  // A provider needing special handling gets its own subclass here.
  return config ? new BaseAdapter(config) : undefined;
}
