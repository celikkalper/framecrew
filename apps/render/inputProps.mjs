// Turns scenes.json, sound.json and the channel's look into what the Remotion component draws (src/types.ts).
// A video without look.json and without the fields of the style kit gets exactly what it always got; apps/server/test/look.test.js holds that.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { msg } from '../../scripts/lang.mjs';
import { fillColors } from './look.mjs';
import { readingFindings, readOverlays } from './overlays.mjs';
import { endScreenSeconds, shareTime, shotsOf } from './shots.mjs';
import { compareWithScript, readCues, sceneClock } from './speech.mjs';
import { MOTIONS, NAMED_TRANSITIONS, resolveTreatment } from './treatment.mjs';

/** The nearest palette.json above the video, up to the channel's own folder. */
export function paletteRoles(videoDir) {
  for (let dir = videoDir; dir !== path.dirname(dir) && path.basename(dir) !== 'channels'; dir = path.dirname(dir)) {
    try { const { roles } = JSON.parse(readFileSync(path.join(dir, 'palette.json'), 'utf8')); if (roles?.bg && roles.ink) return roles; } catch { /* no palette here */ }
  }
  return null;
}
const endColors = (roles) => (roles ? { bg: roles.bg, ink: roles.ink, accent: roles.accent ?? roles.ink, accent2: roles.accent2 ?? roles.accent ?? roles.ink } : { bg: '#10282f', ink: '#ffffff', accent: '#2f6f7e', accent2: '#b5651d' });

/** What a source strip begins with: the look's own word, else by the language of the video ("language" in scenes.json, or the letters of its text). */
function sourceLabel(plan, look) {
  if (look?.sourceLabel) return look.sourceLabel;
  const turkish = plan.language ? /^tr/i.test(plan.language) : /[ğışİ]/.test((plan.scenes ?? []).map(({ text }) => text ?? '').join(' '));
  return turkish ? 'Kaynak' : 'Source';
}

/**
 * plan, sound: the parsed files. look: from readLook, or null. stage(file): puts a file where Remotion reads it and gives its name there.
 * Returns findings ({ level, id, scene, at, text }) for the report, next to what is drawn.
 * durationOf(file): seconds. hasFile(file): whether it exists; both take the path as written in scenes.json.
 */
export async function buildInputProps({ plan, sound, look = null, videoDir, fps, stage, durationOf, hasFile }) {
  const treatment = resolveTreatment(plan, path.basename(videoDir), look);
  const size = plan.format !== 'vertical' ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 };
  const level = (value, fallback) => Math.min(1, Math.max(0, Number.isFinite(Number(value)) ? Number(value) : fallback));
  const musicSpec = sound.music ?? (typeof plan.music === 'string' ? { file: plan.music } : plan.music);
  const effects = Array.isArray(sound.sfx) ? sound.sfx : [];

  const scenes = [];
  const findings = [];
  for (const [index, scene] of (plan.scenes ?? []).entries()) {
    const id = String(scene.id ?? index + 1).padStart(2, '0');
    const seconds = Number(scene.durationInSeconds) || (scene.audio ? (await durationOf(scene.audio)) + 0.35 : 4);
    const durationInFrames = Math.round(seconds * fps);
    const sfx = [...(scene.sfx ?? []), ...effects.filter((effect) => String(effect.scene).padStart(2, '0') === id)]
      .filter((effect) => effect?.file)
      .map((effect) => ({ src: stage(effect.file), from: Math.min(durationInFrames - 1, Math.max(0, Math.round((Number(effect.at) || 0) * fps))), volume: level(effect.volume, 0.6) }));
    const treated = treatment.scenes[index];
    const template = scene.template?.id ? {
      id: String(scene.template.id), props: scene.template.props ?? {},
      mode: scene.template.mode === 'overlay' ? 'overlay' : 'replace',
      from: Math.max(0, Math.round((Number(scene.template.at) || 0) * fps)),
      ...(Number(scene.template.seconds) > 0 ? { durationInFrames: Math.round(Number(scene.template.seconds) * fps) } : {}),
    } : undefined;
    // One picture or several shots share the narration; a clip may play a little slower, never twice and never backwards.
    const sources = shotsOf(scene);
    const clips = await Promise.all(sources.map(async ({ visual }) => (/\.(mp4|mov|webm|m4v)$/i.test(visual) && hasFile(visual) ? durationOf(visual) : 0)));
    const shared = shareTime(sources.map(({ seconds: wanted }, at) => ({ seconds: Number(wanted) || 0, clip: clips[at] })), seconds).shots;
    let used = 0;
    const shots = sources.length > 1 ? sources.map((shot, at) => {
      const length = at === sources.length - 1 ? durationInFrames - used : Math.round(shared[at].seconds * fps);
      used += length;
      const motion = MOTIONS.includes(shot.motion) ? shot.motion : clips[at] ? 'still' : at === 0 ? treated.motion : treatment.motionSet[(index + at) % treatment.motionSet.length];
      return { visual: stage(shot.visual), durationInFrames: Math.max(1, length), motion, playbackRate: shared[at].rate, ...(shot.transition ?? look?.shotTransition ? { transition: shot.transition ?? look.shotTransition } : {}) };
    }) : undefined;
    // Moments named by a word: from the .srt beside the voice, else guessed from the text.
    const cues = readCues(videoDir, scene.audio);
    const find = (level, kind, at, text) => findings.push({ level, id: kind, scene: id, ...(at === undefined ? {} : { at }), text });
    const clock = sceneClock({ cues, text: scene.text, spoken: scene.audio ? Math.max(0, seconds - 0.35) : seconds, note: ({ kind, say, at }) => {
      if (kind === 'missing') find('WARN', 'say', undefined, msg(`Sahne ${id}: "${say}" ${cues ? 'seslendirmede' : 'sahne metninde'} geçmiyor; "at" ya da sahne başı kullanıldı.`, `Scene ${id}: "${say}" is not in the ${cues ? 'voiceover' : 'text of the scene'}; "at" or the start of the scene was used.`));
      else find('INFO', 'say', at, msg(`Sahne ${id}: "${say}" için zaman tahmini (sesin yanında .srt yok).`, `Scene ${id}: the time of "${say}" is estimated (no .srt beside the voice).`));
    } });
    const strange = cues && scene.text ? compareWithScript(cues, scene.text) : [];
    if (strange.length) find('WARN', 'say', undefined, msg(`Sahne ${id}: seslendirme dosyasında senaryoda olmayan kelimeler var: ${strange.slice(0, 6).join(', ')}.`, `Scene ${id}: the voiceover's .srt has words that are not in the script: ${strange.slice(0, 6).join(', ')}.`));
    const overlays = readOverlays(scene, { id, fps, durationInFrames, clock, sourceLabel: sourceLabel(plan, look) });
    scenes.push({ id, visual: stage(sources[0]?.visual), ...(shots ? { shots } : shared[0]?.rate < 1 ? { playbackRate: shared[0].rate } : {}), audio: stage(scene.audio), text: scene.text, durationInFrames, motion: treated.motion, transition: treated.transition, ...(template ? { template } : {}), ...(sfx.length ? { sfx } : {}), ...(overlays.length ? { overlays } : {}) });
  }
  if (!scenes.length) throw new Error('scenes.json has no scenes.');
  const spokenFrames = scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0);
  const endSeconds = endScreenSeconds(plan, spokenFrames / fps);
  const endScreen = endSeconds ? { durationInFrames: Math.round(endSeconds * fps), ...(plan.endScreen?.text ? { text: String(plan.endScreen.text).slice(0, 90) } : {}), colors: endColors(paletteRoles(videoDir)) } : undefined;

  const music = musicSpec?.file ? {
    src: stage(musicSpec.file), volume: level(musicSpec.volume, 0.15),
    fadeInFrames: Math.round((Number(musicSpec.fadeIn) || 1.5) * fps), fadeOutFrames: Math.round((Number(musicSpec.fadeOut) || 3) * fps),
  } : undefined;
  // Only what is really used goes along, so nothing changes for a video that uses none of it.
  const styled = scenes.some((scene) => scene.overlays || [scene, ...(scene.shots ?? [])].some(({ transition }) => NAMED_TRANSITIONS.includes(transition)));
  const style = styled ? {
    colors: fillColors(look?.colors, paletteRoles(videoDir)),
    fonts: Object.fromEntries(Object.entries(look?.fonts ?? {}).map(([role, { family, file }]) => [role, { family, src: stage(file) }])),
  } : undefined;
  const inputProps = { scenes, ...(music ? { music } : {}), captions: (plan.burnCaptions ?? look?.burnCaptions) !== false, captionStyle: treatment.captionStyle, grade: treatment.grade, ...(endScreen ? { endScreen } : {}), ...(style ? { style } : {}), ...size };
  findings.push(...readingFindings(scenes, fps));
  return { inputProps, treatment, spokenFrames, endSeconds, findings };
}
