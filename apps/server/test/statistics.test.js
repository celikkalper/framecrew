import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { collectAll, collectChannel, readStatistics, refusal } from '../src/statistics.js';

/** A channels folder with the channel "a". */
const temp = () => { const root = mkdtempSync(path.join(os.tmpdir(), 'stats-')); mkdirSync(path.join(root, 'a')); return root; };
const connections = () => [{ slug: 'a', channelId: 'UC1' }];
/** YouTube with one channel; `analytics` answers the reports. */
function youtube({ subscribers = '100', views = '5000', analytics, id = 'UC1' }) {
  const asked = [];
  const fetchImpl = async (url) => {
    asked.push(String(url));
    const answer = (data, status = 200) => ({ ok: status < 300, status, json: async () => data });
    if (url.includes('youtubeanalytics')) return analytics ? answer(...analytics(new URL(url).searchParams)) : answer({ error: { code: 403, message: 'Request had insufficient authentication scopes.', details: [{ reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' }] } }, 403);
    if (url.includes('/channels?')) return answer({ items: [{ id, statistics: { subscriberCount: subscribers, viewCount: views, videoCount: '2' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] });
    if (url.includes('/playlistItems?')) return answer({ items: [{ contentDetails: { videoId: 'video1111' } }, { contentDetails: { videoId: 'hidden111' } }] });
    return answer({ items: [{ id: 'video1111', status: { privacyStatus: 'public' }, snippet: { title: 'One', publishedAt: '2026-12-01T10:00:00Z' }, contentDetails: { duration: 'PT12M' }, statistics: { viewCount: '900', likeCount: '40', commentCount: '3' } }, { id: 'hidden111', status: { privacyStatus: 'private' }, snippet: { title: 'Secret plan' } }] });
  };
  return { fetchImpl, asked };
}
const saved = (root) => JSON.parse(readFileSync(path.join(root, 'a', '.office', 'statistics.json'), 'utf8'));

test('with the old connection the totals are written down once a day', async () => {
  const root = temp();
  const run = (day, subscribers) => collectChannel('a', { root, connections, tokenFor: async () => 'secret', now: () => new Date(2026, 11, day, 12), fetchImpl: youtube({ subscribers }).fetchImpl });
  assert.deepEqual(await run(24, '100'), { channel: 'a', analytics: 'noPermission' });
  await run(24, '103');
  await run(25, '110');
  const file = saved(root);
  assert.deepEqual(file.snapshots.map((item) => [item.date, item.subscribers]), [['2026-12-24', 103], ['2026-12-25', 110]]);
  assert.deepEqual(file.videos, [{ id: 'video1111', title: 'One', publishedAt: '2026-12-01T10:00:00Z', short: false, views: 900, likes: 40, comments: 3 }], 'private videos stay out');
  assert.equal(JSON.stringify(file).includes('secret'), false);
});

test('with the permission the days and the best videos of each period come too', async () => {
  const root = temp();
  const analytics = (query) => [query.get('dimensions') === 'day'
    ? { columnHeaders: ['day', 'views', 'estimatedMinutesWatched', 'averageViewPercentage', 'subscribersGained', 'subscribersLost', 'likes', 'comments'].map((name) => ({ name })), rows: [['2026-12-22', 10, 50, 41.234, 3, 1, 6, 2], ['2026-12-23', 20, 90, 44, 4, 0, 0, 0]] }
    : { columnHeaders: ['video', 'views', 'estimatedMinutesWatched', 'averageViewPercentage', 'subscribersGained'].map((name) => ({ name })), rows: [['video1111', 25, 100, 40, 2]] }];
  const { fetchImpl, asked } = youtube({ analytics });
  assert.deepEqual(await collectChannel('a', { root, connections, tokenFor: async () => 't', now: () => new Date('2026-12-26T10:00:00Z'), fetchImpl }), { channel: 'a', analytics: 'ok' });
  const file = saved(root);
  assert.deepEqual(file.days[0], { date: '2026-12-22', views: 10, minutes: 50, percentage: 41.2, gained: 3, lost: 1, likes: 6, comments: 2 });
  assert.match(new URL(asked.find((url) => url.includes('dimensions=day'))).searchParams.get('metrics'), /likes,comments/);
  assert.deepEqual(Object.keys(file.best), ['7', '28', '90']);
  const week = new URL(asked.find((url) => url.includes('dimensions=video'))).searchParams;
  assert.deepEqual([week.get('startDate'), week.get('endDate')], ['2026-12-17', '2026-12-23'], 'seven days up to the last day YouTube knows');
  // The permission is lost later: the days known so far stay.
  await collectChannel('a', { root, connections, tokenFor: async () => 't', fetchImpl: youtube({}).fetchImpl });
  assert.equal(saved(root).days.length, 2); assert.equal(saved(root).analytics, 'noPermission');
});

test('revenue: read with its own permission, open where YouTube has not settled it, and "not monetized" is no error', async () => {
  const root = temp();
  const rows = (names, values) => [{ columnHeaders: names.map((name) => ({ name })), rows: values }];
  const paid = () => [{ slug: 'a', channelId: 'UC1', revenue: true }];
  const analytics = (answer) => (query) => {
    const day = query.get('dimensions') === 'day';
    if (query.get('metrics') === 'estimatedRevenue') return answer(day, query);
    return day ? rows(['day', 'views'], [['2026-12-21', 5], ['2026-12-22', 10], ['2026-12-23', 20]]) : rows(['video', 'views'], [['video1111', 25]]);
  };
  const run = (answer, connected = paid) => collectChannel('a', { root, connections: connected, tokenFor: async () => 't', fetchImpl: youtube({ analytics: analytics(answer) }).fetchImpl });
  await run((day, query) => { assert.equal(query.get('currency'), 'USD'); return day ? rows(['day', 'estimatedRevenue'], [['2026-12-22', 1.25]]) : rows(['video', 'estimatedRevenue'], [['video1111', 1.1]]); });
  assert.deepEqual(saved(root).days.map((day) => day.revenue), [0, 1.25, undefined]);
  assert.equal(saved(root).best['7'][0].revenue, 1.1); assert.equal(saved(root).revenue, 'ok');
  await run(() => [{ error: { code: 500, message: 'later' } }, 500]);
  assert.equal(saved(root).revenue, 'ok'); assert.equal(saved(root).days[1].revenue, 1.25, 'kept when YouTube is down');
  await run(() => [{ error: { code: 403, message: 'Forbidden', errors: [{ reason: 'forbidden' }] } }, 403]);
  assert.equal(saved(root).revenue, 'notMonetized'); assert.equal(saved(root).analytics, 'ok');
  await run(() => assert.fail('not asked without the permission'), connections);
  assert.equal(saved(root).revenue, 'noPermission');
});

test('another account or an error leaves the old numbers alone', async () => {
  const root = temp();
  assert.deepEqual(await collectChannel('a', { root, connections, tokenFor: async () => 't', fetchImpl: youtube({ id: 'UC9' }).fetchImpl }), { channel: 'a', error: 'otherChannel' });
  assert.deepEqual(await collectChannel('a', { root, connections: () => [] }), { channel: 'a', error: 'notConnected' });
  assert.deepEqual(await collectChannel('a', { root, connections, tokenFor: async () => { throw new Error('expired'); } }), { channel: 'a', error: 'expired' });
});

test('the reason for a refusal is told apart', () => {
  assert.equal(refusal(403, { error: { errors: [{ reason: 'accessNotConfigured' }], details: [{ reason: 'SERVICE_DISABLED' }] } }), 'apiOff');
  assert.equal(refusal(403, { error: { errors: [{ reason: 'insufficientPermissions' }] } }), 'noPermission');
  assert.equal(refusal(500, {}), 'YouTube returned 500');
});

test('the screen gets every channel folder; only folders of this office are asked for', async () => {
  const root = temp();
  mkdirSync(path.join(root, 'b'));
  writeFileSync(path.join(root, 'a', 'youtube.json'), '{"title":"Alpha"}');
  const all = () => [...connections(), { slug: 'elsewhere', channelId: 'UC2' }];
  assert.deepEqual((await collectAll({ root, connections: all, tokenFor: async () => 't', fetchImpl: youtube({}).fetchImpl })).map((item) => item.channel), ['a']);
  const { channels } = readStatistics({ root });
  assert.deepEqual(channels.map((item) => [item.name, item.connected, item.numbers?.totals.subscribers ?? null]), [['Alpha', true, 100], ['B', false, null]]);
});
