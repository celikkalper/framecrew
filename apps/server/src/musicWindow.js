// The Chrome window for YouTube Studio's Audio Library. It is the installed Chrome with a profile of its own: the user signs in there
// once, by hand, and the everyday Chrome and the Flow window stay untouched. Agents never get the window itself, only the commands of scripts/music.mjs.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { secretsDir } from './youtube.js';

export const libraryUrl = process.env.OFFICE_MUSIC_URL ?? 'https://www.youtube.com/audiolibrary?hl=en';
const profile = process.env.OFFICE_MUSIC_PROFILE ?? path.join(secretsDir, 'music-browser');
const headless = process.env.OFFICE_MUSIC_HEADLESS ? ['--headless=new'] : [];
const port = Number(process.env.OFFICE_MUSIC_PORT ?? 9344);
const address = `http://127.0.0.1:${port}`;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const chromePaths = [
  process.env.OFFICE_CHROME,
  ...[process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean).map((folder) => path.join(folder, 'Google', 'Chrome', 'Application', 'chrome.exe')),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome',
].filter(Boolean);

export async function isOpen() {
  try { return (await fetch(`${address}/json/version`, { signal: AbortSignal.timeout(1500) })).ok; } catch { return false; }
}

/** Opens the window, or joins the one that is open, and returns its page. */
export async function openWindow({ url = libraryUrl } = {}) {
  if (!(await isOpen())) {
    const chrome = chromePaths.find((file) => existsSync(file));
    if (!chrome) throw Object.assign(new Error('Chrome not found'), { reason: 'chrome' });
    mkdirSync(profile, { recursive: true });
    spawn(chrome, [`--user-data-dir=${profile}`, `--remote-debugging-port=${port}`, '--no-first-run', '--no-default-browser-check', '--lang=en-US', ...headless, url], { detached: true, stdio: 'ignore' }).unref();
    for (let tries = 0; !(await isOpen()); tries += 1) {
      if (tries > 40) throw Object.assign(new Error('Chrome did not open'), { reason: 'closed' });
      await pause(500);
    }
  }
  const browser = await chromium.connectOverCDP(address);
  const context = browser.contexts()[0];
  const page = context.pages().find((one) => /^https?:/.test(one.url())) ?? context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(15_000);
  return { browser, page };
}

/** Closes the window the way its own menu does, so that the sign-in is kept. It stays while the user has other pages open in it. */
export async function closeWindow(browser) {
  if (browser.contexts().flatMap((context) => context.pages()).filter((page) => /^https?:/.test(page.url())).length > 1) return browser.close();
  const session = await browser.newBrowserCDPSession();
  await session.send('Browser.close').catch(() => {});
  for (let tries = 0; tries < 40 && await isOpen(); tries += 1) await pause(250);
}
