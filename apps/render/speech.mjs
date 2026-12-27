// When a word is spoken: from the .srt beside the sound file (audio/07.mp3 -> audio/07.srt), or worked out from the scene's text when there is none.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const seconds = (stamp) => { const [h, m, s] = stamp.replace(',', '.').split(':').map(Number); return h * 3600 + m * 60 + s; };
/** The lines of an .srt file: [{ start, end, text }] in seconds. */
export function readSrt(text) {
  return text.replace(/^\uFEFF/, '').replaceAll('\r', '').split(/\n\s*\n/).flatMap((block) => {
    const time = /(\d+:\d+:\d+[,.]\d+)\s*-->\s*(\d+:\d+:\d+[,.]\d+)[^\n]*\n?([\s\S]*)/.exec(block);
    const words = time?.[3].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    return words ? [{ start: seconds(time[1]), end: seconds(time[2]), text: words }] : [];
  });
}

/** The lines spoken in a sound file, or null when no .srt lies beside it. */
export function readCues(videoDir, audio) {
  if (!audio) return null;
  const file = path.resolve(videoDir, audio).replace(/\.[^.\\/]+$/, '.srt');
  if (!existsSync(file)) return null;
  const cues = readSrt(readFileSync(file, 'utf8'));
  return cues.length ? cues : null;
}

/** Case, punctuation, accents on letters and the kind of quote do not count. */
const plain = (text) => text.normalize('NFKD').toLowerCase().replaceAll('ı', 'i').replace(/[^\p{L}\p{N}]/gu, '');
const wordsOf = (text) => text.split(/[\s\-–—/]+/).map(plain).filter(Boolean);

/** Where the phrase starts in a text as a share of its letters (0 to 1), whole words only. nth: which one, when it is said more than once. */
function placeOf(phrase, text, nth) {
  const target = plain(phrase);
  const words = wordsOf(text);
  const all = words.join('');
  if (!target) return null;
  const starts = new Set();
  const ends = new Set();
  let length = 0;
  for (const word of words) { starts.add(length); length += word.length; ends.add(length); }
  let found = 0;
  for (let at = all.indexOf(target); at >= 0; at = all.indexOf(target, at + 1)) {
    if (!starts.has(at) || !ends.has(at + target.length)) continue;
    found += 1;
    if (found === nth) return at / all.length;
  }
  return null;
}

/** The second at which the phrase is spoken, or null when it is not. `spoken`: how long the narration lasts, for the guess without cues. */
export function timeOf(phrase, { cues, text = '', spoken = 0, nth = 1 }) {
  if (!cues) {
    const place = placeOf(phrase, text, nth);
    return place === null ? null : { at: place * spoken, estimated: true };
  }
  const place = placeOf(phrase, cues.map((cue) => cue.text).join(' '), nth);
  if (place === null) return null;
  const lengths = cues.map((cue) => wordsOf(cue.text).join('').length);
  let left = Math.round(place * lengths.reduce((sum, length) => sum + length, 0));
  for (const [index, cue] of cues.entries()) {
    if (left < lengths[index]) return { at: cue.start + ((cue.end - cue.start) * left) / lengths[index], estimated: false };
    left -= lengths[index];
  }
  return null;
}

/** Words of the .srt that the script of the scene does not have: another take, or a slip of the voice. */
export function compareWithScript(cues, script) {
  const all = wordsOf(script).join('');
  const known = new Set(wordsOf(script));
  return [...new Set(cues.flatMap((cue) => cue.text.split(/[\s\-–—/]+/)).filter((word) => { const letters = plain(word); return letters && !known.has(letters) && !all.includes(letters); }))];
}

/**
 * A clock for one scene: clock(item) gives the second its `say` is spoken, else its `at`, else undefined.
 * What was guessed or not found goes to `note` as { kind: 'guess' | 'missing', say }.
 */
export function sceneClock({ cues, text, spoken, note = () => {} }) {
  return (item) => {
    if (typeof item?.say === 'string' && item.say.trim()) {
      const found = timeOf(item.say, { cues, text, spoken, nth: Number(item.nth) > 1 ? Math.round(Number(item.nth)) : 1 });
      if (found) { if (found.estimated) note({ kind: 'guess', say: item.say, at: found.at }); return found.at; }
      note({ kind: 'missing', say: item.say });
    }
    return Number.isFinite(item?.at) ? item.at : undefined;
  };
}
