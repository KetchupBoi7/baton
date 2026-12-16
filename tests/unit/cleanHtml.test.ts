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

describe('code drawn by a code editor (ChatGPT, Dec 2026)', () => {
  const block = () => {
    const el = document.createElement('div');
    el.innerHTML = `<p>Here:</p><div data-chatgpt-copy-code="def f():&#10;    return 1"><div data-code-block="true" data-language="python"><div class="hdr"><span>Python</span><button>Copy</button></div>
      <div class="cm-editor"><div class="cm-scroller"><div class="cm-content" contenteditable="true" role="textbox" data-language="python">
      <div class="cm-line"><span class="kw">def</span> f():</div><div class="cm-line">    <span>return</span> 1</div></div></div></div></div></div><p>Done.</p>`;
    return el;
  };

  it('shows it as a code block with its language', () => {
    const html = toCleanHtml(block());
    expect(html).toContain('<pre><div>python</div><code class="language-python">def f():\n    return 1</code></pre>');
    expect(html).not.toContain('contenteditable');
    expect(html).not.toContain('Copy');
  });

  it('hands it over as a fenced block', async () => {
    const { toMarkdown } = await import('../../src/adapters/dom');
    expect(toMarkdown(block())).toBe('Here:\n\n```python\ndef f():\n    return 1\n```\n\nDone.');
  });

  it('leaves the page itself alone', () => {
    const el = block();
    toCleanHtml(el);
    expect(el.querySelector('.cm-editor')).not.toBeNull();
  });
});

describe('pages that enforce Trusted Types (Gemini)', () => {
  it('converts to Markdown without parsing HTML strings', async () => {
    const { toMarkdown } = await import('../../src/adapters/dom');
    const el = document.createElement('div');
    el.innerHTML = '<h1>Tea</h1><ul><li>Green</li></ul><!---->';
    // On such pages, any HTML-from-a-string parsing throws.
    const impl = document.implementation;
    const orig = impl.createHTMLDocument;
    impl.createHTMLDocument = () => { throw new TypeError("requires 'TrustedHTML' assignment"); };
    try {
      expect(toMarkdown(el)).toBe('# Tea\n\n-   Green');
    } finally {
      impl.createHTMLDocument = orig;
    }
  });

  it('drops framework comments from the shown answer', () => {
    const el = document.createElement('div');
    el.innerHTML = '<p>Hi<!----></p><!---->';
    expect(toCleanHtml(el)).toBe('<p>Hi</p>');
  });
});

describe('a bare <pre> code block (DeepSeek, Dec 2026)', () => {
  const block = () => {
    const el = document.createElement('div');
    el.innerHTML = `<div class="md-code-block"><div class="banner"><div><span>python</span></div><div><div role="button">Copy</div><div role="button">Download</div></div></div><pre><span><span>print</span><span>(</span><span>'juice'</span><span>)</span></span></pre></div>`;
    return el;
  };
  it('shows it as code with its language', () => {
    expect(toCleanHtml(block())).toContain(`<pre><code class="language-python">print('juice')</code></pre>`);
  });
  it('hands it over as a fenced block, without the Copy and Download buttons', async () => {
    const { toMarkdown } = await import('../../src/adapters/dom');
    const md = toMarkdown(block());
    expect(md).toContain("```python\nprint('juice')\n```");
    expect(md).not.toMatch(/Copy|Download/);
  });
});
