// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { toCleanHtml } from '../../src/adapters/dom';
import { renderProviderHtml } from '../../src/renderer/renderAnswer';

const answer = () => {
  const el = document.createElement('div');
  el.innerHTML = `
    <div class="markdown prose w-full">
      <h3 class="font-bold" data-start="0">Getting there</h3>
      <p style="color:red" onclick="alert(1)">Take the <strong>train</strong>. <a href="https://at.govt.nz" class="pill" target="_blank"><img src="https://t0.gstatic.com/favicon">AT</a></p>
      <ul><li><p>Bus</p></li><li>Ferry <a href="javascript:alert(1)">bad</a></li></ul>
      <pre class="overflow-visible"><div class="header"><span>python</span><button>Copy code</button></div><div class="body"><code class="hljs language-python whitespace-pre"><span class="hljs-keyword">print</span>(1)</code></div></pre>
      <p><span class="katex"><span class="katex-mathml"><math xmlns="http://www.w3.org/1998/Math/MathML" display="block"><mi>x</mi><mo>=</mo><mn>2</mn></math></span><span class="katex-html" aria-hidden="true"><span class="base">x=2</span></span></span></p>
      <table class="min-w-full"><thead><tr><th>Mode</th><th colspan="2" style="x">Cost</th></tr></thead><tbody><tr><td>Bus</td><td>$4</td><td>cheap</td></tr></tbody></table>
      <svg><path d="M0"/></svg><script>alert(1)</script>
    </div>`;
  return el;
};

describe('toCleanHtml', () => {
  const html = toCleanHtml(answer());

  it('keeps the structure the site shows', () => {
    expect(html).toContain('<h3>Getting there</h3>');
    expect(html).toContain('<strong>train</strong>');
    expect(html).toMatch(/<ul><li><p>Bus<\/p><\/li>/);
    expect(html).toContain('<th colspan="2">Cost</th>');
    expect(html).toContain('<a href="https://at.govt.nz">AT</a>');
  });

  it('keeps code with its language, and the language label', () => {
    expect(html).toContain('<code class="language-python">print(1)</code>');
    expect(html).toContain('python');
    expect(html).not.toContain('Copy code');
  });

  it('keeps maths as MathML and drops the duplicate drawn copy', () => {
    expect(html).toContain('<math');
    expect(html).toContain('display="block"');
    expect(html).not.toContain('x=2</span>');
  });

  it('drops site classes, styles, handlers, controls, images and scripts', () => {
    for (const bad of ['class="markdown', 'style=', 'onclick', 'data-start', '<img', '<svg', '<script', '<button', 'javascript:', 'target=']) {
      expect(html).not.toContain(bad);
    }
  });

  it('survives the second check in the chat window', () => {
    const shown = renderProviderHtml(html);
    expect(shown).toContain('<h3>Getting there</h3>');
    expect(shown).toContain('<math');
    expect(shown).toContain('<code class="language-python">');
  });
});

describe('renderProviderHtml', () => {
  it('removes anything that loads or runs, even if a page slipped it through', () => {
    const shown = renderProviderHtml('<p onclick="x()">hi<img src="https://e.com/a.png"><iframe src="https://e.com"></iframe><a href="javascript:x()">y</a></p>');
    expect(shown).not.toMatch(/onclick|<img|<iframe|javascript:/);
  });
});

describe('toMarkdown tables', () => {
  it('turns a table into a pipe table instead of one cell per line', async () => {
    const { toMarkdown } = await import('../../src/adapters/dom');
    const el = document.createElement('div');
    el.innerHTML = '<p>Result:</p><table><thead><tr><th>Seat</th><th>Person</th></tr></thead><tbody><tr><td>1</td><td>D</td></tr><tr><td>2</td><td>A | B</td></tr></tbody></table>';
    expect(toMarkdown(el)).toBe('Result:\n\n| Seat | Person |\n| --- | --- |\n| 1 | D |\n| 2 | A \\| B |');
  });
});
