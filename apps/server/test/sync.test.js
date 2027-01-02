import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { checkSync, firstSeen, looseNumbers, writeTimes } from '../../render/sync.mjs';

const box = (text, y = 100, alpha = 1) => ({ text, alpha, x0: 100, x1: 300, y0: y, y1: y + 40 });
/** What a page shows every fifth of a second. rows: [{ text or (second) => text, from, y }]. */
const looksOf = (rows, seconds = 8) => Array.from({ length: seconds * 5 }, (_, index) => ({ width: 1920, height: 1080, texts: rows.filter(({ from }) => index * 0.2 >= from - 1e-6).map(({ text, from, y }) => box(typeof text === 'function' ? text(index * 0.2 - from) : text, y)) }));

test('writing is found when it comes, a counting number from where it starts, and rows with the same shape are kept apart', () => {
  const looks = looksOf([{ text: '$3.61', from: 0.4, y: 100 }, { text: '$3.80', from: 2.8, y: 300 }, { text: (at) => `${Math.min(47, Math.round(at * 47))}%`, from: 4, y: 500 }]);
  assert.equal(firstSeen(looks, '$3.61'), 0.4);
  assert.equal(firstSeen(looks, '$3.80'), 2.8);
  assert.equal(firstSeen(looks, '47%'), 4);
  assert.equal(firstSeen(looks, '7%'), null);
  assert.deepEqual(looseNumbers(looks, ['$3.61', '47%']), [{ text: '$3.80', at: 2.8 }]);
  assert.deepEqual(looseNumbers(looks, ['$3.61', '47%', '$3.80']), []);
});

const probeTool = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } })();

function video(extra = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'sync-'));
  for (const name of ['audio', 'assets', 'explainer/rates']) mkdirSync(path.join(dir, name), { recursive: true });
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=d=12', path.join(dir, 'audio/01.mp3')]);
  writeFileSync(path.join(dir, 'audio/01.srt'), '1\n00:00:00,000 --> 00:00:03,000\nLook at two hotels.\n\n2\n00:00:05,000 --> 00:00:06,000\nForty seven percent\n\n3\n00:00:09,000 --> 00:00:10,000\nfifty three percent\n');
  writeFileSync(path.join(dir, 'assets/a.png'), 'x');
  writeFileSync(path.join(dir, 'scenes.json'), JSON.stringify({ scenes: [{ id: 1, text: 'Look at two hotels. 47 percent, 53 percent.', audio: 'audio/01.mp3', shots: [{ visual: 'assets/a.png' }, { visual: 'assets/01.mp4', say: 'Forty seven' }], ...extra }] }));
  writeFileSync(path.join(dir, 'explainer/rates/index.html'), 'import { at } from "./speech.js"');
  writeFileSync(path.join(dir, 'explainer/rates/speech.json'), JSON.stringify({ clip: 'assets/01.mp4', moments: [{ id: 'first', say: 'forty seven', shows: '47%' }, { id: 'second', say: 'fifty three', shows: '53%' }] }));
  return dir;
}
const clipOf = (dir, seconds) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `color=s=64x36:d=${seconds}`, path.join(dir, 'assets/01.mp4')]);

test('a drawn clip takes its times from the voice, and one that keeps its own seconds is out of step', { skip: !probeTool }, async () => {
  const dir = video();
  const [{ at, duration }] = await writeTimes(dir);
  assert.deepEqual(at, { first: 0, second: 4 });
  assert.ok(duration > 7.5 && duration < 8.2, duration);
  assert.match(readFileSync(path.join(dir, 'explainer/rates/speech.js'), 'utf8'), /export const at = \{/);
  clipOf(dir, duration);
  const look = (second) => async () => looksOf([{ text: '47%', from: 0.2, y: 100 }, { text: '53%', from: second, y: 300 }]);
  const good = await checkSync(dir, { look: look(4.2) });
  assert.deepEqual(good.findings, []);
  assert.equal(good.rows.length, 2);
  // The render reads what was measured, without a browser.
  assert.deepEqual((await checkSync(dir)).findings, []);

  writeFileSync(path.join(dir, 'explainer/rates/index.html'), 'import { at } from "./speech.js" // changed');
  assert.deepEqual((await checkSync(dir)).findings.map(({ level }) => level), ['WARN']);
  const bad = await checkSync(dir, { look: look(1.2) });
  assert.deepEqual(bad.findings.map(({ level, scene }) => [level, scene]), [['FAIL', '1']]);
  assert.match(bad.findings[0].text, /53%.*2\.8/);

  const later = new Date(Date.now() + 60_000);
  utimesSync(path.join(dir, 'explainer/rates/speech.js'), later, later);
  assert.equal((await checkSync(dir)).findings.length, 2);
});

test('a board line without its word, a word that is not said and a drawing without notes are named', { skip: !probeTool }, async () => {
  const dir = video({ visual: 'assets/a.png', shots: undefined, overlays: [{ type: 'board', lines: [{ text: 'A', value: '47%', say: 'forty seven' }, { text: 'B', value: '53%' }] }, { type: 'sticker', text: '99', say: 'ninety nine' }, { type: 'source', text: 'List 2026' }] });
  writeFileSync(path.join(dir, 'explainer/rates/speech.json'), '{');
  await assert.rejects(checkSync(dir), /rates/);
  execFileSync(process.execPath, ['-e', `require('fs').rmSync(${JSON.stringify(path.join(dir, 'explainer/rates/speech.json'))})`]);
  const { findings } = await checkSync(dir);
  assert.deepEqual(findings.map(({ level }) => level).sort(), ['FAIL', 'WARN', 'WARN']);
  assert.match(findings.find(({ level }) => level === 'FAIL').text, /ninety nine/);
});
