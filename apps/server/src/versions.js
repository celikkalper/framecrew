import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, createReadStream, existsSync, linkSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { copyFile } from 'node:fs/promises';
import path from 'node:path';
import { channelData, channelFolders } from './channelData.js';
import { projectRoot } from './config.js';
import { finalVideo, RECORD } from './finalVideo.js';
import { isVideoFolder, platformFolders } from './videoFolders.js';

/**
 * Restore points for a job folder under workspace/channels, kept in the channel's own folder: <channel>/.office/versions.
 * Each point lists every file with its content hash; contents are stored once in objects/, so
 * unchanged videos and images take no extra space. Restoring first saves the current state,
 * so a restore can itself be undone, and files that did not exist at the point are moved aside, never deleted.
 * Finished renders are left out: they are by far the largest files and `npm run render` makes them again without credits.
 */
const HUGE = 200 * 1024 * 1024;
const isRender = (name, size) => size > HUGE || /(^|\/)output\/video[^/]*\.mp4$/i.test(name);
const DAY = 86_400_000;

export function createVersionStore({
  channelsDir = path.join(projectRoot, 'workspace', 'channels'),
  /** Where all channels were kept together up to 1.44; migrate() empties it. */
  oldDir = path.join(path.dirname(channelsDir), '.versions'),
  cacheFile = path.join(path.dirname(channelsDir), '.office', 'hash-cache.json'),
  now = () => Date.now(),
} = {}) {
  const partsOf = (dir) => ({ dir, objects: path.join(dir, 'objects'), points: path.join(dir, 'points') });
  const placeOf = (slug) => partsOf(channelData(channelsDir, slug, 'versions'));
  const old = partsOf(oldDir);
  const slugOf = (folder) => folder.split('/')[0];
  const pointFile = /^[0-9]+-[0-9a-f]{6}\.json$/;
  const pointNames = ({ points }) => (existsSync(points) ? readdirSync(points).filter((name) => pointFile.test(name)) : []);
  /** The channel's folder may have been given another name since. */
  const readAt = (place, name, slug = null) => {
    try {
      const point = JSON.parse(readFileSync(path.join(place.points, name), 'utf8'));
      return slug && slugOf(point.folder) !== slug ? { ...point, folder: [slug, ...point.folder.split('/').slice(1)].join('/') } : point;
    } catch { return null; }
  };
  let cache = null;

  const loadCache = () => {
    if (cache) return cache;
    try { cache = JSON.parse(readFileSync(cacheFile, 'utf8')); } catch { cache = {}; }
    return cache;
  };

  /** Returns the absolute folder for a path relative to the project or the channels folder; null if outside channels. */
  function resolveFolder(folder) {
    if (typeof folder !== 'string' || !folder.trim()) return null;
    const cleaned = folder.trim().replace(/\\/g, '/');
    const candidates = [path.resolve(projectRoot, cleaned), path.resolve(channelsDir, cleaned)];
    if (path.isAbsolute(cleaned)) candidates.unshift(path.resolve(cleaned));
    const found = candidates.find((candidate) => candidate.startsWith(channelsDir + path.sep) && existsSync(candidate) && statSync(candidate).isDirectory());
    return found ?? null;
  }

  const relativeFolder = (absolute) => path.relative(channelsDir, absolute).split(path.sep).join('/');

  /** What already happened on Instagram or TikTok cannot be undone by going back, and forgetting it could post it twice. The finished video stays too, and with it the note of its name. */
  const outside = ['autopost.json', 'posting.json', 'draft.json', 'posted.json', RECORD];
  /** The finished video under its title is a render like output/video.mp4. */
  const isNamedRender = (file) => /\.mp4$/i.test(file) && path.basename(path.dirname(file)) === 'output' && finalVideo(path.resolve(file, '..', '..')) === file;
  /** The Shorts in a long video's folder are videos of their own with their own points: going back in the long video leaves them alone. */
  function walk(root) {
    const own = isVideoFolder(relativeFolder(root));
    const files = [];
    const visit = (current) => {
      for (const entry of readdirSync(current, { withFileTypes: true })) {
        if (entry.name.startsWith('.') || (own && current === root && entry.isDirectory() && platformFolders.includes(entry.name))) continue;
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) visit(full);
        else if (entry.isFile() && !outside.includes(entry.name) && !isRender(path.relative(channelsDir, full).split(path.sep).join('/'), statSync(full).size) && !isNamedRender(full)) files.push(full);
      }
    };
    visit(root);
    return files;
  }

  async function hashFile(file) {
    const { size, mtimeMs } = statSync(file);
    const key = `${file}|${size}|${mtimeMs}`;
    const known = loadCache()[key];
    if (known) return { hash: known, size };
    const hash = createHash('sha256');
    await new Promise((resolve, reject) => {
      createReadStream(file).on('data', (chunk) => hash.update(chunk)).on('end', resolve).on('error', reject);
    });
    const digest = hash.digest('hex');
    loadCache()[key] = digest;
    return { hash: digest, size };
  }

  // One after the other, so that cleaning never removes what a point being saved is about to name.
  let turn = Promise.resolve();
  const inTurn = (work) => { const next = turn.then(work); turn = next.catch(() => {}); return next; };

  async function savePoint(folder, { label = '', stageId = null, jobTitle = null, reason = 'stage' } = {}) {
    const root = resolveFolder(folder);
    if (!root) return null;
    const { objects, points } = placeOf(slugOf(relativeFolder(root)));
    mkdirSync(objects, { recursive: true });
    mkdirSync(points, { recursive: true });
    const files = {};
    for (const file of walk(root)) {
      const { hash, size } = await hashFile(file);
      const object = path.join(objects, hash);
      // Under its name only when it is whole.
      if (!existsSync(object)) { copyFileSync(file, `${object}.new`); renameSync(`${object}.new`, object); }
      files[path.relative(root, file).split(path.sep).join('/')] = { hash, size };
    }
    mkdirSync(path.dirname(cacheFile), { recursive: true });
    writeFileSync(cacheFile, JSON.stringify(cache ?? {}));
    const previous = list(folder)[0];
    if (previous && reason === 'stage' && sameFiles(previous.files, files) && previous.stageId === stageId) return previous;
    const point = { id: `${now()}-${randomUUID().slice(0, 6)}`, at: now(), folder: relativeFolder(root), label, stageId, jobTitle, reason, files };
    writeFileSync(path.join(points, `${point.id}.json`), JSON.stringify(point));
    return point;
  }

  const sameFiles = (a, b) => {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((key) => b[key]?.hash === a[key].hash);
  };

  /** The point and where it is kept: with its channel, or still in the old place. */
  function findPoint(id) {
    const name = `${id}.json`;
    if (typeof id !== 'string' || !pointFile.test(name)) return null;
    for (const [place, slug] of [...channelFolders(channelsDir).map((channel) => [placeOf(channel), channel]), [old, null]]) {
      const point = existsSync(path.join(place.points, name)) && readAt(place, name, slug);
      if (point) return { point, place };
    }
    return null;
  }

  /** Newest first. With a folder, only that folder's points. */
  function list(folder = null) {
    const only = folder ? resolveFolder(folder) : null;
    if (folder && !only) return [];
    const wanted = only && relativeFolder(only);
    const found = new Map();
    for (const slug of [null, ...(wanted ? [slugOf(wanted)] : channelFolders(channelsDir))]) {
      const place = slug ? placeOf(slug) : old;
      for (const name of pointNames(place)) found.set(name, readAt(place, name, slug));
    }
    return [...found.values()].filter((point) => point && (!wanted || point.folder === wanted))
      .sort((a, b) => b.at - a.at);
  }

  /** Removes renders kept by older versions, points older than `days` (the newest of every folder stays) and contents no point names. Returns the bytes freed. */
  const cleanUp = (options) => [...channelFolders(channelsDir).map(placeOf), old].reduce((sum, place) => sum + cleanPlace(place, options), 0);
  function cleanPlace(place, { days = 30 } = {}) {
    const { objects, points } = place;
    if (!existsSync(points) || !existsSync(objects)) return 0;
    const all = pointNames(place).map((name) => readAt(place, name));
    // A point that cannot be read could still need its contents: then nothing is removed.
    if (all.some((point) => !point?.files)) return 0;
    const seen = new Set();
    const used = new Set();
    for (const point of all.sort((a, b) => b.at - a.at)) {
      const file = path.join(points, `${point.id}.json`);
      const newest = !seen.has(point.folder);
      seen.add(point.folder);
      if (!newest && point.at < now() - days * DAY) { rmSync(file); continue; }
      const kept = Object.entries(point.files).filter(([name, { size }]) => !isRender(`${point.folder}/${name}`, size));
      if (kept.length < Object.keys(point.files).length) writeFileSync(file, JSON.stringify({ ...point, files: Object.fromEntries(kept) }));
      for (const [, { hash }] of kept) used.add(hash);
    }
    let freed = 0;
    for (const name of readdirSync(objects)) {
      if (used.has(name) || !/^[0-9a-f]{64}$/.test(name)) continue;
      const file = path.join(objects, name);
      try { const { size } = statSync(file); rmSync(file); freed += size; } catch { /* in use: next time */ }
    }
    return freed;
  }

  async function restorePoint(id) {
    const { point, place } = findPoint(id) ?? {};
    if (!point) return null;
    const root = path.join(channelsDir, point.folder);
    if (!root.startsWith(channelsDir + path.sep)) return null;
    mkdirSync(root, { recursive: true });
    const backup = await savePoint(point.folder, { label: point.label, stageId: point.stageId, jobTitle: point.jobTitle, reason: 'beforeRestore' });
    const aside = path.join(placeOf(slugOf(point.folder)).dir, 'moved-aside', String(now()));
    for (const file of walk(root)) {
      const name = path.relative(root, file).split(path.sep).join('/');
      if (point.files[name]) continue;
      const target = path.join(aside, point.folder, name);
      mkdirSync(path.dirname(target), { recursive: true });
      renameSync(file, target);
    }
    for (const [name, { hash }] of Object.entries(point.files)) {
      const target = path.resolve(root, name);
      if (!target.startsWith(root + path.sep) || outside.includes(path.basename(name))) continue;
      if (backup?.files[name]?.hash === hash || !existsSync(path.join(place.objects, hash))) continue;
      mkdirSync(path.dirname(target), { recursive: true });
      copyFileSync(path.join(place.objects, hash), target);
    }
    cache = null;
    return { restored: point, backup };
  }

  /**
   * Gives every channel, also a removed one, its points from the old common place. It may be cut short at any moment and goes on
   * the next time: a point moves only after its contents, and contents leave the old place only when no point there names them.
   * Points of channels that are nowhere any more stay. Returns how many moved.
   */
  async function moveOld() {
    if (!existsSync(old.dir)) return 0;
    const roots = [channelsDir, path.join(path.dirname(channelsDir), 'removed-channels')];
    const homeOf = (slug) => { const root = roots.find((entry) => channelFolders(entry).includes(slug)); return root && partsOf(channelData(root, slug, 'versions')); };
    let moved = 0;
    for (const name of pointNames(old)) {
      const point = readAt(old, name);
      const home = point?.files && typeof point.folder === 'string' && homeOf(slugOf(point.folder));
      if (!home) continue;
      mkdirSync(home.objects, { recursive: true });
      mkdirSync(home.points, { recursive: true });
      for (const { hash } of Object.values(point.files)) {
        const [from, to] = [path.join(old.objects, hash), path.join(home.objects, hash)];
        if (existsSync(to) || !existsSync(from)) continue;
        // A second name for the same file takes no time and no space; other disks need a copy.
        try { linkSync(from, to); } catch { await copyFile(from, `${to}.new`); renameSync(`${to}.new`, to); }
      }
      writeFileSync(path.join(home.points, `${name}.new`), JSON.stringify(point));
      renameSync(path.join(home.points, `${name}.new`), path.join(home.points, name));
      rmSync(path.join(old.points, name));
      moved += 1;
    }
    const left = pointNames(old).map((name) => readAt(old, name));
    if (left.every((point) => point?.files) && existsSync(old.objects)) {
      const used = new Set(left.flatMap((point) => Object.values(point.files).map(({ hash }) => hash)));
      for (const name of readdirSync(old.objects)) if (!used.has(name)) rmSync(path.join(old.objects, name), { force: true });
    }
    const aside = path.join(old.dir, 'moved-aside');
    for (const time of channelFolders(aside)) {
      for (const slug of channelFolders(path.join(aside, time))) {
        const target = homeOf(slug) && path.join(homeOf(slug).dir, 'moved-aside', time, slug);
        if (!target || existsSync(target)) continue;
        mkdirSync(path.dirname(target), { recursive: true });
        try { renameSync(path.join(aside, time, slug), target); } catch { /* stays where it is */ }
      }
      try { rmdirSync(path.join(aside, time)); } catch { /* not empty */ }
    }
    const oldCache = path.join(old.dir, 'hash-cache.json');
    if (existsSync(oldCache) && !existsSync(cacheFile)) { mkdirSync(path.dirname(cacheFile), { recursive: true }); copyFileSync(oldCache, cacheFile); }
    rmSync(oldCache, { force: true });
    for (const dir of [old.objects, old.points, aside, old.dir]) try { rmdirSync(dir); } catch { /* not empty, or not there */ }
    return moved;
  }

  return { migrate: () => inTurn(moveOld), save: (...args) => inTurn(() => savePoint(...args)), restore: (id) => inTurn(() => restorePoint(id)), clean: (options) => inTurn(() => cleanUp(options)), list, resolveFolder, folderOf: (id) => findPoint(id)?.point.folder ?? null };
}
