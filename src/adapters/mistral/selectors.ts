import type { SelectorConfig } from '../types';

/**
 * Le Chat by Mistral (chat.mistral.ai). Prompt box, send button and sign-in check were checked against the live site in
 * December 2026; the message selectors are drafts until checked while signed in.
 * See README "Fixing a selector" when the site changes.
 */
export const mistralSelectors: SelectorConfig = {
  id: 'mistral',
  urlPattern: /^https:\/\/chat\.mistral\.ai\//,
  newChatUrl: 'https://chat.mistral.ai/chat',
  configFile: 'src/adapters/mistral/selectors.ts',
  composer: ['div.ProseMirror[contenteditable="true"]', 'textarea[name="message.text"]', 'form textarea'],
  sendButton: ['form button[type="submit"][aria-label="Send"]', 'form button[type="submit"][aria-label]:not([hidden])', 'button[aria-label*="Send" i]'],
  generating: ['button[aria-label*="Stop" i]'],
  assistantMessage: ['[data-message-author-role="assistant"]'],
  assistantContent: ['[data-message-part-type="answer"]', '.markdown-container-style', '.prose'],
  userMessage: ['[data-message-author-role="user"]'],
  signedOutIndicators: ['a[href^="/login"]'],
  signedOutPaths: [/^\/login/, /^\/auth/],
  limitPatterns: [/reached (?:the|your) (?:daily |free )?(?:message )?limit/i],
  downgradePatterns: [],
  maxPromptChars: 30000,
};
