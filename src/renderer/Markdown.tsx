import DOMPurify from 'dompurify';
import { marked } from 'marked';

/** Answers arrive as Markdown; render them safely. */
export function Markdown({ text }: { text: string }) {
  const html = DOMPurify.sanitize(marked.parse(text, { async: false, gfm: true, breaks: true }) as string);
  return <div class="md" dangerouslySetInnerHTML={{ __html: html }} />;
}
