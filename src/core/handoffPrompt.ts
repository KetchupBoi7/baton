import type { Turn } from './model';

export type PromptRequest =
  | { kind: 'message'; text: string }
  /** The previous reply was cut off; ask for it to be finished. */
  | { kind: 'continue'; userText: string; partial: string };

export interface PromptInput {
  /** handoff: a fresh chat that has seen nothing. catch-up: a chat that missed some turns. */
  mode: 'handoff' | 'catch-up';
  history: Turn[];
  request: PromptRequest;
  budget: number;
  carryTurns: number;
}

export interface BuiltPrompt {
  text: string;
  /** Older turns left out entirely. */
  droppedTurns: number;
  /** Turns shortened to fit. */
  shortenedTurns: number;
}

export class PromptTooLongError extends Error {
  constructor(public length: number, public budget: number) {
    super(`Your message is ${length} characters, more than this site's limit of ${budget}.`);
  }
}

const CONDENSED_TURN_CHARS = 280;

const HEADERS = {
  handoff:
    '[Baton handoff] This conversation started with another AI assistant and is continuing here. ' +
    'Below is the conversation so far. Keep the same context, tone and any decisions already made, ' +
    "then reply to the latest message. Don't mention this handoff unless asked. " +
    "(Text only: files or images from earlier weren't carried over.)",
  'catch-up':
    '[Baton] Since your last reply, this conversation continued with another AI assistant. ' +
    "Here is what you missed. Take it into account, then reply to the latest message. Don't mention this unless asked.",
};

export function truncateMiddle(text: string, max: number): string {
  if (text.length <= max) return text;
  const marker = (n: number) => `\n[… ${n} characters omitted …]\n`;
  const room = Math.max(0, max - marker(text.length).length);
  const head = Math.ceil(room * 0.6);
  const tail = room - head;
  return text.slice(0, head) + marker(text.length - room) + (tail > 0 ? text.slice(-tail) : '');
}

const renderTurn = (t: Turn, max = Infinity) =>
  `${t.role === 'user' ? 'User' : 'Assistant'}: ${truncateMiddle(t.text, max)}`;

function renderRequest(req: PromptRequest, partialMax = Infinity): string {
  if (req.kind === 'message') return `Latest message from the user:\n${req.text}`;
  return (
    `Latest message from the user:\n${req.userText}\n\n` +
    "The assistant's answer to it was cut off before it finished. Here is what it had written so far:\n" +
    `<<<\n${truncateMiddle(req.partial, partialMax)}\n>>>\n` +
    "Continue that answer from exactly where it stopped. Don't repeat what is already written."
  );
}

function assemble(mode: PromptInput['mode'], body: string, request: string): string {
  const title = mode === 'handoff' ? 'CONVERSATION SO FAR' : 'WHAT YOU MISSED';
  return `${HEADERS[mode]}\n\n=== ${title} ===\n${body}\n=== END ===\n\n${request}`;
}

/** Build a prompt that fits `budget`, shrinking older history first. */
export function buildPrompt(input: PromptInput): BuiltPrompt {
  const { mode, history, request, budget } = input;
  const carry = Math.max(1, input.carryTurns);

  let requestText = renderRequest(request);
  const overhead = assemble(mode, '', '').length;
  if (overhead + requestText.length > budget) {
    if (request.kind === 'message') throw new PromptTooLongError(request.text.length, budget);
    const room = budget - overhead - renderRequest({ ...request, partial: '' }).length - 50;
    requestText = renderRequest(request, Math.max(200, room));
  }
  const avail = budget - overhead - requestText.length;
  const fits = (body: string) => body.length <= avail;
  const join = (parts: string[]) => parts.join('\n\n');

  // 1. Everything in full.
  const full = join(history.map((t) => renderTurn(t)));
  if (fits(full)) return { text: assemble(mode, full, requestText), droppedTurns: 0, shortenedTurns: 0 };

  // 2. Last N turns in full, older ones condensed.
  const recent = history.slice(-carry);
  let older = history.slice(0, history.length - recent.length);
  const recentText = join(recent.map((t) => renderTurn(t)));
  const condensed = (list: Turn[]) => list.map((t) => renderTurn(t, CONDENSED_TURN_CHARS));
  const shortenedOlder = older.filter((t) => t.text.length > CONDENSED_TURN_CHARS).length;

  // 3. Drop the oldest condensed turns until it fits.
  let dropped = 0;
  while (older.length > 0) {
    const note = dropped ? [`(${dropped} earlier messages omitted)`] : [];
    const body = join([...note, ...condensed(older), recentText]);
    if (fits(body)) {
      return {
        text: assemble(mode, body, requestText),
        droppedTurns: dropped,
        shortenedTurns: older.filter((t) => t.text.length > CONDENSED_TURN_CHARS).length,
      };
    }
    older = older.slice(1);
    dropped++;
  }
  const note = dropped ? `(${dropped} earlier messages omitted)\n\n` : '';
  if (fits(note + recentText)) {
    return { text: assemble(mode, note + recentText, requestText), droppedTurns: dropped, shortenedTurns: 0 };
  }

  // 4. Even the recent turns are too long: share the room between them.
  const per = Math.max(120, Math.floor((avail - note.length) / recent.length) - 20);
  const body = note + join(recent.map((t) => renderTurn(t, per)));
  return {
    text: assemble(mode, body, requestText),
    droppedTurns: dropped,
    shortenedTurns: recent.filter((t) => t.text.length > per).length + shortenedOlder,
  };
}
