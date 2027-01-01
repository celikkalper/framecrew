import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { compareSpeech, endsAbruptly, longestPause, longForText, piecesOf } from '../../render/hearing.mjs';
import { languageOf, recordings, report, status, withoutFile } from '../../../scripts/listen.mjs';

const script = 'In 1986 and 1987, after several unusually wet winters, the lake reached a modern high. It was gone by November.';
const ids = (heard, options) => compareSpeech(script, heard, options).map(({ level, id }) => `${level} ${id}`);

test('a recording that says the script has no findings, however figures and names are written', () => {
  assert.deepEqual(ids(script), []);
  assert.deepEqual(compareSpeech('Seventy-three percent paid two dollars in nineteen thirty-seven.', '73% paid $2 in 1937.'), []);
  assert.deepEqual(compareSpeech('Ibáñez walked past the iron.', 'Ibanias walked passed the iron.'), []);
  assert.deepEqual(compareSpeech('Işık, İstanbul’da söndü.', 'ışık istanbul\'da söndü', { lang: 'tr' }), []);
  assert.deepEqual(compareSpeech('Sensory marketing links baked aromas to comfort.', 'Sensory marketing links bake to roamers to comfort.'), []);
});

test('left out, said twice, cut off, silent and the wrong text are found', () => {
  assert.deepEqual(ids('In 1986 and 1987, after the lake reached a modern high. It was gone by November.'), ['LISTEN missing']);
  assert.deepEqual(ids('In 1986 and 1987, after several unusually wet winters, the lake reached a modern high. The lake reached a modern high. It was gone by November.'), ['LISTEN repeated']);
  assert.deepEqual(ids('In 1986 and 1987, after several unusually wet winters, the lake reached a modern high. It was gone by'), ['LISTEN end']);
  assert.deepEqual(ids('you'), ['LISTEN silent']);
  assert.deepEqual(ids(''), ['LISTEN silent']);
  assert.deepEqual(ids('Golden Waffles loans commercial irons to hotels that buy the mix every single month without asking questions.'), ['LISTEN other']);
  assert.deepEqual(ids(script, { cutEnd: true }), ['HINT cut']);
  assert.deepEqual(compareSpeech('湖の水は急に減りました。', '湖の水は', { lang: 'ja' }).map(({ id }) => id), ['end']);
});

test('the sound itself: a sudden end, a long pause, pieces cut at pauses', () => {
  const speech = (seconds) => Array(Math.round(seconds / 0.02)).fill(-20);
  const quiet = (seconds) => Array(Math.round(seconds / 0.02)).fill(-70);
  assert.equal(endsAbruptly(speech(3)), true);
  assert.equal(endsAbruptly([...speech(3), ...quiet(0.3)]), false);
  const gap = longestPause([...quiet(2), ...speech(2), ...quiet(1.6), ...speech(2), ...quiet(3)]);
  assert.ok(Math.abs(gap.at - 4) < 0.05 && Math.abs(gap.seconds - 1.6) < 0.05);
  const long = [...speech(20), ...quiet(0.6), ...speech(20), ...quiet(0.6), ...speech(5)];
  const pieces = piecesOf(long, 28);
  assert.equal(pieces.length, 2);
  assert.ok(pieces[0][1] > 20 && pieces[0][1] < 20.6);
  assert.equal(pieces.at(-1)[1], long.length * 0.02);
  for (const [from, to] of piecesOf(speech(100), 28)) assert.ok(to > from && to - from <= 28.01);
});

test('scenes with a recording and a text are heard; the report says what is not measured', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'fc-hearing-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, 'audio'));
  writeFileSync(path.join(dir, 'audio', '01.mp3'), '');
  writeFileSync(path.join(dir, 'scenes.json'), JSON.stringify({ scenes: [{ audio: 'audio/01.mp3', text: 'One.' }, { audio: 'audio/02.mp3', text: 'Two.' }, { text: 'Three.' }, { audio: 'audio/01.mp3', text: '' }] }));
  assert.deepEqual(recordings(dir).map(({ id }) => id), [1]);
  const text = report([{ id: 1, audio: 'audio/01.mp3', findings: compareSpeech(script, 'you') }], 'en', 3, withoutFile(dir));
  assert.match(text, /audio\/01\.mp3/);
  assert.deepEqual(withoutFile(dir), [2]);
  assert.match(text, /: 2\./);
  assert.equal(languageOf('pt-BR'), 'pt');
  assert.equal(languageOf('../x'), null);
});

test('without the recogniser it names the size, and a Mac is told that there is none yet', (t) => {
  const before = { ...process.env };
  const empty = mkdtempSync(path.join(os.tmpdir(), 'fc-hearing-home-'));
  t.after(() => { process.env = before; rmSync(empty, { recursive: true, force: true }); });
  Object.assign(process.env, { FLOW_MCP_HOME: empty, PATH: empty, Path: empty });
  delete process.env.FLOW_MCP_WHISPER;
  const now = status('win32-x64');
  assert.equal(now.ready, false);
  assert.equal(now.possible, true);
  if (!now.model && !now.program) assert.equal(now.megabytes, 583);
  if (!now.program) assert.equal(status('darwin-x64').possible, false);
});

test('a recording that is long for its text stands out from the others of the video', () => {
  const list = [100, 120, 90, 110, 130].map((letters) => ({ text: 'a'.repeat(letters), size: letters * 1000 }));
  assert.deepEqual(longForText(list), [false, false, false, false, false]);
  assert.deepEqual(longForText([...list, { text: 'b'.repeat(100), size: 140000 }]), [false, false, false, false, false, true]);
  assert.deepEqual(longForText([{ text: 'a', size: 5 }, { text: 'a', size: 500 }]), [false, false]);
});
