// Channels the user took off the office: their folder waits in workspace/removed-channels until it is put back or deleted for good.
//   removed-channels/<channel>/      the folder as it was in workspace/channels
//   removed-channels/removed.json    { "at": { "<channel>": <when> }, "deleted": ["<channel>"] }; what was deleted must not come back from the Obsidian vault
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { channelName, channelsDir } from './channels.js';
import { videoFolders } from './videoFolders.js';

const placeOf = (root) => path.join(path.dirname(root), 'removed-channels');
const folders = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => entry.name) : []);
/** Only a name that stands in the folder is taken, so no path can lead out of it. */
const has = (dir, slug) => folders(dir).includes(slug);

function readList(root) {
  try {
    const { at, deleted } = JSON.parse(readFileSync(path.join(placeOf(root), 'removed.json'), 'utf8'));
    return { at: at ?? {}, deleted: Array.isArray(deleted) ? deleted : [] };
  } catch { return { at: {}, deleted: [] }; }
}
function writeList(root, list) {
  mkdirSync(placeOf(root), { recursive: true });
  writeFileSync(path.join(placeOf(root), 'removed.json'), `${JSON.stringify(list, null, 2)}\n`);
}

/** Moves the folder as a whole or not at all. Windows refuses while a program has a file in it open. */
function move(from, to) {
  try { renameSync(from, to); return { ok: true }; } catch (error) {
    if (['EBUSY', 'EPERM', 'EACCES', 'ENOTEMPTY'].includes(error.code)) return { error: 'inUse' };
    throw error;
  }
}

/** Returns { ok } or { error: 'notFound' | 'taken' | 'inUse' }. */
export function removeChannel(slug, { root = channelsDir, now = Date.now() } = {}) {
  if (!has(root, slug)) return { error: 'notFound' };
  const to = path.join(placeOf(root), slug);
  if (existsSync(to)) return { error: 'taken' };
  mkdirSync(placeOf(root), { recursive: true });
  const moved = move(path.join(root, slug), to);
  if (moved.ok) { const list = readList(root); writeList(root, { ...list, at: { ...list.at, [slug]: now } }); }
  return moved;
}

const without = ({ at, deleted }, slug, gone = false) => ({ at: Object.fromEntries(Object.entries(at).filter(([name]) => name !== slug)), deleted: [...deleted.filter((name) => name !== slug), ...(gone ? [slug] : [])] });

export function restoreChannel(slug, { root = channelsDir } = {}) {
  if (!has(placeOf(root), slug)) return { error: 'notFound' };
  const to = path.join(root, slug);
  if (existsSync(to)) return { error: 'taken' };
  mkdirSync(root, { recursive: true });
  const moved = move(path.join(placeOf(root), slug), to);
  if (moved.ok) writeList(root, without(readList(root), slug));
  return moved;
}

/** Deletes a removed channel's files for good; a channel that is still in the office cannot be deleted. */
export function deleteChannel(slug, { root = channelsDir } = {}) {
  if (!has(placeOf(root), slug)) return { error: 'notFound' };
  // Noted first: a folder that is only partly gone must not be filled again from the vault.
  writeList(root, { ...readList(root), deleted: without(readList(root), slug, true).deleted });
  try { rmSync(path.join(placeOf(root), slug), { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); } catch { return { error: 'inUse' }; }
  writeList(root, without(readList(root), slug, true));
  return { ok: true };
}

/** Channels that were removed or deleted and are not in the office: the vault's copies of them stay where they are. */
export function awayChannels(root = channelsDir) {
  const place = placeOf(root);
  if (!existsSync(place)) return new Set();
  return new Set([...folders(place), ...readList(root).deleted].filter((slug) => !existsSync(path.join(root, slug))));
}

async function sizeOf(dir) {
  const sizes = await Promise.all((await readdir(dir, { withFileTypes: true })).map((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? sizeOf(full) : stat(full).then(({ size }) => size);
  }));
  return sizes.reduce((sum, size) => sum + size, 0);
}

/** The removed channels, newest first, with how much disk space each takes. */
export async function listRemoved(root = channelsDir) {
  const { at } = readList(root);
  const found = await Promise.all(folders(placeOf(root)).map(async (slug) => {
    const dir = path.join(placeOf(root), slug);
    return { slug, name: channelName(dir), videoCount: videoFolders(dir).length, removedAt: at[slug] ?? null, bytes: await sizeOf(dir).catch(() => null) };
  }));
  return found.sort((a, b) => (b.removedAt ?? 0) - (a.removedAt ?? 0) || a.name.localeCompare(b.name));
}
