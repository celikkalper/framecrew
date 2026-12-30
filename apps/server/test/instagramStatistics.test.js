import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { InstagramError } from '../src/instagram.js';
import { collectAccount, collectAccounts, collectStories, readEverything, startOf } from '../src/instagramStatistics.js';

/** A channels folder with the channel "a". */
const temp = () => { const root = mkdtempSync(path.join(os.tmpdir(), 'insta-')); mkdirSync(path.join(root, 'a')); return root; };
const now = () => new Date('2026-12-30T12:00:00Z');
const saved = (root) => JSON.parse(readFileSync(path.join(root, 'a', '.office', 'instagram-statistics.json'), 'utf8'));
const dayOf = (seconds) => new Date((Number(seconds) - 7 * 3600) * 1000).toISOString().slice(0, 10);
const total = (values) => ({ data: Object.entries(values).map(([name, value]) => ({ name, total_value: { value } })) });
const life = (values) => ({ data: Object.entries(values).map(([name, value]) => ({ name, values: [{ value }] })) });

/** Meta with one account. `refuse(place, fields)` may return an error for a question. */
function meta({ id = '1', followers = 250, refuse = () => null, stories = [], media } = {}) {
  const asked = [];
  const get = async (place, fields) => {
    asked.push({ place, ...fields });
    const error = refuse(place, fields);
    if (error) throw error;
    if (place === id) return { followers_count: followers, media_count: 2 };
    if (place === `${id}/insights`) {
      if (fields.metric === 'follower_count') return { data: [{ name: 'follower_count', values: [{ value: 4, end_time: '2026-12-28T08:00:00+0000' }] }] };
      if (fields.metric === 'reach') return total({ reach: 77 });
      return total({ views: Number(dayOf(fields.since).slice(-2)), reach: 5, total_interactions: 2, profile_views: 1 });
    }
    if (place === `${id}/media`) return { data: media ?? [
      { id: 'r', caption: '\nFirst line\nmore', media_type: 'VIDEO', media_product_type: 'REELS', permalink: 'https://www.instagram.com/reel/r/', timestamp: '2026-12-28T10:00:00+0000', like_count: 3, comments_count: 1 },
      { id: 'c', media_type: 'CAROUSEL_ALBUM', media_product_type: 'FEED', timestamp: '2026-10-01T10:00:00+0000', comments_count: 0 },
    ] };
    if (place === `${id}/stories`) return { data: stories };
    return life({ views: 90, reach: 60, saved: 2, shares: 1, total_interactions: 7, replies: 0, ...(fields.metric.includes('ig_reels') ? { ig_reels_avg_watch_time: 4961 } : {}) });
  };
  return { asked, open: () => ({ account: { id, username: 'bread' }, get }) };
}

test('a day runs from midnight to midnight in California, in winter and in summer', () => {
  assert.equal(startOf('2026-12-28'), Date.parse('2026-12-28T08:00:00Z') / 1000);
  assert.equal(startOf('2026-07-01'), Date.parse('2026-07-01T07:00:00Z') / 1000);
});

test('the first reading takes 90 days, the next only the newest ones', async () => {
  const root = temp();
  const first = meta();
  assert.deepEqual(await collectAccount('a', { root, now, open: first.open }), { channel: 'a', place: 'instagram', state: 'ok' });
  const file = saved(root);
  assert.equal(file.days.length, 90);
  assert.deepEqual(file.days.at(-2), { date: '2026-12-28', views: 28, reach: 5, interactions: 2, visits: 1, gained: 4 });
  assert.equal(file.days.at(-1).date, '2026-12-29', 'today is not over yet');
  assert.deepEqual([file.totals, file.reach[28]], [{ followers: 250, posts: 2 }, { now: 77, before: 77 }]);
  for (const { since, until } of first.asked) if (since) assert.ok(until - since < 30 * 86_400, 'Meta takes at most 30 days at once');
  const [reel, carousel] = file.posts;
  assert.deepEqual([reel.title, reel.kind, reel.views, reel.saved, reel.seconds, reel.likes], ['First line', 'reel', 90, 2, 5, 3]);
  assert.deepEqual([carousel.kind, carousel.likes, carousel.seconds], ['carousel', null, undefined], 'hidden likes are not zero');

  const second = meta();
  await collectAccount('a', { root, now, open: second.open });
  assert.equal(second.asked.filter(({ metric }) => metric?.startsWith('views,reach,total')).length, 3);
  assert.deepEqual(second.asked.filter(({ place }) => /^[rc]\/insights$/.test(place)).map(({ place }) => place), ['r/insights'], 'the older post is read once a week');
  assert.equal(saved(root).days.length, 90);
});

test('without the permission the followers and the posts still come', async () => {
  const root = temp();
  const { open } = meta({ refuse: (place) => (place.endsWith('/insights') ? new InstagramError('permission', '(#10) no permission') : null) });
  assert.equal((await collectAccount('a', { root, now, open })).state, 'noPermission');
  const file = saved(root);
  assert.deepEqual([file.state, file.totals.followers, file.days, file.posts.length, file.posts[0].likes, file.posts[0].views], ['noPermission', 250, [], 2, 3, undefined]);
});

test('a limit stops the reading but keeps what came before it', async () => {
  const root = temp();
  let calls = 0;
  const { open } = meta({ refuse: (place) => (place === '1/insights' && (calls += 1) > 40 ? new InstagramError('limit', 'too many calls') : null) });
  assert.deepEqual(await collectAccount('a', { root, now, open }), { channel: 'a', place: 'instagram', error: 'limit' });
  assert.equal(saved(root).days.length, 40);
  const again = meta();
  await collectAccount('a', { root, now, open: again.open });
  assert.equal(saved(root).days.length, 90);
});

test('stories stay after Meta forgot them, and one with few viewers is no missing permission', async () => {
  const root = temp();
  const story = (id) => ({ id, timestamp: `2026-12-30T0${id}:00:00+0000`, permalink: `https://www.instagram.com/stories/bread/${id}` });
  const few = (place) => (place === '2/insights' ? new InstagramError('permission', '(#10) Not enough viewers for the media to show insights') : null);
  await collectAccount('a', { root, now, open: meta({ stories: [story('3'), story('2')], refuse: few }).open });
  assert.equal(saved(root).state, 'ok');
  writeFileSync(path.join(root, 'a', 'profile.md'), 'Channel name: A\nPlatforms: Instagram');
  const connections = () => [{ slug: 'a' }, { slug: 'gone' }];
  await collectStories({ root, connections, now, open: meta({ stories: [story('2')] }).open });
  assert.deepEqual(saved(root).stories.map(({ id, views, few: none }) => [id, views, none]), [['3', 90, undefined], ['2', 90, undefined]]);
  assert.equal(saved(root).days.length, 90);

  const { channels: [shown] } = readEverything({ root, connections });
  assert.deepEqual([shown.youtube, shown.instagram.connected, shown.instagram.username, shown.instagram.numbers.totals.followers], [false, true, 'bread', 250]);
  assert.equal(JSON.stringify(shown).includes('accountId'), false);
  assert.deepEqual(await collectAccounts({ root, connections, now, open: () => null }), [{ channel: 'a', place: 'instagram', error: 'notConnected' }]);
  assert.equal(readEverything({ root, connections: () => [] }).channels[0].instagram.numbers, null, 'a connection taken away shows nothing');
});

test('another account starts anew, and a failed reading leaves the old numbers alone', async () => {
  const root = temp();
  await collectAccount('a', { root, now, open: meta().open });
  assert.equal((await collectAccount('a', { root, now, open: meta({ refuse: () => new InstagramError('token', 'x') }).open })).error, 'token');
  assert.equal(saved(root).days.length, 90);
  await collectAccount('a', { root, now, open: meta({ id: '9', followers: 7 }).open });
  assert.deepEqual(saved(root).snapshots, [{ date: '2026-12-30', followers: 7 }]);
});
