import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { applyCuts, changesOf, checkCuts, isTransition, kitOf, readCuts, readLibrary, RELATIONS, REMOTION_TRANSITIONS, rhythmFindings, wrongSet } from '../../render/transitions.mjs';

const plan = { scenes: [
  { id: 1, text: 'One two', shots: [{ visual: 'a.png' }, { visual: 'b.png', say: 'two' }] },
  { id: 2, text: 'Three', visual: 'c.png' },
] };
const scenes = () => [
  { id: '01', transition: 'cut', durationInFrames: 120, shots: [{ transition: 'page-turn', durationInFrames: 60 }, { transition: 'page-turn', durationInFrames: 60 }] },
  { id: '02', transition: 'page-turn', durationInFrames: 90 },
];
const base = { kit: kitOf('video'), fps: 30, stage: (file) => `staged/${file}` };

test('the library holds every transition the office names, and the renderer knows the Remotion ones', () => {
  assert.ok(readLibrary().size >= 500);
  for (const [relation, set] of Object.entries(RELATIONS)) for (const { transition } of set) assert.ok(isTransition(transition), `${relation}: ${transition}`);
  const source = readFileSync(new URL('../../render/src/Change.tsx', import.meta.url), 'utf8');
  const block = source.slice(source.indexOf('const REMOTION:'), source.indexOf('} as never;')).split('\n').slice(1).join(' ');
  assert.deepEqual(block.split(',').map((part) => part.trim().split(':')[0].replaceAll("'", '')).filter(Boolean).sort(), [...REMOTION_TRANSITIONS].sort());
  const guide = readFileSync(new URL('../../../setup/guides/transitions.md', import.meta.url), 'utf8');
  for (const [name] of guide.matchAll(/\bgl\/\w+/g)) assert.ok(isTransition(name), name);
});

test('every change of picture is listed, with the picture that leaves', () => {
  assert.deepEqual(changesOf(plan).map(({ to, from, visual }) => [to, from, visual]), [['01.2', 'a.png', 'b.png'], ['02', 'b.png', 'c.png']]);
});

test('without cuts nothing changes, but a ready-made name in scenes.json reaches the render', () => {
  const same = scenes();
  assert.deepEqual(applyCuts(same, { ...base, cuts: null }), []);
  assert.deepEqual(same, scenes());
  const named = scenes();
  named[1].transition = 'gl/LensPush';
  applyCuts(named, { ...base, cuts: null });
  assert.deepEqual([named[1].transition, named[1].change], ['cut', { name: 'gl/LensPush', durationInFrames: 18 }]);
});

test('the choice of the editor wins, with its length, settings and pictures', () => {
  const made = scenes();
  const cuts = [{ to: '01.2', relation: 'place', transition: 'gl/LumaWipe', seconds: 0.5, params: { softness: 0.2 }, textures: { luma: 'ink.png' }, why: 'ink' }, { to: '02', relation: 'chapter' }];
  const list = applyCuts(made, { ...base, kit: kitOf('video', { transition: 'page-turn' }), cuts });
  assert.deepEqual(made[0].shots[1], { transition: 'cut', durationInFrames: 60, change: { name: 'gl/LumaWipe', durationInFrames: 15, params: { softness: 0.2 }, textures: { luma: 'staged/ink.png' } } });
  assert.deepEqual([made[1].transition, made[1].transitionFrames], ['page-turn', 21]);
  assert.deepEqual(list.map(({ to, relation, name }) => [to, relation, name]), [['01.2', 'place', 'gl/LumaWipe'], ['02', 'chapter', 'page-turn']]);
});

test('a transition is never longer than the pictures beside it', () => {
  const made = scenes();
  made[0].shots[1].durationInFrames = 10;
  applyCuts(made, { ...base, cuts: [{ to: '01.2', relation: 'same', transition: 'cut' }, { to: '02', relation: 'time', seconds: 2 }] });
  assert.equal(made[1].change.durationInFrames, 10);
});

test('one video keeps one transition for a relation, and the channel can fix it', () => {
  assert.deepEqual(kitOf('one'), kitOf('one'));
  assert.ok(new Set(Array.from({ length: 30 }, (_, index) => kitOf(`video-${index}`).place[0].transition)).size > 1);
  assert.equal(kitOf('one', { transitions: { place: 'gl/Cube' } }).place[0].transition, 'gl/Cube');
  assert.equal(wrongSet({ place: ['gl/Cube', 'cut'] }), null);
  assert.match(wrongSet({ place: 'gl/Nothing' }), /gl\/Nothing/);
  assert.match(wrongSet({ mood: 'cut' }), /mood/);
});

test('missing, unknown and double lines are failures; too much and repeated is a warning', () => {
  assert.deepEqual(checkCuts(plan, [{ to: '01.2', relation: 'same' }, { to: '02', relation: 'chapter' }]), []);
  const texts = checkCuts(plan, [{ to: '01.2', relation: 'mood' }, { to: '01.2', relation: 'same', transition: 'gl/Nothing', seconds: 9 }, { to: '07', relation: 'same' }]);
  assert.equal(texts.length, 6);
  assert.ok(texts.every(({ level }) => level === 'FAIL'));
  const wrong = (cut) => checkCuts(plan, [{ to: '01.2', relation: 'same' }, { to: '02', relation: 'place', ...cut }]).map(({ text }) => text).join();
  assert.match(wrong({ transition: 'gl/LensPush', params: { speed: 2 } }), /speed/);
  assert.match(wrong({ transition: 'gl/LumaWipe' }), /luma/);
  const cut = (name) => ({ to: '01', name });
  assert.equal(rhythmFindings(Array(10).fill(cut('cut'))).length, 0);
  assert.equal(rhythmFindings([...Array(7).fill(cut('cut')), ...Array(3).fill(cut('gl/Cube'))]).length, 1);
  assert.equal(rhythmFindings([...Array(5).fill(cut('cut')), ...Array(5).fill(cut('gl/Cube'))]).length, 2);
});

test('cuts.json: none is fine, a broken one is named', () => {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'cuts-'));
  assert.equal(readCuts(folder), null);
  writeFileSync(path.join(folder, 'cuts.json'), '{');
  assert.throws(() => readCuts(folder), /cuts\.json/);
  writeFileSync(path.join(folder, 'cuts.json'), '{"changes":{}}');
  assert.throws(() => readCuts(folder), /changes/);
});
