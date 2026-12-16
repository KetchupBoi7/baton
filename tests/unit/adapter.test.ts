// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { BaseAdapter } from '../../src/adapters/base';
import { chatgptSelectors } from '../../src/adapters/chatgpt/selectors';
import { claudeSelectors } from '../../src/adapters/claude/selectors';

/**
 * Synthetic pages shaped like each site's markup. They test the adapter logic,
 * not whether the live selectors are still right: that needs recorded pages
 * (see README, "Recording a page fixture").
 */
const chatgptPage = (extra = '') => `
  <main>
    <div data-message-author-role="user">Explain rate limits and usage limit reached errors</div>
    <div data-message-author-role="assistant"><div class="markdown"><p>Here is <strong>code</strong>:</p>
      <pre><code class="language-js">const x = 1;\n</code></pre></div></div>
    ${extra}
    <form><div id="prompt-textarea" contenteditable="true"></div><button data-testid="send-button">Send</button></form>
  </main>`;

describe('ChatGPT adapter on a synthetic page', () => {
  const a = new BaseAdapter(chatgptSelectors);
  beforeEach(() => { document.body.innerHTML = chatgptPage(); });

  it('passes the health check', () => expect(a.healthCheck()).toEqual({ ok: true, missing: [] }));
  it('ignores limit words inside the conversation itself', () => expect(a.isLimited()).toEqual({ kind: 'ok' }));
  it('spots a limit banner outside the conversation', () => {
    document.body.innerHTML = chatgptPage("<div role='alert'>You've reached our limit of messages per hour. Please try again later.</div>");
    expect(a.isLimited().kind).toBe('hard-limit');
  });
  it('treats "will use another model" as a downgrade, not a hard limit', () => {
    document.body.innerHTML = chatgptPage("<div>You've hit the Free plan limit for GPT-4o. Responses will use another model until your limit resets after 5:12 PM.</div>");
    expect(a.isLimited().kind).toBe('downgraded');
  });
  it('spots a signed-out page', () => {
    document.body.innerHTML = chatgptPage('<button data-testid="login-button">Log in</button>');
    expect(a.isLimited().kind).toBe('not-signed-in');
  });
  it('reads the latest answer as Markdown with a fenced code block', () => {
    const md = a.latestReply()!;
    expect(md).toContain('**code**');
    expect(md).toContain('```js\nconst x = 1;\n```');
  });
  it('fails loudly when the prompt box selector breaks', () => {
    document.body.innerHTML = '<main><textarea id="something-else"></textarea></main>';
    expect(a.healthCheck()).toEqual({ ok: false, missing: ['composer'] });
  });
});

describe('Claude adapter on a synthetic page', () => {
  const a = new BaseAdapter(claudeSelectors);
  beforeEach(() => {
    document.body.innerHTML = `
      <div data-testid="user-message">hi</div>
      <div data-is-streaming="true"><div class="standard-markdown"><p>Partial answ</p></div></div>
      <fieldset><div class="ProseMirror" contenteditable="true"></div></fieldset>`;
  });
  it('knows it is still generating', () => expect(a.isGenerating()).toBe(true));
  it('reads the streaming answer', () => expect(a.latestReply()).toBe('Partial answ'));
  it('spots "out of free messages"', () => {
    document.body.insertAdjacentHTML('beforeend', '<div>You are out of free messages until 3 PM</div>');
    const l = a.isLimited();
    expect(l.kind).toBe('hard-limit');
    expect(l.kind === 'hard-limit' && l.resetsAt).toBeTypeOf('number');
  });
});
