// Finds and downloads tracks in YouTube Studio's Audio Library. It only searches and presses Download; it can do nothing else in Studio.
// Buttons are found by their ids, never by their words: Studio speaks the language of the account.
import { libraryUrl } from './musicWindow.js';

export const seconds = (text) => { const parts = /(?:(\d+):)?(\d+):(\d\d)$/.exec(String(text).trim()); return parts ? Number(parts[1] ?? 0) * 3600 + Number(parts[2]) * 60 + Number(parts[3]) : null; };

export const searchAddress = (home, words, first = 0) => {
  const query = new URLSearchParams({ page: JSON.stringify({ firstItemIndex: first, pageSize: 25 }), filter: JSON.stringify([{ name: 'LICENSE_TERMS', value: ['NO_COST'] }, { name: 'QUERY', value: words }]) });
  return `${home}/search?${query}`;
};

/** The credit a Creative Commons track needs in the description; null for the library's own licence. */
export function creditFor({ title, artist, licence }) {
  const version = /Creative Commons Attribution (\d\.\d)/i.exec(licence)?.[1];
  if (!version) return /Creative Commons/i.test(licence) ? licence : null;
  return `${title} by ${artist} is licensed under a Creative Commons Attribution ${version} license. https://creativecommons.org/licenses/by/${version}/`;
}

const problem = (reason, message) => Object.assign(new Error(message), { reason });

/** Opens an address of the library. The window stays open between commands, so a sign-in may have run out since. */
async function go(page, address) {
  await page.goto(address, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  if (/accounts\.google\.com|\/signin/.test(page.url())) throw problem('signin', `not signed in: ${new URL(page.url()).host}`);
}

/** Opens the library and returns its address, which holds the channel. */
export async function enter(page) {
  if (!/\/creator_music/.test(page.url())) await page.goto(libraryUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  await page.waitForURL(/\/creator_music|accounts\.google\.com|\/signin/, { timeout: 20_000 }).catch(() => {});
  if (!/\/creator_music/.test(page.url())) throw problem('signin', `not signed in: ${new URL(page.url()).host}`);
  return `${page.url().split('/creator_music')[0]}/creator_music`;
}

/** The rows on the screen. A search without results leaves none. */
async function readRows(page) {
  await page.locator('#download-button').first().waitFor({ timeout: 10_000 }).catch(() => {});
  return page.locator('[role=row]').evaluateAll((rows) => rows.filter((row) => row.querySelector('#download-button')).map((row) => {
    const cells = [...row.querySelectorAll('[role=cell]')].map((cell) => cell.innerText.trim());
    const link = row.querySelector('a[href*="/track/"]');
    const [title, ...artist] = (cells[1] ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
    return {
      id: link ? link.href.split('/track/')[1].split(/[?#]/)[0] : null, title, artist: artist.join(' ').replace(/\s+,/g, ','),
      about: cells.slice(2).filter((cell) => cell && !/^\d+(:\d\d)+$|BPM/.test(cell) && !cell.includes('\n')).slice(0, 1).join(''),
      bpm: Number(cells.find((cell) => /BPM/.test(cell))?.match(/\d+/)?.[0]) || null, length: cells.find((cell) => /^\d+(:\d\d)+$/.test(cell)) ?? '',
      licence: /Creative Commons[^\n]*?\d\.\d/.exec(row.querySelector('ytmus-terms-icon')?.textContent ?? '')?.[0] ?? 'YouTube Audio Library',
    };
  }));
}

const finished = (rows) => rows.map(({ length, ...row }) => ({ ...row, seconds: seconds(length), credit: creditFor(row) }));

export async function searchMusic(page, home, words) {
  // Another address first: with the same page open, Studio would keep the old rows on the screen.
  await page.goto('about:blank');
  await go(page, searchAddress(home, words));
  return finished(await readRows(page));
}

export async function searchEffects(page, home, words) {
  await page.goto('about:blank');
  await go(page, `${home}/sfx`);
  const before = (await readRows(page)).map(({ title }) => title).join('\n');
  // The first search field of the page is Studio's own; the library's stands inside the page.
  const field = page.locator('main, [role=main]').last().getByRole('searchbox');
  await field.fill(words);
  await field.press('Enter');
  for (let tries = 0; tries < 20; tries += 1) {
    await page.waitForTimeout(300);
    if ((await readRows(page)).map(({ title }) => title).join('\n') !== before) break;
  }
  await page.waitForTimeout(500);
  return finished(await readRows(page));
}

async function press(page, button, target) {
  const started = page.waitForEvent('download', { timeout: 30_000 }).catch(() => null);
  await button.click();
  const download = await started;
  if (!download) throw problem('download', 'the download did not start');
  await download.saveAs(target);
}

export async function downloadMusic(page, home, id, target) {
  await go(page, `${home}/track/${encodeURIComponent(id)}`);
  const button = page.locator('#download-button').first();
  await button.waitFor().catch(() => { throw problem('unknown', `no track ${id}`); });
  await press(page, button, target);
}

/** Effects have no address of their own: the one with exactly this name in the last search is taken. */
export async function downloadEffect(page, home, name, target) {
  const rows = await searchEffects(page, home, name);
  const at = rows.findIndex(({ title }) => title?.toLowerCase() === name.toLowerCase());
  if (at < 0) throw problem('unknown', `no effect ${name}`);
  await press(page, page.locator('[role=row]:has(#download-button)').nth(at).locator('#download-button'), target);
  return rows[at];
}

/** What a track's own page says about it. */
export async function trackAbout(page, home, id) {
  if (!/^[\w-]{6,20}$/.test(id)) throw problem('unknown', `no track ${id}`);
  await go(page, `${home}/track/${id}`);
  await page.locator('#download-button').first().waitFor().catch(() => { throw problem('unknown', `no track ${id}`); });
  const lines = (await page.locator('main, [role=main]').last().innerText()).split('\n').map((line) => line.trim()).filter(Boolean);
  return aboutTrack(lines);
}

/** The page writes the title and the artist, then "0:00" and the length, then speed, genre and mood, then the licence. */
export function aboutTrack(lines) {
  const at = lines.findIndex((line) => /^0:00/.test(line));
  const length = lines[at].replace(/^0:00\s*\/?\s*/, '') || lines[at + 1].replace(/^\/\s*/, '');
  const [title, artist] = lines.slice(Math.max(0, at - 2), at);
  const rest = lines.slice(at + 1);
  const end = rest.findIndex((line) => line.length > 40 || /Creative Commons/.test(line));
  const licence = lines.map((line) => /^Creative Commons[^\n]*\d\.\d$/.exec(line)?.[0]).find(Boolean) ?? 'YouTube Audio Library';
  return {
    title, artist, about: rest.slice(0, end < 0 ? 4 : end).filter((line) => !/BPM|^\/?\s*\d+:\d\d/.test(line)).join(', '),
    bpm: Number(rest.find((line) => /BPM/.test(line))?.match(/\d+/)?.[0]) || null, seconds: seconds(length), licence, credit: creditFor({ title, artist, licence }),
  };
}
