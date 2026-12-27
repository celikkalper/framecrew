// Background music: one piece for the whole video, or several, each from one scene to another ("music" in sound.json as a list).
// How loud it is: "volume" when it is written, else so many dB under the voice ("underVoice"), measured with loudnessOf.
import { msg } from '../../scripts/lang.mjs';

/** Seconds in which one piece goes over into the next. */
export const CROSSFADE = 1.5;

/** The volume that puts music `under` dB below the voice. Loudness in LUFS. Above 1 the piece itself is too quiet. */
export const volumeUnder = (voice, music, under) => 10 ** ((voice - under - music) / 20);

/** Loudness of several recordings together: [{ loudness, seconds }]. Null without a sound. */
export function together(parts) {
  const heard = parts.filter(({ loudness, seconds }) => Number.isFinite(loudness) && seconds > 0);
  const total = heard.reduce((sum, { seconds }) => sum + seconds, 0);
  return total ? 10 * Math.log10(heard.reduce((sum, { loudness, seconds }) => sum + seconds * 10 ** (loudness / 10), 0) / total) : null;
}

/**
 * Where each piece plays, in frames: [{ piece, from, durationInFrames, fadeInFrames, fadeOutFrames }].
 * scenes: [{ id, durationInFrames }], starts: from sceneStarts, total: frames of the whole video. The last piece goes on under the end screen.
 */
export function placeMusic(pieces, { scenes, starts, total, fps }) {
  const indexOf = (value, field) => {
    const index = scenes.findIndex(({ id }) => id === String(value).padStart(2, '0'));
    if (index < 0) throw new Error(msg(`sound.json: müzikte "${field}": ${value} yazıyor ama böyle bir sahne yok.`, `sound.json: the music says "${field}": ${value}, but there is no such scene.`));
    return index;
  };
  const placed = pieces.map((piece) => ({ piece, first: piece.fromScene === undefined ? null : indexOf(piece.fromScene, 'fromScene'), last: piece.toScene === undefined ? null : indexOf(piece.toScene, 'toScene') }));
  const spans = placed.map(({ piece, first, last }, index) => {
    const begins = first ?? (index ? (placed[index - 1].last ?? -1) + 1 : 0);
    const next = placed[index + 1];
    return { piece, begins, ends: last ?? (next?.first ? next.first - 1 : scenes.length - 1) };
  });
  spans.forEach(({ piece, begins, ends }, index) => {
    if (begins > ends || begins >= scenes.length || (index && begins <= spans[index - 1].ends)) throw new Error(msg(`sound.json: ${piece.file} için sahneler ters ya da bir öncekiyle çakışıyor.`, `sound.json: the scenes of ${piece.file} are the wrong way round or overlap with the piece before it.`));
  });
  const half = Math.round((CROSSFADE * fps) / 2);
  return spans.map(({ piece, begins, ends }, index) => {
    const end = ends === scenes.length - 1 ? total : starts[ends] + scenes[ends].durationInFrames;
    const before = index > 0 && starts[begins] === starts[spans[index - 1].ends] + scenes[spans[index - 1].ends].durationInFrames;
    const after = index < spans.length - 1 && starts[spans[index + 1].begins] === end;
    const from = starts[begins] - (before ? half : 0);
    return {
      piece, from, durationInFrames: end + (after ? half : 0) - from,
      fadeInFrames: before ? 2 * half : Math.round((Number(piece.fadeIn) || 1.5) * fps),
      fadeOutFrames: after ? 2 * half : Math.round((Number(piece.fadeOut) || (index === spans.length - 1 ? 3 : 1.5)) * fps),
    };
  });
}
