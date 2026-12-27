import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { channelsDir } from './media.js';

const kinds = { '.mp4': 'video', '.webm': 'video', '.mov': 'video', '.png': 'image', '.jpg': 'image', '.jpeg': 'image', '.webp': 'image', '.gif': 'image', '.mp3': 'sound', '.wav': 'sound', '.m4a': 'sound' };
/** Working files: measurements of a render, and the projects drawn clips are made from. */
const skipped = new Set(['check', 'explainer', 'node_modules', 'reference', 'references', 'stats']);
/** A file this new may still be written. */
const settling = 1500;

/** Pictures, sounds and videos made in a job's folder (or a whole channel), newest first. Paths are relative to the channels folder, as /media/ takes them. */
export function listMedia(folder, { root = channelsDir, most = 200, now = Date.now() } = {}) {
  const inside = path.relative(root, folder);
  if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) return [];
  const found = [];
  const look = (dir) => {
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) { if (!skipped.has(entry.name)) look(file); continue; }
      const kind = kinds[path.extname(entry.name).toLowerCase()];
      if (!entry.isFile() || !kind) continue;
      try {
        const { mtimeMs, size } = statSync(file);
        if (size && now - mtimeMs >= settling) found.push({ file: path.relative(root, file).split(path.sep).join('/'), kind, at: Math.round(mtimeMs) });
      } catch { /* replaced at this moment: next time */ }
    }
  };
  look(folder);
  return found.sort((a, b) => b.at - a.at || a.file.localeCompare(b.file)).slice(0, most);
}
