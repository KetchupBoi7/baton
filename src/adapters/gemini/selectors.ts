import type { SelectorConfig } from '../types';

/**
 * Gemini (gemini.google.com). Checked end to end while signed in, December 2026: send, stream, finish, and a
 * heading, list, table and code block in the answer (tests/fixtures/gemini). Gemini's page uses Trusted Types,
 * so page code here must never turn HTML strings into elements (see toMarkdown in ../dom.ts).
 * See README "Fixing a selector" when the site changes.
 */
export const geminiSelectors: SelectorConfig = {
  id: 'gemini',
  urlPattern: /^https:\/\/gemini\.google\.com\//,
  newChatUrl: 'https://gemini.google.com/app',
  configFile: 'src/adapters/gemini/selectors.ts',
  composer: ['.ql-editor[contenteditable="true"][role="textbox"]', 'rich-textarea [contenteditable="true"]', '[contenteditable="true"][aria-label*="prompt" i]'],
  sendButton: ['button[aria-label="Send message"]', 'button.send-button', 'button[aria-label*="Send" i]'],
  generating: ['button[aria-label="Stop response"]', 'button[aria-label*="Stop" i]'],
  assistantMessage: ['model-response', '[data-test-id="model-response"]'],
  assistantContent: ['message-content .markdown', '.model-response-text', '.markdown'],
  userMessage: ['user-query', '[data-test-id="user-query"]'],
  signedOutIndicators: ['a[href*="accounts.google.com/ServiceLogin"]', 'a[aria-label="Sign in"]'],
  signedOutPaths: [],
  limitPatterns: [/reached your limit/i, /limit for (?:this|today)/i],
  downgradePatterns: [/switched to (?:a )?(?:faster|flash)/i],
  maxPromptChars: 30000,
};
