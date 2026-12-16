import { renderAnswer } from './renderAnswer';

/** Answers arrive as Markdown; render them safely. */
export function Markdown({ text }: { text: string }) {
  return <div class="md" dangerouslySetInnerHTML={{ __html: renderAnswer(text) }} />;
}
