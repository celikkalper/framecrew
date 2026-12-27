import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { encodePng } from '../../render/quality.mjs';
import { endScreenSeconds, holdOf, LONGEST_HOLD, planShots, shareTime, shotsOf, SLOWEST } from '../../render/shots.mjs';
import { checkVisuals, startsOver, turnsBack } from '../../render/visuals.mjs';

const near = (a, b) => assert.ok(Math.abs(a - b) < 0.02, `${a} is not ${b}`);
// A bright block that crosses the picture: position 0 to 1.
const picture = (at) => Uint8Array.from({ length: 64 * 36 }, (_, index) => { const x = index % 64; const middle = at * 60; return Math.abs(x - middle) < 6 ? 230 : 30 + x / 3; });
const film = (seconds, position) => Array.from({ length: seconds * 6 }, (_, index) => picture(position(index / 6)));

test('a clip that runs forward and back again is found, an ordinary one is not', () => {
  near(turnsBack(film(16, (t) => (t < 8 ? t / 8 : (16 - t) / 8))), 8);
  assert.equal(turnsBack(film(10, (t) => t / 10)), null);
  assert.equal(turnsBack(film(10, () => 0.5)), null, 'a quiet picture is no mistake');
});

test('a clip that starts over is found', () => {
  near(startsOver(film(18, (t) => (t % 6) / 6)), 6);
  assert.equal(startsOver(film(10, (t) => t / 10)), null);
});

test('shots share the narration; a clip gets slower only a little and what is missing is said', () => {
  const picture1 = shareTime([{}], 9);
  assert.deepEqual(picture1, { shots: [{ seconds: 9, rate: 1 }], missing: 0 });
  const slower = shareTime([{ clip: 10 }], 10.5);
  assert.equal(slower.missing, 0); assert.ok(slower.shots[0].rate < 1 && slower.shots[0].rate >= SLOWEST);
  near(shareTime([{ clip: 10 }], 35).missing, 35 - (10 / SLOWEST - 14 / 30));
  const mixed = shareTime([{ clip: 5 }, {}, { seconds: 4 }], 20);
  assert.equal(mixed.missing, 0); near(mixed.shots.reduce((sum, { seconds }) => sum + seconds, 0), 20);
  assert.ok(mixed.shots[0].seconds <= 5 / SLOWEST);
});

test('a scene has one visual or several shots', () => {
  assert.deepEqual(shotsOf({ visual: 'a.png' }), [{ visual: 'a.png' }]);
  assert.deepEqual(shotsOf({ visual: 'a.png', shots: [{ visual: 'b.mp4' }, {}] }), [{ visual: 'b.mp4' }]);
  assert.deepEqual(shotsOf({}), []);
});

test('long videos end with an end screen, Shorts and very short ones do not', () => {
  assert.equal(endScreenSeconds({}, 300), 12);
  assert.equal(endScreenSeconds({ endScreen: { seconds: 40 } }, 300), 20);
  assert.equal(endScreenSeconds({ endScreen: false }, 300), 0);
  assert.equal(endScreenSeconds({ format: 'vertical' }, 60), 0);
  assert.equal(endScreenSeconds({}, 5), 0);
});

test('a clip with "hold" plays at its own speed and its last picture stands at most four seconds', () => {
  assert.deepEqual(planShots([{ clip: 6, hold: 3 }], 8), { shots: [{ seconds: 8, rate: 1 }], missing: 0, skipped: [] });
  assert.ok(planShots([{ clip: 6 }], 8).missing > 0.4, 'without it the clip is too short, as before');
  assert.ok(planShots([{ clip: 6, hold: 3 }], 12).missing > 0.4, 'a hold that is not enough is still too short');
  assert.equal(holdOf({ hold: 9 }), LONGEST_HOLD);
  assert.equal(holdOf({}), 0);
});

test('a shot comes in at its word, the others share what is left', () => {
  const { shots, skipped } = planShots([{}, { start: 3 }, {}], 10);
  assert.deepEqual(shots.map(({ seconds }) => seconds), [3, 3.5, 3.5]);
  assert.deepEqual(skipped, []);
  assert.deepEqual(planShots([{}, { start: 5 }, { start: 2 }], 10).skipped, [2], 'a word before the shot in front of it is passed over');
  assert.deepEqual(planShots([{ clip: 5 }, {}, { seconds: 4 }], 20).shots, shareTime([{ clip: 5 }, {}, { seconds: 4 }], 20).shots);
});

test('a closer framing is one use of a picture; the same file in another scene is still refused', async (t) => {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'reframe-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const rgb = Buffer.from(Array.from({ length: 64 * 36 * 3 }, (_, index) => (index * 7) % 256));
  writeFileSync(path.join(folder, 'a.png'), encodePng(rgb, 64, 36));
  const check = async (scenes) => { writeFileSync(path.join(folder, 'scenes.json'), JSON.stringify({ look: { maxShotSeconds: 6 }, scenes })); return (await checkVisuals(folder)).findings.map(({ id }) => id); };
  assert.deepEqual(await check([{ id: 1, visual: 'a.png', durationInSeconds: 9, reframe: { at: 4, scale: 1.4 } }]), []);
  assert.deepEqual(await check([{ id: 1, visual: 'a.png', durationInSeconds: 9 }]), ['long']);
  assert.deepEqual(await check([{ id: 1, visual: 'a.png', durationInSeconds: 5 }, { id: 2, visual: 'a.png', durationInSeconds: 5 }]), ['repeat']);
});
