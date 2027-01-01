import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { readEverything } from '../src/instagramStatistics.js';
import { connectTikTok, draftsAllowed, listTikTok, openTikTok, saveClient, TikTokError } from '../src/tiktok.js';
import { collectTikTok, readTikTok } from '../src/tiktokStatistics.js';
import { askForSecret } from '../src/tokenPage.js';

const temp = () => mkdtempSync(path.join(os.tmpdir(), 'tiktok-'));
const makeChannels = (...slugs) => { const root = temp(); for (const slug of slugs) mkdirSync(path.join(root, slug)); return root; };
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const good = (data) => json({ data, error: { code: 'ok', message: '' } });
const video = (id, views, publishedAt, more = {}) => ({ id, title: `Video ${id}`, create_time: Date.parse(publishedAt) / 1000, view_count: views, like_count: 2, comment_count: 1, share_count: 0, ...more });
const texts = { done: 'done', failed: 'failed' };

/** An account that answers from `videos`, two a page. */
const account = (videos, { id = 'me', followers = 10, refuse = () => null } = {}) => () => ({ account: { id, username: 'bread', name: 'Bread' }, ask: async (place, { body }) => {
  const error = refuse(place);
  if (error) throw error;
  if (place === 'user/info') return { user: { follower_count: followers, likes_count: 50, video_count: videos.length } };
  const from = body.cursor ?? 0;
  return { videos: videos.slice(from, from + 2), cursor: from + 2, has_more: from + 2 < videos.length };
} });

test('the first reading knows totals, the next ones what was won since', async () => {
  const root = makeChannels('a', 'b');
  const at = (time) => () => new Date(time);
  const old = '2026-12-01T10:00:00Z';
  assert.deepEqual(await collectTikTok('a', { root, now: at('2026-12-28T12:00:00Z'), open: account([video('1', 100, old), video('2', 50, old), video('3', 7, old)]) }), { channel: 'a', place: 'tiktok', state: 'ok' });
  let { numbers } = readTikTok('a', { root, connected: true });
  assert.deepEqual([numbers.days, numbers.totals, numbers.videos.map(({ id }) => id)], [[], { followers: 10, likes: 50, videos: 3 }, ['1', '2', '3']]);

  // 2 was deleted, 4 is new, 5 was private before: neither loses nor invents views.
  await collectTikTok('a', { root, now: at('2026-12-29T12:00:00Z'), open: account([video('1', 130, old, { like_count: 5 }), video('3', 7, old), video('4', 20, '2026-12-29T08:00:00Z'), video('5', 9000, old)], { followers: 14 }) });
  // Read again on the same day: added to it.
  await collectTikTok('a', { root, now: at('2026-12-29T18:00:00Z'), open: account([video('1', 131, old, { like_count: 5 }), video('3', 7, old), video('4', 24, '2026-12-29T08:00:00Z'), video('5', 9000, old)], { followers: 15 }) });
  ({ numbers } = readTikTok('a', { root, connected: true }));
  assert.deepEqual(numbers.days, [{ date: '2026-12-29', views: 55, likes: 5, comments: 1, shares: 0 }]);
  assert.deepEqual(numbers.snapshots.map(({ followers }) => followers), [10, 15]);
  // Kept with the channel; one that was removed meanwhile gets no new folder.
  assert.ok(existsSync(path.join(root, 'a', '.office', 'tiktok-statistics.json')));
  await collectTikTok('gone', { root, open: account([]) });
  assert.ok(!existsSync(path.join(root, 'gone')));
});

test('another account does not go on with the old numbers, and a missing permission is told', async () => {
  const root = makeChannels('a', 'b');
  await collectTikTok('a', { root, open: account([video('1', 100, '2026-12-01T10:00:00Z')]) });
  const result = await collectTikTok('a', { root, open: account([], { id: 'other', refuse: (place) => (place === 'video/list' ? new TikTokError('permission') : null) }) });
  assert.equal(result.state, 'noPermission');
  const { numbers } = readTikTok('a', { root, connected: true });
  assert.deepEqual([numbers.videos, numbers.snapshots.length, numbers.totals.followers], [[], 1, 10]);
  assert.equal('accountId' in numbers, false);
  assert.equal((await collectTikTok('a', { root, open: account([], { refuse: () => new TikTokError('token') }) })).error, 'token');
  assert.equal((await collectTikTok('b', { root, open: () => null })).error, 'notConnected');
});

test('the user signs in at TikTok and the connection is saved without being shown', async () => {
  const dir = temp();
  await assert.rejects(connectTikTok('a', { dir, texts, open: () => {} }), { reason: 'client' });
  saveClient({ key: 'key', secret: 'hush' }, dir);
  let sent;
  let page;
  const fetchImpl = async (url, init) => {
    if (url.endsWith('/oauth/token/')) { sent = Object.fromEntries(init.body); return json({ access_token: 'act', expires_in: 7200, refresh_token: 'rft', open_id: 'me', scope: 'user.info.basic,user.info.stats,video.list' }); }
    assert.equal(init.headers.authorization, 'Bearer act');
    assert.ok(!url.includes('username'), 'only what was allowed is asked');
    return good({ user: { open_id: 'me', display_name: 'Bread' } });
  };
  const open = async (url) => {
    page = new URL(url);
    const answer = (state) => fetch(`http://127.0.0.1:${port}/callback/?code=c%2A1&state=${state}`);
    assert.equal((await answer('wrong')).status, 404);
    assert.equal((await answer(page.searchParams.get('state'))).status, 200);
  };
  const port = 34551;
  const { account: found, missing } = await connectTikTok('a', { dir, texts, open, fetchImpl, port });
  assert.deepEqual([found.id, missing], ['me', ['user.info.profile', 'video.upload']]);
  assert.equal(draftsAllowed('a', dir), false);
  assert.equal(sent.code, 'c*1');
  assert.equal(page.searchParams.get('code_challenge'), createHash('sha256').update(sent.code_verifier).digest('hex'));
  assert.ok(!page.href.includes('hush'));
  assert.deepEqual(listTikTok(dir), [{ slug: 'a', account: found }]);
});

test('an old token is renewed once for all, and the new refresh token is kept', async () => {
  const dir = temp();
  saveClient({ key: 'key', secret: 'hush' }, dir);
  const file = path.join(dir, 'tiktok', 'a.json');
  mkdirSync(path.dirname(file));
  const write = (more) => writeFileSync(file, JSON.stringify({ accessToken: 'old', expiresAt: 0, refreshToken: 'r1', account: { id: 'me' }, ...more }));
  write();
  let renewed = 0;
  const fetchImpl = async (url, init) => {
    if (!url.endsWith('/oauth/token/')) return init.headers.authorization === 'Bearer new' ? good({ user: {} }) : json({ error: { code: 'access_token_invalid' } }, 401);
    renewed += 1;
    return init.body.get('refresh_token') === 'r1' ? json({ access_token: 'new', expires_in: 7200, refresh_token: 'r2' }) : json({ error: 'invalid_grant' }, 400);
  };
  const ask = () => openTikTok('a', { dir, fetchImpl }).ask('user/info', { fields: ['open_id'] });
  await Promise.all([ask(), ask()]);
  assert.deepEqual([renewed, JSON.parse(readFileSync(file, 'utf8')).refreshToken], [1, 'r2']);

  // Another program renewed it while this one asked.
  write({ refreshToken: 'gone' });
  const late = async (url, init) => { if (url.endsWith('/oauth/token/')) write({ refreshToken: 'r3', accessToken: 'new', expiresAt: Date.now() + 1e7 }); return fetchImpl(url, init); };
  await openTikTok('a', { dir, fetchImpl: late }).ask('user/info', { fields: ['open_id'] });
  write({ refreshToken: 'gone' });
  await assert.rejects(ask(), { reason: 'token' });
});

test('the screen gets a TikTok side for a connected channel and for one that names TikTok', () => {
  const root = makeChannels('a', 'b', 'c');
  writeFileSync(path.join(root, 'b', 'profile.md'), 'Platforms: YouTube, TikTok');
  const { channels } = readEverything({ root, connections: () => [], tiktoks: () => [{ slug: 'a' }] });
  assert.deepEqual(channels.map(({ tiktok }) => tiktok), [{ connected: true, username: null, numbers: null }, { connected: false, username: null, numbers: null }, null]);
});

test('the page takes the key of the app next to its secret', async () => {
  const words = { title: 't', intro: 'i', name: 'Client key', label: 'Client secret', button: 'b', safe: 's', done: () => 'saved', close: 'c', timeout: 'x', which: 'w' };
  const open = async (url) => {
    const page = await (await fetch(url)).text();
    assert.ok(page.includes('name="name"') && page.includes('type="password"'));
    const post = (name) => fetch(url, { method: 'POST', body: new URLSearchParams({ name, secret: ' hush ' }) }).then((response) => response.text());
    assert.match(await post('bad'), /not this/);
    assert.match(await post(' key '), /saved/);
  };
  const { name, secret } = await askForSecret({ open, texts: words, check: async (_value, key) => { if (key !== 'key') throw new Error('not this'); return [{ id: 'app', label: 'TikTok' }]; } });
  assert.deepEqual([name, secret], ['key', 'hush']);
});
