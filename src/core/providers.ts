import type { ProviderId } from '../adapters/types';

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  /** Page to open for sign-in and new chats. */
  homeUrl: string;
  /** Has a working adapter in this version. */
  implemented: boolean;
}

const REAL: ProviderInfo[] = [
  { id: 'chatgpt', name: 'ChatGPT', homeUrl: 'https://chatgpt.com/', implemented: true },
  { id: 'claude', name: 'Claude', homeUrl: 'https://claude.ai/new', implemented: true },
  { id: 'gemini', name: 'Gemini', homeUrl: 'https://gemini.google.com/app', implemented: false },
  { id: 'deepseek', name: 'DeepSeek', homeUrl: 'https://chat.deepseek.com/', implemented: false },
  { id: 'mistral', name: 'Le Chat', homeUrl: 'https://chat.mistral.ai/chat', implemented: false },
  { id: 'copilot', name: 'Copilot', homeUrl: 'https://copilot.microsoft.com/', implemented: false },
  { id: 'perplexity', name: 'Perplexity', homeUrl: 'https://www.perplexity.ai/', implemented: false },
  { id: 'grok', name: 'Grok', homeUrl: 'https://grok.com/', implemented: false },
];

/** Stand-ins served by tests/fake-provider/server.mjs, used only when RELAY_TEST=1. */
const FAKE: ProviderInfo[] = [
  { id: 'fake-a', name: 'Fake A', homeUrl: 'http://localhost:4719/a/', implemented: true },
  { id: 'fake-b', name: 'Fake B', homeUrl: 'http://localhost:4719/b/', implemented: true },
];

let testMode = false;
export const setTestMode = (on: boolean) => {
  testMode = on;
};
export const isTestMode = () => testMode;

/** Providers offered in this run of the app. */
export const providers = (): ProviderInfo[] => (testMode ? [...FAKE, ...REAL] : REAL);

export function providerInfo(id: ProviderId): ProviderInfo {
  const p = [...FAKE, ...REAL].find((x) => x.id === id);
  if (!p) throw new Error(`Unknown provider ${id}`);
  return p;
}

export const providerName = (id: ProviderId | undefined) =>
  id ? ([...FAKE, ...REAL].find((x) => x.id === id)?.name ?? id) : '—';
