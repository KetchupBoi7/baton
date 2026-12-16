/** Wording that means "you've hit a usage limit", across providers. */
export const SHARED_LIMIT_PATTERNS: RegExp[] = [
  /usage limit (?:reached|hit)/i,
  /(?:reached|hit|exceeded) (?:your|the|our)(?: \w+)?(?: free)?(?: plan)? (?:usage |message |rate )?(?:limit|cap)/i,
  /(?:message|usage|rate) (?:limit|cap) (?:reached|exceeded)/i,
  /out of (?:free )?messages/i,
  /too many (?:requests|messages)/i,
  /try again (?:later|in \d|after|at|tomorrow)/i,
  /limit (?:will )?resets? (?:at|after|in|on)/i,
];

/** Wording that means "you still get answers, but from a weaker model". */
export const SHARED_DOWNGRADE_PATTERNS: RegExp[] = [
  /(?:will|now) use (?:another|a different|a smaller|a less capable) model/i,
  /switched (?:you )?to (?:a )?(?:smaller|lighter|mini|less capable)/i,
];

export type Match = { pattern: RegExp; text: string };

export function firstMatch(text: string, patterns: RegExp[]): Match | undefined {
  for (const pattern of patterns) if (pattern.test(text)) return { pattern, text };
  return undefined;
}

/**
 * Turns "until 3 PM", "after 5:12 PM", "at 15:00", "in 2 hours", "in 45 minutes"
 * into a timestamp. Returns undefined if no time is found.
 */
export function parseResetTime(text: string, now = new Date()): number | undefined {
  // "in 3 hours", "in 45 minutes", "in 2 hours and 15 minutes", "in 1 hr 5 min", "in 2h 30m"
  const rel = text.match(/\bin\s+(\d+)\s*(hours?|hrs?|h|minutes?|mins?|m)\b(?:\s*(?:and|,)?\s*(\d+)\s*(minutes?|mins?|m)\b)?/i);
  if (rel) {
    const first = Number(rel[1]) * (/^h/i.test(rel[2]) ? 3600_000 : 60_000);
    const extra = rel[3] ? Number(rel[3]) * 60_000 : 0;
    return now.getTime() + first + extra;
  }
  const abs = text.match(/(?:until|after|at|by)\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/i);
  if (!abs) return undefined;
  let h = Number(abs[1]);
  const m = abs[2] ? Number(abs[2]) : 0;
  const ampm = abs[3]?.toLowerCase().replace(/\./g, '');
  if (!ampm && !abs[2]) return undefined; // "at 3" alone is too vague
  if (h > 23 || m > 59) return undefined;
  if (ampm === 'pm' && h < 12) h += 12;
  if (ampm === 'am' && h === 12) h = 0;
  const t = new Date(now);
  t.setHours(h, m, 0, 0);
  if (/\btomorrow\b/i.test(text) && t.getDate() === now.getDate()) t.setDate(t.getDate() + 1);
  if (t.getTime() <= now.getTime()) t.setDate(t.getDate() + 1);
  return t.getTime();
}
