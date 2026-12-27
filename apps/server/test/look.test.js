import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildInputProps } from '../../render/inputProps.mjs';
import { fillColors, readLook } from '../../render/look.mjs';
import { readOverlays } from '../../render/overlays.mjs';
import { NAMED_TRANSITIONS, resolveTreatment, TRANSITIONS } from '../../render/treatment.mjs';
import { seconds, videos } from './fixtures/lookVideos.js';

const build = (video, { look = null, videoDir = path.join(os.tmpdir(), 'nowhere', 'channels', 'sea', video.folder) } = {}) => buildInputProps({
  plan: video.plan, sound: video.sound ?? {}, look, videoDir, fps: 30, stage: (file) => (file ? `job/${path.basename(path.dirname(file))}_${path.basename(file)}` : undefined), durationOf: async (file) => seconds[file] ?? 0, hasFile: () => true,
});

/** A channel folder with one video, and the files given. */
function channel(t, files = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'look-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const folder = path.join(root, 'channels', 'sea');
  const videoDir = path.join(folder, 'videos', 'one');
  mkdirSync(videoDir, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
    writeFileSync(path.join(folder, name), typeof content === 'string' ? content : JSON.stringify(content));
  }
  return { root, folder, videoDir };
}

test('without a look the render gets exactly what it got in 1.33.0', async () => {
  const before = JSON.parse(readFileSync(new URL('./fixtures/inputProps.json', import.meta.url), 'utf8'));
  for (const [index, video] of videos.entries()) assert.deepEqual(JSON.parse(JSON.stringify((await build(video)).inputProps)), before[index]);
});

test('scenes.json wins over the look of the video, and that over the look of the channel', (t) => {
  const { videoDir } = channel(t, {
    'look.json': { transition: 'page-turn', grade: 'warm', maxShotSeconds: 8.5, colors: { ink: '#101b33', accent: '#e7ab34' } },
    'videos/one/look.json': { grade: 'cool', colors: { accent: '#ff0000' } },
  });
  const look = readLook(videoDir, { look: { maxShotSeconds: 6 } });
  assert.deepEqual(look, { transition: 'page-turn', grade: 'cool', maxShotSeconds: 6, colors: { ink: '#101b33', accent: '#ff0000' } });
  assert.equal(resolveTreatment({ scenes: [{}] }, 'v', look).grade, 'cool');
  assert.equal(resolveTreatment({ grade: 'mono', scenes: [{}] }, 'v', look).grade, 'mono');
  assert.equal(readLook(channel(t).videoDir), null);
});

test('colours a look leaves open come from the palette, else they are neutral', () => {
  const colors = fillColors({ loss: '#aa0000' }, { bg: '#101010', ink: '#fafafa', accent: '#00aaff' });
  assert.deepEqual([colors.ink, colors.paper, colors.accent, colors.loss], ['#101010', '#fafafa', '#00aaff', '#aa0000']);
  for (const color of Object.values(fillColors())) assert.match(color, /^#[0-9a-f]{6}$/);
});

test('a broken look, a wrong colour, a missing file and a path outside the folder are named, not passed over', (t) => {
  const cases = [
    ['{ "grade": ', /JSON/], [{ colors: { ink: 'navy' } }, /navy/], [{ colors: { inkk: '#000000' } }, /inkk/], [{ transitoin: 'fade' }, /transitoin/], [{ transition: 'swirl' }, /swirl/],
    [{ intro: { file: 'brand/none.mp4' } }, /none\.mp4/], [{ intro: { file: '../other/intro.mp4' } }, /other/], [{ references: [path.join(os.tmpdir(), 'x.jpg')] }, /x\.jpg/], [{ fonts: { hand: { file: 'look.json' } } }, /fonts\.hand/],
  ];
  for (const [content, expected] of cases) assert.throws(() => readLook(channel(t, { 'look.json': content }).videoDir), expected);
});

test('page-turn is never picked by chance, and is used when it is named', () => {
  assert.ok(!NAMED_TRANSITIONS.some((name) => TRANSITIONS.includes(name)));
  for (let index = 0; index < 60; index += 1) for (const { transition } of resolveTreatment({ scenes: Array(9).fill({}) }, `video-${index}`).scenes) assert.notEqual(transition, 'page-turn');
  assert.equal(resolveTreatment({ scenes: [{}, { transition: 'page-turn' }] }, 'v').scenes[1].transition, 'page-turn');
  const { scenes } = resolveTreatment({ scenes: [{}, {}, { transition: 'blur' }, {}] }, 'v', { transition: 'page-turn' });
  assert.deepEqual(scenes.map(({ transition }) => transition), ['cut', 'page-turn', 'blur', 'page-turn']);
});

test('the look reaches scenes and shots; without shotTransition shots stay as they were', async () => {
  const { inputProps } = await build(videos[0], { look: { transition: 'page-turn' } });
  assert.deepEqual(inputProps.scenes.map(({ transition }) => transition), ['cut', 'blur', 'page-turn', 'page-turn', 'page-turn']);
  assert.deepEqual(inputProps.scenes[2].shots.map(({ transition }) => transition), [undefined, 'slide-up', undefined]);
  assert.match(inputProps.style.colors.accent, /^#/);
  const turned = await build(videos[0], { look: { shotTransition: 'page-turn', burnCaptions: false } });
  assert.deepEqual(turned.inputProps.scenes[2].shots.map(({ transition }) => transition), ['page-turn', 'slide-up', 'page-turn']);
  assert.equal(turned.inputProps.captions, false);
});

test('a sticker gets its time in frames and always leans the same way; a wrong one names its scene', () => {
  const read = (overlay) => readOverlays({ overlays: [overlay] }, { id: '07', fps: 30, durationInFrames: 150 });
  const sticker = { type: 'sticker', text: '$8 SHORT', sub: 'a tie', tone: 'loss', x: 72, y: 22, at: 1, seconds: 3 };
  const [made] = read(sticker);
  assert.deepEqual([made.from, made.durationInFrames, made.tone], [30, 90, 'loss']);
  assert.ok(made.tilt >= 2 && made.tilt <= 4);
  assert.deepEqual(read(sticker), read(sticker));
  assert.equal(read({ type: 'sticker', text: 'A', at: 4, seconds: 9 })[0].durationInFrames, 30);
  assert.deepEqual(readOverlays({}, { id: '1', fps: 30, durationInFrames: 9 }), []);
  for (const [wrong, expected] of [[{ type: 'poster', text: 'A' }, /07.*poster/], [{ type: 'sticker', text: ' ' }, /07.*text/], [{ type: 'sticker', text: 'A', x: 120 }, /07.*"x"/], [{ type: 'sticker', text: 'A', at: 9 }, /07.*9/], [{ type: 'sticker', text: 'A', tone: 'red' }, /07.*tone/]]) assert.throws(() => read(wrong), expected);
});
