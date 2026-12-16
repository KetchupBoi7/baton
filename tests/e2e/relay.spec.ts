import { _electron as electron, test as base, expect, type ElectronApplication, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const FAKE = 'http://localhost:4719';

/** Each test starts the built app with the fake providers and a throwaway data folder. */
const test = base.extend<{ app: ElectronApplication; relay: Page }>({
  app: async ({}, use) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'baton-test-'));
    const app = await electron.launch({
      args: ['.'],
      env: { ...process.env, RELAY_TEST: '1', RELAY_USER_DATA: dir },
    });
    await use(app);
    // A clean quit, but never let a slow shutdown (seen on GitHub's runners) fail a test that passed.
    const proc = app.process();
    await Promise.race([app.close().catch(() => undefined), new Promise((r) => setTimeout(r, 10_000))]);
    if (proc.exitCode === null) proc.kill();
    fs.rmSync(dir, { recursive: true, force: true });
  },
  relay: async ({ app }, use) => {
    const page = await app.firstWindow();
    await page.waitForSelector('.composer textarea');
    await use(page);
  },
});

const setFake = (p: 'a' | 'b', params: Record<string, string>) =>
  fetch(`${FAKE}/set?${new URLSearchParams({ p, ...params })}`);
const received = async (p: 'a' | 'b'): Promise<string[]> => (await fetch(`${FAKE}/received/${p}`)).json();

async function send(relay: Page, text: string) {
  const box = relay.locator('.composer textarea');
  await expect(box).toBeEnabled();
  await expect(relay.locator('.composer button', { hasText: 'Send' })).toBeVisible(); // not busy
  await box.fill(text);
  await box.press('Enter');
}
const answers = (relay: Page) => relay.locator('.turn.assistant:not(.live)');

test.beforeEach(async () => {
  await fetch(`${FAKE}/reset`);
});

test('answers from the first provider', async ({ relay }) => {
  await send(relay, 'hello there');
  await expect(answers(relay).last()).toContainText('Reply 1 from A');
  await expect(answers(relay).last().locator('.via')).toHaveText('via Fake A');
  await expect(relay.locator('.chip')).toHaveText('On Fake A');
  expect(await received('a')).toEqual(['hello there']);
});

test('hands the conversation to the next provider when one hits its limit', async ({ relay }) => {
  await setFake('a', { limitAfter: '1' });
  await send(relay, 'first question');
  await expect(answers(relay).last()).toContainText('Reply 1 from A');

  await send(relay, 'second question');
  await expect(answers(relay).last()).toContainText('from B');
  await expect(answers(relay).last().locator('.via')).toHaveText('via Fake B');

  const [handoff] = await received('b');
  expect(handoff).toContain('CONVERSATION SO FAR');
  expect(handoff).toContain('User: first question');
  expect(handoff).toContain('Assistant: Reply 1 from A');
  expect(handoff.trimEnd().endsWith('second question')).toBe(true);
  await expect(relay.locator('.providers li', { hasText: 'Fake A' })).toContainText('limited');

  // The chat stays on B, with plain follow-ups.
  await send(relay, 'third question');
  await expect(answers(relay).last()).toContainText('Reply 2 from B');
  expect((await received('b'))[1]).toBe('third question');
});

test('a reply cut off mid-way is finished by the next provider', async ({ relay }) => {
  await setFake('a', { limitAfter: '0', midReply: '1' });
  await send(relay, 'write a poem');
  await expect(answers(relay).last()).toContainText('from B');
  await expect(relay.locator('.tag')).toHaveText('cut off, continued below');
  const [prompt] = await received('b');
  expect(prompt).toContain('Continue that answer from exactly where it stopped');
  expect(prompt).toContain('Reply 1 from A');
});

test('stops and keeps your message when every provider is limited', async ({ relay }) => {
  await setFake('a', { limitAfter: '0' });
  await setFake('b', { limitAfter: '0' });
  await send(relay, 'anyone there?');
  await expect(relay.locator('.notice.error')).toContainText('No provider can answer right now');
  await expect(relay.locator('.waiting button', { hasText: 'Retry' })).toBeVisible();
  await expect(relay.locator('.turn.user')).toHaveText('anyone there?');
});

test('skips a provider you are signed out of', async ({ relay }) => {
  await setFake('a', { signedOut: '1' });
  await send(relay, 'hi');
  await expect(answers(relay).last()).toContainText('Reply 1 from B');
  await expect(relay.locator('.providers li', { hasText: 'Fake A' })).toContainText('not signed in');
  expect(await received('a')).toEqual([]);
});

test('a broken selector fails loudly and is skipped', async ({ relay }) => {
  await setFake('a', { brokenComposer: '1' });
  await send(relay, 'hi');
  // The page script waits up to 15s for a prompt box before calling the page broken.
  await expect(answers(relay).last()).toContainText('Reply 1 from B', { timeout: 30_000 });
  const row = relay.locator('.providers li', { hasText: 'Fake A' });
  await expect(row).toContainText('broken');
  await expect(row).toContainText('src/adapters/fake/selectors.ts');
});

test('you can cancel a handoff during the countdown', async ({ relay }) => {
  await relay.evaluate(async () => {
    const { settings } = await window.relay.snapshot();
    await window.relay.command({ type: 'save-settings', settings: { ...settings, autoSendDelayMs: 8000 } });
  });
  await setFake('a', { limitAfter: '1' });
  await send(relay, 'one');
  await expect(answers(relay).last()).toContainText('Reply 1 from A');
  await send(relay, 'two');
  await relay.locator('.notice', { hasText: 'Switching to' }).getByRole('button', { name: 'Cancel' }).click();
  await expect(relay.locator('.notice')).toContainText('Handoff cancelled');
  expect(await received('b')).toEqual([]);
});

test('"Switch provider" sends the next message to the next provider with the history', async ({ relay }) => {
  await send(relay, 'alpha');
  await expect(answers(relay).last()).toContainText('Reply 1 from A');
  await relay.getByRole('button', { name: 'Switch provider' }).click();
  await expect(relay.locator('.notice.info')).toContainText('next message goes to Fake B');
  await send(relay, 'beta');
  await expect(answers(relay).last()).toContainText('Reply 1 from B');
  expect((await received('b'))[0]).toContain('User: alpha');
});
