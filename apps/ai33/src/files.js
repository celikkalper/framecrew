// Where recordings go, and the record of every task that was sent to ai33.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from '../../../scripts/lang.mjs';
import { home } from './api.js';

const root = path.resolve(process.env.AI33_OFFICE ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..'));
export const outputFolder = process.env.AI33_OUTPUT ?? path.join(homedir(), 'ai33-out');
const ledger = path.join(home, 'ledger.jsonl');

/** Takes out what could lead to another folder; letters of every language stay. */
export const safeName = (text, fallback) => text.replace(/[^\p{L}\p{N}_\- .]/gu, '_').replace(/\.{2,}/g, '.').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 80) || fallback;

/** The folder for the recordings: `audio` of a video of this office, or a folder of its own outside it (trying out voices). */
export function audioFolder({ video, project }) {
  if (!video) {
    const dir = path.join(outputFolder, safeName(project ?? '', msg('ses', 'voice')));
    mkdirSync(dir, { recursive: true });
    return dir;
  }
  const channels = path.join(root, 'workspace', 'channels');
  const folder = path.resolve(root, video);
  const inside = path.relative(channels, folder);
  if (inside.startsWith('..') || path.isAbsolute(inside) || inside.split(path.sep).length < 2 || !existsSync(folder) || !statSync(folder).isDirectory()) {
    throw new Error(msg(`Video klasörü workspace/channels altında yok: ${video}. Kredi harcanmadı.`, `No such video folder under workspace/channels: ${video}. No credits were spent.`));
  }
  const dir = path.join(folder, 'audio');
  mkdirSync(dir, { recursive: true });
  return dir;
}

export const pad = (number) => String(number).padStart(2, '0');

/** The highest NN of the files `<prefix>NN.*`. */
export function lastNumber(dir, prefix) {
  return Math.max(0, ...readdirSync(dir).filter((file) => file.startsWith(prefix)).map((file) => Number(file.slice(prefix.length).match(/^(\d+)\./)?.[1] ?? 0)));
}

export function findAudio(dir, name) {
  const found = readdirSync(dir).find((file) => /^\.(mp3|wav|m4a|ogg|flac)$/i.test(path.extname(file)) && path.parse(file).name === name);
  return found ? path.join(dir, found) : null;
}

/** Written under another name first, so a recording that is there is always whole. */
export function save(file, data) {
  writeFileSync(`${file}.part`, data);
  renameSync(`${file}.part`, file);
}
export const remove = (file) => rmSync(file, { force: true });

/** What was asked for, without the words themselves: the same recording gives the same mark. */
export const markOf = (request) => createHash('sha256').update(JSON.stringify(request)).digest('hex').slice(0, 24);

/** Every task is written down when it is sent and when its file has arrived. */
export function record(entry) {
  try {
    mkdirSync(home, { recursive: true });
    appendFileSync(ledger, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
  } catch { /* the recording matters more than its record */ }
}

/** The task that was sent for this very recording and whose file never arrived. */
export function openTask(dir, name, mark) {
  let lines = [];
  try { lines = readFileSync(ledger, 'utf8').split('\n'); } catch { return null; }
  let open = null;
  for (const line of lines) {
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    if (entry.closed && entry.closed === open) open = null;
    else if (entry.task_id && entry.mark === mark && entry.name === name && entry.dir === dir) open = entry.task_id;
  }
  return open;
}
