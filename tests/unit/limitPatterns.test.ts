import { describe, expect, it } from 'vitest';
import { SHARED_DOWNGRADE_PATTERNS, SHARED_LIMIT_PATTERNS, firstMatch, parseResetTime } from '../../src/core/limitPatterns';

describe('limit wording', () => {
  const limits = [
    "You've reached our limit of messages per hour. Please try again later.",
    "You've hit the Free plan limit for GPT-4o.",
    'You are out of free messages until 3 PM',
    'Usage limit reached — your limit will reset at 3:00 PM',
    'Too many requests in 1 hour. Try again later.',
    "You've reached your message limit.",
  ];
  it.each(limits)('spots "%s"', (text) => {
    expect(firstMatch(text, SHARED_LIMIT_PATTERNS)).toBeDefined();
  });

  const harmless = [
    'How do rate limits work in REST APIs?',
    'Set a usage cap on the credit card',
    'Message ChatGPT',
    'New chat',
  ];
  it.each(harmless)('ignores "%s"', (text) => {
    expect(firstMatch(text, SHARED_LIMIT_PATTERNS)).toBeUndefined();
  });

  it('spots a downgrade', () => {
    expect(firstMatch('Responses will use another model until your limit resets', SHARED_DOWNGRADE_PATTERNS)).toBeDefined();
  });
});

describe('parseResetTime', () => {
  const now = new Date(2026, 11, 16, 14, 0, 0); // 2pm

  it('reads "until 3 PM" as today 3pm', () => {
    expect(parseResetTime('out of free messages until 3 PM', now)).toBe(new Date(2026, 11, 16, 15, 0).getTime());
  });
  it('reads "in 2 hours and 15 minutes"', () => {
    expect(parseResetTime('Try again in 2 hours and 15 minutes', now)).toBe(now.getTime() + 135 * 60_000);
  });
  it('reads "in 1 hr 5 min" and "in 3h 30m"', () => {
    expect(parseResetTime('limit resets in 1 hr 5 min', now)).toBe(now.getTime() + 65 * 60_000);
    expect(parseResetTime('resets in 3h 30m', now)).toBe(now.getTime() + 210 * 60_000);
  });
  it('reads "tomorrow at 9 AM"', () => {
    expect(parseResetTime('You can send more messages tomorrow at 9 AM', now)).toBe(new Date(2026, 11, 17, 9, 0).getTime());
    expect(parseResetTime('Resets tomorrow at 5 PM', now)).toBe(new Date(2026, 11, 17, 17, 0).getTime());
  });
  it('does not read "in" inside other words', () => {
    expect(parseResetTime('remaining 3 messages', now)).toBeUndefined();
  });
  it('reads "after 1:30 PM" as tomorrow when already past', () => {
    expect(parseResetTime('resets after 1:30 PM', now)).toBe(new Date(2026, 11, 17, 13, 30).getTime());
  });
  it('reads 24-hour "at 18:45"', () => {
    expect(parseResetTime('reset at 18:45', now)).toBe(new Date(2026, 11, 16, 18, 45).getTime());
  });
  it('reads "in 2 hours"', () => {
    expect(parseResetTime('Try again in 2 hours', now)).toBe(now.getTime() + 2 * 3600_000);
  });
  it('returns undefined with no time', () => {
    expect(parseResetTime('Try again later', now)).toBeUndefined();
  });
});
