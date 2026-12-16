import type { SelectorConfig } from '../types';

/**
 * Grok (grok.com). Prompt box, send button and sign-in check were checked against the live site in
 * December 2026; the message selectors are drafts until checked while signed in.
 * See README "Fixing a selector" when the site changes.
 */
export const grokSelectors: SelectorConfig = {
  id: 'grok',
  urlPattern: /^https:\/\/grok\.com\//,
  newChatUrl: 'https://grok.com/',
  configFile: 'src/adapters/grok/selectors.ts',
  composer: ['[data-query-bar-editor][contenteditable="true"]', 'div.tiptap[contenteditable="true"]', 'textarea[aria-label*="Grok" i]', 'form textarea', '[contenteditable="true"][role="textbox"]'],
  sendButton: ['button[data-testid="chat-submit"]', 'button[data-composer-action="send"]', 'form button[type="submit"][aria-label]', 'button[aria-label*="Send" i]'],
  generating: ['button[aria-label*="Stop" i]'],
  assistantMessage: ['div.items-start .message-bubble', '[data-testid="assistant-message"]'],
  assistantContent: ['.response-content-markdown', '.prose'],
  userMessage: ['div.items-end .message-bubble', '[data-testid="user-message"]'],
  signedOutIndicators: ['a[href^="/sign-in"]'],
  signedOutPaths: [/^\/sign-in/],
  limitPatterns: [/reached (?:your|the) (?:\w+ )?limit/i, /message limit/i],
  downgradePatterns: [],
  maxPromptChars: 30000,
};
