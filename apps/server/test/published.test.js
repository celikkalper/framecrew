import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { aboutOf, chaptersOf, nearest, readPublished, writePublished } from '../src/publishedVideos.js';
import { refreshChannel } from '../src/youtubeStatus.js';

const office = () => { const root = mkdtempSync(path.join(tmpdir(), 'published-')); mkdirSync(path.join(root, 'a')); writeFileSync(path.join(root, 'a', 'profile.md'), 'x'); return root; };
const description = `Why do hotels give breakfast away?\nHere is what it really costs.\n\n0:00 Intro\n0:42 - The waffle machine\n03:10 Who pays\n\nSubscribe for more!\nhttps://example.com/x\nSources:\nCoStar 2025\n#hotels #money`;

test('a description becomes what the video is about, without links, chapters, calls and sources', () => {
  assert.equal(aboutOf(description), 'Why do hotels give breakfast away? Here is what it really costs.');
  assert.deepEqual(chaptersOf(description), ['The waffle machine', 'Who pays']);
  assert.equal(aboutOf(`${'A sentence of words. '.repeat(40)}`, 100).length <= 100, true);
  assert.equal(aboutOf(null), '');
});

test('every video of the channel is listed, however many pages there are, and a list cut short replaces nothing', async () => {
  const root = office();
  const ids = Array.from({ length: 70 }, (_, index) => `video${String(index).padStart(6, '0')}`);
  let broken = false;
  const fetchImpl = async (url) => {
    const second = url.includes('pageToken=two');
    if (broken && second) return { ok: false, status: 500, json: async () => ({}) };
    if (url.includes('playlistItems')) return { ok: true, json: async () => ({ items: ids.slice(second ? 50 : 0, second ? 70 : 50).map((videoId) => ({ contentDetails: { videoId } })), ...(second ? {} : { nextPageToken: 'two' }) }) };
    return { ok: true, json: async () => ({ items: /id=(.*)$/.exec(url)[1].split(',').map((id) => ({ id, status: { privacyStatus: 'public' }, snippet: { title: `Title ${id}`, publishedAt: '2026-01-02T00:00:00Z', description }, statistics: { viewCount: '5' }, contentDetails: { duration: 'PT9M' } })) }) };
  };
  const options = { root, fetchImpl, connections: () => [{ slug: 'a', channelId: 'UCabcdefghijkl' }], tokenFor: async () => 't', channelsOf: async () => [{ id: 'UCabcdefghijkl' }] };
  assert.deepEqual(await refreshChannel('a', options), { channel: 'a', checked: 70 });
  assert.equal(readPublished(path.join(root, 'a')).length, 70);
  assert.equal(JSON.parse(readFileSync(path.join(root, 'a', 'youtube-videos.json'), 'utf8')).videos.length, 50);
  assert.match(readFileSync(path.join(root, 'a', 'published.md'), 'utf8'), /## Long videos \(70\)[\s\S]*About: Why do hotels[\s\S]*Chapters: The waffle machine · Who pays/);
  broken = true;
  await refreshChannel('a', options);
  assert.equal(readPublished(path.join(root, 'a')).length, 70);
});

test('the files are left alone while nothing changed', () => {
  const dir = path.join(office(), 'a');
  const videos = [{ videoId: 'x', title: 'One', privacy: 'public', about: '', chapters: [], tags: [] }];
  writePublished(dir, videos);
  const before = statSync(path.join(dir, 'published.md')).mtimeMs;
  writePublished(dir, videos);
  assert.equal(statSync(path.join(dir, 'published.md')).mtimeMs, before);
});

test('an idea finds the video that covers it, and the command also knows what is being made', () => {
  const videos = [
    { videoId: 'aaaaaaaaaaa', title: 'Why Hotels Give Away Free Breakfast', about: 'What the waffle costs.', chapters: [], tags: [], privacy: 'public', date: '2026-01-02T00:00:00Z' },
    { videoId: 'bbbbbbbbbbb', title: 'The Price of Airport Food', about: 'Rent, and who pays it.', chapters: [], tags: [], privacy: 'public' },
    { videoId: 'ccccccccccc', title: 'How Gyms Earn on Empty Rooms', about: '', chapters: [], tags: [], privacy: 'public' },
  ];
  assert.equal(nearest('The free breakfast at hotels', videos)[0].video.videoId, 'aaaaaaaaaaa');
  assert.ok(nearest('The free breakfast at hotels', videos)[0].score >= 0.6);
  assert.deepEqual(nearest('Submarine cables', videos), []);
  const root = office();
  writePublished(path.join(root, 'a'), videos);
  mkdirSync(path.join(root, 'a', 'videos', 'lighthouse-keepers'), { recursive: true });
  const run = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('../../../scripts/topics.mjs', import.meta.url)), path.join(root, 'a'), ...args], { encoding: 'utf8' });
  const answer = run('Free hotel breakfast', 'Lighthouse keepers at night');
  assert.equal(answer.status, 0, answer.stderr);
  assert.match(answer.stdout, /Why Hotels Give Away Free Breakfast \(2026-01-02\)/);
  assert.match(answer.stdout, /Lighthouse keepers/i);
  assert.equal(existsSync(path.join(root, 'a', 'youtube-videos.json')), false);
});
