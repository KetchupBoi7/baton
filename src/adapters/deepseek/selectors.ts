import type { SelectorConfig } from '../types';

/**
 * DeepSeek (chat.deepseek.com). Checked end to end while signed in, December 2026: send, stream, finish, and a
 * heading, list, table and code block in the answer (tests/fixtures/deepseek). Its code blocks are a bare <pre>. See README "Fixing a selector" when the site changes.
 */
export const deepseekSelectors: SelectorConfig = {
  id: 'deepseek',
  urlPattern: /^https:\/\/chat\.deepseek\.com\//,
  newChatUrl: 'https://chat.deepseek.com/',
  configFile: 'src/adapters/deepseek/selectors.ts',
  composer: ['textarea#chat-input', 'textarea[placeholder*="DeepSeek" i]', 'textarea'],
  sendButton: ['div[role="button"][aria-disabled="false"]:has(svg)', 'button[type="submit"]'],
  generating: ['div[role="button"]:has(rect)', 'button[aria-label*="Stop" i]'],
  assistantMessage: ['.ds-message:has(.ds-markdown)', '.ds-markdown'],
  assistantContent: ['.ds-markdown:not(.ds-think-content .ds-markdown)', '.ds-markdown'],
  userMessage: ['.ds-message:not(:has(.ds-markdown))'],
  signedOutIndicators: [],
  signedOutPaths: [/^\/sign_in/, /^\/sign_up/],
  limitPatterns: [/server is busy/i],
  downgradePatterns: [],
  maxPromptChars: 30000,
};
