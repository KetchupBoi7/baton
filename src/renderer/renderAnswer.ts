import DOMPurify from 'dompurify';
import { Marked } from 'marked';

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * Baton is text only, and the Relay window never loads anything from the internet.
 * So an image in an answer becomes its description, and one without a description
 * (such as a website's logo next to a link) is left out.
 */
const NO_LOADS = ['img', 'picture', 'source', 'video', 'audio', 'iframe', 'object', 'embed', 'link', 'style', 'form', 'input', 'button'];

const md = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    image({ text }) {
      const alt = text.trim();
      return alt ? `<span class="img-alt">[image: ${escape(alt)}]</span>` : '';
    },
  },
});

/** Answers arrive as Markdown; turn them into safe HTML. */
export function renderAnswer(text: string): string {
  const html = md.parse(text, { async: false }) as string;
  // Backstop: nothing that loads from elsewhere survives, even if it came in as raw HTML.
  return DOMPurify.sanitize(html, { FORBID_TAGS: NO_LOADS });
}

/**
 * An answer as the provider formatted it (already cleaned inside the provider page),
 * checked again here: structure, links and MathML only, nothing that loads or runs.
 */
export function renderProviderHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true, mathMl: true },
    FORBID_TAGS: NO_LOADS,
    FORBID_ATTR: ['style', 'id', 'src', 'srcset', 'action'],
  });
}
