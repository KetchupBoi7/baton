// Saves the newest answer from a provider page running in Baton as a test fixture.
// 1. Start Baton with the debug port:  $env:BATON_DEBUG_PORT = '9339'; npm start
// 2. Get an answer from that provider (use a harmless test prompt: the answer is committed to git).
// 3. node scripts/record-fixture.mjs <provider> "<assistant message CSS selector>"
//    e.g. node scripts/record-fixture.mjs gemini "model-response"
// The page's ids, tracking values and inline styles are removed; classes and tags are kept,
// because those are what the selectors match.
import { mkdirSync, writeFileSync } from 'node:fs';

const [, , provider, selector] = process.argv;
if (!provider || !selector) throw new Error('usage: record-fixture.mjs <provider> "<selector>"');
const port = process.env.BATON_DEBUG_PORT ?? '9339';
const hosts = {
  chatgpt: 'chatgpt.com', claude: 'claude.ai', gemini: 'gemini.google.com', deepseek: 'chat.deepseek.com',
  mistral: 'chat.mistral.ai', copilot: 'copilot', perplexity: 'perplexity.ai', grok: 'grok.com',
};
const target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json())
  .find((t) => t.type === 'page' && t.url.includes(hosts[provider] ?? provider));
if (!target) throw new Error(`No ${provider} page is open in Baton.`);

const expression = `(() => {
  const all = document.querySelectorAll(${JSON.stringify(selector)});
  const el = all[all.length - 1];
  if (!el) return null;
  const copy = el.cloneNode(true);
  const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}|[0-9a-f]{16,}|^[A-Za-z0-9_-]{20,}$/i;
  for (const n of [copy, ...copy.querySelectorAll('*')]) {
    for (const a of [...n.attributes]) {
      if (a.name === 'style' || a.name === 'jslog' || /^data-(ved|hveid|lhcontainer)$/.test(a.name) || /^_ng/.test(a.name)) n.removeAttribute(a.name);
      else if (a.name === 'id' || a.name.startsWith('data-') || a.name.startsWith('aria-')) {
        if (ID.test(a.value) || a.value.split(/\\s+/).some((v) => ID.test(v))) n.setAttribute(a.name, a.name === 'id' ? 'x' : '');
      }
    }
    if (n.tagName && n.tagName.toLowerCase() === 'svg') n.replaceChildren();
  }
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_COMMENT);
  const dead = []; for (let c = walker.nextNode(); c; c = walker.nextNode()) dead.push(c);
  dead.forEach((c) => c.remove());
  return copy.outerHTML;
})()`;

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
const html = await new Promise((resolve) => ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id === 1) resolve(m.result?.result?.value);
}));
ws.close();
if (!html) throw new Error(`Nothing on the ${provider} page matches ${selector}.`);
mkdirSync(`tests/fixtures/${provider}`, { recursive: true });
const out = `tests/fixtures/${provider}/answer.html`;
writeFileSync(out, html + '\n');
console.log(`Saved ${out} (${html.length} characters). Read it before committing.`);
