import type { SelectorConfig } from '../types';

/**
 * Perplexity (www.perplexity.ai). Prompt box, send button and sign-in check were checked against the live site in
 * December 2026; the message selectors are drafts until checked while signed in.
 * See README "Fixing a selector" when the site changes.
 */
export const perplexitySelectors: SelectorConfig = {
  id: 'perplexity',
  urlPattern: /^https:\/\/(?:www\.)?perplexity\.ai\//,
  newChatUrl: 'https://www.perplexity.ai/',
  configFile: 'src/adapters/perplexity/selectors.ts',
  composer: ['div[contenteditable="true"][data-lexical-editor="true"]', '#ask-input', 'div[contenteditable="true"][role="textbox"]', 'textarea[placeholder*="Ask" i]'],
  sendButton: ['button[aria-label="Submit"]', 'button[data-testid="submit-button"]', 'button[aria-label*="Submit" i]'],
  generating: ['button[data-testid="stop-generating-response-button"]', 'button[aria-label*="Stop" i]'],
  assistantMessage: ['div[id^="markdown-content-"]', '.prose'],
  assistantContent: [],
  userMessage: ['[data-testid="user-query"]', 'h1.group\\/query', '.group\\/query'],
  signedOutIndicators: [],
  signedOutText: /^sign in$/i,
  signedOutPaths: [],
  limitPatterns: [/out of (?:pro|free) searches/i],
  downgradePatterns: [/(?:no|out of) pro searches left/i, /switched to (?:the )?(?:best|default|auto)/i],
  maxPromptChars: 20000,
};
