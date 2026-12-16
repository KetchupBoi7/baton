// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderAnswer } from '../../src/renderer/renderAnswer';

describe('renderAnswer', () => {
  it('drops a logo with no description, keeping the link next to it', () => {
    const html = renderAnswer('Pay by card. [![](https://t0.gstatic.com/faviconV2?url=x)Auckland NZ](https://www.aucklandnz.com/)');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('gstatic');
    expect(html).toContain('>Auckland NZ</a>');
  });

  it('turns a described image into its description', () => {
    const html = renderAnswer('![Bus map of the <CBD>](https://example.com/map.png)');
    expect(html).not.toContain('<img');
    expect(html).toContain('[image: Bus map of the &lt;CBD&gt;]');
  });

  it('removes images written as raw HTML too', () => {
    expect(renderAnswer('hi <img src="https://example.com/a.png" onerror="alert(1)">')).not.toContain('<img');
  });

  it('still renders ordinary Markdown', () => {
    const html = renderAnswer('**Bus**: good\n\n- one\n- two\n\n`code`');
    expect(html).toContain('<strong>Bus</strong>');
    expect(html).toContain('<li>two</li>');
    expect(html).toContain('<code>code</code>');
  });
});
