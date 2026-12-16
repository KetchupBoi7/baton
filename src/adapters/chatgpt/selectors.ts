import type { SelectorConfig } from '../types';

/**
 * ChatGPT (chatgpt.com). Composer, send button and messages checked against the live site in December 2026;
 * see README "Fixing a selector" when the site changes.
 */
export const chatgptSelectors: SelectorConfig = {
  id: 'chatgpt',
  urlPattern: /^https:\/\/chatgpt\.com\//,
  newChatUrl: 'https://chatgpt.com/',
  configFile: 'src/adapters/chatgpt/selectors.ts',
  composer: [
    'form [contenteditable="true"][data-composer-markdown]',
    'form [contenteditable="true"][role="textbox"]',
    '#prompt-textarea',
    'form textarea',
  ],
  sendButton: ['form button[type="submit"][aria-label="Send"]', '[data-testid="send-button"]', '#composer-submit-button', 'button[aria-label*="Send" i]'],
  generating: ['[data-testid="stop-button"]', 'button[aria-label*="Stop" i]'],
  assistantMessage: ['[data-chatgpt-assistant-response]', '[data-message-author-role="assistant"]'],
  assistantContent: ['[data-response-body]', '.markdown', '[class*="markdown"]'],
  userMessage: ['[data-user-message-bubble]', '[data-message-author-role="user"]'],
  signedOutIndicators: ['[data-testid="login-button"]'],
  signedOutPaths: [/^\/auth\//],
  limitPatterns: [
    /reached (?:our|the|your) limit of messages/i,
    /(?:usage|message) cap for/i,
  ],
  downgradePatterns: [/responses will use another model/i],
  maxPromptChars: 30000,
};
