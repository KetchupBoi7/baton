import { describe, expect, it } from 'vitest';
import { PromptTooLongError, buildPrompt, truncateMiddle } from '../../src/core/handoffPrompt';
import type { Turn } from '../../src/core/model';

const turn = (role: Turn['role'], text: string, i = 0): Turn => ({ id: `${role}${i}`, role, text, ts: i });
const chat = (n: number, size = 50): Turn[] =>
  Array.from({ length: n }, (_, i) => turn(i % 2 ? 'assistant' : 'user', `t${i} ` + 'x'.repeat(size), i));

describe('buildPrompt', () => {
  it('carries a short chat in full, with the latest message last', () => {
    const p = buildPrompt({ mode: 'handoff', history: chat(4), request: { kind: 'message', text: 'And now?' }, budget: 5000, carryTurns: 8 });
    expect(p.droppedTurns).toBe(0);
    expect(p.text).toContain('User: t0');
    expect(p.text).toContain('Assistant: t3');
    expect(p.text.trimEnd().endsWith('And now?')).toBe(true);
    expect(p.text).toContain("files or images from earlier weren't carried over");
  });

  it('always stays within budget and keeps the recent turns in full', () => {
    const history = chat(60, 400);
    const p = buildPrompt({ mode: 'handoff', history, request: { kind: 'message', text: 'next' }, budget: 6000, carryTurns: 6 });
    expect(p.text.length).toBeLessThanOrEqual(6000);
    for (const t of history.slice(-6)) expect(p.text).toContain(t.text);
    expect(p.droppedTurns).toBeGreaterThan(0);
    expect(p.text).toMatch(/\(\d+ earlier messages omitted\)/);
  });

  it('shortens even the recent turns when they alone are too long', () => {
    const history = chat(4, 5000);
    const p = buildPrompt({ mode: 'handoff', history, request: { kind: 'message', text: 'next' }, budget: 4000, carryTurns: 4 });
    expect(p.text.length).toBeLessThanOrEqual(4000);
    expect(p.text).toContain('characters omitted');
  });

  it('asks to finish a cut-off reply', () => {
    const p = buildPrompt({
      mode: 'handoff', history: chat(2), budget: 5000, carryTurns: 8,
      request: { kind: 'continue', userText: 'Write a poem', partial: 'Roses are red,' },
    });
    expect(p.text).toContain('Roses are red,');
    expect(p.text).toContain('Continue that answer from exactly where it stopped');
  });

  it('refuses a message longer than the budget', () => {
    expect(() =>
      buildPrompt({ mode: 'handoff', history: [], request: { kind: 'message', text: 'y'.repeat(9000) }, budget: 3000, carryTurns: 8 }),
    ).toThrow(PromptTooLongError);
  });

  it('uses catch-up wording for a chat that missed turns', () => {
    const p = buildPrompt({ mode: 'catch-up', history: chat(2), request: { kind: 'message', text: 'hi' }, budget: 5000, carryTurns: 8 });
    expect(p.text).toContain('WHAT YOU MISSED');
  });
});

describe('truncateMiddle', () => {
  it('keeps start and end within the limit', () => {
    const s = 'A'.repeat(500) + 'B'.repeat(500);
    const out = truncateMiddle(s, 300);
    expect(out.length).toBeLessThanOrEqual(300);
    expect(out.startsWith('A')).toBe(true);
    expect(out.endsWith('B')).toBe(true);
  });
});
