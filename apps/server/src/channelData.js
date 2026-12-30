// What the office itself keeps about a channel lies in the channel's own folder, so that copying the folder to another computer takes all of it along:
//   <channel>/.office/jobs/                       the jobs on the screen, with their approvals
//   <channel>/.office/statistics.json             the days of YouTube
//   <channel>/.office/instagram-statistics.json   the days of Instagram
//   <channel>/.office/tiktok-statistics.json      the days of TikTok
//   <channel>/.office/versions/                   the restore points
//   <channel>/.office/flow-projects.json          which Flow project each video lives in
// Up to 1.44 it lay in workspace/.office and workspace/.versions; it is moved from there without losing anything.
// Names with a dot in front are left out of the restore points, the media list and the Obsidian vault.
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const channelFolders = (root) => (existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => entry.name) : []);
export const channelData = (root, slug, ...rest) => path.join(root, slug, '.office', ...rest);

/** The channel's own file. One that an older office kept in workspace/.office is moved here first. */
export function ownFile(root, slug, name, old) {
  const file = channelData(root, slug, name);
  const before = path.join(path.dirname(root), '.office', old);
  if (!existsSync(file) && existsSync(before) && existsSync(path.join(root, slug))) {
    mkdirSync(path.dirname(file), { recursive: true });
    // Under its name only when it is whole.
    copyFileSync(before, `${file}.new`);
    renameSync(`${file}.new`, file);
    rmSync(before, { force: true });
  }
  return file;
}

/** Writes a file that ownFile named. A channel that was removed meanwhile does not get a new folder. */
export function saveOwn(file, value) {
  if (!existsSync(path.dirname(path.dirname(file)))) return;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(`${file}.new`, `${JSON.stringify(value)}\n`);
  renameSync(`${file}.new`, file);
}
