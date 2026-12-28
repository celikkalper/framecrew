// How one picture becomes the next. The editor writes cuts.json in the video folder: for every change what the two pictures
// have to do with each other ("relation"), and only where it matters a certain transition. What it leaves open is picked here,
// from a small set that is the same through one video. Described in setup/guides/transitions.md.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { msg } from '../../scripts/lang.mjs';
import { shotsOf } from './shots.mjs';
import { NAMED_TRANSITIONS, seeded, TRANSITIONS } from './treatment.mjs';

export const REMOTION_TRANSITIONS = ['blur-slide', 'book-flip', 'clock-wipe', 'cross-zoom', 'crosswarp', 'cube', 'dissolve', 'dreamy-zoom', 'film-burn', 'flip', 'iris', 'linear-blur', 'push-cut', 'ripple', 'slide', 'swap', 'wipe', 'zoom-blur', 'zoom-in-out'];
const OWN = [...TRANSITIONS, ...NAMED_TRANSITIONS];

let library;
/** All ready-made transitions: [{ name: "gl/LensPush", description, tags, params }]. Read when it is first needed. */
export function readLibrary() {
  if (library) return library;
  const gl = createRequire(import.meta.url)('gl-transitions');
  library = new Map([
    ...(gl.default ?? gl).map(({ name, description, tags, params, defaultParams, textures, author, license }) => ({ name: `gl/${name}`, description: description ?? '', tags: tags ?? [], params: params ?? {}, defaults: defaultParams ?? {}, textures: textures ?? [], author, license })),
    ...REMOTION_TRANSITIONS.map((name) => ({ name: `remotion/${name}`, description: name.replaceAll('-', ' '), tags: name.split('-'), params: {}, defaults: {}, textures: [], author: 'Remotion', license: 'Remotion' })),
  ].map((entry) => [entry.name, entry]));
  return library;
}
export const isLibrary = (name) => typeof name === 'string' && /^(gl|remotion)\//.test(name);
export const isTransition = (name) => OWN.includes(name) || (isLibrary(name) && readLibrary().has(name));

/**
 * What two pictures can have to do with each other, and what suits that. The first sets are quiet: most changes of a video
 * are "same", and nobody should notice them.
 */
export const RELATIONS = {
  same: [{ transition: 'cut' }, { transition: 'fade', seconds: 0.3 }],
  detail: [{ transition: 'gl/CrossZoom', seconds: 0.6, params: { strength: 0.25 } }, { transition: 'remotion/zoom-blur', seconds: 0.5 }],
  place: [{ transition: 'gl/DirectionalEased', seconds: 0.6, params: { direction: [-1, 0] } }, { transition: 'gl/WhipPan', seconds: 0.5 }, { transition: 'gl/LensPush', seconds: 0.6 }],
  time: [{ transition: 'gl/FilmDissolve', seconds: 1 }, { transition: 'gl/DefocusBlur', seconds: 0.9 }],
  contrast: [{ transition: 'gl/CurvedWipe', seconds: 0.6 }, { transition: 'gl/DirectionalEased', seconds: 0.6, params: { direction: [0, 1] } }],
  reveal: [{ transition: 'gl/LensWipe', seconds: 0.8 }, { transition: 'gl/LightWipe', seconds: 0.7 }],
  chapter: [{ transition: 'gl/PaperTear', seconds: 0.9 }, { transition: 'gl/InkBleed', seconds: 1 }, { transition: 'gl/BookFlip', seconds: 0.9 }, { transition: 'page-turn', seconds: 0.7 }],
};
const QUIET = new Set(['cut', 'fade', 'blur', 'gl/Fade', 'gl/FilmDissolve', 'gl/DefocusBlur', 'gl/DiffuseDissolve', 'remotion/linear-blur']);
export const isQuiet = (name) => QUIET.has(name);
const SECONDS = { least: 0.15, most: 2, usual: 0.6 };

const asEntry = (value) => (typeof value === 'string' ? { transition: value } : value);
/** Checks the "transitions" of look.json: { "chapter": "page-turn", "place": ["gl/WhipPan"] }. Returns what is wrong, or null. */
export function wrongSet(set) {
  if (!set || typeof set !== 'object' || Array.isArray(set)) return msg('bir nesne olmalı.', 'must be an object.');
  for (const [relation, value] of Object.entries(set)) {
    if (!RELATIONS[relation]) return msg(`"${relation}" diye bir ilişki yok. Seçenekler: ${Object.keys(RELATIONS).join(', ')}.`, `there is no relation "${relation}". Choices: ${Object.keys(RELATIONS).join(', ')}.`);
    const entries = [value].flat();
    if (!entries.length) return msg(`"${relation}" boş.`, `"${relation}" is empty.`);
    for (const entry of entries) if (!isTransition(asEntry(entry)?.transition)) return unknown(asEntry(entry)?.transition);
  }
  return null;
}
const unknown = (name) => msg(`"${name}" diye bir geçiş yok. Aramak için: npm run transitions -- find <kelime>`, `there is no transition "${name}". Search with: npm run transitions -- find <words>`);

/** The transitions this one video uses: for every relation one, the channel's own first. The same folder name gives the same set. */
export function kitOf(seed, look = null) {
  const random = seeded(`${seed}|cuts`);
  const kit = {};
  for (const [relation, usual] of Object.entries(RELATIONS)) {
    const own = look?.transitions?.[relation] ?? (relation === 'chapter' && look?.transition ? { transition: look.transition, seconds: 0.7 } : undefined);
    const choices = [own ?? usual].flat().map(asEntry);
    const at = Math.floor(random() * choices.length);
    // Pictures of the same thing are cut, with a short fade now and then; everything else keeps its one transition.
    kit[relation] = relation === 'same' && !own ? usual : [choices[at]];
  }
  return kit;
}

const idOf = (scene, index) => String(scene?.id ?? index + 1).padStart(2, '0');
/** Every change of picture in a plan: "03" is the change into scene 3, "03.2" the one into its second shot. */
export function changesOf(plan) {
  const changes = [];
  let before = null;
  (plan?.scenes ?? []).forEach((scene, index) => {
    const id = idOf(scene, index);
    const shots = shotsOf(scene);
    (shots.length ? shots : [{}]).forEach((shot, at) => {
      const to = at ? `${id}.${at + 1}` : id;
      // The scene's own template (a chart, a title) is seen instead of a picture.
      const now = { to, scene: index, shot: at, visual: shot.visual, prompt: shot.prompt ?? scene.prompt, say: shot.say ?? (at ? undefined : String(scene.text ?? '').split(/\s+/).slice(0, 14).join(' ')) };
      if (before) changes.push({ ...now, from: before.visual, fromPrompt: before.prompt });
      before = now;
    });
  });
  return changes;
}

/** Reads cuts.json: { "changes": [{ "to": "03.2", "relation": "detail", "transition"?, "seconds"?, "params"?, "why"? }] }. null when there is none. */
export function readCuts(videoDir) {
  const file = path.join(videoDir, 'cuts.json');
  if (!existsSync(file)) return null;
  let raw;
  try { raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (error) { throw new Error(`cuts.json: ${error.message}`); }
  if (!Array.isArray(raw?.changes)) throw new Error(msg('cuts.json: "changes" bir liste olmalı.', 'cuts.json: "changes" must be a list.'));
  return raw.changes;
}

/** What is wrong with the cuts, and whether their rhythm holds. Returns [{ level, text }]. */
export function checkCuts(plan, cuts) {
  const findings = [];
  const say = (level, tr, en) => findings.push({ level, text: msg(tr, en) });
  const all = changesOf(plan);
  const known = new Set(all.map(({ to }) => to));
  const seen = new Set();
  for (const cut of cuts) {
    const to = String(cut?.to ?? '');
    if (!known.has(to)) say('FAIL', `"${to}" diye bir değişim yok (sahne ya da çekim değişmiş olabilir).`, `There is no change "${to}" (a scene or shot may have changed).`);
    else if (seen.has(to)) say('FAIL', `"${to}" iki kez yazılmış.`, `"${to}" is written twice.`);
    seen.add(to);
    if (!RELATIONS[cut?.relation]) say('FAIL', `"${to}": ilişki "${cut?.relation}" yok. Seçenekler: ${Object.keys(RELATIONS).join(', ')}.`, `"${to}": there is no relation "${cut?.relation}". Choices: ${Object.keys(RELATIONS).join(', ')}.`);
    if (cut?.transition !== undefined && !isTransition(cut.transition)) say('FAIL', `"${to}": ${unknown(cut.transition)}`, `"${to}": ${unknown(cut.transition)}`);
    const entry = isLibrary(cut?.transition) ? readLibrary().get(cut.transition) : undefined;
    const strange = entry && cut.transition.startsWith('gl/') ? Object.keys(cut.params ?? {}).filter((key) => !(key in entry.defaults)) : [];
    if (strange.length) say('FAIL', `"${to}": ${cut.transition} geçişinin "${strange.join(', ')}" ayarı yok. Ayarlar: ${Object.keys(entry.defaults).join(', ') || '-'}.`, `"${to}": ${cut.transition} has no setting "${strange.join(', ')}". Settings: ${Object.keys(entry.defaults).join(', ') || '-'}.`);
    const missing = (entry?.textures ?? []).filter((key) => !cut.textures?.[key]);
    if (missing.length) say('FAIL', `"${to}": ${cut.transition} için "textures" içinde bir resim gerekiyor: ${missing.join(', ')}.`, `"${to}": ${cut.transition} needs a picture in "textures": ${missing.join(', ')}.`);
    if (cut?.seconds !== undefined && !(cut.seconds >= SECONDS.least && cut.seconds <= SECONDS.most)) say('FAIL', `"${to}": süre ${SECONDS.least}-${SECONDS.most} saniye olmalı.`, `"${to}": seconds must be from ${SECONDS.least} to ${SECONDS.most}.`);
  }
  const open = all.filter(({ to }) => !seen.has(to));
  if (open.length) say('FAIL', `${open.length} değişimin ilişkisi yazılmamış: ${open.slice(0, 8).map(({ to }) => to).join(', ')}${open.length > 8 ? '...' : ''}`, `${open.length} changes have no relation: ${open.slice(0, 8).map(({ to }) => to).join(', ')}${open.length > 8 ? '...' : ''}`);
  return findings;
}

/** Does the finished choice hold? list: the names in the order they are seen. */
export function rhythmFindings(list) {
  const findings = [];
  const loud = list.filter(({ name }) => !isQuiet(name));
  if (list.length >= 8 && loud.length > list.length * 0.4) findings.push({ level: 'WARN', text: msg(`${list.length} değişimin ${loud.length} tanesi göze çarpan geçiş; en çok %40'ı olmalı. Aynı konu süren yerlerde "same" kullan.`, `${loud.length} of ${list.length} changes are transitions that catch the eye; at most 40 % should be. Use "same" where the subject goes on.`) });
  for (let at = 2; at < list.length; at += 1) {
    const three = list.slice(at - 2, at + 1);
    if (three.every(({ name }) => !isQuiet(name) && name === three[0].name)) { findings.push({ level: 'WARN', text: msg(`${three[0].to}, ${three[1].to}, ${three[2].to}: aynı geçiş (${three[0].name}) arka arkaya üç kez.`, `${three[0].to}, ${three[1].to}, ${three[2].to}: the same transition (${three[0].name}) three times in a row.`) }); break; }
  }
  return findings;
}

/**
 * Writes the chosen transitions into the scenes the render gets. Without cuts only ready-made names in scenes.json or look.json
 * are turned into what the render needs; everything else stays as it was.
 * Returns the choices in the order they are seen: [{ to, relation, name, seconds, why }].
 */
export function applyCuts(scenes, { cuts, kit, fps, stage, note = () => {} }) {
  const chosen = new Map((cuts ?? []).map((cut) => [String(cut.to), cut]));
  const list = [];
  let quiet = 0;
  let before = null;
  scenes.forEach((scene) => {
    const parts = scene.shots ?? [scene];
    parts.forEach((part, at) => {
      const to = at ? `${scene.id}.${at + 1}` : scene.id;
      // The first shot comes in with its scene.
      const holder = at ? part : scene;
      const previous = before;
      before = part;
      if (!previous) return;
      const cut = chosen.get(to);
      let entry;
      if (cut && RELATIONS[cut.relation]) {
        const usual = kit[cut.relation];
        entry = cut.transition ? { transition: cut.transition } : cut.relation === 'same' && usual.length > 1 ? usual[(quiet += 1) % 4 === 0 ? 1 : 0] : usual[0];
        entry = { ...entry, ...(cut.seconds ? { seconds: cut.seconds } : {}), ...(cut.params ? { params: cut.params } : {}), ...(cut.textures ? { textures: cut.textures } : {}) };
      } else if (isLibrary(holder.transition)) entry = { transition: holder.transition };
      else { if (cuts) list.push({ to, name: holder.transition ?? 'fade' }); return; }
      if (!isTransition(entry.transition)) throw new Error(`${to}: ${unknown(entry.transition)}`);
      const frames = Math.max(2, Math.min(Math.round(Math.min(SECONDS.most, entry.seconds ?? SECONDS.usual) * fps), previous.durationInFrames, part.durationInFrames));
      delete holder.change; delete holder.transitionFrames;
      if (isLibrary(entry.transition)) {
        holder.transition = 'cut';
        holder.change = { name: entry.transition, durationInFrames: frames, ...(entry.params ? { params: entry.params } : {}), ...(entry.textures ? { textures: Object.fromEntries(Object.entries(entry.textures).map(([key, file]) => [key, stage(file)])) } : {}) };
      } else {
        holder.transition = entry.transition;
        if (entry.transition !== 'cut' && entry.seconds) holder.transitionFrames = frames;
      }
      list.push({ to, ...(cut ? { relation: cut.relation } : {}), name: entry.transition, seconds: entry.transition === 'cut' ? 0 : Number((frames / fps).toFixed(2)), ...(cut?.why ? { why: cut.why } : {}) });
    });
  });
  if (cuts) for (const finding of rhythmFindings(list)) note(finding);
  return list;
}
