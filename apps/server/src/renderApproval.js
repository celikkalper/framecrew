// The final render starts only after the user has approved the draft on its card, in the size chosen there. The decision lies beside the
// draft (output/draft-approval.json): the render reads it, and a new draft removes it.
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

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

/** The video folder whose draft a card shows, or null. `media` are paths under the channels folder. */
export function draftShown({ kind, media }, channelsRoot) {
  const file = kind === 'video' ? media?.find((item) => item.endsWith('/output/video-draft.mp4')) : null;
  return file ? path.resolve(channelsRoot, file, '..', '..') : null;
}

/** Keeps the decision. A draft made after the card was asked is another one: nobody has approved that. */
export function noteDraftDecision(videoDir, { approved, optionId }, askedAt) {
  forgetDraftApproval(videoDir);
  if (!approved || !Object.hasOwn(QUALITIES, optionId ?? '')) return;
  if (!existsSync(draftFile(videoDir)) || statSync(draftFile(videoDir)).mtimeMs > askedAt) return;
  writeFileSync(recordFile(videoDir), `${JSON.stringify({ quality: optionId, approvedAt: new Date().toISOString() }, null, 2)}\n`);
}

export function forgetDraftApproval(videoDir) { rmSync(recordFile(videoDir), { force: true }); }

/** The approved size ('1080p', '2k' or '4k'), or null while nobody has approved the draft. */
export function approvedQuality(videoDir) {
  try {
    const { quality } = JSON.parse(readFileSync(recordFile(videoDir), 'utf8'));
    return Object.hasOwn(QUALITIES, quality) ? quality : null;
  } catch { return null; }
}

/** The finished video is there: its draft is not needed any more. */
export function removeDraft(videoDir) {
  try { rmSync(draftFile(videoDir), { force: true }); return true; } catch { return false; /* open in a player: the office removes it once the video is public */ }
}
