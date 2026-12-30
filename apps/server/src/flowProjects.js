// FrameCrewFlow remembers in the user's home folder which Flow project each video lives in. A copy lies in the channel's folder,
// so that a channel brought from another computer goes on in the same Flow project (with the same Google account).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { channelData, channelFolders } from './channelData.js';
import { channelsDir } from './channels.js';

const readJson = (file) => { try { const value = JSON.parse(readFileSync(file, 'utf8')); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; } };
const save = (file, value) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(`${file}.new`, `${JSON.stringify(value, null, 2)}\n`); renameSync(`${file}.new`, file); };
const key = (name) => name.replace(/[^\w.-]+/g, '_').toLowerCase();

export function syncFlowProjects({ root = channelsDir, home = process.env.FLOW_MCP_HOME ?? path.join(os.homedir(), '.framecrew-flow') } = {}) {
  const file = path.join(home, 'projects.json');
  const known = readJson(file);
  const slugs = channelFolders(root);
  /** Names begin with the channel's folder; "margin-notes-1" belongs to margin-notes, not to margin. */
  const channelOf = (name) => slugs.filter((slug) => name.startsWith(`${key(slug)}-`)).sort((a, b) => b.length - a.length)[0];
  const added = {};
  for (const slug of slugs) {
    const own = channelData(root, slug, 'flow-projects.json');
    const kept = existsSync(own) ? readJson(own) : {};
    for (const [name, id] of Object.entries(kept)) if (typeof id === 'string' && channelOf(name) === slug && !Object.hasOwn(known, name)) added[name] = id;
    const here = Object.fromEntries(Object.entries(known).filter(([name]) => channelOf(name) === slug));
    const next = { ...kept, ...here };
    if (JSON.stringify(next) !== JSON.stringify(kept)) save(own, next);
  }
  // Read again: a chat may have started a project meanwhile.
  if (Object.keys(added).length) save(file, { ...added, ...readJson(file) });
  return Object.keys(added).length;
}
