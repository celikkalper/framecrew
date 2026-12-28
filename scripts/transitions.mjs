// The transitions of the edit: 501 of gl-transitions, 19 of Remotion and 9 of the office's own.
//   npm run transitions -- list [relation]         what the office uses for each relation (same, detail, place...)
//   npm run transitions -- find <words>            search all of them (English words: paper, blur, zoom, wipe...)
//   npm run transitions -- info <name>             what one looks like, and its settings
//   npm run transitions -- look "<video folder>"   every change of picture side by side: output/check/cuts.md and cuts-N.png
//   npm run transitions -- check "<video folder>"  is cuts.json complete, and does the rhythm hold?
// The choice itself is in cuts.json in the video folder; see setup/guides/transitions.md. Costs no credits.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readLook } from '../apps/render/look.mjs';
import { eachFrame, writeSheet } from '../apps/render/quality.mjs';
import { applyCuts, changesOf, checkCuts, isQuiet, kitOf, readCuts, readLibrary, RELATIONS } from '../apps/render/transitions.mjs';
import { msg } from './lang.mjs';

const fail = (text) => { console.error(text); process.exit(1); };
const line = ({ name, description, tags }) => `- ${name} | ${tags.join(', ')} | ${description}`;
const CELL = { width: 320, height: 180, columns: 4, rows: 6 };
const isClip = (file) => /\.(mp4|mov|webm|m4v)$/i.test(file ?? '');

function openVideo(folder) {
  const videoDir = path.resolve(folder ?? '');
  if (!folder || !existsSync(path.join(videoDir, 'scenes.json'))) fail(msg('Video klasörünü yaz (içinde scenes.json olmalı).', 'Give the video folder (it must hold scenes.json).'));
  const plan = JSON.parse(readFileSync(path.join(videoDir, 'scenes.json'), 'utf8').replace(/^\uFEFF/, ''));
  return { videoDir, plan, look: readLook(videoDir, plan) };
}

/** A pair is told from its neighbour by a white edge. */
function framed(cell, index) {
  const { width, height } = CELL;
  const out = Buffer.from(cell);
  out.fill(255, 0, width * 3 * 3);
  for (let y = 0; y < height; y += 1) { const at = y * width * 3; if (index % 2 === 0) out.fill(255, at, at + 18); else out.fill(255, at + (width - 6) * 3, at + width * 3); }
  return out;
}

/** The last picture of what leaves on the left, the first picture of what comes on the right; two changes in a row. */
async function look(folder) {
  const { videoDir, plan } = openVideo(folder);
  const changes = changesOf(plan);
  if (!changes.length) fail(msg('Bu videoda değişen görsel yok.', 'No picture changes in this video.'));
  const out = path.join(videoDir, 'output', 'check');
  mkdirSync(out, { recursive: true });
  for (const name of readdirSync(out)) if (/^cuts-\d+\.png$/.test(name)) rmSync(path.join(out, name));
  const perSheet = (CELL.columns / 2) * CELL.rows;
  // First and last picture of every file, each file read once.
  const ends = new Map();
  const blank = Buffer.alloc(CELL.width * CELL.height * 3, 128);
  const files = [...new Set(changes.flatMap(({ from, visual }) => [from, visual]))].filter((file) => file && existsSync(path.resolve(videoDir, file)));
  const read = async (file) => {
    let first; let last;
    await eachFrame(path.resolve(videoDir, file), { fps: isClip(file) ? 4 : 1, width: CELL.width, height: CELL.height, pixelFormat: 'rgb24' }, (frame) => { last = Buffer.from(frame); first ??= last; });
    ends.set(file, { first, last });
  };
  for (let from = 0; from < files.length; from += 4) await Promise.all(files.slice(from, from + 4).map(read));
  const sheets = [];
  for (let from = 0; from < changes.length; from += perSheet) {
    const part = changes.slice(from, from + perSheet);
    const file = `cuts-${sheets.length + 1}.png`;
    writeSheet(part.flatMap(({ from: old, visual }) => [ends.get(old)?.last ?? blank, ends.get(visual)?.first ?? blank]).map(framed), CELL, path.join(out, file));
    sheets.push({ file, part });
  }
  const lines = [`# ${msg('Görsel değişimleri', 'Changes of picture')} (${changes.length})`, '', msg('Her satırda iki değişim var; her birinde solda giden, sağda gelen görsel.', 'Two changes in a row; in each the picture that leaves is on the left, the one that comes on the right.'), ''];
  for (const { file, part } of sheets) {
    lines.push(`## ${file}`, '');
    part.forEach((change, at) => lines.push(`- **${change.to}** (${msg('satır', 'row')} ${Math.floor(at / 2) + 1}, ${at % 2 ? msg('sağ', 'right') : msg('sol', 'left')}): ${change.from ?? '-'} → ${change.visual ?? '-'}${change.say ? ` · "${change.say}"` : ''}${change.prompt ? ` · ${String(change.prompt).slice(0, 160)}` : ''}`));
    lines.push('');
  }
  writeFileSync(path.join(out, 'cuts.md'), `${lines.join('\n')}\n`);
  console.log(msg(`${changes.length} değişim, ${sheets.length} resim: ${path.join(out, 'cuts.md')}`, `${changes.length} changes, ${sheets.length} pictures: ${path.join(out, 'cuts.md')}`));
}

function check(folder) {
  const { videoDir, plan, look: channelLook } = openVideo(folder);
  const cuts = readCuts(videoDir);
  if (!cuts) fail(msg('cuts.json yok. Önce: npm run transitions -- look "<video klasörü>"', 'There is no cuts.json. First: npm run transitions -- look "<video folder>"'));
  const findings = checkCuts(plan, cuts);
  // The lengths are only known in the render; long enough ones stand in for them here.
  const scenes = plan.scenes.map((scene, index) => ({ id: String(scene.id ?? index + 1).padStart(2, '0'), transition: scene.transition, durationInFrames: 900, ...(scene.shots?.length > 1 ? { shots: scene.shots.filter((shot) => shot?.visual).map((shot) => ({ transition: shot.transition, durationInFrames: 300 })) } : {}) }));
  const chosen = findings.some(({ level }) => level === 'FAIL') ? [] : applyCuts(scenes, { cuts, kit: kitOf(path.basename(videoDir), channelLook), fps: 30, stage: (file) => file, note: (finding) => findings.push(finding) });
  for (const { level, text } of findings) console.log(`${level} ${text}`);
  const count = {};
  for (const { name } of chosen) count[name] = (count[name] ?? 0) + 1;
  for (const [name, times] of Object.entries(count).sort((a, b) => b[1] - a[1])) console.log(`${String(times).padStart(4)}  ${name}${isQuiet(name) ? '' : msg('  (göze çarpan)', '  (catches the eye)')}`);
  if (findings.some(({ level }) => level === 'FAIL')) process.exit(1);
  console.log(findings.length ? msg('Uyarılar var.', 'There are warnings.') : msg('Geçişler tamam.', 'The transitions are in order.'));
}

function find(words) {
  const terms = words.map((word) => word.toLowerCase());
  const found = [...readLibrary().values()].filter((entry) => { const text = `${entry.name} ${entry.tags.join(' ')} ${entry.description}`.toLowerCase(); return terms.every((term) => text.includes(term)); });
  console.log(found.length ? found.slice(0, 40).map(line).join('\n') : msg('Sonuç yok. İngilizce kelimelerle ara.', 'No results.'));
  if (found.length > 40) console.log(msg(`... (${found.length} sonuç; aramayı daralt)`, `... (${found.length} results; narrow the search)`));
}

function info(name) {
  const entry = readLibrary().get(name);
  if (!entry) fail(msg(`Bulunamadı: ${name}`, `Not found: ${name}`));
  console.log(`${line(entry)}\n${msg('Yapan', 'By')}: ${entry.author} (${entry.license})`);
  for (const [key, value] of Object.entries(entry.params)) console.log(`  ${key} = ${JSON.stringify(entry.defaults[key])}${value.description ? `  ${value.description}` : ''}`);
}

const [command, ...rest] = process.argv.slice(2);
if (command === 'look') await look(rest[0]);
else if (command === 'check') check(rest[0]);
else if (command === 'find' && rest.length) find(rest);
else if (command === 'info') info(rest[0]);
else if (command === 'list') for (const [relation, set] of Object.entries(RELATIONS)) { if (!rest[0] || rest[0] === relation) console.log(`${relation}: ${set.map(({ transition, seconds }) => `${transition}${seconds ? ` (${seconds} s)` : ''}`).join(', ')}`); }
else console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(0, 8).map((text) => text.replace(/^\/\/ ?/, '')).join('\n'));
