# Baton

A Windows desktop app: one chat window that keeps a conversation going across the free AI chat sites
you're signed in to: ChatGPT, Claude, Gemini, DeepSeek, Le Chat, Copilot, Perplexity and Grok.
You type in the **Relay window**. Baton pastes your message into the provider's real website (running
inside the app, hidden), reads the answer back, and when that provider hits its usage limit it moves the
conversation to the next one automatically. No API keys, and no servers of ours: your chats and settings are
in one file on your computer (`%APPDATA%\Baton\relay-data.json`), and each provider's login is saved
in the app's own browser storage. The only other place Baton connects to is GitHub, to check for and
download new versions of itself. That check sends nothing about you or your chats.

> **Terms of service.** Automating these websites may break their terms of use. Baton only drives
> pages you are already signed in to, for your own personal use. It never signs in for you, never solves
> CAPTCHAs, and never tries to get around a usage limit: when a provider says you're out, Baton stops
> using it and moves on. Use it at your own risk.

## Download
Get the Windows installer from the [Baton website](https://ketchupboi7.github.io/baton/) or the
[latest release](https://github.com/KetchupBoi7/baton/releases/latest). Each release includes a
`Baton-Setup.exe.sha256` file; to check your download, run
`Get-FileHash Baton-Setup.exe` in PowerShell and compare the two.

Windows may warn that the app isn't code-signed: choose More info, then Run anyway. (Signing through
SignPath Foundation is being set up; see [docs/SIGNING.md](docs/SIGNING.md).) On PCs with Smart App Control
turned on, Windows may block Baton entirely until it is signed.

Once installed, Baton updates itself. It checks GitHub for a new version at start and every few hours,
downloads it in the background, and installs it when you restart.

## Run it from source
1. `npm install` (downloads Electron the first time).
2. `npm run build`, then `npm start`. (Or `npm run dev` while changing the code.)
3. In **Providers**, click **Open** next to each provider and sign in in the window that appears, then close it.
   Closing only hides it: the page keeps running in the background with your login.

**Signing in:** use email sign-in where you can. Google often blocks "Sign in with Google" inside desktop
apps ("This browser or app may not be secure"). Baton doesn't try to get around that block.

## Using it
- **First run:** Baton lists the AIs and opens each one's real sign-in page in its own window. Sign in to at least
  two; Baton never sees your passwords.
- **Choose the AI for one message** with the menu beside Send, or leave it on Auto.
- **Edit** your last message, or **Ask again** for a new answer. Either one replaces the old answer.
- **Copy** a whole answer (as Markdown) or any code block. Code is coloured on your computer; nothing is loaded
  from the internet.
- **Chats:** search everything you've written (Ctrl+K), pin, rename, delete, and export a chat as Markdown or
  JSON to a file you choose.
- **Keyboard:** Ctrl+N new chat, Ctrl+K search, Ctrl+Shift+S switch AI, Esc stop the answer, Ctrl+, settings,
  and Ctrl+Alt+B shows Baton from any app (you can turn this off).
- **Settings:** light or dark theme, message text size, a notification when an answer finishes while Baton
  is in the background, keep running in the notification area, start with Windows.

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

**How far each provider is checked** (December 2026): ChatGPT, Gemini and DeepSeek are tested end to end
while signed in (send, stream, finish, handoff), and a real answer from each is kept in `tests/fixtures/`, so
`npm test` shows when one of those sites changes. For Grok, Perplexity and Le Chat, the prompt box, send button and
sign-in check were checked on the live site; their message selectors are still drafts. For Claude and Copilot only
the sign-in check is confirmed. Each `selectors.ts` file says the same at the top.

**Recording a page fixture:** start Baton with `BATON_DEBUG_PORT`, get an answer to a harmless test prompt, then run
`node scripts/record-fixture.mjs <provider> "<assistant message selector>"`. It saves the newest answer to
`tests/fixtures/<provider>/answer.html` with the page's ids, tracking values and styles removed. Read it before
committing, and add the provider to `tests/unit/fixtures.test.ts`.

## Building the installer and the website
- **Releasing:** bump `version` in `package.json`, commit, then push an annotated tag:
  `git tag -a v1.2.3 -m "What changed"` and `git push origin v1.2.3`. GitHub Actions
  (`.github/workflows/release.yml`) tests, builds, signs (once SignPath is set up) and publishes the release
  with `Baton-Setup.exe`, its SHA-256 and `latest.yml` (what auto-update reads). The tag message becomes the release notes.
- `npm run dist` builds the same installer locally in `release/`, for trying it out.
- The installed app has Electron's security fuses set (see `build.electronFuses` in `package.json`): it can't be run
  as plain Node, refuses changed app files, and encrypts saved sign-ins on disk.
- `site/` is the download page (React + Vite, with animated text from [React Bits](https://reactbits.dev)).
  `cd site`, `npm install`, `npm run dev`. Pushing changes under `site/` to `main` publishes it to GitHub Pages.
- `node scripts/make-icon.mjs` redraws the pixel-art icon.

## Tests
- `npm test`: unit tests (prompt building, routing, limit wording, adapters on synthetic pages).
- `npm run e2e`: builds the app and runs it under Playwright against two fake provider pages
  (`tests/fake-provider/server.mjs`), covering a normal reply, handoff on a limit, a reply cut off mid-way,
  all providers limited, signed out, a broken selector, cancelling a handoff, switching by hand, choosing the AI
  for one message, editing your last message, and searching, pinning and renaming chats.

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
import a chat started on a site; compare two AIs side by side; attach text files. Later: optional API-key providers through the same adapter interface.
