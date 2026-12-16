import type { SelectorConfig } from '../types';

/** Fake providers served by tests/fake-provider/server.mjs (test builds only). */
const fake = (id: 'fake-a' | 'fake-b', path: string): SelectorConfig => ({
  id,
  urlPattern: new RegExp(`^http://localhost:4719/${path}/`),
  newChatUrl: `http://localhost:4719/${path}/`,
  configFile: 'src/adapters/fake/selectors.ts',
  composer: ['#composer'],
  sendButton: ['#send'],
  generating: ['#stop'],
  assistantMessage: ['.msg.assistant'],
  userMessage: ['.msg.user'],
  signedOutIndicators: ['#login'],
  signedOutPaths: [],
  limitPatterns: [],
  downgradePatterns: [],
  maxPromptChars: 20000,
});

export const fakeA = fake('fake-a', 'a');
export const fakeB = fake('fake-b', 'b');
