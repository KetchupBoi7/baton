import { useEffect, useMemo, useRef } from 'preact/hooks';
import { enhanceCodeBlocks } from './codeBlocks';
import { renderAnswer, renderProviderHtml } from './renderAnswer';

/** An answer: the provider's own formatting when Baton has it, otherwise its Markdown. */
export function Markdown({ text, html, streaming = false }: { text: string; html?: string; streaming?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const out = useMemo(() => (html ? renderProviderHtml(html) : renderAnswer(text)), [text, html]);
  useEffect(() => {
    if (ref.current) enhanceCodeBlocks(ref.current, !streaming);
  }, [out, streaming]);
  return <div ref={ref} class={html ? 'md from-site' : 'md'} dangerouslySetInnerHTML={{ __html: out }} />;
}
