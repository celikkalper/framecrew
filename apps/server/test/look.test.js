import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { captionLines, writeSrt } from '../../render/captions.mjs';
import { buildInputProps } from '../../render/inputProps.mjs';
import { fillColors, readLook } from '../../render/look.mjs';
import { placeMusic, together, volumeUnder } from '../../render/music.mjs';
import { overlapFindings, readingFindings, readOverlays } from '../../render/overlays.mjs';
import { sceneTimes } from '../../render/quality.mjs';
import { compareWithScript, readSrt, sceneClock, timeOf } from '../../render/speech.mjs';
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

test('captions are in the picture only when the video or the channel asks for it', async () => {
  const [{ plan: { burnCaptions, ...plan }, ...video }, short] = videos;
  assert.equal(burnCaptions, true);
  const captions = async (item, options) => (await build(item, options)).inputProps.captions;
  assert.equal(await captions({ ...video, plan }), false);
  assert.equal(await captions(short), false);
  assert.equal(await captions({ ...video, plan }, { look: { burnCaptions: true } }), true);
  assert.equal(await captions({ ...video, plan: { ...plan, burnCaptions: false } }, { look: { burnCaptions: true } }), false);
});

test('the look reaches scenes and shots; without shotTransition shots stay as they were', async () => {
  const { inputProps } = await build(videos[0], { look: { transition: 'page-turn' } });
  assert.deepEqual(inputProps.scenes.map(({ transition }) => transition), ['cut', 'blur', 'page-turn', 'page-turn', 'page-turn']);
  assert.deepEqual(inputProps.scenes[2].shots.map(({ transition }) => transition), [undefined, 'slide-up', undefined]);
  assert.match(inputProps.style.colors.accent, /^#/);
  const turned = await build(videos[0], { look: { shotTransition: 'page-turn' } });
  assert.deepEqual(turned.inputProps.scenes[2].shots.map(({ transition }) => transition), ['page-turn', 'slide-up', 'page-turn']);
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

const srt = readSrt('\uFEFF1\r\n00:00:00,500 --> 00:00:02,500\r\nOne cocktail costs\r\n\r\n2\r\n00:00:03,000 --> 00:00:05,000\r\n“twelve twenty-five”, and sixty\r\n\r\n3\r\n00:00:05,000 --> 00:00:07,000\r\nmeans six cocktails, not one.\r\n');

test('say finds the moment in the .srt, whatever the case, the punctuation and the quotes', () => {
  assert.equal(srt.length, 3);
  assert.deepEqual(timeOf('TWELVE twenty five', { cues: srt }), { at: 3, estimated: false });
  assert.equal(timeOf('one', { cues: srt }).at, 0.5);
  const second = timeOf('one', { cues: srt, nth: 2 });
  assert.ok(second.at > 6 && second.at < 7);
  // "six" is not the beginning of "sixty"
  assert.ok(timeOf('six', { cues: srt }).at > 5);
  // a phrase may run over the end of a line
  assert.equal(timeOf('costs twelve', { cues: srt }).at, 1.875);
  assert.equal(timeOf('thirteen', { cues: srt }), null);
});

test('without an .srt the moment is estimated from the text, and a missing phrase falls back to "at"', () => {
  assert.deepEqual(timeOf('cccc', { text: 'aaaa bbbb cccc dddd', spoken: 8 }), { at: 4, estimated: true });
  const notes = [];
  const clock = sceneClock({ cues: srt, note: (note) => notes.push(note) });
  assert.equal(clock({ say: 'nothing like it', at: 1.5 }), 1.5);
  assert.equal(clock({ say: 'nothing like it' }), undefined);
  assert.deepEqual(notes.map(({ kind }) => kind), ['missing', 'missing']);
  assert.deepEqual(compareWithScript(srt, 'One cocktail costs twelve twenty-five and sixty means six cocktails.'), ['not']);
});

test('a board writes its lines when they are spoken, at most six of them', () => {
  const read = (overlay) => readOverlays({ overlays: [overlay] }, { id: '02', fps: 30, durationInFrames: 240, clock: sceneClock({ cues: srt }) })[0];
  const board = read({ type: 'board', title: 'DAY 2', lines: [{ text: 'Cocktail', value: '$12.25', say: 'twelve' }, { text: 'after it' }], total: { text: 'Today', value: 6, tone: 'loss', say: 'six' } });
  assert.deepEqual(board.lines.map(({ at }) => at), [90, 105]);
  assert.ok(board.total.at > 150);
  assert.equal(board.total.value, '6');
  assert.throws(() => read({ type: 'board', lines: Array(7).fill({ text: 'a' }) }), /6/);
  assert.throws(() => read({ type: 'counter', label: 'DRINKS', from: 1, to: 2 }), /goal/);
  assert.equal(readOverlays({ overlays: [{ type: 'source', text: 'Menu' }] }, { id: '1', fps: 30, durationInFrames: 90, sourceLabel: 'Kaynak' })[0].text, 'Kaynak: Menu');
});

test('writing that is gone too soon and pieces that cover each other are reported', () => {
  const overlays = readOverlays({ overlays: [{ type: 'sticker', text: 'one two three four', seconds: 1 }, { type: 'sticker', text: 'five', at: 0.5 }, { type: 'sticker', text: 'six', at: 3 }] }, { id: '01', fps: 30, durationInFrames: 150 });
  const scenes = [{ id: '01', overlays }];
  assert.deepEqual(readingFindings(scenes, 30).map(({ id, level }) => [id, level]), [['overlay', 'WARN']]);
  const box = (index, left) => ({ scene: '01', index, left, top: 0, right: left + 100, bottom: 100 });
  const found = overlapFindings(scenes, [box(0, 0), box(1, 50), box(2, 60)], 30);
  assert.equal(found.length, 2);
  assert.equal(overlapFindings(scenes, [box(0, 0), box(1, 200), box(2, 0)], 30).length, 0);
});

test('the closer framing and the held last picture reach the render in frames; going too far is a failure', async () => {
  const video = { folder: 'videos/x', plan: { scenes: [
    { id: 1, visual: 'assets/01.png', durationInSeconds: 8, text: 'aaaa bbbb', reframe: { say: 'bbbb', x: 64, y: 38, scale: 1.45 } },
    { id: 2, visual: 'assets/02.mp4', durationInSeconds: 8, hold: 3 },
    { id: 3, visual: 'assets/03.png', durationInSeconds: 6, reframe: { at: 2, scale: 2 } },
    { id: 4, visual: 'assets/02.mp4', durationInSeconds: 8, hold: 5 }] } };
  const { inputProps: { scenes }, findings } = await build(video);
  assert.deepEqual(scenes[0].reframe, { from: 120, x: 64, y: 38, scale: 1.45 });
  assert.equal(scenes[1].holdFrom, 178);
  assert.equal(scenes[1].playbackRate, undefined);
  assert.equal(scenes[2].reframe.scale, 1.6);
  assert.deepEqual(findings.filter(({ level }) => level === 'FAIL').map(({ id, scene }) => [id, scene]), [['look', '03'], ['look', '04']]);
});

test('the channel intro moves every later scene, its captions and the end screen, and the effects stay in their scenes', async (t) => {
  const { videoDir, folder } = channel(t, { 'videos/one/audio/02.srt': '1\n00:00:01,000 --> 00:00:02,500\nTwo comes later.\n' });
  const look = { intro: { file: path.join(folder, 'intro.mp4') } };
  seconds[look.intro.file] = 6.55;
  t.after(() => { delete seconds[look.intro.file]; });
  const plan = { introAfter: 1, endScreen: { seconds: 8 }, scenes: [{ id: 1, durationInSeconds: 20, text: 'One.' }, { id: 2, audio: 'audio/02.mp3', text: 'Two comes later.' }, { id: 3, durationInSeconds: 20, text: 'Three.' }] };
  const sound = { sfx: [{ scene: 2, at: 0.5, file: 'sound/tick.mp3' }] };
  const { inputProps, starts, cues, spokenFrames } = await build({ folder: 'one', plan, sound }, { look, videoDir });
  assert.deepEqual([inputProps.intro.after, inputProps.intro.durationInFrames], [0, 196]);
  assert.deepEqual(starts, [0, 796, 1089, 1689]);
  assert.equal(spokenFrames, 1689);
  assert.deepEqual(inputProps.scenes.map(({ sfx }) => sfx?.length ?? 0), [0, 1, 0]);
  const lines = captionLines({ scenes: inputProps.scenes, cues, starts, fps: 30 });
  assert.deepEqual(lines.map(({ start }) => Number(start.toFixed(2))), [0, 27.53, 36.3]);
  assert.match(writeSrt(lines), /^1\n00:00:00,000 --> 00:00:20,000\nOne\.\n\n2\n00:00:27,533 --> 00:00:29,033\n/);
  assert.equal((await build({ folder: 'one', plan: { ...plan, format: 'vertical' }, sound }, { look, videoDir })).inputProps.intro, undefined);
  assert.equal((await build({ folder: 'one', plan, sound }, { videoDir })).inputProps.intro, undefined);
  await assert.rejects(build({ folder: 'one', plan: { ...plan, introAfter: 9 }, sound }, { look, videoDir }), /9/);
});

test('several pieces of music follow each other with a soft change, and lie as far under the voice as asked', async () => {
  const scenes = [1, 2, 3].map((id) => ({ id: `0${id}`, durationInFrames: 300 }));
  const place = (pieces) => placeMusic(pieces, { scenes, starts: [0, 300, 600, 900], total: 1200, fps: 30 }).map(({ from, durationInFrames }) => [from, from + durationInFrames]);
  assert.deepEqual(place([{ file: 'a', fromScene: 1, toScene: 2 }, { file: 'b', fromScene: 3 }]), [[0, 623], [577, 1200]]);
  assert.throws(() => place([{ file: 'a', toScene: 2 }, { file: 'b', fromScene: 2 }]), /b/);
  assert.throws(() => place([{ file: 'a', toScene: 8 }]), /8/);
  assert.ok(Math.abs(20 * Math.log10(volumeUnder(-16, -14, 28.5)) + 30.5) < 1e-9);
  assert.equal(together([{ loudness: null, seconds: 3 }]), null);
  assert.ok(Math.abs(together([{ loudness: -16, seconds: 5 }, { loudness: -16, seconds: 9 }]) + 16) < 1e-9);
  const plan = { scenes: [{ id: 1, audio: 'audio/02.mp3' }] };
  const build2 = (sound) => buildInputProps({ plan, sound, look: { music: { underVoice: 20 } }, videoDir: '/x/one', fps: 30, stage: (file) => file, durationOf: async () => 9, hasFile: () => true, loudnessOf: async (file) => (/audio/.test(file) ? -16 : -16) });
  assert.equal((await build2({ music: { file: 'm.mp3' } })).inputProps.music.volume, 0.1);
  assert.equal((await build2({ music: { file: 'm.mp3', volume: 0.3 } })).inputProps.music.volume, 0.3);
});

test('scene times come from their own file, and from the captions of an older render', (t) => {
  const { videoDir } = channel(t, { 'videos/one/output/captions.srt': '1\n00:00:00,000 --> 00:00:02,000\na\n\n2\n00:00:02,000 --> 00:00:04,000\nb\n' });
  assert.equal(sceneTimes(videoDir).times.length, 2);
  writeFileSync(path.join(videoDir, 'output', 'scene-times.json'), JSON.stringify({ scenes: [{ id: '01', start: 0, end: 4 }] }));
  assert.deepEqual(sceneTimes(videoDir).times, [{ id: '01', start: 0, end: 4 }]);
});
