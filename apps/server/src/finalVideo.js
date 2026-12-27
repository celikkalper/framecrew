// The finished video carries its title: the render writes output/video.mp4, and once publish.json has a title the file is renamed to
// output/<title>.mp4. There is only one file; output/final-video.json remembers its name, so a new render or a new title replaces the old one.
// Whoever needs the finished video asks finalVideo() and never builds the path itself.
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const RECORD = 'final-video.json';
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return null; } };
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

/** A title as a file name: without the signs Windows refuses, short enough for its 260-character paths. Null when nothing usable is left. */
export function titleFile(title, folder = '') {
  const clean = String(title ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();
  const most = Math.max(20, Math.min(120, 235 - folder.length));
  let name = '';
  for (const sign of clean) { if (name.length + sign.length > most) break; name += sign; }
  name = name.replace(/[. ]+$/, '');
  // The names of the render itself and those Windows keeps for devices.
  if (!name || name.startsWith('.') || /^video(-draft)?(-new|\.rendering|\.loudness)*$/i.test(name) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) return null;
  return `${name}.mp4`;
}

const recorded = (output) => {
  const name = readJson(path.join(output, RECORD))?.file;
  return typeof name === 'string' && name === path.basename(name) && !name.includes('\\') && /\.mp4$/i.test(name) ? name : null;
};

/** The finished video of a folder, whatever it is called; null when there is none. A fresh render counts before the named one. */
export function finalVideo(videoDir) {
  const output = path.join(videoDir, 'output');
  const names = ['video.mp4', recorded(output)];
  let found = names.find((name) => name && existsSync(path.join(output, name)));
  // Without its record (a folder copied by hand) the title still tells.
  if (!found && existsSync(output)) found = [titleFile(readJson(path.join(videoDir, 'publish.json'))?.title, output)].find((name) => name && existsSync(path.join(output, name)));
  return found ? path.join(output, found) : null;
}

/**
 * Gives the finished video the title of publish.json. Returns its path, or null without a video.
 * A file that is open in another program stays as it is; the open office tries again every two minutes.
 */
export function nameFinalVideo(videoDir, { release = () => {} } = {}) {
  const file = finalVideo(videoDir);
  if (!file) return null;
  const output = path.dirname(file);
  let wanted = titleFile(readJson(path.join(videoDir, 'publish.json'))?.title, output);
  if (!wanted) return file;
  const [from, old] = [path.basename(file), recorded(output)];
  // A file of that name which is not ours (another size) is never replaced.
  const foreign = (name) => existsSync(path.join(output, name)) && !same(name, from) && !(old && same(name, old)) && statSync(path.join(output, name)).size !== statSync(file).size;
  for (let count = 2, base = wanted.slice(0, -4); foreign(wanted); count += 1) wanted = `${base} (${count}).mp4`;
  if (from === wanted && old === wanted) return file;

  const record = path.join(output, RECORD);
  const target = path.join(output, wanted);
  try {
    writeFileSync(record, `${JSON.stringify({ file: wanted }, null, 2)}\n`);
    if (from !== wanted) {
      release(videoDir);
      renameSync(file, target);
    }
  } catch {
    try { if (old) writeFileSync(record, `${JSON.stringify({ file: old }, null, 2)}\n`); else rmSync(record, { force: true }); } catch { /* the record is mended at the next try */ }
    return file;
  }
  // The render before this one, under an earlier title.
  if (old && !same(old, wanted) && !same(old, from)) try { rmSync(path.join(output, old), { force: true }); } catch { /* open in a player */ }
  return target;
}
