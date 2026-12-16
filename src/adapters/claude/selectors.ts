import type { SelectorConfig } from '../types';

/**
 * Claude (claude.ai). DRAFT selectors from the site as of late 2025;
 * check them against your signed-in page (see README "Fixing a selector").
 */
export const claudeSelectors: SelectorConfig = {
  id: 'claude',
  urlPattern: /^https:\/\/claude\.ai\//,
  newChatUrl: 'https://claude.ai/new',
  configFile: 'src/adapters/claude/selectors.ts',
  composer: [
    'div.ProseMirror[contenteditable="true"]',
    '[data-testid="chat-input"] [contenteditable="true"]',
    'fieldset [contenteditable="true"]',
  ],
  sendButton: ['button[aria-label="Send message"]', 'button[aria-label*="Send" i]'],
  generating: ['[data-is-streaming="true"]', 'button[aria-label="Stop response"]', 'button[aria-label*="Stop" i]'],
  assistantMessage: ['[data-is-streaming]', '.font-claude-response', '.font-claude-message'],
  assistantContent: ['.standard-markdown', '.progressive-markdown', '.grid-cols-1'],
  userMessage: ['[data-testid="user-message"]'],
  signedOutIndicators: [],
  signedOutPaths: [/^\/login/, /^\/logout/],
  limitPatterns: [
    /out of free messages/i,
    /message limit reached/i,
    /usage limit reached/i,
  ],
  downgradePatterns: [],
  maxPromptChars: 40000,
};
