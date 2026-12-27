// How a scene's narration is shared out among its pictures and clips. A clip is never looped or played backwards:
// it may play a little slower, and what is still missing is reported so that one more shot is made.
export const SLOWEST = 0.85;
/** Seconds a shot stays underneath while the next one comes in. */
export const OVERLAP = 14 / 30;

/** The end screen of a long video in seconds: 12 unless scenes.json says otherwise (YouTube allows 5 to 20, in videos of at least 25 seconds). */
export function endScreenSeconds(plan, spokenSeconds) {
  if (plan?.format === 'vertical' || plan?.endScreen === false) return 0;
  const seconds = Math.min(20, Math.max(5, Number(plan?.endScreen?.seconds) || 12));
  return spokenSeconds + seconds >= 25 ? seconds : 0;
}

/** The pictures of a scene: `shots` when it has several, else its one `visual`. */
export const shotsOf = (scene) => (Array.isArray(scene?.shots) && scene.shots.some((shot) => shot?.visual) ? scene.shots.filter((shot) => shot?.visual) : scene?.visual ? [{ visual: scene.visual, ...(scene.hold ? { hold: scene.hold } : {}), ...(scene.reframe ? { reframe: scene.reframe } : {}) }] : []);

/** The longest a clip may stand on its last picture ("hold"), and the closest a second framing of the same picture may go ("reframe"). */
export const LONGEST_HOLD = 4;
export const CLOSEST = 1.6;
export const holdOf = (shot) => Math.min(LONGEST_HOLD, Math.max(0, Number(shot?.hold) || 0));

/**
 * shots: [{ seconds?: wanted length, clip?: length of the clip, nothing for a picture, hold?: seconds its last picture may stand }].
 * A clip with `hold` plays once at its own speed. total: length of the scene in seconds.
 * Returns { shots: [{ seconds, rate }], missing }: `missing` seconds would show a frozen picture at the end.
 */
export function shareTime(shots, total) {
  if (!shots.length) return { shots: [], missing: 0 };
  const most = shots.map(({ clip, hold }) => (clip > 0 ? Math.max(0.5, (hold > 0 ? clip + hold : clip / SLOWEST) - OVERLAP) : Infinity));
  const named = shots.reduce((sum, { seconds }) => sum + (seconds > 0 ? seconds : 0), 0);
  const open = shots.filter(({ seconds }) => !(seconds > 0)).length;
  const even = open ? Math.max(total * 0.1, total - named) / open : 0;
  const wanted = shots.map(({ seconds }) => (seconds > 0 ? seconds : even));
  const scale = total / wanted.reduce((sum, value) => sum + value, 0);
  const lengths = wanted.map((value, index) => Math.min(most[index], value * scale));
  // What the short clips leave over goes to the shots that can still take it.
  for (let round = 0; round < shots.length; round += 1) {
    const left = total - lengths.reduce((sum, value) => sum + value, 0);
    const free = lengths.map((value, index) => index).filter((index) => lengths[index] < most[index] - 1e-6);
    if (left < 1e-6 || !free.length) break;
    for (const index of free) lengths[index] = Math.min(most[index], lengths[index] + left / free.length);
  }
  const missing = Math.max(0, total - lengths.reduce((sum, value) => sum + value, 0));
  lengths[lengths.length - 1] += missing;
  return {
    shots: lengths.map((seconds, index) => { const { clip, hold } = shots[index]; return { seconds, rate: clip > 0 && !(hold > 0) ? Math.max(SLOWEST, Math.min(1, clip / (seconds + OVERLAP))) : 1 }; }),
    missing: missing < 0.05 ? 0 : missing,
  };
}

/**
 * As shareTime, but a shot may also have `start`: the second it has to come in, because a word is spoken there.
 * Between two such moments the time is shared out as usual. A start that leaves no room (or lies before the one before it) is passed over and named in `skipped`.
 */
export function planShots(shots, total) {
  const groups = [];
  const skipped = [];
  shots.forEach((shot, index) => {
    const before = groups.at(-1);
    // Every shot between two fixed moments needs at least half a second.
    const fits = shot.start !== undefined && index > 0 && shot.start >= before.start + 0.5 * before.shots.length && shot.start <= total - 0.5;
    if (shot.start !== undefined && index > 0 && !fits) skipped.push(index);
    if (index === 0) groups.push({ start: 0, shots: [shot] });
    else if (fits) groups.push({ start: shot.start, shots: [shot] });
    else before.shots.push(shot);
  });
  const parts = groups.map((group, index) => shareTime(group.shots, (groups[index + 1]?.start ?? total) - group.start));
  return { shots: parts.flatMap((part) => part.shots), missing: parts.reduce((sum, part) => sum + part.missing, 0), skipped };
}

/** The first frame of every scene and the end of the last one. The channel's intro may stand after one of the scenes. */
export function sceneStarts(scenes, intro) {
  let at = 0;
  return [...scenes.map((scene, index) => { const from = at; at += scene.durationInFrames + (intro?.after === index ? intro.durationInFrames : 0); return from; }), at];
}
