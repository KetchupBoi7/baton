# Baton

A Windows desktop app: one chat window that keeps a conversation going across the free AI chat sites
you're signed in to: ChatGPT, Claude, Gemini, DeepSeek, Le Chat, Copilot, Perplexity and Grok.
You type in the **Relay window**. Baton pastes your message into the provider's real website (running
inside the app, hidden), reads the answer back, and when that provider hits its usage limit it moves the
conversation to the next one automatically. No API keys, and no servers of ours: your chats and settings are
in one file on your computer (`%APPDATA%\Baton\relay-data.json`), and each provider's login is saved
in the app's own browser storage.

> **Terms of service.** Automating these websites may break their terms of use. Baton only drives
> pages you are already signed in to, for your own personal use. It never signs in for you, never solves
> CAPTCHAs, and never tries to get around a usage limit: when a provider says you're out, Baton stops
> using it and moves on. Use it at your own risk.

## Download
Get the Windows installer from the [Baton website](https://ketchupboi7.github.io/baton/) or the
[latest release](https://github.com/KetchupBoi7/baton/releases/latest). Windows may warn that the app isn't
code-signed: choose More info, then Run anyway.

## Run it from source
1. `npm install` (downloads Electron the first time).
2. `npm run build`, then `npm start`. (Or `npm run dev` while changing the code.)
3. In **Providers**, click **Open** next to each provider and sign in in the window that appears, then close it.
   Closing only hides it: the page keeps running in the background with your login.

**Signing in:** use email sign-in where you can. Google often blocks "Sign in with Google" inside desktop
apps ("This browser or app may not be secure"). Baton doesn't try to get around that block.

## How it works
- `src/renderer/`: the Relay window (chat, providers, settings). It talks to the app only through
  `window.relay` (`src/preload/relay.ts`).
- `src/main/`: the app's main process. `orchestrator.ts` runs each message: pick a provider, load its page,
  paste the prompt, stream the answer, and on a limit mark the provider "limited until X" and hand off to the
  next one after a countdown you can cancel. `engines.ts` owns the hidden provider windows (one saved session
  each, kept running at full speed while hidden). `store.ts` saves everything to the JSON file.
- `src/preload/engine.ts`: runs inside each provider page, isolated from the site's own scripts, and drives
  it through that provider's adapter.
- `src/adapters/<provider>/selectors.ts`: **everything site-specific, as data**.
- `src/core/handoffPrompt.ts`: builds the handoff prompt. A new provider gets the full history, or the last N
  messages in full plus shortened older ones if it's too long. A provider that was used earlier gets only
  what it missed. A reply cut off by a limit is finished by the next provider.

Text only: files and images don't carry over, and the handoff prompt says so.

## Fixing a selector
Sites change their HTML often. When one does, the provider turns **red ("broken")** in the Providers panel,
with a message like `Selector "composer" matched nothing. Fix it in src/adapters/claude/selectors.ts`.
1. Click **Open** for that provider, press Ctrl+Shift+I to open DevTools, and use the element picker on the prompt box (or send button, or an answer).
2. Find a stable attribute (`data-testid`, `aria-label`, `id`) and put it **first** in the matching list in
   `selectors.ts`. Each field is a list of fallbacks, tried in order.
3. `npm run build`, then restart the app with `npm start`.

To inspect a provider page from a script, start the app with `$env:BATON_DEBUG_PORT = '9339'; npm start`.
That opens Chromium's debugging port on 127.0.0.1 only, so tools on this computer can read the pages.
Never use it while signed in on a shared computer.

Limit detection also matches wording (`limitPatterns` plus the shared ones in `src/core/limitPatterns.ts`),
so a new banner text is a one-line regex addition.

**How far each provider is checked** (December 2026): ChatGPT is tested end to end. For Gemini, Grok,
Perplexity and Le Chat, the prompt box, send button and sign-in check were checked on the live site; their
message selectors are still drafts. Claude, DeepSeek and Copilot showed sign-in pages, so only their
sign-in check is confirmed. Each `selectors.ts` file says the same at the top.

## Building the installer and the website
- `npm run dist` builds `release/Baton-Setup.exe`. Attach it to a GitHub release with the same file name,
  so the website's download link (`releases/latest/download/Baton-Setup.exe`) always gets the newest one.
- `site/` is the download page (React + Vite, with animated text from [React Bits](https://reactbits.dev)).
  `cd site`, `npm install`, `npm run dev`. Pushing changes under `site/` to `main` publishes it to GitHub Pages.
- `node scripts/make-icon.mjs` redraws the pixel-art icon.

## Tests
- `npm test`: unit tests (prompt building, routing, limit wording, adapters on synthetic pages).
- `npm run e2e`: builds the app and runs it under Playwright against two fake provider pages
  (`tests/fake-provider/server.mjs`), covering a normal reply, handoff on a limit, a reply cut off mid-way,
  all providers limited, signed out, a broken selector, cancelling a handoff and switching by hand.
- **Recording a page fixture:** open a provider window, press Ctrl+Shift+I → Elements, right-click `<html>` →
  Copy → Copy outerHTML, and save it under `tests/fixtures/private/` (git-ignored, since it holds your chat).
  Remove anything personal before sharing it.

## Manual "force a limit" checklist
- [ ] Message in the Relay window → answer appears tagged "via ChatGPT", code blocks intact.
- [ ] **Switch provider** → your next message goes to Claude with the history; the answer appears.
- [ ] Open the ChatGPT window, Ctrl+Shift+I → Console, inject a banner:
      `document.body.insertAdjacentHTML('beforeend','<div>You\'ve reached our limit of messages per hour.</div>')`
      then send a message → a countdown appears, Claude answers. **Cancel** during the countdown sends nothing.
- [ ] Inject the banner while an answer is streaming → the partial is kept ("cut off") and Claude finishes it.
- [ ] Sign out of Claude → it shows "not signed in" and is skipped. With nothing left → "No provider can answer", your message is kept.
- [ ] Break a selector in `selectors.ts` → red status naming the key and file.
- [ ] With every provider window closed (hidden) → answers still stream.
- [ ] Quit the app mid-answer and restart → your message is kept with a Retry button.
- [ ] Long chat → older messages shortened, with a note on how many were left out.
- [ ] Relay window DevTools → Network: no requests anywhere (only provider windows talk to the internet).

## Roadmap
Check every provider's message selectors while signed in; summarize-on-handoff; local rolling summary;
import a chat started on a site; export. Later: optional API-key providers through the same adapter interface.
