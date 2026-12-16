import type { SelectorConfig } from '../types';

/**
 * Microsoft Copilot (copilot.com, formerly copilot.microsoft.com). The sign-in check was checked against
 * the live site in December 2026; the rest are drafts until checked while signed in.
 * See README "Fixing a selector" when the site changes.
 */
export const copilotSelectors: SelectorConfig = {
  id: 'copilot',
  urlPattern: /^https:\/\/(?:copilot\.microsoft\.com|(?:www\.)?copilot\.com)\//,
  newChatUrl: 'https://copilot.com/',
  configFile: 'src/adapters/copilot/selectors.ts',
  composer: ['textarea#userInput', 'textarea[placeholder*="Copilot" i]', 'textarea'],
  sendButton: ['button[aria-label="Submit message"]', 'button[title*="Submit" i]', 'button[aria-label*="Send" i]'],
  generating: ['button[aria-label*="Stop" i]', 'button[aria-label*="Interrupt" i]'],
  assistantMessage: ['[data-content="ai-message"]'],
  assistantContent: [],
  userMessage: ['[data-content="user-message"]'],
  signedOutIndicators: ['#copilotcom-hero-signin', 'a[href*="copilot.com/login"]'],
  signedOutPaths: [/^\/login/],
  limitPatterns: [/reached (?:the|your) (?:daily )?limit/i],
  downgradePatterns: [],
  maxPromptChars: 10000,
};
