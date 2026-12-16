// A tiny stand-in for an AI chat site, used by the Playwright tests.
// Two providers: /a/ and /b/. Tests control them through /set and read what
// they were sent through /received.
import http from 'node:http';

const PORT = 4719;
const fresh = () => ({ limitAfter: null, midReply: false, signedOut: false, brokenComposer: false, count: 0, received: [] });
let state = { a: fresh(), b: fresh() };

const page = (p, cfg) => `<!doctype html><html><head><meta charset="utf-8"><title>Fake ${p.toUpperCase()}</title>
<style>body{font:14px sans-serif;margin:20px}.msg{padding:6px;margin:4px 0;border-radius:6px}.user{background:#eef}.assistant{background:#efe}#banner{background:#fdd;padding:8px}</style>
</head><body>
<h1>Fake provider ${p.toUpperCase()}</h1>
<div id="messages"></div>
${cfg.signedOut
  ? '<button id="login">Log in</button>'
  : `<textarea id="${cfg.brokenComposer ? 'renamed-box' : 'composer'}" rows="4" cols="60"></textarea><button id="send">Send</button>`}
<script>
const P = ${JSON.stringify(p)};
const box = document.getElementById('composer') || document.getElementById('renamed-box');
const msgs = document.getElementById('messages');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function add(cls, text) { const d = document.createElement('div'); d.className = 'msg ' + cls; d.textContent = text; msgs.appendChild(d); return d; }
function banner() { const b = document.createElement('div'); b.id = 'banner'; b.textContent = "You've reached your message limit. Try again after 11:59 PM."; document.body.appendChild(b); }
async function send() {
  const prompt = box.value.trim();
  if (!prompt) return;
  box.value = '';
  add('user', prompt);
  const res = await fetch('/turn/' + P, { method: 'POST', body: prompt }).then((r) => r.json());
  if (res.action === 'limit') return banner();
  const stop = document.createElement('button'); stop.id = 'stop'; stop.textContent = 'Stop'; document.body.appendChild(stop);
  const a = add('assistant', '');
  const words = ('Reply ' + res.n + ' from ' + P.toUpperCase() + ': got ' + prompt.length + ' chars. All good here.').split(' ');
  const chunks = [words.slice(0, 3), words.slice(3, 6), words.slice(6)];
  for (let i = 0; i < chunks.length; i++) {
    a.textContent += (i ? ' ' : '') + chunks[i].join(' ');
    if (res.action === 'limit-mid' && i === 1) { stop.remove(); return banner(); }
    await sleep(200);
  }
  stop.remove();
}
document.getElementById('send')?.addEventListener('click', send);
</script></body></html>`;

http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const [, first, second] = url.pathname.split('/');
  const json = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };

  if ((first === 'a' || first === 'b') && req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'text/html' });
    return res.end(page(first, state[first]));
  }
  if (first === 'turn') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const s = state[second];
      s.count++;
      s.received.push(body);
      const over = s.limitAfter !== null && s.count > s.limitAfter;
      json({ n: s.count, action: over ? (s.midReply ? 'limit-mid' : 'limit') : 'reply' });
    });
    return;
  }
  if (first === 'set') {
    const s = state[url.searchParams.get('p')];
    for (const [k, v] of url.searchParams) {
      if (k === 'p') continue;
      s[k] = k === 'limitAfter' ? (v === '' ? null : Number(v)) : v === '1' || v === 'true';
    }
    return json(s);
  }
  if (first === 'reset') { state = { a: fresh(), b: fresh() }; return json({ ok: true }); }
  if (first === 'received') return json(state[second].received);
  res.writeHead(404); res.end();
}).listen(PORT, () => console.log(`fake providers on http://localhost:${PORT}`));
