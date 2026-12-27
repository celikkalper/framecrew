// What a scene lays over its picture ("overlays" in scenes.json): checked and brought to frames here, drawn in src/overlays.
import { msg } from '../../scripts/lang.mjs';

export const TONES = ['neutral', 'accent', 'gain', 'loss'];
export const OVERLAY_TYPES = ['sticker', 'board', 'counter', 'source'];
const MOST_LINES = 6;

/** A number from 0 to 1 that is always the same for the same text, so a video looks the same in every render. */
export function steady(text) {
  let hash = 2166136261;
  for (const char of String(text)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 15), 2246822507) >>> 0;
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
}

/** What src/overlays/layout.ts found too big, as a sentence. Any other error stays as it is. */
export function fitMessage(message) {
  const found = /OVERLAYFIT (\[.*\])/.exec(message);
  if (!found) return message;
  return [msg('Katman yazısı ekrana sığmıyor; kısalt ya da ortaya doğru al:', 'Overlay text does not fit on the screen; make it shorter or move it towards the middle:'),
    ...JSON.parse(found[1]).map(({ scene, type, text }) => msg(`  sahne ${scene}, ${type}: "${text}"`, `  scene ${scene}, ${type}: "${text}"`))].join('\n');
}

/**
 * The overlays of one scene, with their time in frames. Throws a sentence that names the scene when one is wrong.
 * clock: from speech.mjs, gives the second of an item's `say` or `at`. sourceLabel: what a source strip begins with.
 */
export function readOverlays(scene, { id, fps, durationInFrames, clock = (item) => item?.at, sourceLabel = 'Source' }) {
  if (scene.overlays === undefined) return [];
  if (!Array.isArray(scene.overlays)) throw new Error(msg(`Sahne ${id}: "overlays" bir liste olmalı.`, `Scene ${id}: "overlays" must be a list.`));
  return scene.overlays.map((overlay, index) => {
    const wrong = (tr, en) => { throw new Error(msg(`Sahne ${id}, ${index + 1}. katman: ${tr}`, `Scene ${id}, overlay ${index + 1}: ${en}`)); };
    const { type } = overlay ?? {};
    if (!OVERLAY_TYPES.includes(type)) wrong(`"${type}" diye bir tür yok (${OVERLAY_TYPES.join(', ')}).`, `there is no type "${type}" (${OVERLAY_TYPES.join(', ')}).`);
    const words = (item, name, needed = true) => {
      const value = item?.[name];
      if (value === undefined && !needed) return {};
      if (typeof value === 'number') return { [name]: String(value) };
      if (typeof value !== 'string') wrong(`"${name}" bir metin olmalı.`, `"${name}" must be text.`);
      if (!value.trim()) { if (needed) wrong(`"${name}" boş.`, `"${name}" is empty.`); return {}; }
      return { [name]: value.trim() };
    };
    const toneOf = ({ tone = 'neutral' }) => { if (!TONES.includes(tone)) wrong(`"tone" şunlardan biri olmalı: ${TONES.join(', ')}.`, `"tone" must be one of: ${TONES.join(', ')}.`); return tone; };
    const number = (item, name) => { if (typeof item[name] !== 'number' || !Number.isFinite(item[name])) wrong(`"${name}" bir sayı olmalı.`, `"${name}" must be a number.`); return item[name]; };
    const checkTime = (item) => {
      for (const name of ['at', 'seconds']) if (item[name] !== undefined && !(typeof item[name] === 'number' && item[name] >= 0)) wrong(`"${name}" saniye olarak bir sayı olmalı.`, `"${name}" must be a number of seconds.`);
      if (item.say !== undefined && typeof item.say !== 'string') wrong('"say" bir metin olmalı.', '"say" must be text.');
    };
    for (const name of ['x', 'y']) if (overlay[name] !== undefined && !(number(overlay, name) >= 0 && overlay[name] <= 100)) wrong(`"${name}" 0 ile 100 arasında olmalı (ekranın yüzdesi).`, `"${name}" must be from 0 to 100 (per cent of the screen).`);
    checkTime(overlay);
    const starts = clock(overlay) ?? 0;
    const from = Math.round(starts * fps);
    if (from >= durationInFrames) wrong(`${starts.toFixed(1)}. saniyede başlıyor ama sahne ${(durationInFrames / fps).toFixed(1)} saniye.`, `starts at ${starts.toFixed(1)} seconds, but the scene lasts ${(durationInFrames / fps).toFixed(1)}.`);
    const left = durationInFrames - from;
    const length = Math.max(1, overlay.seconds > 0 ? Math.min(left, Math.round(overlay.seconds * fps)) : left);
    const place = { ...(overlay.x === undefined ? {} : { x: overlay.x }), ...(overlay.y === undefined ? {} : { y: overlay.y }) };
    const time = { from, durationInFrames: length };
    const side = (overlay.x ?? 50) < 50 ? -1 : 1;
    const lean = Number((side * (2 + steady(`${id}|${index}`) * 2)).toFixed(2));
    if (type === 'sticker') return { type, ...words(overlay, 'text'), ...words(overlay, 'sub', false), tone: toneOf(overlay), x: 50, y: 50, ...place, ...time, tilt: lean };
    if (type === 'source') {
      const label = overlay.sourceLabel === undefined || overlay.sourceLabel === '' ? sourceLabel : String(overlay.sourceLabel);
      return { type, text: `${label}: ${words(overlay, 'text').text}`, ...time };
    }
    if (type === 'counter') {
      const [start, end, goal] = ['from', 'to', 'goal'].map((name) => number(overlay, name));
      if (!(goal > 0) || start < 0 || end < 0) wrong('"goal" sıfırdan büyük, "from" ve "to" en az sıfır olmalı.', '"goal" must be above zero, "from" and "to" at least zero.');
      return { type, ...words(overlay, 'label'), tone: overlay.tone === undefined ? 'accent' : toneOf(overlay), start, end, goal, ...place, ...time };
    }
    if (!Array.isArray(overlay.lines) || !overlay.lines.length || overlay.lines.length > MOST_LINES) wrong(`"lines" 1 ile ${MOST_LINES} satır arasında olmalı.`, `"lines" must hold 1 to ${MOST_LINES} lines.`);
    // The board needs a moment to come down; a line without a time follows the one before it.
    let last = 14 - 15;
    const line = (item) => {
      checkTime(item ?? {});
      const wanted = clock(item);
      last = Math.max(14, wanted === undefined ? last + 15 : Math.round(wanted * fps) - from);
      if (last >= length) wrong(`"${item.text}" satırı tahta kalktıktan sonra geliyor.`, `the line "${item.text}" comes after the board is gone.`);
      return { ...words(item, 'text'), ...words(item, 'value', false), tone: toneOf(item), at: last };
    };
    return { type, ...words(overlay, 'title', false), lines: overlay.lines.map(line), ...(overlay.total ? { total: line(overlay.total) } : {}), x: 50, ...place, ...time, tilt: Number((lean / 3).toFixed(2)) };
  });
}

/** The pieces of writing of an overlay, each with the frame it appears in. */
export function piecesOf(overlay) {
  if (overlay.type === 'board') return [...(overlay.title ? [{ text: overlay.title, at: 0 }] : []), ...[...overlay.lines, ...(overlay.total ? [overlay.total] : [])].map(({ text, value, at }) => ({ text: value ? `${text} ${value}` : text, at }))];
  if (overlay.type === 'counter') return [{ text: `${overlay.label} ${overlay.end} / ${overlay.goal}`, at: 0 }];
  return [{ text: overlay.sub ? `${overlay.text} ${overlay.sub}` : overlay.text, at: 0 }];
}

/** Writing that is gone before it can be read: 0.3 seconds for every word and 0.6 to find it. */
export function readingFindings(scenes, fps) {
  return scenes.flatMap((scene) => (scene.overlays ?? []).flatMap((overlay) => piecesOf(overlay).flatMap(({ text, at }) => {
    const shown = (overlay.durationInFrames - at) / fps;
    const needed = text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length * 0.3 + 0.6;
    return shown + 0.05 >= needed ? [] : [{ level: 'WARN', id: 'overlay', scene: scene.id, at: (overlay.from + at) / fps, text: msg(`Sahne ${scene.id}: "${text}" ${shown.toFixed(1)} saniye görünüyor, okumak için ${needed.toFixed(1)} saniye gerekir.`, `Scene ${scene.id}: "${text}" is shown for ${shown.toFixed(1)} seconds and needs ${needed.toFixed(1)} to be read.`) }];
  })));
}

/** Overlays that lie on each other at the same time. boxes: [{ scene, index, left, top, right, bottom }], measured with the real fonts. */
export function overlapFindings(scenes, boxes, fps) {
  const findings = [];
  for (const [at, one] of boxes.entries()) for (const other of boxes.slice(at + 1)) {
    if (one.scene !== other.scene) continue;
    const width = Math.min(one.right, other.right) - Math.max(one.left, other.left);
    const height = Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top);
    const smaller = Math.min(...[one, other].map((box) => (box.right - box.left) * (box.bottom - box.top)));
    if (width <= 0 || height <= 0 || width * height < smaller * 0.02) continue;
    const { overlays } = scenes.find(({ id }) => id === one.scene);
    const [a, b] = [overlays[one.index], overlays[other.index]];
    const from = Math.max(a.from, b.from);
    if (Math.min(a.from + a.durationInFrames, b.from + b.durationInFrames) - from <= 6) continue;
    const [first, second] = [a, b].map((overlay) => piecesOf(overlay)[0].text);
    findings.push({ level: 'WARN', id: 'overlay', scene: one.scene, at: from / fps, text: msg(`Sahne ${one.scene}: "${first}" ile "${second}" üst üste geliyor.`, `Scene ${one.scene}: "${first}" and "${second}" lie on each other.`) });
  }
  return findings;
}

/** The frame of its scene in which an overlay is complete: every line written, not yet leaving. */
export function seenAt(overlay) {
  const written = overlay.type === 'board' ? Math.max(...piecesOf(overlay).map(({ at }) => at)) + 20 : overlay.type === 'counter' ? 72 : 20;
  return overlay.from + Math.max(0, Math.min(written, overlay.durationInFrames - 27));
}
