import { renderAnswer, renderProviderHtml } from './renderAnswer';

/** An answer: the provider's own formatting when Baton has it, otherwise its Markdown. */
export function Markdown({ text, html }: { text: string; html?: string }) {
  const out = html ? renderProviderHtml(html) : renderAnswer(text);
  return <div class={html ? 'md from-site' : 'md'} dangerouslySetInnerHTML={{ __html: out }} />;
}
