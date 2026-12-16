// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BaseAdapter } from '../../src/adapters/base';
import { chatgptSelectors } from '../../src/adapters/chatgpt/selectors';
import { deepseekSelectors } from '../../src/adapters/deepseek/selectors';
import { geminiSelectors } from '../../src/adapters/gemini/selectors';
import type { SelectorConfig } from '../../src/adapters/types';

/**
 * Real answers recorded from each site (scripts/record-fixture.mjs, test prompts only).
 * When a site changes its page, record a new fixture and these show what broke.
 * Each prompt asked for a heading, a 3-item list, a 2x2 table and a one-line Python block.
 */
const cases: { config: SelectorConfig; heading: string; items: string[]; row: [string, string]; code: string }[] = [
  { config: chatgptSelectors, heading: 'Coffee', items: ['Espresso', 'Cappuccino', 'Latte'], row: ['Espresso', 'Italy'], code: "print('coffee')" },
  { config: geminiSelectors, heading: 'Tea', items: ['Green tea', 'Black tea', 'Oolong tea'], row: ['Matcha', 'Japan'], code: "print('tea')" },
  { config: deepseekSelectors, heading: 'Juice', items: ['Orange juice', 'Apple juice', 'Grape juice'], row: ['Orange juice', 'Orange'], code: "print('juice')" },
];

describe.each(cases)('$config.id answer recorded Dec 2026', ({ config, heading, items, row, code }) => {
  const load = () => {
    document.body.innerHTML = `<main>${readFileSync(`tests/fixtures/${config.id}/answer.html`, 'utf8')}</main>`;
    // Pretend the prompt was just sent, before this answer existed.
    const a = new BaseAdapter(config);
    (a as unknown as { assistantCountAtSend: number }).assistantCountAtSend = 0;
    return a;
  };

  it('finds the answer with the assistant message selector', () => {
    load();
    expect(document.querySelectorAll(config.assistantMessage[0]).length).toBe(1);
  });

  it('hands the answer over as clean Markdown', () => {
    const md = load().latestReply()!;
    expect(md).toMatch(new RegExp(`^# ${heading}$`, 'm'));
    for (const item of items) expect(md).toMatch(new RegExp(`^-\\s+${item}$`, 'm'));
    expect(md).toContain(`| ${row[0]} | ${row[1]} |`);
    expect(md).toContain('```python\n' + code + '\n```');
    expect(md).not.toMatch(/\b(Copy|Download|Run|said)\b/);
  });

  it('shows the answer with its structure and nothing of the site', () => {
    const html = load().latestReplyHtml()!;
    expect(html).toMatch(new RegExp(`<h1>(<span>)?${heading}`));
    expect(html).toContain('<table>');
    expect(html).toContain(`<code class="language-python">${code}`);
    expect(html).not.toMatch(/class="(?!language-)|style=|<button|<svg|data-/);
  });
});
