import { describe, expect, it } from 'vitest';
import type { Conversation, ProviderStatus, Settings, Turn } from '../../src/core/model';
import { earliestReset, nextAfter, pendingRequest, pickProvider, planPrompt } from '../../src/core/routing';

const settings: Settings = {
  order: ['chatgpt', 'claude'],
  enabled: { chatgpt: true, claude: true },
  carryTurns: 8, handoffBudget: 10000, replyTimeoutMs: 1000, autoSendDelayMs: 0, defaultCooldownMs: 3600_000,
  theme: 'system', textSize: 16, closeToTray: false, hotkey: '', notifyDone: false, startWithWindows: false,
};
const now = 1_000_000;
const t = (role: Turn['role'], text: string, extra: Partial<Turn> = {}): Turn => ({ id: text, role, text, ts: 0, ...extra });
const conv = (turns: Turn[], extra: Partial<Conversation> = {}): Conversation =>
  ({ id: 'c', title: '', createdAt: 0, updatedAt: 0, turns, sync: {}, ...extra });
const limited = (until: number): ProviderStatus => ({ state: 'limited', limitedUntil: until, checkedAt: 0 });

describe('pickProvider', () => {
  it('starts with the first in your order', () => {
    expect(pickProvider(conv([]), settings, {}, now)).toBe('chatgpt');
  });
  it('skips a limited provider, and uses it again once its limit has reset', () => {
    expect(pickProvider(conv([]), settings, { chatgpt: limited(now + 1) }, now)).toBe('claude');
    expect(pickProvider(conv([]), settings, { chatgpt: limited(now - 1) }, now)).toBe('chatgpt');
  });
  it('sticks with the provider that answered last', () => {
    expect(pickProvider(conv([], { lastProvider: 'claude' }), settings, {}, now)).toBe('claude');
  });
  it('honours "Switch now"', () => {
    expect(pickProvider(conv([], { lastProvider: 'chatgpt', preferredProvider: 'claude' }), settings, {}, now)).toBe('claude');
  });
  it('returns nothing when every provider is limited or already tried', () => {
    expect(pickProvider(conv([]), settings, { chatgpt: limited(now + 5) }, now, new Set(['claude']))).toBeUndefined();
  });
  it('skips disabled providers', () => {
    expect(pickProvider(conv([]), { ...settings, enabled: { chatgpt: false, claude: true } }, {}, now)).toBe('claude');
  });
});

describe('signed-out and broken providers', () => {
  const st = (state: 'not-signed-in' | 'broken') => ({ state, checkedAt: now });
  it('picks a signed-in provider before one whose last check said signed out', () => {
    expect(pickProvider(conv([]), settings, { chatgpt: st('not-signed-in') }, now)).toBe('claude');
    expect(pickProvider(conv([], { preferredProvider: 'chatgpt' }), settings, { chatgpt: st('broken') }, now)).toBe('claude');
  });
  it('still tries it when nothing else is left (the status may be out of date)', () => {
    expect(pickProvider(conv([]), settings, { chatgpt: st('not-signed-in') }, now, new Set(['claude']))).toBe('chatgpt');
  });
  it('"Switch provider" never picks a signed-out provider', () => {
    expect(nextAfter('chatgpt', settings, { claude: st('not-signed-in') }, now)).not.toBe('claude');
  });
});

describe('nextAfter / earliestReset', () => {
  it('wraps round the order', () => {
    expect(nextAfter('claude', settings, {}, now)).toBe('chatgpt');
    expect(nextAfter('chatgpt', settings, { claude: limited(now + 1) }, now)).toBeUndefined();
  });
  it('finds the earliest reset', () => {
    expect(earliestReset({ chatgpt: limited(now + 50), claude: limited(now + 10) }, now)).toBe(now + 10);
  });
});

describe('planPrompt', () => {
  const opts = { budget: 10000, carryTurns: 8, chatStillOpen: true };

  it('sends the first message as-is', () => {
    const plan = planPrompt(conv([t('user', 'hello')]), 'chatgpt', opts)!;
    expect(plan).toMatchObject({ newChat: true, prompt: 'hello' });
  });
  it('sends a plain follow-up to the provider that saw everything', () => {
    const c = conv([t('user', 'q1'), t('assistant', 'a1'), t('user', 'q2')], { sync: { chatgpt: { syncedTurns: 2, chatUrl: 'x' } } });
    expect(planPrompt(c, 'chatgpt', opts)).toMatchObject({ newChat: false, prompt: 'q2' });
  });
  it('hands off the whole history to a new provider', () => {
    const c = conv([t('user', 'q1'), t('assistant', 'a1'), t('user', 'q2')], { sync: { chatgpt: { syncedTurns: 2 } } });
    const plan = planPrompt(c, 'claude', opts)!;
    expect(plan.newChat).toBe(true);
    expect(plan.prompt).toContain('CONVERSATION SO FAR');
    expect(plan.prompt).toContain('User: q1');
    expect(plan.prompt.trimEnd().endsWith('q2')).toBe(true);
  });
  it('catches up a provider that missed some turns', () => {
    const c = conv(
      [t('user', 'q1'), t('assistant', 'a1'), t('user', 'q2'), t('assistant', 'a2 from claude'), t('user', 'q3')],
      { sync: { chatgpt: { syncedTurns: 2, chatUrl: 'x' } } },
    );
    const plan = planPrompt(c, 'chatgpt', opts)!;
    expect(plan.newChat).toBe(false);
    expect(plan.prompt).toContain('WHAT YOU MISSED');
    expect(plan.prompt).toContain('a2 from claude');
    expect(plan.prompt).not.toContain('User: q1');
  });
  it('starts over when the provider tab lost the chat', () => {
    const c = conv([t('user', 'q1'), t('assistant', 'a1'), t('user', 'q2')], { sync: { chatgpt: { syncedTurns: 2, chatUrl: 'x' } } });
    expect(planPrompt(c, 'chatgpt', { ...opts, chatStillOpen: false })!.prompt).toContain('CONVERSATION SO FAR');
  });
  it('asks the next provider to finish a cut-off reply', () => {
    const c = conv([t('user', 'q1'), t('assistant', 'half an ans', { partial: true, provider: 'chatgpt' })]);
    expect(pendingRequest(c)?.request.kind).toBe('continue');
    expect(planPrompt(c, 'claude', opts)!.prompt).toContain('half an ans');
  });
  it('has nothing to do when the last reply is complete', () => {
    expect(planPrompt(conv([t('user', 'q'), t('assistant', 'a')]), 'claude', opts)).toBeUndefined();
  });
});
