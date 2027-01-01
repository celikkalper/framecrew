import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { markVideo, readCalendar, removeIdea } from '../src/calendar.js';
import { OfficeHub } from '../src/officeHub.js';
import { createOfficeServer } from '../src/server.js';
import { refreshChannel } from '../src/youtubeStatus.js';

const now = Date.parse('2026-12-24T14:00:00Z'); // Thursday
const temp = () => mkdtempSync(path.join(tmpdir(), 'calendar-'));
const write = (file, value) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value)); };
const office = (files) => { const root = temp(); for (const [name, value] of Object.entries(files)) write(path.join(root, name), value); return root; };
const read = (root) => readCalendar(root, { now, days: 21, zone: 'Europe/Istanbul' });
const byId = (calendar, id) => calendar.items.find((item) => item.id === id);
const kinds = (calendar) => calendar.attention.map((notice) => notice.kind);
const uploaded = { videoId: 'abcdefghijk', url: 'https://youtu.be/abcdefghijk' };

test('the videos of every channel stand on one calendar with their state', () => {
  const calendar = read(office({
    'bread/profile.md': 'Channel name: Bread Lab', 'trains/profile.md': 'x',
    'bread/videos/idea-only/notes.txt': 'x',
    'bread/videos/written/script.md': 'x',
    'bread/videos/rendered/output/video.mp4': 'x',
    'bread/videos/soon/publish.json': { title: 'Soon', publishAt: '2026-12-26T14:00:00Z' }, 'bread/videos/soon/upload.json': uploaded,
    'trains/videos/later/publish.json': { title: 'Later #Shorts', publishAt: '2026-12-26T19:30:00+03:00' }, 'trains/videos/later/upload.json': uploaded,
    'trains/videos/undated/publish.json': { title: 'Undated' }, 'trains/videos/undated/upload.json': uploaded,
  }));
  assert.deepEqual(calendar.channels.map((channel) => channel.name), ['Bread Lab', 'Trains']);
  assert.deepEqual(Object.fromEntries(calendar.items.map((item) => [item.video, item.status])), { soon: 'scheduled', later: 'scheduled', 'idea-only': 'idea', written: 'production', rendered: 'ready', undated: 'uploaded' });
  assert.equal(byId(calendar, 'trains/later').at, '2026-12-26T16:30:00.000Z');
  assert.equal(byId(calendar, 'trains/later').short, true);
  assert.deepEqual(calendar.attention.filter((notice) => notice.kind === 'noDate').map((notice) => notice.id).sort(), ['bread/rendered', 'trains/undated']);
});

test('what YouTube says counts more than what the office wrote', () => {
  const video = (youtube, publishAt = '2026-12-20T16:00:00Z') => read(office({
    'a/profile.md': 'x', 'a/videos/v/publish.json': { title: 'V', publishAt }, 'a/videos/v/upload.json': uploaded, ...(youtube ? { 'a/videos/v/youtube-status.json': { videoId: uploaded.videoId, ...youtube } } : {}),
  }));
  assert.deepEqual([byId(video(null), 'a/v').status, kinds(video(null))], ['unconfirmed', ['unconfirmed', 'noRhythm']]);
  const open = byId(video({ privacy: 'public', publishedAt: '2026-12-21T09:00:00Z', views: 12 }), 'a/v');
  assert.deepEqual([open.status, open.at, open.views], ['published', '2026-12-21T09:00:00.000Z', 12]);
  assert.equal(byId(video({ privacy: 'unlisted', publishedAt: '2026-12-21T09:00:00Z' }), 'a/v').status, 'unlisted');
  const moved = byId(video({ privacy: 'private', publishAt: '2026-12-30T16:00:00Z' }), 'a/v');
  assert.deepEqual([moved.status, moved.at], ['scheduled', '2026-12-30T16:00:00.000Z']);
  assert.equal(kinds(video({ privacy: 'private' }))[0], 'notPublic');
  assert.equal(kinds(video({ missing: true }))[0], 'missing');
  assert.equal(byId(video({ privacy: 'private' }, '2026-12-30T16:00:00Z'), 'a/v').status, 'uploaded'); // the schedule was taken off in Studio
  assert.equal(byId(video({ videoId: 'another1234', privacy: 'public' }), 'a/v').status, 'unconfirmed'); // an answer about an earlier upload
});

test('planned ideas get the channel\'s time, and join the video once it exists', () => {
  const calendar = read(office({
    'a/profile.md': 'x', 'a/schedule.json': { days: ['sat'], time: '17:00', timezone: 'Europe/Istanbul' },
    'a/planned.json': [{ date: '2027-01-02', title: 'Elephant' }, { date: '2027-01-09', title: 'phoenix ' }, { date: '2027-01-03', title: 'Crow', time: '20:15', video: 'the-crow' }, { date: '2027-02-30', title: 'No such day' }, { title: 'No date' }, null],
    'a/videos/phoenix/script.md': 'x', 'a/videos/the-crow/publish.json': { title: 'A family of crows', publishAt: '2027-01-05T17:00:00Z' },
  }));
  assert.deepEqual(calendar.items.map((item) => [item.title, item.at, item.status, item.tentative ?? false]), [
    ['Elephant', '2027-01-02T14:00:00.000Z', 'idea', true],
    ['A family of crows', '2027-01-05T17:00:00.000Z', 'ready', false],
    ['Phoenix', '2027-01-09T14:00:00.000Z', 'production', true],
  ]);
  // Only the Saturday nobody uses is free.
  assert.deepEqual(calendar.slots.map((slot) => slot.at), ['2026-12-26T14:00:00.000Z']);
  assert.deepEqual(kinds(calendar), ['emptySlot']);
});

test('late, near and crowded publish days are pointed out; other channels on the same day are fine', () => {
  const calendar = read(office({
    'a/profile.md': 'x', 'b/profile.md': 'x',
    'a/planned.json': [{ date: '2026-12-20', title: 'Late' }, { date: '2026-12-26', title: 'Near' }, { date: '2027-01-10', title: 'One', time: '10:00' }, { date: '2027-01-10', title: 'Two', time: '18:00' }, { date: '2027-01-10', title: 'Clip', time: '19:00', short: true }],
    'b/planned.json': [{ date: '2027-01-10', title: 'Other channel', time: '18:00' }],
  }));
  assert.deepEqual(calendar.attention.map((notice) => [notice.kind, notice.title ?? notice.channel]), [['overdue', 'Late'], ['soon', 'Near'], ['clash', 'One'], ['noRhythm', 'a'], ['noRhythm', 'b']]);
});

test('broken files and an empty office do not stop the calendar', () => {
  assert.deepEqual(read(temp()), { channels: [], items: [], slots: [], attention: [] });
  const calendar = read(office({ 'a/planned.json': '{oops', 'a/schedule.json': { timezone: 'Mars/Base' }, 'a/videos/v/publish.json': 'not json', 'a/videos/v/upload.json': uploaded }));
  assert.equal(byId(calendar, 'a/v').status, 'uploaded');
});

test('a refresh writes what YouTube answers, and only for the right account', async () => {
  const root = office({ 'a/videos/one/upload.json': { videoId: 'one11111111' }, 'a/videos/two/upload.json': { videoId: 'two22222222' }, 'a/videos/draft/script.md': 'x', 'a/videos/odd/upload.json': { videoId: 'x&key=1' } });
  const asked = [];
  const fetchImpl = async (url) => { asked.push(url); return { ok: true, json: async () => ({ items: [{ id: 'one11111111', status: { privacyStatus: 'private', publishAt: '2026-12-26T14:00:00Z' }, snippet: { publishedAt: '2026-12-24T00:00:00Z' }, statistics: { viewCount: '0' } }] }) }; };
  const options = { root, fetchImpl, now: () => new Date(now), connections: () => [{ slug: 'a', channelId: 'UC1' }], tokenFor: async () => 'secret-token', channelsOf: async () => [{ id: 'UC1' }] };
  assert.deepEqual(await refreshChannel('a', options), { channel: 'a', checked: 2 });
  assert.match(asked[0], /id=one11111111,two22222222$/);
  const status = (name) => JSON.parse(readFileSync(path.join(root, 'a', 'videos', name, 'youtube-status.json'), 'utf8'));
  assert.deepEqual(status('one'), { videoId: 'one11111111', privacy: 'private', publishAt: '2026-12-26T14:00:00Z', views: 0, checkedAt: new Date(now).toISOString() });
  assert.equal(status('two').missing, true);
  assert.equal(existsSync(path.join(root, 'a', 'videos', 'draft', 'youtube-status.json')), false);
  const other = office({ 'a/videos/one/upload.json': { videoId: 'one11111111' } });
  assert.deepEqual(await refreshChannel('a', { ...options, root: other, channelsOf: async () => [{ id: 'UC2' }] }), { channel: 'a', error: 'otherChannel' });
  assert.deepEqual(await refreshChannel('a', { ...options, root: other, connections: () => [] }), { channel: 'a', error: 'notConnected' });
  assert.equal(existsSync(path.join(other, 'a', 'videos', 'one', 'youtube-status.json')), false);
});

test('the screen reads and refreshes the calendar through the office', async () => {
  const root = office({ 'a/profile.md': 'x', 'a/planned.json': [{ date: '2099-01-02', title: 'Far away' }] });
  let refreshes = 0;
  const refresh = async () => { refreshes += 1; await new Promise((resolve) => setTimeout(resolve, 50)); return [{ channel: 'a', checked: 0 }]; };
  const server = createOfficeServer(new OfficeHub(), { configFile: path.join(temp(), 'c.json'), channelsRoot: root, refresh }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/calendar`;
  assert.equal((await (await fetch(url)).json()).items[0].title, 'Far away');
  const answers = await Promise.all([1, 2].map(async () => (await fetch(`${url}/refresh`, { method: 'POST' })).json()));
  assert.equal(refreshes, 1);
  assert.deepEqual(answers[1].results, [{ channel: 'a', checked: 0 }]);
  assert.equal((await fetch(url, { headers: { origin: 'https://example.com' } })).status, 403);
  server.closeAllConnections();
  server.close();
});

test('the plan command writes, moves and removes a dated idea and refuses a wrong date', () => {
  const root = office({ 'a/profile.md': 'x', 'a/videos/crow/script.md': 'x' });
  const channel = path.join(root, 'a');
  const run = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('../../../scripts/schedule.mjs', import.meta.url)), args[0], channel, ...args.slice(1)], { encoding: 'utf8' });
  const planned = () => JSON.parse(readFileSync(path.join(channel, 'planned.json'), 'utf8'));
  assert.equal(run('plan', '2027-01-09', 'Elephant').status, 0);
  assert.equal(run('plan', '2027-01-02', 'Crow', '--short', '--time', '18:30', '--video', 'crow').status, 0);
  assert.deepEqual(planned(), [{ date: '2027-01-02', title: 'Crow', time: '18:30', video: 'crow', short: true }, { date: '2027-01-09', title: 'Elephant' }]);
  assert.equal(run('plan', '2027-01-16', 'elephant').status, 0);
  assert.deepEqual(planned().map((entry) => entry.date), ['2027-01-02', '2027-01-16']);
  for (const wrong of [['2027-02-30', 'X'], ['soon', 'X'], ['2027-01-01', 'X', '--time', '25:00'], ['2027-01-01', 'X', '--video', 'nope'], ['2027-01-01']]) assert.equal(run('plan', ...wrong).status, 1, wrong.join(' '));
  assert.equal(planned().length, 2);
  assert.match(run('calendar').stdout, /2027-01-16 .*elephant/);
  assert.equal(run('unplan', 'Elephant').status, 0);
  assert.equal(planned().length, 1);
});

test('videos are sorted by where they go: long, shorts, instagram, tiktok', () => {
  const root = office({
    'a/profile.md': 'x', 'a/planned.json': [{ date: '2027-01-02', title: 'Reel idea', platform: 'instagram' }, { date: '2027-01-03', title: 'Old name', video: 'crow-short-1' }],
    'a/videos/crow/script.md': 'x', 'a/videos/shorts/crow-short-1/script.md': 'x', 'a/videos/old-short-2/script.md': 'x',
    'a/videos/instagram/crow/publish.json': { title: 'Crow' }, 'a/videos/instagram/crow/posted.json': { postedAt: '2026-12-20T10:00:00Z', url: 'https://instagram.com/reel/x' }, 'a/videos/tiktok/crow/publish.json': { title: 'Crow' },
  });
  const { items } = read(root);
  assert.deepEqual(items.map((item) => [item.video, item.kind]).sort(), [['crow', 'long'], ['instagram/crow', 'instagram'], ['old-short-2', 'shorts'], ['shorts/crow-short-1', 'shorts'], ['tiktok/crow', 'tiktok'], [null, 'instagram']].sort());
  const posted = items.find((item) => item.video === 'instagram/crow');
  assert.deepEqual([posted.status, posted.at, posted.url], ['published', '2026-12-20T10:00:00.000Z', 'https://instagram.com/reel/x']);
  assert.ok(items.find((item) => item.video === 'shorts/crow-short-1').at, 'a plan that names the folder as it was before the move still finds it');
});

test('videos uploaded by hand in Studio are found among the channel\'s uploads, by title or link, each once', () => {
  const upload = (videoId, title, more) => ({ videoId, title, short: false, privacy: 'public', publishedAt: '2026-12-23T16:00:00Z', ...more });
  const { items } = read(office({
    'a/profile.md': 'x',
    'a/planned.json': [
      { date: '2026-12-23', title: 'He Screamed at a 9-Year-Old', short: true }, { date: '2026-12-26', title: 'Bottles', short: true }, { date: '2026-12-27', title: 'Not there yet' },
      { date: '2026-12-22', title: 'Renamed later', mark: { status: 'published', url: 'https://youtube.com/shorts/ddddddddddd' } }, { date: '2026-12-28', title: 'Bottles', platform: 'tiktok' },
    ],
    'a/videos/twin/publish.json': { title: 'Twin' }, 'a/videos/shorts/twin/publish.json': { title: 'Twin' },
    'a/youtube-videos.json': { checkedAt: '2026-12-24T13:00:00Z', videos: [
      upload('aaaaaaaaaaa', 'He screamed at a 9 year old! #shorts #story', { short: true, views: 40 }), upload('bbbbbbbbbbb', 'Bottles', { short: true, privacy: 'private', publishAt: '2026-12-26T20:00:00Z', publishedAt: undefined }),
      upload('ccccccccccc', 'Twin'), upload('eeeeeeeeeee', 'Twin', { short: true }), upload('ddddddddddd', 'A new name'), null,
    ] },
  }));
  const by = (title, kind) => { const item = items.find((entry) => entry.title === title && entry.kind === kind); return [item.status, item.at?.slice(0, 16), item.url, item.seen]; };
  assert.deepEqual(by('He Screamed at a 9-Year-Old', 'shorts'), ['published', '2026-12-23T16:00', 'https://youtu.be/aaaaaaaaaaa', true]);
  assert.deepEqual(by('Bottles', 'shorts'), ['scheduled', '2026-12-26T20:00', 'https://youtu.be/bbbbbbbbbbb', true]);
  assert.deepEqual(by('Renamed later', 'long'), ['published', '2026-12-23T16:00', 'https://youtu.be/ddddddddddd', true]);
  assert.deepEqual([by('Twin', 'long')[2], by('Twin', 'shorts')[2]], ['https://youtu.be/ccccccccccc', 'https://youtu.be/eeeeeeeeeee']);
  assert.deepEqual([by('Not there yet', 'long')[0], by('Bottles', 'tiktok')[0]], ['idea', 'idea']);
});

test('the user can say how a video stands; one that goes out by itself is public once its time has come', () => {
  const root = office({ 'a/profile.md': 'x', 'a/planned.json': [{ date: '2026-12-23', title: 'Past' }, { date: '2026-12-26', title: 'Next', time: '19:00' }], 'a/videos/crow/publish.json': { title: 'Crow', publishAt: '2026-12-30T16:00:00Z' }, 'a/videos/seen/upload.json': uploaded, 'a/videos/seen/youtube-status.json': { videoId: uploaded.videoId, privacy: 'private' } });
  const at = (when) => readCalendar(root, { now: Date.parse(when), days: 21, zone: 'Europe/Istanbul' });
  const status = (id, when = '2026-12-24T14:00:00Z') => { const item = byId(at(when), id); return [item.status, item.marked, item.tentative ?? false]; };
  const [past, next] = ['a/plan/2026-12-23/Past', 'a/plan/2026-12-26/Next'];
  assert.ok(kinds(at('2026-12-24T14:00:00Z')).includes('overdue'));
  assert.equal(markVideo(root, past, { status: 'published', url: 'https://youtu.be/abcdefghijk' }), true);
  assert.deepEqual([status(past), byId(at('2026-12-24T14:00:00Z'), past).url], [['published', 'published', false], 'https://youtu.be/abcdefghijk']);
  assert.equal(kinds(at('2026-12-24T14:00:00Z')).includes('overdue'), false);
  markVideo(root, next, { status: 'scheduled' });
  assert.deepEqual([status(next)[0], status(next, '2026-12-26T16:05:00Z')[0]], ['scheduled', 'published']);
  markVideo(root, 'a/crow', { status: 'scheduled' });
  assert.deepEqual([status('a/crow')[0], status('a/crow', '2026-12-31T16:05:00Z')[0]], ['scheduled', 'published']);
  for (const id of [past, next, 'a/crow']) assert.equal(markVideo(root, id, { status: null }), true);
  assert.deepEqual([status(past), status(next), status('a/crow')], [['idea', null, true], ['idea', null, true], ['ready', null, false]]);
  assert.equal(existsSync(path.join(root, 'a/videos/crow/marked.json')), false);
  assert.deepEqual([markVideo(root, 'a/seen', { status: 'published' }), markVideo(root, 'a/../../x', { status: 'published' }), markVideo(root, past, { status: 'gone' })], [true, false, false]);
});

test('a refresh also lists the channel\'s newest uploads, with and without videos of the office', async () => {
  const root = office({ 'a/planned.json': [{ date: '2026-12-23', title: 'By hand', short: true }] });
  const video = { id: 'hand1234567', status: { privacyStatus: 'public' }, snippet: { title: 'By hand', publishedAt: '2026-12-23T16:00:00Z' }, statistics: { viewCount: '7' }, contentDetails: { duration: 'PT58S' } };
  const fetchImpl = async (url) => ({ ok: true, json: async () => ({ items: url.includes('playlistItems') ? (assert.match(url, /playlistId=UUabcdefghijkl$/), [{ contentDetails: { videoId: video.id } }]) : [video] }) });
  const options = { root, fetchImpl, now: () => new Date(now), connections: () => [{ slug: 'a', channelId: 'UCabcdefghijkl' }], tokenFor: async () => 't', channelsOf: async () => [{ id: 'UCabcdefghijkl' }] };
  assert.deepEqual(await refreshChannel('a', options), { channel: 'a', checked: 1 });
  assert.deepEqual(read(root).items.map((item) => [item.status, item.views, item.seen]), [['published', 7, true]]);
});

test('the mark command and the screen write the same mark, and moving the date keeps it', async () => {
  const root = office({ 'a/profile.md': 'x', 'a/planned.json': [{ date: '2099-01-02', title: 'Far away' }] });
  const run = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('../../../scripts/schedule.mjs', import.meta.url)), args[0], path.join(root, 'a'), ...args.slice(1)], { encoding: 'utf8' });
  assert.equal(run('mark', 'far away', 'scheduled').status, 0);
  assert.equal(run('mark', 'nothing', 'scheduled').status, 1);
  assert.equal(run('plan', '2099-01-03', 'Far away').status, 0);
  const server = createOfficeServer(new OfficeHub(), { configFile: path.join(temp(), 'c.json'), channelsRoot: root }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/calendar`;
  const post = (body) => fetch(`${url}/mark`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const [item] = (await (await fetch(url)).json()).items;
  assert.deepEqual([item.status, item.at.slice(0, 7)], ['scheduled', '2099-01']);
  assert.equal((await (await post({ id: item.id, status: 'published' })).json()).items[0].status, 'published');
  assert.equal((await post({ id: 'nothing', status: 'published' })).status, 400);
  server.closeAllConnections();
  server.close();
});

const listed = (videos) => ({ checkedAt: '2026-12-24T12:00:00Z', videos });

test('uploads without a folder stand in the calendar and take their publish day', () => {
  const calendar = read(office({
    'margin/profile.md': 'x', 'margin/schedule.json': { days: ['sat'], time: '19:30', timezone: 'Europe/Istanbul' },
    'margin/youtube-videos.json': listed([
      { videoId: 'nextsaturda', privacy: 'private', publishAt: '2026-12-26T16:30:00Z', title: 'Hotel breakfast', short: false },
      { videoId: 'lastsaturda', privacy: 'public', publishedAt: '2026-12-19T16:30:25Z', title: 'Timeshare', short: false, views: 3 },
      { videoId: 'privatetest', privacy: 'private', title: 'A test', short: false },
    ]),
  }));
  assert.deepEqual(calendar.items.map((item) => [item.id, item.status, item.seen]), [['margin/youtube/lastsaturda', 'published', true], ['margin/youtube/nextsaturda', 'scheduled', true]]);
  assert.equal(calendar.slots[0].at, '2027-01-02T16:30:00.000Z');
});

test('a folder is recognised by the title in its notes, only when it is clear', () => {
  const title = 'How Did Roman Soldiers Survive Freezing Marches?';
  const video = { videoId: 'romansoldie', privacy: 'private', publishAt: '2026-12-31T18:00:00Z', title, short: false };
  const files = { 'a/profile.md': 'x', 'a/videos/roman-soldiers/script.md': `# ${title}\n`, 'a/planned.json': [{ date: '2027-01-14', title }] };
  const calendar = read(office({ ...files, 'a/youtube-videos.json': listed([video]) }));
  assert.deepEqual(calendar.items.map((item) => [item.video, item.title, item.status, item.at, item.guessed]), [['roman-soldiers', title, 'scheduled', '2026-12-31T18:00:00.000Z', true]]);
  const planned = read(office(files));
  assert.deepEqual(planned.items.map((item) => [item.video, item.title, item.status, item.tentative]), [['roman-soldiers', title, 'production', true]]);
  const other = { ...video, videoId: 'anothervide', title: 'How Did Fur Trappers Survive the Cold Alone?' };
  const unclear = read(office({ 'a/profile.md': 'x', 'a/videos/notes/publish.md': `${title}\n${other.title}\n`, 'a/youtube-videos.json': listed([video, other]) }));
  assert.equal(byId(unclear, 'a/notes').status, 'idea');
  const short = read(office({ ...files, 'a/youtube-videos.json': listed([{ ...video, short: true }]) }));
  assert.equal(byId(short, 'a/roman-soldiers').status, 'production');
});

test('an empty answer from YouTube is not taken for deleted videos', async () => {
  const root = office({ 'a/videos/v/upload.json': uploaded, 'a/videos/v/youtube-status.json': { videoId: uploaded.videoId, privacy: 'public', publishedAt: '2026-12-21T09:00:00Z' } });
  const before = readFileSync(path.join(root, 'a/videos/v/youtube-status.json'), 'utf8');
  const answer = await refreshChannel('a', { root, connections: () => [{ slug: 'a', channelId: null }], tokenFor: async () => 't', fetchImpl: async () => new Response(JSON.stringify({ items: [] })) });
  assert.deepEqual(answer, { channel: 'a', error: 'noAnswer' });
  assert.equal(readFileSync(path.join(root, 'a/videos/v/youtube-status.json'), 'utf8'), before);
  const healed = read(office({ 'a/videos/v/upload.json': uploaded, 'a/videos/v/youtube-status.json': { videoId: uploaded.videoId, missing: true }, 'a/youtube-videos.json': listed([{ videoId: uploaded.videoId, privacy: 'public', publishedAt: '2026-12-21T09:00:00Z', title: 'V', short: false }]) }));
  assert.deepEqual(healed.items.map((item) => item.status), ['published']);
});

test('without a sign-in the public pages of YouTube tell which videos are out', async () => {
  const id = 'UC1234567890';
  const root = office({
    'a/youtube.json': { channelId: id },
    'a/youtube-videos.json': { checkedAt: '2026-12-23T00:00:00.000Z', videos: [{ videoId: 'hand1111111', privacy: 'private', publishAt: '2026-12-24T10:00:00Z', title: 'By hand', short: false }, { videoId: 'later111111', privacy: 'private', publishAt: '2026-12-30T10:00:00Z', title: 'Later', short: true }] },
    ...Object.fromEntries(['feed1111111', 'late1111111', 'next1111111', 'hide1111111'].flatMap((videoId) => [[`a/videos/${videoId}/upload.json`, { videoId, url: `https://youtu.be/${videoId}` }], [`a/videos/${videoId}/youtube-status.json`, { videoId, privacy: 'private', publishAt: videoId === 'next1111111' ? '2026-12-26T14:00:00Z' : '2026-12-24T13:00:00Z', checkedAt: '2026-12-23T00:00:00.000Z' }]])),
  });
  const entry = (videoId, title, link) => `<entry><yt:videoId>${videoId}</yt:videoId><title>${title}</title><link rel="alternate" href="https://www.youtube.com/${link}"/><published>2026-12-24T13:00:02+00:00</published><media:group><media:community><media:statistics views="2"/></media:community></media:group></entry>`;
  const asked = [];
  const fetchImpl = async (url) => {
    asked.push(url);
    if (url.includes('/feeds/')) return new Response(`<feed><title>A</title>${entry('feed1111111', 'Tea &amp; snow', 'watch?v=feed1111111')}${entry('new11111111', 'New', 'shorts/new11111111')}</feed>`);
    return new Response('', { status: /late1111111|hand1111111/.test(url) ? 200 : 401 });
  };
  const options = { root, now: () => new Date(now), connections: () => [], fetchImpl };
  assert.deepEqual(await refreshChannel('a', options), { channel: 'a', checked: 4 });
  assert.equal(asked.some((url) => /next1111111|later111111/.test(url)), false);
  const calendar = readCalendar(root, { now, signedIn: new Set() });
  const states = Object.fromEntries(calendar.items.map((item) => [item.url.slice(-11), item.status]));
  assert.deepEqual(states, { feed1111111: 'published', late1111111: 'published', hand1111111: 'published', new11111111: 'published', next1111111: 'scheduled', hide1111111: 'unconfirmed', later111111: 'scheduled' });
  assert.equal(calendar.items.find((item) => item.url.endsWith('later111111')).checkedAt, '2026-12-23T00:00:00.000Z');
  assert.equal(calendar.items.find((item) => item.url.endsWith('new11111111')).short, true);
  const before = readFileSync(path.join(root, 'a/youtube-videos.json'), 'utf8');
  assert.deepEqual(await refreshChannel('a', { ...options, fetchImpl: async () => { throw new Error('offline'); } }), { channel: 'a', error: 'notConnected' });
  assert.equal(readFileSync(path.join(root, 'a/youtube-videos.json'), 'utf8'), before);
});

test('a connection that ran out still shows what is public, and says why', async () => {
  const root = office({ 'a/youtube.json': { channelId: 'UC1234567890' }, 'a/videos/v/upload.json': uploaded, 'a/videos/v/youtube-status.json': { videoId: uploaded.videoId, privacy: 'private', publishAt: '2026-12-24T13:00:00Z' } });
  const answer = await refreshChannel('a', { root, now: () => new Date(now), connections: () => [{ slug: 'a', channelId: 'UC1234567890' }], tokenFor: async () => { throw new Error('ran out'); }, fetchImpl: async (url) => new Response('', { status: url.includes('/oembed') ? 200 : 404 }) });
  assert.deepEqual(answer, { channel: 'a', error: 'ran out', checked: 1 });
  assert.deepEqual(read(root).items.map((item) => item.status), ['published']);
});

test('the user can mark any video that YouTube has not called public; a newer answer replaces the mark', () => {
  const status = (checkedAt, extra = {}) => ({ videoId: uploaded.videoId, privacy: 'private', publishAt: '2026-12-24T13:00:00.000Z', checkedAt, ...extra });
  const root = office({
    'a/videos/v/upload.json': uploaded, 'a/videos/v/youtube-status.json': status('2026-12-23T00:00:00Z'),
    'a/youtube-videos.json': { checkedAt: '2026-12-23T00:00:00Z', videos: [{ videoId: 'hand1111111', privacy: 'private', publishAt: '2026-12-24T12:00:00Z', title: 'By hand', short: false }] },
  });
  const states = () => ['a/v', 'a/youtube/hand1111111'].map((id) => { const item = byId(read(root), id); return [item.status, item.marked]; });
  assert.deepEqual(states(), [['unconfirmed', null], ['unconfirmed', null]]);
  for (const id of ['a/v', 'a/youtube/hand1111111']) assert.equal(markVideo(root, id, { status: 'published' }, new Date(now)), true);
  assert.deepEqual(states(), [['published', 'published'], ['published', 'published']]);
  for (const id of ['a/v', 'a/youtube/hand1111111']) assert.equal(markVideo(root, id, { status: null }), true);
  assert.deepEqual(states(), [['unconfirmed', null], ['unconfirmed', null]]);
  markVideo(root, 'a/v', { status: 'published' }, new Date(now));
  write(path.join(root, 'a/videos/v/youtube-status.json'), status('2026-12-24T15:00:00Z', { publishAt: '2026-12-26T13:00:00.000Z' }));
  assert.deepEqual(states()[0], ['scheduled', null]);
  write(path.join(root, 'a/videos/v/youtube-status.json'), status('2026-12-24T15:00:00Z', { privacy: 'public' }));
  assert.equal(markVideo(root, 'a/v', { status: 'published' }), false);
});

test('a channel that was connected on another computer asks to be connected again', () => {
  const root = office({ 'a/youtube.json': { channelId: 'x' }, 'b/profile.md': 'x' });
  const seen = (signedIn) => { const calendar = readCalendar(root, { now, signedIn }); return [calendar.channels.map((channel) => channel.connected), calendar.attention.filter((notice) => notice.kind === 'reconnect').map((notice) => notice.channel)]; };
  assert.deepEqual(seen(new Set()), [[false, false], ['a']]);
  assert.deepEqual(seen(new Set(['a'])), [[true, false], []]);
  assert.deepEqual(seen(null), [[true, false], []]);
});

test('an idea whose day has passed can be deleted, and nothing else', async () => {
  const plan = [
    { date: '2026-12-20', title: 'Old idea' }, { date: '2026-12-20', title: 'Old idea', platform: 'tiktok' }, { date: '2026-12-21', title: 'Begun' }, { date: '2026-12-22', title: 'Written' },
    { date: '2026-12-22', title: 'Said to be out', mark: { status: 'published' } }, { date: '2026-12-30', title: 'Next week' },
  ];
  const root = office({ 'a/profile.md': 'x', 'a/planned.json': plan, 'a/videos/begun/notes.txt': 'mine', 'a/videos/written/script.md': 'x' });
  const titles = () => JSON.parse(readFileSync(path.join(root, 'a/planned.json'), 'utf8')).map(({ title, platform }) => title + (platform ? ` ${platform}` : ''));
  const before = titles();
  for (const id of ['a/plan/2026-12-30/Next week', 'a/plan/2026-12-22/Said to be out', 'a/written', 'a/nothing', '../a', '']) assert.equal(removeIdea(root, id, now), false, id);
  assert.deepEqual(titles(), before);
  assert.equal(removeIdea(root, 'a/plan/2026-12-20/Old idea', now), true);
  assert.deepEqual(titles(), ['Old idea tiktok', 'Begun', 'Written', 'Said to be out', 'Next week']);
  assert.equal(removeIdea(root, 'a/begun', now), true);
  assert.equal(existsSync(path.join(root, 'a/videos/begun/notes.txt')), true);
  assert.deepEqual([byId(read(root), 'a/begun').at, titles().includes('Begun')], [null, false]);
});

test('the screen deletes an idea over the office\'s own address', async () => {
  const root = office({ 'a/profile.md': 'x', 'a/planned.json': [{ date: '2020-01-02', title: 'Long ago' }, { date: '2099-01-02', title: 'Far away' }] });
  const server = createOfficeServer(new OfficeHub(), { configFile: path.join(temp(), 'c.json'), channelsRoot: root }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const post = (id) => fetch(`http://127.0.0.1:${server.address().port}/calendar/remove`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) });
  const answer = await post('a/plan/2020-01-02/Long ago');
  assert.deepEqual([answer.status, (await answer.json()).items.map((item) => item.title)], [200, ['Far away']]);
  assert.equal((await post('a/plan/2099-01-02/Far away')).status, 400);
  server.close();
});
