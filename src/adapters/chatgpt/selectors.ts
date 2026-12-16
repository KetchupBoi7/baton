import type { SelectorConfig } from '../types';

/**
 * ChatGPT (chatgpt.com). DRAFT selectors from the site as of late 2025;
 * check them against your signed-in page (see README "Fixing a selector").
 */
export const chatgptSelectors: SelectorConfig = {
  id: 'chatgpt',
  urlPattern: /^https:\/\/chatgpt\.com\//,
  newChatUrl: 'https://chatgpt.com/',
  configFile: 'src/adapters/chatgpt/selectors.ts',
  composer: ['#prompt-textarea', 'div[contenteditable="true"][id*="prompt"]', 'form textarea'],
  sendButton: ['[data-testid="send-button"]', '#composer-submit-button', 'button[aria-label*="Send" i]'],
  generating: ['[data-testid="stop-button"]', 'button[aria-label*="Stop" i]'],
  assistantMessage: ['[data-message-author-role="assistant"]'],
  assistantContent: ['.markdown', '[class*="markdown"]'],
  userMessage: ['[data-message-author-role="user"]'],
  signedOutIndicators: ['[data-testid="login-button"]'],
  signedOutPaths: [/^\/auth\//],
  limitPatterns: [
    /reached (?:our|the|your) limit of messages/i,
    /(?:usage|message) cap for/i,
  ],
  downgradePatterns: [/responses will use another model/i],
  maxPromptChars: 30000,
};
