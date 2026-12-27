import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { finalVideo, nameFinalVideo, titleFile } from '../src/finalVideo.js';
import { toMediaPath } from '../src/media.js';
import { readCalendar } from '../src/calendar.js';
import { createVersionStore } from '../src/versions.js';

function video() {
  const root = mkdtempSync(path.join(tmpdir(), 'final-'));
  const dir = path.join(root, 'hatch', 'videos', 'roma');
  mkdirSync(path.join(dir, 'output'), { recursive: true });
  const put = (name, text) => writeFileSync(path.join(dir, 'output', name), text);
  const title = (value) => writeFileSync(path.join(dir, 'publish.json'), JSON.stringify({ title: value }));
  const films = () => readdirSync(path.join(dir, 'output')).filter((name) => name.endsWith('.mp4')).sort();
  return { root, dir, put, title, films, text: () => readFileSync(finalVideo(dir), 'utf8') };
}

test('a title becomes a file name every computer accepts', () => {
  assert.equal(titleFile('Roma: Neden Yıkıldı? İşte "gerçek" cevap...'), 'Roma Neden Yıkıldı İşte gerçek cevap.mp4');
  assert.equal(titleFile('A/B \\ C|D<E>*'), 'AB CDE.mp4');
  assert.equal(titleFile('%50 daha hızlı #Shorts 🥚'), '%50 daha hızlı #Shorts 🥚.mp4');
  for (const bad of ['', '???', null, 'CON', 'video', 'Video-draft', '...']) assert.equal(titleFile(bad), null, String(bad));
  assert.ok(titleFile('ğ'.repeat(300)).length <= 124);
  assert.ok(titleFile('x'.repeat(300), 'y'.repeat(180)).length + 180 < 255);
  assert.doesNotMatch(titleFile('🥚'.repeat(100)), /[\ud800-\udbff]\.mp4$/);
});

test('one file under the title; a new render and a new title take its place', () => {
  const { dir, put, title, films, text } = video();
  assert.equal(nameFinalVideo(dir), null);
  put('video.mp4', 'first'); put('video-draft.mp4', 'draft');
  assert.equal(path.basename(nameFinalVideo(dir)), 'video.mp4', 'no title yet');
  title('Roma Neden Yıkıldı?');
  assert.equal(path.basename(nameFinalVideo(dir)), 'Roma Neden Yıkıldı.mp4');
  assert.deepEqual(films(), ['Roma Neden Yıkıldı.mp4', 'video-draft.mp4']);
  put('video.mp4', 'second render');
  assert.equal(text(), 'second render', 'a fresh render counts at once');
  nameFinalVideo(dir);
  assert.deepEqual([films(), text()], [['Roma Neden Yıkıldı.mp4', 'video-draft.mp4'], 'second render']);
  title('ROMA neden yıkıldı'); nameFinalVideo(dir);
  assert.deepEqual([films()[0], text()], ['ROMA neden yıkıldı.mp4', 'second render']);
  put('video.mp4', 'third'); title('Son Gün'); nameFinalVideo(dir);
  assert.deepEqual([films(), text()], [['Son Gün.mp4', 'video-draft.mp4'], 'third']);
});

test('a file of the user with the same name is kept, a copy of the video is not', () => {
  const { dir, put, title, films } = video();
  put('video.mp4', 'film'); put('Roma.mp4', 'something else'); title('Roma'); nameFinalVideo(dir); nameFinalVideo(dir);
  assert.deepEqual(films(), ['Roma (2).mp4', 'Roma.mp4']);
  const other = video();
  other.put('video.mp4', 'film'); other.put('Roma.mp4', 'film'); other.title('Roma'); nameFinalVideo(other.dir);
  assert.deepEqual(other.films(), ['Roma.mp4']);
});

test('calendar, approval cards and restore points know the named video', async () => {
  const { root, dir, put, title } = video();
  put('video.mp4', 'film'); title('Roma'); writeFileSync(path.join(dir, 'script.md'), 'one'); 
  const store = createVersionStore({ channelsDir: root, dir: path.join(root, '.v') });
  const before = await store.save(dir);
  nameFinalVideo(dir);
  assert.equal(readCalendar(root).items[0].status, 'ready');
  assert.equal(toMediaPath(path.join(dir, 'output', 'video.mp4'), root), 'hatch/videos/roma/output/Roma.mp4');
  assert.equal(toMediaPath(path.join(dir, 'output', 'video-draft.mp4'), root), null);
  assert.deepEqual(Object.keys((await store.save(dir, { reason: 'manual' })).files).sort(), ['publish.json', 'script.md']);
  await store.restore(before.id);
  assert.equal(finalVideo(dir), path.join(dir, 'output', 'Roma.mp4'));
  assert.ok(existsSync(path.join(dir, 'output', 'final-video.json')));
});
