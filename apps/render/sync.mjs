// Do tables, charts and numbers come on the screen when the narrator says them?
//   npm run speech -- "<video folder>" [--scene 7]         measures it; writes output/check/sync.md. Ends with 2 when something is out of step.
//   npm run speech -- words "<video folder>" [--scene 7]   what is said when, in seconds of the scene
//   npm run speech -- times "<video folder>" [--scene 7]   gives every drawn clip its times from the voice (speech.js in its project)
// A drawn clip says in explainer/<name>/speech.json what it shows at which words:
//   { "clip": "assets/07.mp4", "moments": [ { "id": "rate", "say": "forty seven point four", "shows": "47.4%" }, { "id": "bar", "say": "the rest" } ], "unsaid": ["2025"] }
// "times" turns that into speech.js (at.rate, at.bar, DURATION), which the drawing uses instead of seconds of its own.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from '../../scripts/lang.mjs';
import { STEP } from '../../scripts/readingTime.mjs';
import { probe } from './quality.mjs';
import { OVERLAP, holdOf, planShots, shotsOf } from './shots.mjs';
import { readCues, sceneClock } from './speech.mjs';

/** Seconds something may come before and after its word. Early gives the point away, late looks broken. */
export const EARLY = 0.5;
export const LATE = 0.8;

const isClip = (file) => /\.(mp4|mov|webm|m4v)$/i.test(file);
const flat = (text) => String(text).replace(/\s+/g, ' ').trim().toLowerCase();
const shape = (text) => flat(text).replace(/\d[\d.,]*/g, '#');
const touches = (a, b) => Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0);
const visible = ({ texts = [], width, height }) => texts.filter((box) => box.alpha >= 0.5 && box.role !== 'caption' && box.x1 > 0 && box.x0 < width && box.y1 > 0 && box.y0 < height);

/** The second of the clip in which this writing comes, or null. A number that counts up counts from where it starts. looks: one every `step` seconds. */
export function firstSeen(looks, wanted, step = STEP) {
  const target = flat(wanted);
  const whole = (text) => { const at = flat(text).indexOf(target); return at >= 0 && !/[\p{L}\p{N}]/u.test(flat(text)[at - 1] ?? ' ') && !/[\p{L}\p{N}]/u.test(flat(text)[at + target.length] ?? ' '); };
  for (const [index, look] of looks.entries()) {
    const found = visible(look).find(({ text }) => whole(text));
    if (!found) continue;
    let first = index;
    let box = found;
    while (first > 0) {
      const before = visible(looks[first - 1]).find((other) => shape(other.text) === shape(box.text) && touches(other, box));
      if (!before) break;
      box = before;
      first -= 1;
    }
    return Number((first * step).toFixed(2));
  }
  return null;
}

/** Numbers on the screen that no moment names: [{ text, at }]. */
export function looseNumbers(looks, known, step = STEP) {
  const named = known.map(flat).filter(Boolean);
  const loose = new Map();
  for (const look of looks) for (const { text } of visible(look)) {
    if (!/\d/.test(text) || named.some((name) => flat(text).includes(name) || name.includes(flat(text)))) continue;
    const at = firstSeen(looks, text, step);
    const key = `${shape(text)}|${at}`;
    // The steps of a number that counts up to a named one belong to it.
    if (named.some((name) => shape(name) === shape(text) && firstSeen(looks, name, step) === at)) continue;
    loose.set(key, { text, at });
  }
  return [...loose.values()];
}

/** The drawn clips of a video: [{ name, dir, note }]; note is the parsed speech.json or null. */
export function drawnProjects(videoDir) {
  const base = path.join(videoDir, 'explainer');
  return (existsSync(base) ? readdirSync(base, { withFileTypes: true }) : []).filter((entry) => entry.isDirectory() && existsSync(path.join(base, entry.name, 'index.html'))).map(({ name }) => {
    const dir = path.join(base, name);
    const file = path.join(dir, 'speech.json');
    if (!existsSync(file)) return { name, dir, note: null };
    let note;
    try { note = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (error) { throw new Error(`explainer/${name}/speech.json: ${error.message}`); }
    const ids = (Array.isArray(note.moments) ? note.moments : []).map(({ id }) => id);
    if (typeof note.clip !== 'string' || !ids.length) throw new Error(msg(`explainer/${name}/speech.json: "clip" ve en az bir "moments" gerekli.`, `explainer/${name}/speech.json needs "clip" and at least one of "moments".`));
    if (ids.some((id) => !/^[a-zA-Z]\w*$/.test(id ?? '')) || new Set(ids).size !== ids.length) throw new Error(msg(`explainer/${name}/speech.json: her anın kendine ait bir "id"si olmalı (harfle başlar, boşluksuz).`, `explainer/${name}/speech.json: every moment needs an "id" of its own (begins with a letter, no spaces).`));
    return { name, dir, note };
  });
}

/** Every scene with its voice: clock for words, and where each shot lies. free: a clip whose length is still open (it is about to be drawn). */
async function readScenes(videoDir, { only = null, free = new Set() } = {}) {
  const plan = JSON.parse(readFileSync(path.join(videoDir, 'scenes.json'), 'utf8'));
  const scenes = [];
  let starts = 0;
  for (const [index, scene] of (plan.scenes ?? []).entries()) {
    const id = String(scene.id ?? index + 1);
    const voice = scene.audio && existsSync(path.resolve(videoDir, scene.audio));
    const total = Number(scene.durationInSeconds) || (voice ? (await probe(path.resolve(videoDir, scene.audio))).audio + 0.35 : 0);
    const begins = starts;
    starts += total;
    if (only && id !== only) continue;
    const cues = voice ? readCues(videoDir, scene.audio) : null;
    // at(item): { at } of its words, { at, given: true } of a fixed second, or {}.
    const at = (item) => {
      let missing = false;
      const second = sceneClock({ cues, text: scene.text, spoken: Math.max(0, total - 0.35), note: ({ kind }) => { missing = kind === 'missing'; } })(item);
      return { at: second, missing, given: !item?.say };
    };
    const list = [];
    for (const [order, shot] of shotsOf(scene).entries()) {
      const file = path.resolve(videoDir, shot.visual);
      list.push({ file, seconds: Number(shot.seconds) || 0, hold: free.has(file) ? 0 : holdOf(shot), clip: isClip(file) && !free.has(file) && existsSync(file) ? (await probe(file)).video : 0, start: order > 0 && shot.say ? at(shot).at : undefined });
    }
    let from = 0;
    const shots = total ? planShots(list, total).shots.map(({ seconds, rate }, order) => { const shot = { file: list[order].file, from, to: from + seconds, rate }; from += seconds; return shot; }) : [];
    scenes.push({ id, scene, voice, total, cues, at, shots, starts: begins });
  }
  return scenes;
}

const placeOf = (scenes, file) => { for (const scene of scenes) { const shot = scene.shots.find((item) => item.file === file); if (shot) return { scene, shot }; } return null; };

/** Writes speech.js for every drawn clip that has a speech.json. Returns [{ name, duration, at }]. */
export async function writeTimes(videoDir, { only = null } = {}) {
  const projects = drawnProjects(videoDir).filter(({ note }) => note);
  const fileOf = ({ note }) => path.resolve(videoDir, note.clip);
  const scenes = await readScenes(videoDir, { only, free: new Set(projects.map(fileOf)) });
  const written = [];
  for (const project of projects) {
    const found = placeOf(scenes, fileOf(project));
    if (!found) { if (only) continue; throw new Error(msg(`${project.name}: ${project.note.clip} scenes.json içinde yok.`, `${project.name}: ${project.note.clip} is not in scenes.json.`)); }
    const { scene, shot } = found;
    if (!scene.voice) throw new Error(msg(`Sahne ${scene.id}: önce ses gerekli, çizimin zamanları ondan alınır.`, `Scene ${scene.id}: the voice has to exist first, the drawing takes its times from it.`));
    const at = {};
    for (const moment of project.note.moments) {
      const said = scene.at({ say: moment.say, nth: moment.nth });
      if (said.at === undefined) throw new Error(msg(`${project.name}: "${moment.say}" sahne ${scene.id} seslendirmesinde geçmiyor. Sözleri gör: npm run speech -- words "<video klasörü>" --scene ${scene.id}`, `${project.name}: "${moment.say}" is not in the voiceover of scene ${scene.id}. See the words: npm run speech -- words "<video folder>" --scene ${scene.id}`));
      if (said.at < shot.from - EARLY || said.at > shot.to) throw new Error(msg(`${project.name}: "${moment.say}" ${said.at.toFixed(1)}. saniyede söyleniyor, klip ise ${shot.from.toFixed(1)}-${shot.to.toFixed(1)} arasında ekranda. Çekimin "say" değerini değiştir.`, `${project.name}: "${moment.say}" is said at ${said.at.toFixed(1)}, but the clip is on the screen from ${shot.from.toFixed(1)} to ${shot.to.toFixed(1)}. Change the "say" of the shot.`));
      at[moment.id] = Number(Math.max(0, said.at - shot.from).toFixed(2));
    }
    const duration = Math.ceil((shot.to - shot.from + OVERLAP) * 10) / 10;
    writeFileSync(path.join(project.dir, 'speech.js'), [
      '// Written by "npm run speech -- times": when the words of speech.json are said, in seconds of this clip. Do not change it by hand.',
      `export const DURATION = ${duration};`, `export const at = ${JSON.stringify(at, null, 2)};`, ''].join('\n'));
    written.push({ name: project.name, duration, at });
  }
  return written;
}

const stampOf = (dir) => { const hash = createHash('sha256'); for (const name of ['index.html', 'speech.js', 'speech.json']) if (existsSync(path.join(dir, name))) hash.update(readFileSync(path.join(dir, name))); return hash.digest('hex').slice(0, 16); };

/** When the writing of a drawn clip really comes; kept as seen.json, so it is looked at only once. look(dir, aspect): the looks at the page, or null to read only what is kept. */
async function seenIn({ dir, note }, aspect, look) {
  const file = path.join(dir, 'seen.json');
  const stamp = stampOf(dir);
  try { const kept = JSON.parse(readFileSync(file, 'utf8')); if (kept.stamp === stamp) return kept; } catch { /* not looked at yet */ }
  if (!look) return null;
  const looks = await look(dir, aspect);
  const shown = note.moments.filter(({ shows }) => shows);
  const seen = { stamp, moments: Object.fromEntries(shown.map(({ id, shows }) => [id, firstSeen(looks, shows)])), loose: looseNumbers(looks, [...shown.map(({ shows }) => shows), ...(note.unsaid ?? [])]) };
  writeFileSync(file, `${JSON.stringify(seen, null, 2)}\n`);
  return seen;
}

/** Findings [{ level, id: 'sync', scene, at, text }]; `at` is the second in the scene. */
export async function checkSync(videoDir, { look = null, only = null } = {}) {
  const plan = JSON.parse(readFileSync(path.join(videoDir, 'scenes.json'), 'utf8'));
  const aspect = plan.format === 'vertical' ? '9:16' : '16:9';
  const scenes = await readScenes(videoDir, { only });
  const findings = [];
  const add = (level, scene, at, text) => findings.push({ level, id: 'sync', scene, ...(at === undefined ? {} : { at }), text });
  const rows = [];
  const compare = (scene, what, said, shown) => {
    const late = shown - said;
    const good = late >= -EARLY - 0.01 && late <= LATE + 0.01;
    rows.push({ scene: scene.id, what, said, shown, good });
    if (!good) add('FAIL', scene.id, said, msg(`Sahne ${scene.id}: "${what}" ${said.toFixed(1)}. saniyede söyleniyor, ekrana ${shown.toFixed(1)}. saniyede geliyor (${Math.abs(late).toFixed(1)} saniye ${late < 0 ? 'erken' : 'geç'}).`, `Scene ${scene.id}: "${what}" is said at ${said.toFixed(1)} and comes on the screen at ${shown.toFixed(1)} (${Math.abs(late).toFixed(1)} seconds ${late < 0 ? 'early' : 'late'}).`));
  };

  // Writing that the render lays over the picture
  for (const scene of scenes) {
    if (!scene.voice) continue;
    const pieces = (Array.isArray(scene.scene.overlays) ? scene.scene.overlays : []).flatMap((overlay) => overlay?.type === 'board' ? [...(overlay.lines ?? []), ...(overlay.total ? [overlay.total] : [])].map((item) => ({ item, text: [item?.text, item?.value].filter((part) => part !== undefined).join(' ') }))
      : overlay?.type === 'sticker' ? [{ item: overlay, text: [overlay.text, overlay.sub].filter(Boolean).join(' ') }] : overlay?.type === 'counter' ? [{ item: overlay, text: `${overlay.label} ${overlay.to}`}] : []);
    for (const { item, text } of pieces) {
      const { missing, given } = scene.at(item);
      if (missing) add('FAIL', scene.id, undefined, msg(`Sahne ${scene.id}: "${text}" için yazılan "${item.say}" sözü seslendirmede yok; yazı yanlış anda geliyor.`, `Scene ${scene.id}: "${item.say}", named for "${text}", is not in the voiceover; the writing comes at the wrong moment.`));
      else if (given && /\d/.test(text)) add('WARN', scene.id, undefined, msg(`Sahne ${scene.id}: "${text}" bir söze bağlı değil ("say" yok).`, `Scene ${scene.id}: "${text}" is not tied to a word (no "say").`));
    }
  }

  // Drawn clips
  const unnamed = [];
  for (const project of drawnProjects(videoDir)) {
    if (!project.note) { unnamed.push(project.name); continue; }
    const file = path.resolve(videoDir, project.note.clip);
    const found = placeOf(scenes, file);
    if (!found || !found.scene.voice) continue;
    const { scene, shot } = found;
    if (existsSync(file) && ['index.html', 'speech.js'].some((name) => existsSync(path.join(project.dir, name)) && statSync(path.join(project.dir, name)).mtimeMs > statSync(file).mtimeMs + 2000)) add('FAIL', scene.id, shot.from, msg(`Sahne ${scene.id}: ${project.note.clip}, çiziminden (explainer/${project.name}) eski; klibi yeniden oluştur.`, `Scene ${scene.id}: ${project.note.clip} is older than its drawing (explainer/${project.name}); build the clip again.`));
    const timesFile = path.join(project.dir, 'speech.js');
    const source = existsSync(timesFile) ? readFileSync(timesFile, 'utf8') : '';
    const times = source ? JSON.parse(/export const at = (\{[\s\S]*?\});/.exec(source)?.[1] ?? '{}') : {};
    if (!source || !/["']\.\/speech\.js["']/.test(readFileSync(path.join(project.dir, 'index.html'), 'utf8'))) add('FAIL', scene.id, shot.from, msg(`Sahne ${scene.id}: explainer/${project.name} zamanlarını sesten almıyor (speech.js kullanılmıyor).`, `Scene ${scene.id}: explainer/${project.name} does not take its times from the voice (speech.js is not used).`));
    const seen = await seenIn(project, aspect, look);
    if (!seen) add('WARN', scene.id, shot.from, msg(`Sahne ${scene.id}: explainer/${project.name} ölçülmedi. Çalıştır: npm run speech -- "<video klasörü>"`, `Scene ${scene.id}: explainer/${project.name} was not measured. Run: npm run speech -- "<video folder>"`));
    for (const moment of project.note.moments) {
      const said = scene.at({ say: moment.say, nth: moment.nth }).at;
      if (said === undefined) { add('FAIL', scene.id, shot.from, msg(`Sahne ${scene.id}: "${moment.say}" seslendirmede yok (explainer/${project.name}).`, `Scene ${scene.id}: "${moment.say}" is not in the voiceover (explainer/${project.name}).`)); continue; }
      const inClip = moment.shows ? seen?.moments[moment.id] : times[moment.id];
      if (moment.shows && seen && inClip === null) { add('FAIL', scene.id, said, msg(`Sahne ${scene.id}: "${moment.shows}" klipte hiç görünmüyor (explainer/${project.name}).`, `Scene ${scene.id}: "${moment.shows}" is never seen in the clip (explainer/${project.name}).`)); continue; }
      if (inClip !== undefined) compare(scene, moment.shows ?? moment.id, said, shot.from + inClip / (shot.rate || 1));
    }
    for (const { text, at } of seen?.loose ?? []) add('WARN', scene.id, shot.from + at / (shot.rate || 1), msg(`Sahne ${scene.id}: "${text}" ekranda ama hangi sözde geleceği yazılmamış (explainer/${project.name}).`, `Scene ${scene.id}: "${text}" is on the screen, but no word is named for it (explainer/${project.name}).`));
  }
  if (unnamed.length && !only) add('WARN', undefined, undefined, msg(`Hangi sözde ne göstereceği yazılmamış çizim klipleri (speech.json yok), senkronları ölçülemedi: ${unnamed.join(', ')}.`, `Drawn clips that do not say what they show at which words (no speech.json), so they could not be measured: ${unnamed.join(', ')}.`));

  const timed = scenes.filter(({ voice, cues, scene, shots }) => voice && !cues && (scene.overlays?.length || shots.some(({ file }) => drawnProjects(videoDir).some(({ note }) => note && path.resolve(videoDir, note.clip) === file))));
  if (timed.length) add('WARN', undefined, undefined, msg(`Sesin yanında .srt yok, söz zamanları tahmin (bir saniyeden çok şaşabilir): sahne ${timed.map(({ id }) => id).join(', ')}.`, `No .srt beside the voice, so the times of the words are estimates (they can be off by more than a second): scene ${timed.map(({ id }) => id).join(', ')}.`));
  return { findings, rows, starts: Object.fromEntries(scenes.map(({ id, starts }) => [id, starts])) };
}

async function main() {
  const args = process.argv.slice(2);
  const only = args.includes('--scene') ? args[args.indexOf('--scene') + 1] : null;
  const names = args.filter((arg, index) => !arg.startsWith('--') && args[index - 1] !== '--scene');
  const command = ['words', 'times'].includes(names[0]) ? names.shift() : 'check';
  const videoDir = path.resolve(names[0] ?? '');
  if (!names[0] || !existsSync(path.join(videoDir, 'scenes.json'))) { console.error('Usage: npm run speech -- [words|times] "<video folder>" [--scene 7]'); process.exitCode = 1; return; }
  if (command === 'words') {
    for (const { id, scene, cues, shots } of await readScenes(videoDir, { only })) {
      console.log(`\n${msg('Sahne', 'Scene')} ${id}${shots.length > 1 ? ` (${shots.map(({ file, from, to }) => `${path.basename(file)} ${from.toFixed(1)}-${to.toFixed(1)}`).join(', ')})` : ''}`);
      if (cues) for (const { start, end, text } of cues) console.log(`  ${start.toFixed(1)}-${end.toFixed(1)}  ${text}`);
      else console.log(`  ${msg('zamanlar tahmin edilir (.srt yok):', 'times are estimated (no .srt):')} ${scene.text}`);
    }
    return;
  }
  if (command === 'times') {
    const written = await writeTimes(videoDir, { only });
    for (const { name, duration, at } of written) console.log(`explainer/${name}/speech.js  DURATION ${duration}  ${Object.entries(at).map(([id, second]) => `${id} ${second}`).join(', ')}`);
    if (!written.length) console.log(msg('speech.json olan çizim yok.', 'No drawing has a speech.json.'));
    return;
  }
  const { readLooks } = await import('../../scripts/explainer.mjs');
  const { findings, rows } = await checkSync(videoDir, { look: readLooks, only });
  const failed = findings.some(({ level }) => level === 'FAIL');
  const text = [`# ${msg('Söz ve görüntü senkronu', 'Speech and picture in step')}: ${path.basename(videoDir)}`, '', failed ? msg('KALDI', 'FAIL') : msg('GEÇTİ', 'PASS'), '',
    ...(findings.length ? findings.map(({ level, text: line }) => `- **${level}** [sync] ${line}`) : [msg('Ölçülen bir kayma yok.', 'Nothing was measured out of step.')]),
    ...(rows.length ? ['', `| ${msg('Sahne | Ekranda | Söylenir | Görünür', 'Scene | On the screen | Said | Seen')} | |`, '| --- | --- | --- | --- | --- |', ...rows.map(({ scene, what, said, shown, good }) => `| ${scene} | ${what.replaceAll('|', '/')} | ${said.toFixed(1)} | ${shown.toFixed(1)} | ${good ? 'OK' : msg('KAYIK', 'OFF')} |`)] : []), ''].join('\n');
  mkdirSync(path.join(videoDir, 'output', 'check'), { recursive: true });
  if (!only) writeFileSync(path.join(videoDir, 'output', 'check', 'sync.md'), text);
  console.log(text);
  process.exitCode = failed ? 2 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((error) => { console.error(error.message); process.exitCode = 1; });
