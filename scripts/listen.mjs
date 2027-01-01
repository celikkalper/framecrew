// Listens to the narration of a video on this computer and compares it with the script (whisper.cpp; free, nothing is uploaded):
//   npm run listen -- "<video folder>" --lang en             every recording; what was heard before and has not changed is not heard again
//   npm run listen -- "<video folder>" --lang en --scenes 3,7
//   npm run listen -- status                                 is it set up, and how much would be downloaded
//   npm run listen -- setup                                  downloads it once, for all languages (only after the user said yes)
// Writes output/check/voice.md and voice.json. Ends with 0 even when something was found, and with 3 when it is not set up: the video goes on without it.
import { execFile, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { constants, cpus, homedir, setPriority, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareSpeech, endsAbruptly, levels, longestPause, longForText, piecesOf } from '../apps/render/hearing.mjs';
import { msg } from './lang.mjs';

// The same folder as the office's Flow tool, so it is downloaded once for both.
const home = () => process.env.FLOW_MCP_HOME ?? path.join(homedir(), '.framecrew-flow');
// One language file for every language, English included: one download, one question.
const model = { file: 'ggml-large-v3-turbo-q5_0.bin', mb: 574, sha256: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2' };
const modelHost = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main';
const build = 'b5907';
const fromMakers = `https://github.com/ggml-org/whisper.cpp/releases/download/${build}`;
// The makers offer no program for the Mac; ours is built from their code by .github/workflows/whisper-mac.yml.
const programs = {
  'win32-x64': { url: `${fromMakers}/whisper-bin-x64.zip`, mb: 9, sha256: 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b' },
  'win32-arm64': { url: `${fromMakers}/whisper-bin-win-cpu-arm64.zip`, mb: 4, sha256: '4e522946827dcbc517d3cd7ee8d6cfe760e8143076924ac8513622694aa3ccfd' },
  'linux-x64': { url: `${fromMakers}/whisper-bin-ubuntu-x64.tar.gz`, mb: 10, sha256: 'a6199027fe5b4239c84171d2bca4c0ff44ec86a515494d5a39b237b212d429bd' },
};
const rate = 16000;
const pause = 1.5; // seconds of silence inside a recording that are worth a look

const run = (file, args, options = {}) => new Promise((resolve, reject) => {
  const child = execFile(file, args, { maxBuffer: 64 * 1024 * 1024, windowsHide: true, ...options }, (error, stdout, stderr) => (error ? reject(Object.assign(error, { stderr })) : resolve({ stdout, stderr })));
  // The computer stays usable meanwhile.
  try { setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* already done */ }
});
const onPath = (name) => spawnSync(process.platform === 'win32' ? 'where' : 'which', [name], { encoding: 'utf8', windowsHide: true }).stdout?.split(/\r?\n/)[0]?.trim() || null;
function findIn(folder, name) {
  if (!existsSync(folder)) return null;
  const found = readdirSync(folder, { recursive: true }).find((file) => path.basename(String(file)) === name);
  return found ? path.join(folder, String(found)) : null;
}

const settings = () => { try { return JSON.parse(readFileSync(fileURLToPath(new URL('../workspace/office.config.json', import.meta.url)), 'utf8')); } catch { return {}; } };

/** The language code of `--lang`, e.g. "pt" for "pt-BR". */
export const languageOf = (value = '') => { const code = String(value).trim().toLowerCase().split(/[-_]/)[0]; return /^[a-z]{2,3}$/.test(code) ? code : null; };

export function programFile() {
  const name = process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli';
  return process.env.FLOW_MCP_WHISPER ?? findIn(path.join(home(), 'whisper', build), name) ?? onPath(name);
}
export function modelFile() {
  const places = [home() + '/models', path.join(homedir(), '.cache', 'whisper-models'), path.join(homedir(), '.cache', 'whisper.cpp')].map((folder) => path.join(folder, model.file));
  return places.find((file) => existsSync(file)) ?? null;
}

/** What is there and what is missing. */
export function status(system = `${process.platform}-${process.arch}`) {
  const program = programFile();
  const words = modelFile();
  const offered = programs[system];
  return { ready: Boolean(program && words), program, model: words, possible: Boolean(program || offered), megabytes: (program ? 0 : offered?.mb ?? 0) + (words ? 0 : model.mb) };
}

async function sha256(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
async function download(url, target, expected) {
  mkdirSync(path.dirname(target), { recursive: true });
  const part = `${target}.part`;
  try {
    await run('curl', ['-L', '--fail', '--silent', '--show-error', '--connect-timeout', '20', '--retry', '2', '-o', part, url]);
    if (await sha256(part) !== expected) throw new Error(msg('inen dosya beklenen dosya değil', 'the file that arrived is not the expected one'));
    renameSync(part, target);
  } catch (error) {
    rmSync(part, { force: true });
    throw new Error(msg(`İndirilemedi: ${path.basename(target)} (${String(error.stderr || error.message).trim().split('\n').at(-1)})`, `Could not be downloaded: ${path.basename(target)} (${String(error.stderr || error.message).trim().split('\n').at(-1)})`));
  }
}

export async function setup() {
  const now = status();
  if (!now.possible) throw new Error(notPossible());
  const jobs = [];
  if (!now.model) jobs.push(download(`${modelHost}/${model.file}`, path.join(home(), 'models', model.file), model.sha256));
  if (!now.program) jobs.push((async () => {
    const offered = programs[`${process.platform}-${process.arch}`];
    const folder = path.join(home(), 'whisper', build);
    const archive = path.join(home(), 'whisper', path.basename(offered.url));
    await download(offered.url, archive, offered.sha256);
    mkdirSync(folder, { recursive: true });
    // The tar of Windows itself reads zip files; the one of Git Bash does not.
    await run(process.platform === 'win32' ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar', ['-xf', archive, '-C', folder]);
    rmSync(archive, { force: true });
  })());
  await Promise.all(jobs);
  if (!status().ready) throw new Error(msg('Ses tanıma programı kurulduktan sonra bulunamadı.', 'The speech recogniser was not found after it was set up.'));
}
const notPossible = () => msg('Bu bilgisayar için hazır bir ses tanıma programı yok. whisper.cpp kuruluysa kullanılır.', 'There is no ready speech recogniser for this computer. whisper.cpp is used when it is installed.');

/** Scenes with a recording: [{ id, file, text }]. */
export function recordings(videoDir) {
  const { scenes = [] } = JSON.parse(readFileSync(path.join(videoDir, 'scenes.json'), 'utf8'));
  return scenes.flatMap((scene, index) => {
    const id = scene.id ?? index + 1;
    if (!scene.audio || !String(scene.text ?? '').trim()) return [];
    const file = path.resolve(videoDir, scene.audio);
    return existsSync(file) ? [{ id, file, text: String(scene.text) }] : [];
  });
}

const textOf = (file) => JSON.parse(readFileSync(file, 'utf8')).transcription.map(({ text }) => text).join('').replace(/[[(♪*][^\])♪*]*[\])♪*]/g, ' ').replace(/\s+/g, ' ').trim();

/** A 16-bit mono WAV file of these samples. */
function waveOf(samples) {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + samples.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(samples.length, 40);
  return Buffer.concat([head, samples]);
}

/** Hears the sound files in pieces of at most `most` seconds: one text for each. One start for all: reading the language file takes time. */
async function hear(waves, lang, most, work) {
  const pieces = waves.flatMap(({ wave, level }, owner) => piecesOf(level, most).map(([from, to], index) => {
    const file = path.join(work, `${most}-${owner}-${index}.wav`);
    const start = wave.indexOf('data', 12, 'latin1') + 8;
    writeFileSync(file, waveOf(wave.subarray(start + Math.round(from * rate) * 2, start + Math.round(to * rate) * 2)));
    return { file, owner };
  }));
  const threads = String(Math.max(2, Math.floor(cpus().length / 2)));
  await run(programFile(), ['-m', modelFile(), '-l', lang, '-t', threads, '-oj', '-np', '-nt', '-sns', '-mc', '0', ...pieces.flatMap(({ file }) => ['-f', file])]).catch((error) => {
    const reason = String(error.stderr || error.message).trim().split('\n').at(-1);
    throw new Error(msg(`Ses tanıma çalışmadı: ${reason}`, `The speech recogniser failed: ${reason}`));
  });
  return waves.map((_, owner) => pieces.filter((piece) => piece.owner === owner).map(({ file }) => (existsSync(`${file}.json`) ? textOf(`${file}.json`) : '')).join(' ').trim());
}

const serious = (findings) => findings.filter(({ level }) => level === 'LISTEN').length;

/** Scenes that name a sound file that is not there. */
export const withoutFile = (videoDir) => (JSON.parse(readFileSync(path.join(videoDir, 'scenes.json'), 'utf8')).scenes ?? [])
  .flatMap((scene, index) => (scene.audio && !existsSync(path.resolve(videoDir, scene.audio)) ? [scene.id ?? index + 1] : []));

/** Hears a few recordings. Returns Map(file -> { heard, cutEnd, pause }). */
async function hearAll(list, lang) {
  const { runFfmpeg } = await import('../apps/render/quality.mjs');
  const work = mkdtempSync(path.join(tmpdir(), 'framecrew-listen-'));
  try {
    const waves = await Promise.all(list.map(async ({ file }, index) => {
      const target = path.join(work, `${index}.wav`);
      await runFfmpeg(['-v', 'error', '-y', '-i', file, '-vn', '-ar', String(rate), '-ac', '1', '-c:a', 'pcm_s16le', target]);
      const wave = readFileSync(target);
      return { wave, level: levels(wave, rate) };
    }));
    const heard = await hear(waves, lang, 28, work);
    // What looks wrong is heard once more, cut in other places: a slip of the recogniser seldom comes twice, a word that is not there stays away.
    const doubtful = list.flatMap(({ text }, index) => (serious(compareSpeech(text, heard[index], { lang })) ? [index] : []));
    if (doubtful.length) {
      const again = await hear(doubtful.map((index) => waves[index]), lang, 13, work);
      doubtful.forEach((index, at) => {
        const [first, second] = [heard[index], again[at]].map((text) => compareSpeech(list[index].text, text, { lang }));
        if (serious(second) < serious(first) || (serious(second) === serious(first) && second.length < first.length)) heard[index] = again[at];
      });
    }
    // The recogniser tends to write a sentence that is said twice only once. In short pieces each of the two stands alone.
    const long = list.flatMap((scene, index) => (scene.long && !compareSpeech(scene.text, heard[index], { lang }).some(({ id }) => id === 'repeated') ? [index] : []));
    if (long.length) {
      const short = await hear(long.map((index) => waves[index]), lang, 6, work);
      long.forEach((index, at) => { if (compareSpeech(list[index].text, short[at], { lang }).some(({ id, level }) => id === 'repeated' && level === 'LISTEN')) heard[index] = short[at]; });
    }
    return new Map(list.map(({ file }, index) => [file, { heard: heard[index], cutEnd: endsAbruptly(waves[index].level), pause: longestPause(waves[index].level) }]));
  } finally { rmSync(work, { recursive: true, force: true }); }
}

const describe = ({ id, wanted, heard, seconds, at }) => ({
  silent: msg('neredeyse hiç konuşma duyulmadı', 'hardly any speech was heard'),
  other: msg(`başka bir metin okunuyor gibi: "${heard}..."`, `it seems to read another text: "${heard}..."`),
  missing: msg(`atlanmış olabilir: "${wanted}"${heard ? ` (duyulan: "${heard}")` : ''}`, `may have been left out: "${wanted}"${heard ? ` (heard: "${heard}")` : ''}`),
  end: msg(`sonu eksik olabilir: "${wanted}"${heard ? ` (duyulan: "${heard}")` : ''}`, `the end may be missing: "${wanted}"${heard ? ` (heard: "${heard}")` : ''}`),
  repeated: msg(`iki kez söylenmiş olabilir: "${heard}"`, `may have been said twice: "${heard}"`),
  added: msg(`senaryoda olmayan söz: "${heard}"`, `not in the script: "${heard}"`),
  different: msg(`"${wanted}" yerine "${heard}" duyuldu`, `"${heard}" was heard for "${wanted}"`),
  cut: msg(`ses aniden bitiyor, son sözlere bak: "${wanted}"`, `the sound stops suddenly, check the last words: "${wanted}"`),
  pause: msg(`${at?.toFixed(1)}. saniyede ${seconds?.toFixed(1)} saniyelik sessizlik`, `${seconds?.toFixed(1)} seconds of silence at ${at?.toFixed(1)}`),
})[id];

export function report(scenes, lang, total = scenes.length, absent = []) {
  const listen = scenes.filter(({ findings }) => findings.some(({ level }) => level === 'LISTEN'));
  const hints = scenes.filter((scene) => !listen.includes(scene) && scene.findings.length);
  const lines = (list) => list.flatMap(({ id, audio, findings }) => [`- **${msg('Sahne', 'Scene')} ${id}** (${audio})`, ...findings.map((finding) => `  - ${finding.level === 'HINT' ? msg('ipucu: ', 'hint: ') : ''}${describe(finding)}`)]);
  return [`# ${msg('Seslendirme kontrolü', 'Narration check')}`, '',
    msg(`${scenes.length} kayıt dinlendi (${lang}). Dinlenmesi gereken: ${listen.length}, yalnızca ipucu: ${hints.length}.`, `${scenes.length} recordings heard (${lang}). To listen to: ${listen.length}, hints only: ${hints.length}.`),
    ...(scenes.length < total ? [msg(`Henüz dinlenmeyen kayıt: ${total - scenes.length}. Aynı komut kaldığı yerden devam eder.`, `Not heard yet: ${total - scenes.length}. The same command goes on from there.`)] : []),
    ...(absent.length ? [msg(`Ses dosyası olmayan sahneler: ${absent.join(', ')}.`, `Scenes without their sound file: ${absent.join(', ')}.`)] : []),
    '', `## ${msg('Dinle', 'Listen to these')}`, '', ...(listen.length ? lines(listen) : [msg('Yok.', 'None.')]),
    '', `## ${msg('İpuçları', 'Hints')}`, '', msg('Çoğu zaman tanıma programının yanlış duyduğu bir isim ya da sayıdır.', 'Most often a name or a figure the recogniser misheard.'), '', ...(hints.length ? lines(hints) : [msg('Yok.', 'None.')]),
    '', msg('Ton, vurgu ve duygu ölçülmez; onlar için dinlemek gerekir. Bir kayıt ancak kullanıcı onaylarsa yeniden yapılır (kredi harcar).', 'Tone, stress and feeling are not measured; they need an ear. A recording is made again only when the user agrees (it costs credits).'), ''].join('\n');
}

export async function listen(videoDir, lang, only = null) {
  const dir = path.join(videoDir, 'output', 'check');
  const file = path.join(dir, 'voice.json');
  let before = {};
  try { const old = JSON.parse(readFileSync(file, 'utf8')); if (old.lang === lang && old.model === model.file) before = Object.fromEntries(old.scenes.map((scene) => [scene.audio, scene])); } catch { /* the first time */ }
  const all = recordings(videoDir).map((scene) => { const { size, mtimeMs } = statSync(scene.file); return { ...scene, audio: path.relative(videoDir, scene.file).replaceAll('\\', '/'), stamp: `${size}-${Math.round(mtimeMs)}`, size }; });
  // Files of one kind have the same quality, so their size tells their length.
  for (const kind of new Set(all.map(({ file: sound }) => path.extname(sound)))) { const same = all.filter(({ file: sound }) => path.extname(sound) === kind); longForText(same).forEach((long, index) => { same[index].long = long; }); }
  const known = (scene) => before[scene.audio]?.stamp === scene.stamp;
  const wanted = all.filter((scene) => !only || only.includes(String(scene.id)));
  const fresh = wanted.filter((scene) => only || !known(scene));
  const results = new Map();
  mkdirSync(dir, { recursive: true });
  const save = () => {
    const scenes = all.flatMap((scene) => {
      const result = results.get(scene.file) ?? (known(scene) ? before[scene.audio] : null);
      if (!result) return [];
      const { heard, cutEnd, pause: gap } = result;
      const findings = compareSpeech(scene.text, heard, { lang, cutEnd });
      if (gap?.seconds >= pause) findings.push({ level: 'HINT', id: 'pause', ...gap });
      return [{ id: scene.id, audio: scene.audio, stamp: scene.stamp, heard, cutEnd, pause: gap, findings }];
    });
    writeFileSync(file, JSON.stringify({ lang, model: model.file, scenes }, null, 1));
    const text = report(scenes, lang, all.length, withoutFile(videoDir));
    writeFileSync(path.join(dir, 'voice.md'), text);
    return { scenes, text };
  };
  // Saved after every second recording: a command that is cut off goes on from there.
  for (let from = 0; from < fresh.length; from += 2) {
    for (const [name, result] of await hearAll(fresh.slice(from, from + 2), lang)) results.set(name, result);
    save();
    console.log(msg(`${Math.min(from + 2, fresh.length)}/${fresh.length} kayıt dinlendi.`, `${Math.min(from + 2, fresh.length)} of ${fresh.length} recordings heard.`));
  }
  return save();
}

async function main() {
  const args = process.argv.slice(2);
  const value = (name) => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1]; };
  const first = args.find((arg, index) => !arg.startsWith('--') && !['--lang', '--scenes'].includes(args[index - 1]));
  const lang = languageOf(value('--lang'));
  if (!first || (!lang && !['setup', 'status'].includes(first))) { console.error('Usage: npm run listen -- "<video folder>" --lang <the channel\'s video language, e.g. en> [--scenes 3,7]   |   status   |   setup'); process.exitCode = 1; return; }
  // The user said no when asked.
  if (!['setup', 'status'].includes(first) && settings().voiceCheck === false) { console.log(msg('Ses kontrolü bu ofiste kapalı.', 'The narration check is switched off in this office.')); return; }
  const now = status();
  if (first === 'setup') { if (!now.ready) await setup(); console.log(msg('Ses kontrolü hazır.', 'The narration check is ready.')); return; }
  if (first === 'status' || !now.ready) {
    console.log(now.ready ? msg('Ses kontrolü hazır.', 'The narration check is ready.')
      : now.possible ? msg(`Ses kontrolü kurulu değil. Bütün diller için bir kez ${now.megabytes} MB indirilir; ücretsizdir ve ses bu bilgisayardan çıkmaz. Kullanıcı isterse: npm run listen -- setup`, `The narration check is not set up. It downloads ${now.megabytes} MB once, for all languages; it is free and no sound leaves this computer. If the user wants it: npm run listen -- setup`)
        : notPossible());
    if (!now.ready) process.exitCode = 3;
    return;
  }
  const { text } = await listen(path.resolve(first), lang, value('--scenes')?.split(',').map((id) => id.trim()).filter(Boolean) ?? null);
  console.log(text);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch((error) => { console.error(error.message); process.exitCode = 1; });
