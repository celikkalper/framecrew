// The final render starts only after the user has approved the draft on its card, in the size chosen there. The decision lies beside the
// draft (output/draft-approval.json): the render reads it, and a new draft removes it.
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** How much larger than the 1920 x 1080 the edit is drawn in. Everything renders at 30 frames a second. */
export const QUALITIES = { '1080p': 1, '2k': 4 / 3, '4k': 2 };
export const DRAFT_SCALE = 2 / 3; // 720p
export const RECORD = 'draft-approval.json';

const draftFile = (videoDir) => path.join(videoDir, 'output', 'video-draft.mp4');
const recordFile = (videoDir) => path.join(videoDir, 'output', RECORD);

export function qualityOptions(language) {
  const tr = language !== 'en';
  return [
    { id: '1080p', title: '1080p (1920 x 1080)', reason: tr ? '30 kare/sn. En hızlı render, en küçük dosya.' : '30 frames/s. The fastest render and the smallest file.' },
    { id: '2k', title: '2K (2560 x 1440)', reason: tr ? '30 kare/sn. Yaklaşık iki kat piksel: render daha uzun sürer.' : '30 frames/s. About twice the pixels: the render takes longer.' },
    { id: '4k', title: '4K (3840 x 2160)', reason: tr ? '30 kare/sn. Dört kat piksel: en uzun render, en büyük dosya.' : '30 frames/s. Four times the pixels: the longest render and the largest file.' },
  ];
}

/** How much of the computer the final render takes. Asked on the same card, after the size. */
export const SPEEDS = ['calm', 'fast', 'gpu'];
/** Written by render.mjs when the graphics card failed on this computer. */
export const GPU_FAILED = fileURLToPath(new URL('../../render/.cache/gpu-failed', import.meta.url));

export function speedOptions(language, { gpuFailed = existsSync(GPU_FAILED) } = {}) {
  const tr = language !== 'en';
  return [
    { id: 'calm', title: tr ? 'Sakin' : 'Calm', reason: tr ? 'İşlemcinin en çok yarısı. En uzun süren; bu sırada bilgisayarını rahatça kullanırsın.' : 'At most half of the processor. Takes the longest; you can keep using the computer.' },
    { id: 'fast', title: tr ? 'Hızlı' : 'Fast', reason: tr ? 'İşlemcinin neredeyse tamamı. Daha kısa sürer; bu sırada bilgisayar yavaşlar.' : 'Almost the whole processor. Done sooner; the computer is slow meanwhile.' },
    ...(gpuFailed ? [] : [{ id: 'gpu', title: tr ? 'Hızlı, ekran kartıyla' : 'Fast, with the graphics card', reason: tr ? 'Ekran kartı da çalışır. Kart yapamazsa render işlemciyle baştan başlar.' : 'The graphics card works too. If the card fails, the render starts again with the processor.' }]),
  ];
}

/** What the office's own settings ("render" in office.config.json) come closest to: chosen on the card until the user picks another. */
export function usualSpeed(render, cores, options = speedOptions()) {
  const speed = render?.gpu === true ? 'gpu' : render?.priority === 'normal' || Number(render?.cores) > Math.ceil(cores / 2) ? 'fast' : 'calm';
  return options.some(({ id }) => id === speed) ? speed : 'fast';
}

/** The settings for a render; without a chosen speed (a draft, an older approval) those of the office count. */
export function renderLoad(speed, render, cores) {
  const half = Math.ceil(cores / 2);
  const own = Number(render?.cores) || 0;
  const load = speed === 'calm' ? { tabs: Math.min(own || half, half), low: true, gpu: false }
    : speed === 'fast' || speed === 'gpu' ? { tabs: Math.max(own, half, cores - 2), low: false, gpu: speed === 'gpu' }
      : { tabs: own || half, low: render?.priority !== 'normal', gpu: render?.gpu === true };
  return { ...load, tabs: Math.min(cores, Math.max(1, load.tabs)) };
}

/** The video folder whose draft a card shows, or null. `media` are paths under the channels folder. */
export function draftShown({ kind, media }, channelsRoot) {
  const file = kind === 'video' ? media?.find((item) => item.endsWith('/output/video-draft.mp4')) : null;
  return file ? path.resolve(channelsRoot, file, '..', '..') : null;
}

/** Keeps the decision. A draft made after the card was asked is another one: nobody has approved that. */
export function noteDraftDecision(videoDir, { approved, optionId, speed }, askedAt) {
  forgetDraftApproval(videoDir);
  if (!approved || !Object.hasOwn(QUALITIES, optionId ?? '')) return;
  if (!existsSync(draftFile(videoDir)) || statSync(draftFile(videoDir)).mtimeMs > askedAt) return;
  writeFileSync(recordFile(videoDir), `${JSON.stringify({ quality: optionId, ...(SPEEDS.includes(speed) ? { speed } : {}), approvedAt: new Date().toISOString() }, null, 2)}\n`);
}

export function forgetDraftApproval(videoDir) { rmSync(recordFile(videoDir), { force: true }); }

/** The approved size ('1080p', '2k' or '4k'), or null while nobody has approved the draft. */
export function approvedQuality(videoDir) {
  try {
    const { quality } = JSON.parse(readFileSync(recordFile(videoDir), 'utf8'));
    return Object.hasOwn(QUALITIES, quality) ? quality : null;
  } catch { return null; }
}

/** The speed chosen together with the size, or null. */
export function approvedSpeed(videoDir) {
  try {
    const { speed } = JSON.parse(readFileSync(recordFile(videoDir), 'utf8'));
    return SPEEDS.includes(speed) ? speed : null;
  } catch { return null; }
}

/** The finished video is there: its draft is not needed any more. */
export function removeDraft(videoDir) {
  try { rmSync(draftFile(videoDir), { force: true }); return true; } catch { return false; /* open in a player: the office removes it once the video is public */ }
}
