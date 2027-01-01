// Usage: npm run render -- <video folder> [--draft] [--speed=calm|fast|gpu] [--gpu] [--fast] [--no-cache]
//   --draft     720p, faster encoding, written as output/video-draft.mp4: the user watches it and approves it on its card
//   (without)   the final render. Only after that approval, in the size chosen on the card: 1080p, 2K or 4K (apps/server/src/renderApproval.js)
//   --approved=1080p|2k|4k  the user approved the draft in the chat while the office was closed; refused while it is open
//   --speed=calm|fast|gpu  how much of the computer the render takes; the user's choice on the card comes first
//   --gpu       the graphics card draws the frames and encodes the video (faster where it works; try it once; or "render": { "gpu": true } in office.config.json)
//   --fast      normal priority (the computer is slower to use meanwhile, the render a little faster)
//   --allow-visuals  final render although the check of the visuals failed (only when the user wants it so)
//   --no-cache  rebuild the Remotion bundle even if the code did not change
// Reads scenes.json (and sound.json, if the sound designer wrote one) in the video folder;
// joins visuals, voice, music and effects into output/video.mp4 and output/captions.srt.
// Once publish.json has a title, the finished video is called output/<title>.mp4 instead (apps/server/src/finalVideo.js).
import { bundle } from '@remotion/bundler';
import { nodeReader } from '@remotion/media-parser/node';
import { parseMedia } from '@remotion/media-parser';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from '../../scripts/lang.mjs';
import { nameFinalVideo } from '../server/src/finalVideo.js';
import { readPorts } from '../server/src/ports.js';
import { approvedQuality, approvedSpeed, DRAFT_SCALE, forgetDraftApproval, GPU_FAILED, QUALITIES, removeDraft, renderLoad, SPEEDS } from '../server/src/renderApproval.js';
import { captionLines, writeSrt } from './captions.mjs';
import { buildInputProps } from './inputProps.mjs';
import { readCuts } from './transitions.mjs';
import { readLook } from './look.mjs';
import { fitMessage, overlapFindings, piecesOf, seenAt } from './overlays.mjs';
import { putInPlace } from './putInPlace.mjs';
import { waitForTurn } from './renderQueue.mjs';
import { checkVideo, DEFAULT_LOUDNESS, loudnessOf, normalizeLoudness } from './quality.mjs';
import { checkVisuals } from './visuals.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const draft = args.includes('--draft');
const useCache = !args.includes('--no-cache');
const videoArg = args.find((arg) => !arg.startsWith('--'));
const videoDir = path.resolve(videoArg ?? '');
const fail = (message) => { console.error(message); process.exit(1); };

// Progress goes to the office screen (a bar with the time left); the office being closed is not a problem.
const officeUrl = `http://127.0.0.1:${readPorts(path.resolve(here, '..', '..')).server}`;
const videoLabel = path.basename(videoDir);
let latest = null;
const report = (info) => {
  latest = info;
  return fetch(`${officeUrl}/render-progress`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ draft, video: videoLabel, folder: videoDir, beat: true, ...info }), signal: AbortSignal.timeout(1500),
  }).catch(() => {});
};
// A sign of life, so the screen does not show a stopped render as if it were still going.
setInterval(() => { if (latest && !['done', 'failed'].includes(latest.phase)) void report(latest); }, 10_000).unref();
// Whatever goes wrong, the screen says so and why.
process.on('uncaughtException', async (error) => {
  console.error(error);
  await report({ phase: 'failed', percent: Math.max(0, latest?.percent ?? 0), message: String(error?.message ?? error).split('\n')[0] });
  process.exit(1);
});
const clock = (seconds) => (seconds >= 60 ? `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s` : `${Math.round(seconds)}s`);

if (!videoArg || !existsSync(path.join(videoDir, 'scenes.json'))) fail(`scenes.json not found: ${videoDir}`);
// No final render before the user has approved the draft. With the office closed there is no card: then the chat's word counts.
const inChat = args.find((arg) => arg.startsWith('--approved='))?.slice('--approved='.length).toLowerCase();
const officeOpen = () => fetch(`${officeUrl}/config`, { signal: AbortSignal.timeout(2000) }).then(({ ok }) => ok, () => false);
const quality = draft ? null : approvedQuality(videoDir) ?? (Object.hasOwn(QUALITIES, inChat ?? '') && !await officeOpen() ? inChat : null);
if (!draft && !quality) {
  fail(msg('Son render başlamadı: taslağı henüz kullanıcı onaylamadı. Önce --draft ile taslağı üret, "video" türünde onay kartında göster (media: output/video-draft.mp4) ve kararı bekle; boyutu (1080p, 2K, 4K) kullanıcı kartta seçer.',
    'The final render did not start: the user has not approved the draft yet. Make the draft with --draft, show it on an approval card of kind "video" (media: output/video-draft.mp4) and wait for the decision; the user picks the size (1080p, 2K, 4K) on the card.'));
}
// A new draft has to be approved anew.
if (draft) forgetDraftApproval(videoDir);
// Several jobs may want to render at once: they take turns.
let toldToWait = false;
await waitForTurn(path.join(here, '.cache', 'render.lock'), videoLabel, { onWait: (other) => {
  if (!toldToWait) console.log(`Another video is rendering (${other || 'unknown'}). This one starts when it is done...`);
  toldToWait = true;
  report({ phase: 'waiting', percent: 0 });
} });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(130));
const plan = JSON.parse(readFileSync(path.join(videoDir, 'scenes.json'), 'utf8'));
/** A mistake in the user's files: one sentence on the screen and in the console, no stack. */
const orFail = async (work) => { try { return await work(); } catch (error) { const message = fitMessage(error.message); await report({ phase: 'failed', percent: 0, message }); return fail(message); } };
const look = await orFail(() => readLook(videoDir, plan));
const fps = 30; // for every size: 2K and 4K are never made with fewer
// Repeated, looped or reversed pictures are found before the long part of the work. A draft is made all the same, to be looked at.
report({ phase: 'bundle', percent: 0 });
const visualCheck = await checkVisuals(videoDir);
for (const { level, id, text } of visualCheck.findings) console.log(`  ${level} [${id}] ${text}`);
if (visualCheck.verdict === 'FAIL' && !draft && !args.includes('--allow-visuals')) {
  const message = msg('Son render başlamadı: görsellerde tekrar, başa sarma, ters oynatma ya da eksik çekim var. Ayrıntı: output/check/visuals.md', 'The final render did not start: visuals are repeated, looped, reversed or missing. See output/check/visuals.md');
  await report({ phase: 'failed', percent: 0, message });
  fail(message);
}
// The generated template registry must exist for the bundle to compile (an empty one when no pack is enabled).
const generatedRegistry = path.join(here, 'src', 'packs', 'registry.generated.ts');
if (!existsSync(generatedRegistry)) {
  mkdirSync(path.dirname(generatedRegistry), { recursive: true });
  writeFileSync(generatedRegistry, "// Generated by scripts/packs.mjs. Do not edit.\nimport type { PackEntry } from './registry';\n\nexport const generated: Record<string, PackEntry> = {};\n");
}
// Every video gets its own look: scenes.json may name it, then the channel's look.json; anything they leave out is picked from the folder name.

// The Remotion bundle (the compiled edit template) is built once and reused until the code or the enabled
// templates change: building it is the slowest fixed step of a render.
const publicDir = path.join(here, 'public');
function codeHash() {
  const hash = createHash('sha256');
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else { const stat = statSync(full); hash.update(`${path.relative(here, full)}:${stat.size}:${stat.mtimeMs}\n`); }
    }
  };
  walk(path.join(here, 'src'));
  for (const file of ['package.json', 'packs/enabled.json']) if (existsSync(path.join(here, file))) hash.update(readFileSync(path.join(here, file)));
  for (const entry of existsSync(publicDir) ? readdirSync(publicDir) : []) if (entry !== 'job') hash.update(entry);
  return hash.digest('hex').slice(0, 16);
}
const cacheRoot = path.join(here, '.cache');
const bundleDir = path.join(cacheRoot, `bundle-${codeHash()}`);
const cached = useCache && existsSync(path.join(bundleDir, 'index.html'));
// Audio and visuals are copied into the bundle's public folder so Remotion can read them.
const jobDir = path.join(bundleDir, 'public', 'job');
if (cached) rmSync(jobDir, { recursive: true, force: true });
const stagingDir = cached ? jobDir : path.join(cacheRoot, 'job-staging');
rmSync(stagingDir, { recursive: true, force: true });
mkdirSync(stagingDir, { recursive: true });
const stage = (file) => {
  if (!file) return undefined;
  const source = path.resolve(videoDir, file);
  if (!existsSync(source)) fail(`File not found: ${file}`);
  // Files of the channel's look come with their full path, those of the video as written in scenes.json.
  const target = path.join(stagingDir, path.isAbsolute(file) ? `look_${path.basename(path.dirname(file))}_${path.basename(file)}` : file.replace(/[\\/]/g, '_'));
  cpSync(source, target);
  return `job/${path.basename(target)}`;
};

const durationOf = async (file) => {
  const { durationInSeconds } = await parseMedia({ src: path.resolve(videoDir, file), fields: { durationInSeconds: true }, reader: nodeReader, acknowledgeRemotionLicense: true });
  return durationInSeconds ?? 0;
};

// "music" may also be a list with "fromScene" and "toScene", and "underVoice" sets how many dB it lies under the voice (music.mjs).
// sound.json: { "music": { "file": "sound/music.mp3", "volume": 0.15 }, "sfx": [{ "scene": 3, "at": 0.2, "file": "sound/whoosh.mp3", "volume": 0.6 }] }
const sound = existsSync(path.join(videoDir, 'sound.json')) ? JSON.parse(readFileSync(path.join(videoDir, 'sound.json'), 'utf8')) : {};
const { inputProps, treatment, changes, spokenFrames, endSeconds, findings, starts, cues } = await orFail(() => buildInputProps({ plan, sound, look, cuts: readCuts(videoDir), videoDir, fps, stage, durationOf, loudnessOf: async (file) => (await loudnessOf(path.resolve(videoDir, file))).loudness, hasFile: (file) => existsSync(path.resolve(videoDir, file)) }));
const { scenes, endScreen } = inputProps;
// Findings of the look, with their time in the whole video. A failure stops the final render, never a draft.
const inVideo = ({ at, scene, ...finding }) => { const index = scenes.findIndex(({ id }) => id === scene); return { ...finding, ...(scene ? { scene } : {}), ...(at === undefined || index < 0 ? {} : { at: Number((starts[index] / fps + at).toFixed(2)) }) }; };
for (const { level, id, text } of findings) if (level !== 'INFO') console.log(`  ${level} [${id}] ${text}`);
if (findings.some(({ level }) => level === 'FAIL') && !draft && !args.includes('--allow-visuals')) {
  const message = `${msg('Son render başlamadı:', 'The final render did not start:')} ${findings.filter(({ level }) => level === 'FAIL').map(({ text }) => text).join(' ')}`;
  await report({ phase: 'failed', percent: 0, message });
  fail(message);
}
console.log(`${scenes.length} scenes, ${(spokenFrames / fps).toFixed(1)} seconds${endScreen ? ` and an end screen of ${endSeconds} seconds from ${clock(spokenFrames / fps)}` : ''}, ${draft ? '720p' : quality}, ${fps} fps. Rendering...`);

// Render settings from workspace/office.config.json: { "render": { "cores": 4, "gpu": true, "priority": "low" } }.
// By default half of the cores are used and the render runs at low priority, so the computer stays usable:
// whatever the user does first gets the processor, the render takes what is left.
const officeConfig = (() => { try { return JSON.parse(readFileSync(path.join(here, '..', '..', 'workspace', 'office.config.json'), 'utf8')); } catch { return {}; } })();
const renderConfig = officeConfig.render ?? {};
const cores = os.cpus().length;
// The final render takes the speed the user chose on the card of the draft instead.
const asked = args.find((arg) => arg.startsWith('--speed='))?.slice('--speed='.length).toLowerCase();
const speed = draft ? null : approvedSpeed(videoDir) ?? (SPEEDS.includes(asked) ? asked : null);
const load = renderLoad(speed, renderConfig, cores);
const concurrency = Math.min(cores, Number(process.env.REMOTION_CONCURRENCY) || load.tabs);
const useGpu = args.includes('--gpu') || load.gpu;
const lowPriority = load.low && !args.includes('--fast');
if (lowPriority) {
  // Chrome and ffmpeg are started by this process and get the same priority (Windows, macOS and Linux).
  try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* not allowed here: keep normal */ }
}
console.log(`${speed ? `Speed: ${speed}. ` : ''}${concurrency}/${cores} cores${useGpu ? ', graphics card on' : ''}${lowPriority ? ', low priority' : ''}`);
const startedAt = Date.now();
if (!cached) {
  console.log('Building the edit template (once until the code changes)...');
  report({ phase: 'bundle', percent: 0 });
  for (const old of existsSync(cacheRoot) ? readdirSync(cacheRoot) : []) if (old.startsWith('bundle-')) rmSync(path.join(cacheRoot, old), { recursive: true, force: true });
  // "@/..." points into apps/render/src (the Remocn components import their helpers that way).
  await bundle({
    entryPoint: path.join(here, 'src', 'index.ts'), publicDir: existsSync(publicDir) ? publicDir : undefined, outDir: bundleDir,
    webpackOverride: (config) => ({ ...config, resolve: { ...config.resolve, alias: { ...(config.resolve?.alias ?? {}), '@': path.join(here, 'src') } } }),
  });
  rmSync(jobDir, { recursive: true, force: true });
  mkdirSync(path.dirname(jobDir), { recursive: true });
  cpSync(stagingDir, jobDir, { recursive: true });
  rmSync(stagingDir, { recursive: true, force: true });
}
const serveUrl = bundleDir;
const browserExecutable = process.env.REMOTION_BROWSER || null;
const composition = await orFail(() => selectComposition({ serveUrl, id: 'ChannelVideo', inputProps, browserExecutable, ...(useGpu ? { chromiumOptions: { gl: 'angle' } } : {}) }));
const outputDir = path.join(videoDir, 'output');
mkdirSync(outputDir, { recursive: true });
// Overlays were measured with the real fonts just now: which of them cover each other?
const covered = overlapFindings(scenes, composition.props.overlayBoxes ?? [], fps);
for (const { level, id, text } of covered) console.log(`  ${level} [${id}] ${text}`);
const lookFindings = [...findings, ...covered].map(inVideo);
const overlayMoments = scenes.flatMap((scene, index) => (scene.overlays ?? []).map((overlay) => ({ scene: scene.id, type: overlay.type, text: piecesOf(overlay)[0].text, at: Number(((starts[index] + seenAt(overlay)) / fps).toFixed(2)) })));
// What was picked is written down, so the next video's planning can avoid repeating it; the check after the render reads the rest.
writeFileSync(path.join(outputDir, 'treatment.json'), JSON.stringify({ captionStyle: inputProps.captions ? treatment.captionStyle : 'none', grade: treatment.grade, motionSet: treatment.motionSet, transitionSet: treatment.transitionSet, ...(look ? { fixedByLook: Object.keys(look) } : {}), ...(endScreen ? { endScreen: { from: spokenFrames / fps, seconds: endSeconds } } : {}), scenes: scenes.map((scene) => ({ id: scene.id, motion: scene.motion, transition: scene.transition, template: scene.template?.id })), ...(changes.length ? { changes } : {}), ...(lookFindings.length ? { findings: lookFindings } : {}), ...(overlayMoments.length ? { overlays: overlayMoments } : {}) }, null, 2));
const finalFile = path.join(outputDir, draft ? 'video-draft.mp4' : 'video.mp4');
// The old video may be open on the approval card or in a player: the new one is written next to it and takes its place at the end.
const outputLocation = finalFile.replace(/\.mp4$/, '.rendering.mp4');
rmSync(outputLocation, { force: true });

let last = -1;
let lastReported = -1;
let renderStartedAt = Date.now();
let smoothedRate = 0; // seconds per percent, averaged so the estimate does not jump
const GPU_BITRATE = { '1080p': '16M', '2k': '28M', '4k': '60M' };
const run = (gpu) => renderMedia({
  composition, serveUrl, codec: 'h264', outputLocation, inputProps,
  // The edit is always drawn 1080 high and enlarged as a whole, so nothing moves between the draft and the final video.
  browserExecutable, concurrency, timeoutInMilliseconds: 120_000, scale: draft ? DRAFT_SCALE : QUALITIES[quality],
  // With the graphics card on, it encodes the video and Chrome draws the frames on it too (ANGLE).
  hardwareAcceleration: gpu ? 'if-possible' : 'disable',
  ...(gpu ? { chromiumOptions: { gl: 'angle' } } : {}),
  // The card's encoder has no quality setting of its own here, and its default of about 2 Mbit/s is far too little.
  ...(gpu ? { videoBitrate: draft ? '6M' : GPU_BITRATE[quality] } : {}),
  // x264Preset only applies to the processor's encoder.
  ...(draft ? { jpegQuality: 70, ...(gpu ? {} : { x264Preset: 'veryfast' }) } : {}),
  onProgress: ({ progress }) => {
    const percent = Math.floor(progress * 100);
    const elapsed = (Date.now() - renderStartedAt) / 1000;
    // The time left needs a little data first: before 3% (or 3 seconds) it would be a guess.
    let etaSeconds;
    if (progress >= 0.03 && elapsed >= 3) {
      const rate = elapsed / (progress * 100);
      smoothedRate = smoothedRate ? smoothedRate * 0.8 + rate * 0.2 : rate;
      etaSeconds = Math.max(0, smoothedRate * (100 - progress * 100));
    }
    if (percent !== lastReported) { lastReported = percent; report({ phase: 'frames', percent, etaSeconds, elapsedSeconds: elapsed }); }
    if (percent >= last + 10) { last = percent; console.log(`%${percent}${etaSeconds !== undefined ? `  ~${clock(etaSeconds)} left` : ''}`); }
  },
});
renderStartedAt = Date.now();
report({ phase: 'frames', percent: 0 });
if (useGpu && existsSync(GPU_FAILED) && !args.includes('--gpu')) {
  console.log('The graphics card failed on this computer before; rendering with the processor. (Delete apps/render/.cache/gpu-failed to try again.)');
  await run(false);
} else if (useGpu) {
  try {
    await run(true);
  } catch (error) {
    // Some cards or drivers fail only partway through: render again with the processor instead of giving up.
    console.log(`The graphics card could not render (${String(error.message).split('\n')[0].slice(0, 160)}). Rendering again with the processor...`);
    writeFileSync(GPU_FAILED, new Date().toISOString());
    last = -1;
    lastReported = -1;
    renderStartedAt = Date.now();
    smoothedRate = 0;
    await run(false);
  }
} else {
  await run(false);
}

void report({ phase: 'finishing', percent: 100 });

// Caption file that can also be uploaded to YouTube separately.
writeFileSync(path.join(outputDir, 'captions.srt'), writeSrt(captionLines({ scenes, cues, starts, fps })));
// Where every scene lies, for the measuring below: the caption file may have several lines for one scene.
const times = (from, frames) => ({ start: from / fps, end: (from + frames) / fps });
writeFileSync(path.join(outputDir, 'scene-times.json'), JSON.stringify({ scenes: scenes.map(({ id, durationInFrames }, index) => ({ id, ...times(starts[index], durationInFrames) })), ...(inputProps.intro ? { intro: times(starts[inputProps.intro.after] + scenes[inputProps.intro.after].durationInFrames, inputProps.intro.durationInFrames) } : {}) }, null, 2));
rmSync(jobDir, { recursive: true, force: true });
// Sound level and measurements. Neither may cost the user the finished video: on an error the render stays as it is.
// "render": { "loudness": -16 } changes the target, false leaves the sound alone.
const targetLoudness = Number(renderConfig.loudness) || DEFAULT_LOUDNESS;
if (renderConfig.loudness !== false) {
  try {
    const before = await normalizeLoudness(outputLocation, targetLoudness);
    if (before !== null) console.log(`Loudness ${before.toFixed(1)} -> ${targetLoudness} LUFS`);
  } catch (error) { console.log(`Loudness was not changed (${String(error.message).split('\n')[0].slice(0, 160)}).`); }
}
try {
  await putInPlace(outputLocation, finalFile, { onRetry: () => report({ phase: 'finishing', percent: 100 }) });
} catch (error) {
  const kept = finalFile.replace(/\.mp4$/, '-new.mp4');
  rmSync(kept, { force: true });
  renameSync(outputLocation, kept);
  const names = [path.basename(finalFile), path.basename(kept)];
  const message = msg(`Video bitti ama ${names[0]} başka bir programda açık; bu yüzden ${names[1]} adıyla kaydedildi. O programı kapatıp dosyanın adını değiştir.`,
    `The video is finished but ${names[0]} is open in another program, so it was saved as ${names[1]}. Close that program and rename the file.`);
  await report({ phase: 'failed', percent: 100, message });
  fail(`${message} (${error.code ?? error.message})`);
}
const doneFile = draft ? finalFile : nameFinalVideo(videoDir) ?? finalFile;
try {
  const check = await checkVideo(videoDir, { draft, targetLoudness });
  console.log(`Measured: ${check.verdict}, ${check.findings.length} finding(s). See output/check/report.md`);
  for (const { level, id, at, text } of check.findings) console.log(`  ${level} [${id}]${at === undefined ? '' : ` ${at}s`} ${text}`);
  if (!draft && check.verdict !== 'FAIL' && removeDraft(videoDir)) console.log('The approved draft was removed; the finished video stays.');
} catch (error) { console.log(`The video could not be measured (${String(error.message).split('\n')[0].slice(0, 160)}).`); }
console.log(`Done in ${Math.round((Date.now() - startedAt) / 1000)}s: ${doneFile}`);
await report({ phase: 'done', percent: 100, elapsedSeconds: (Date.now() - startedAt) / 1000 });
