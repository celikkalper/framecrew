import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { listMedia } from '../src/mediaList.js';
import { OfficeHub } from '../src/officeHub.js';
import { createOfficeServer } from '../src/server.js';

const temp = () => mkdtempSync(path.join(tmpdir(), 'media-'));
const add = (root, file, seconds, content = 'x') => {
  const full = path.join(root, file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
  utimesSync(full, seconds, seconds);
};

test('the pictures, sounds and videos of a folder are listed, newest first', () => {
  const root = temp();
  const video = 'bread/videos/stale';
  add(root, `${video}/assets/01.png`, 1000);
  add(root, `${video}/audio/01.mp3`, 3000);
  add(root, `${video}/output/video.mp4`, 2000);
  add(root, `${video}/script.md`, 4000);
  add(root, `${video}/assets/empty.png`, 4000, '');
  add(root, `${video}/output/check/scenes-1.png`, 4000);
  add(root, 'bread/videos/other/assets/01.png', 5000);
  assert.deepEqual(listMedia(path.join(root, video), { root }), [
    { file: `${video}/audio/01.mp3`, kind: 'sound', at: 3_000_000 },
    { file: `${video}/output/video.mp4`, kind: 'video', at: 2_000_000 },
    { file: `${video}/assets/01.png`, kind: 'image', at: 1_000_000 },
  ]);
  assert.equal(listMedia(path.join(root, 'bread'), { root }).length, 4);
  assert.equal(listMedia(path.join(root, 'bread'), { root, most: 1 })[0].file, 'bread/videos/other/assets/01.png');
});

test('a file that is still being written waits, and nothing outside the channels is listed', () => {
  const root = temp();
  add(root, 'channels/a/assets/01.png', 1000);
  add(root, 'secret/02.png', 1000);
  const channels = path.join(root, 'channels');
  assert.equal(listMedia(path.join(channels, 'a'), { root: channels, now: 1_000_500 }).length, 0);
  assert.equal(listMedia(path.join(channels, 'a'), { root: channels, now: 1_002_000 }).length, 1);
  for (const folder of [root, path.join(root, 'secret'), channels]) assert.deepEqual(listMedia(folder, { root: channels }), []);
});

test('the screen asks for the media of a channel', async () => {
  const root = temp();
  add(root, 'bread/covers/cover-1.png', 1000);
  const server = createOfficeServer(new OfficeHub(), { configFile: path.join(temp(), 'c.json'), channelsRoot: root }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const ask = async (query) => (await fetch(`http://127.0.0.1:${server.address().port}/media-list?${query}`)).json();
  assert.equal((await ask('channel=bread')).items.length, 1);
  assert.deepEqual((await ask('channel=..')).items, []);
  assert.deepEqual((await ask('')).items, []);
  server.closeAllConnections();
  server.close();
});
