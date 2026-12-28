// The look a channel gives itself once: look.json in the channel folder, and in a video folder for that video alone.
// Order: scenes.json (its own fields and "look") > look.json of the video > look.json of the channel > what the office does without one.
// Described in setup/guides/style-kit.md. A mistake in the file stops the render with a sentence that says what is wrong.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { msg } from '../../scripts/lang.mjs';
import { isTransition, wrongSet } from './transitions.mjs';
import { CAPTION_STYLES, GRADES, MOTIONS, NAMED_TRANSITIONS, TRANSITIONS } from './treatment.mjs';

export const FONT_ROLES = ['display', 'hand'];
export const COLOR_ROLES = ['ink', 'paper', 'ground', 'accent', 'loss', 'gain', 'board', 'chalk'];
const NEUTRAL = { ink: '#16202e', paper: '#ffffff', ground: '#f3f1ec', accent: '#e0a83a', loss: '#d9483b', gain: '#4fae9c', board: '#22302c', chalk: '#f5f1e6' };
const FIELDS = ['fonts', 'colors', 'transition', 'shotTransition', 'transitions', 'motionSet', 'grade', 'captionStyle', 'burnCaptions', 'maxShotSeconds', 'sourceLabel', 'intro', 'music', 'references'];
const ANY_TRANSITION = [...TRANSITIONS, ...NAMED_TRANSITIONS];
const isColor = (value) => /^#[0-9a-f]{6}$/i.test(value);
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const inside = (folder, file) => { const way = path.relative(folder, file); return way !== '' && !way.startsWith('..') && !path.isAbsolute(way); };

/** The full path of a file a look.json names. It must lie in the folder of that look.json, also after following links. */
function ownFile(folder, name, field, wrong) {
  if (typeof name !== 'string' || !name.trim()) wrong(msg(`"${field}" için dosya yolu yazılmamış.`, `"${field}" has no file path.`));
  const file = path.resolve(folder, name);
  if (path.isAbsolute(name) || /^[a-z]:/i.test(name) || name.split(/[\\/]/).includes('..') || !inside(folder, file)) wrong(msg(`"${field}": ${name} bu klasörün dışında. Yol look.json'un klasörüne göre yazılır.`, `"${field}": ${name} is outside this folder. Paths start at the folder of look.json.`));
  if (!existsSync(file)) wrong(msg(`"${field}": ${name} bulunamadı.`, `"${field}": ${name} was not found.`));
  if (!inside(realpathSync(folder), realpathSync(file))) wrong(msg(`"${field}": ${name} bu klasörün dışındaki bir dosyaya bağlı.`, `"${field}": ${name} is a link to a file outside this folder.`));
  return file;
}

/** Checks one look and makes its paths full ones. `where` names the file in the message. */
export function checkLook(raw, folder, where) {
  const wrong = (text) => { throw new Error(`${where}: ${text}`); };
  if (!isObject(raw)) wrong(msg('içinde bir JSON nesnesi olmalı.', 'must hold a JSON object.'));
  const oneOf = (field, value, list) => { if (!list.includes(value)) wrong(msg(`"${field}" için "${value}" yok. Seçenekler: ${list.join(', ')}.`, `"${field}" cannot be "${value}". Choices: ${list.join(', ')}.`)); };
  const number = (field, value, from, to) => { if (typeof value !== 'number' || !(value >= from && value <= to)) wrong(msg(`"${field}" ${from} ile ${to} arasında bir sayı olmalı.`, `"${field}" must be a number from ${from} to ${to}.`)); };
  for (const field of Object.keys(raw)) if (!FIELDS.includes(field)) wrong(msg(`"${field}" diye bir alan yok. Alanlar: ${FIELDS.join(', ')}.`, `there is no field "${field}". Fields: ${FIELDS.join(', ')}.`));
  for (const field of ['fonts', 'colors', 'intro', 'music']) if (raw[field] !== undefined && !isObject(raw[field])) wrong(msg(`"${field}" bir nesne olmalı.`, `"${field}" must be an object.`));
  const look = { ...raw };
  if (raw.colors) for (const [role, color] of Object.entries(raw.colors)) {
    oneOf('colors', role, COLOR_ROLES);
    if (!isColor(color)) wrong(msg(`"colors.${role}": "${color}" bir renk kodu değil. Örnek: #101b33.`, `"colors.${role}": "${color}" is not a colour code. Example: #101b33.`));
  }
  if (raw.fonts) look.fonts = Object.fromEntries(Object.entries(raw.fonts).map(([role, font]) => {
    oneOf('fonts', role, FONT_ROLES);
    const file = ownFile(folder, font?.file, `fonts.${role}.file`, wrong);
    if (!/\.(woff2?|ttf|otf)$/i.test(file)) wrong(msg(`"fonts.${role}.file" bir yazı tipi dosyası olmalı (woff2, woff, ttf, otf).`, `"fonts.${role}.file" must be a font file (woff2, woff, ttf, otf).`));
    return [role, { family: String(font.family ?? role), file }];
  }));
  if (raw.transition !== undefined && !isTransition(raw.transition)) oneOf('transition', raw.transition, ANY_TRANSITION);
  if (raw.shotTransition !== undefined && !isTransition(raw.shotTransition)) oneOf('shotTransition', raw.shotTransition, ANY_TRANSITION);
  if (raw.transitions !== undefined) { const text = wrongSet(raw.transitions); if (text) wrong(`"transitions": ${text}`); }
  if (raw.grade !== undefined) oneOf('grade', raw.grade, GRADES);
  if (raw.captionStyle !== undefined) oneOf('captionStyle', raw.captionStyle, CAPTION_STYLES);
  if (raw.motionSet !== undefined) {
    if (!Array.isArray(raw.motionSet) || !raw.motionSet.length) wrong(msg('"motionSet" boş olmayan bir liste olmalı.', '"motionSet" must be a list that is not empty.'));
    for (const motion of raw.motionSet) oneOf('motionSet', motion, MOTIONS);
  }
  if (raw.burnCaptions !== undefined && typeof raw.burnCaptions !== 'boolean') wrong(msg('"burnCaptions" true ya da false olmalı.', '"burnCaptions" must be true or false.'));
  if (raw.sourceLabel !== undefined && typeof raw.sourceLabel !== 'string') wrong(msg('"sourceLabel" bir metin olmalı.', '"sourceLabel" must be text.'));
  if (raw.maxShotSeconds !== undefined) number('maxShotSeconds', raw.maxShotSeconds, 1, 60);
  if (raw.music?.underVoice !== undefined) number('music.underVoice', raw.music.underVoice, 0, 60);
  if (raw.intro) look.intro = { ...raw.intro, file: ownFile(folder, raw.intro.file, 'intro.file', wrong) };
  if (raw.references !== undefined) {
    if (!Array.isArray(raw.references)) wrong(msg('"references" bir liste olmalı.', '"references" must be a list.'));
    look.references = raw.references.map((name) => ownFile(folder, name, 'references', wrong));
  }
  return look;
}

/** Later layers win, field by field; colours, fonts and music are joined one by one. */
export function mergeLook(...layers) {
  const merged = {};
  for (const layer of layers.filter(Boolean)) {
    for (const [field, value] of Object.entries(layer)) merged[field] = ['colors', 'fonts', 'music'].includes(field) ? { ...merged[field], ...value } : value;
  }
  return merged;
}

/** The channel folder a video lies in, or null. */
export function channelFolder(videoDir) {
  for (let dir = path.resolve(videoDir); dir !== path.dirname(dir); dir = path.dirname(dir)) if (path.basename(path.dirname(dir)) === 'channels') return dir;
  return null;
}

const lightness = (color) => [1, 3, 5].reduce((sum, at, index) => sum + parseInt(color.slice(at, at + 2), 16) * [0.3, 0.59, 0.11][index], 0);
/** Every colour the look leaves open: from the palette's roles, else readable neutral ones. */
export function fillColors(colors = {}, roles) {
  const known = {};
  if (isColor(roles?.bg) && isColor(roles?.ink)) {
    const [dark, light] = [roles.bg, roles.ink].sort((a, b) => lightness(a) - lightness(b));
    Object.assign(known, { ink: dark, paper: light, ground: light, board: dark, chalk: light, ...(isColor(roles.accent) ? { accent: roles.accent } : {}), ...(isColor(roles.accent2) ? { gain: roles.accent2 } : {}) });
  }
  return { ...NEUTRAL, ...known, ...colors };
}

/** The look for a video: null when neither the channel, the video nor scenes.json ("look") gives one. */
export function readLook(videoDir, plan = {}) {
  const channel = channelFolder(videoDir);
  const layers = [...new Set([channel, path.resolve(videoDir)])].filter(Boolean).map((folder) => {
    const file = path.join(folder, 'look.json');
    if (!existsSync(file)) return null;
    const where = `look.json (${path.basename(folder)})`;
    let raw;
    try { raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (error) { throw new Error(`${where}: ${msg('okunamadı, JSON bozuk', 'could not be read, the JSON is broken')} (${error.message})`); }
    return checkLook(raw, folder, where);
  });
  if (plan.look !== undefined) layers.push(checkLook(plan.look, path.resolve(videoDir), 'scenes.json "look"'));
  return layers.some(Boolean) ? mergeLook(...layers) : null;
}
