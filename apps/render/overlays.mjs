// The writing a scene lays over its picture ("overlays" in scenes.json): checked and brought to frames here, drawn in src/overlays.
import { msg } from '../../scripts/lang.mjs';

export const TONES = ['neutral', 'accent', 'gain', 'loss'];
export const OVERLAY_TYPES = ['sticker'];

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
  const list = JSON.parse(found[1]);
  return [msg('Katman yazısı ekrana sığmıyor; kısalt ya da ortaya doğru al:', 'Overlay text does not fit on the screen; make it shorter or move it towards the middle:'),
    ...list.map(({ scene, text, x, y }) => msg(`  sahne ${scene}: "${text}" (x ${x}, y ${y})`, `  scene ${scene}: "${text}" (x ${x}, y ${y})`))].join('\n');
}

/** The overlays of one scene, with their time in frames. Throws a sentence that names the scene when one is wrong. */
export function readOverlays(scene, { id, fps, durationInFrames }) {
  if (scene.overlays === undefined) return [];
  if (!Array.isArray(scene.overlays)) throw new Error(msg(`Sahne ${id}: "overlays" bir liste olmalı.`, `Scene ${id}: "overlays" must be a list.`));
  return scene.overlays.map((overlay, index) => {
    const wrong = (tr, en) => { throw new Error(msg(`Sahne ${id}, ${index + 1}. katman: ${tr}`, `Scene ${id}, overlay ${index + 1}: ${en}`)); };
    const { type, text, sub, tone = 'neutral', x = 50, y = 50 } = overlay ?? {};
    if (!OVERLAY_TYPES.includes(type)) wrong(`"${type}" diye bir tür yok (${OVERLAY_TYPES.join(', ')}).`, `there is no type "${type}" (${OVERLAY_TYPES.join(', ')}).`);
    if (!TONES.includes(tone)) wrong(`"tone" şunlardan biri olmalı: ${TONES.join(', ')}.`, `"tone" must be one of: ${TONES.join(', ')}.`);
    if (typeof text !== 'string' || !text.trim()) wrong('"text" boş.', '"text" is empty.');
    if (sub !== undefined && typeof sub !== 'string') wrong('"sub" bir metin olmalı.', '"sub" must be text.');
    for (const [name, value] of Object.entries({ x, y })) if (typeof value !== 'number' || value < 0 || value > 100) wrong(`"${name}" 0 ile 100 arasında olmalı (ekranın yüzdesi).`, `"${name}" must be from 0 to 100 (per cent of the screen).`);
    for (const name of ['at', 'seconds']) if (overlay[name] !== undefined && (typeof overlay[name] !== 'number' || overlay[name] < 0)) wrong(`"${name}" saniye olarak bir sayı olmalı.`, `"${name}" must be a number of seconds.`);
    const from = Math.round((overlay.at ?? 0) * fps);
    if (from >= durationInFrames) wrong(`${overlay.at}. saniyede başlıyor ama sahne ${(durationInFrames / fps).toFixed(1)} saniye.`, `starts at ${overlay.at} seconds, but the scene lasts ${(durationInFrames / fps).toFixed(1)}.`);
    const left = durationInFrames - from;
    const length = overlay.seconds > 0 ? Math.min(left, Math.round(overlay.seconds * fps)) : left;
    const lean = 2 + steady(`${id}|${index}`) * 2;
    return { type, text: text.trim(), ...(sub?.trim() ? { sub: sub.trim() } : {}), tone, x, y, from, durationInFrames: Math.max(1, length), tilt: Number((x < 50 ? -lean : lean).toFixed(2)) };
  });
}
