// Obsidian notes: keeps the channels' Markdown files in the user's Obsidian vault, both ways.
//   npm run notes -- sync      copy new and changed notes between workspace/channels and the vault
//   npm run notes -- status    show the vault and what would change
// The vault is set in workspace/office.config.json: { "obsidian": { "vault": "C:/Users/me/Notes", "folder": "Framecrew" } }
// The office does the same by itself every two minutes while it is open ("autoSync": false in "obsidian" turns that off).
// The user's own rules (workspace/agent-settings.json) are kept the same way as notes in the folder "rules" (apps/server/src/ruleNotes.js).
// The vault also gets the calendar as a note and a copy of the files behind it (apps/server/src/vaultData.js), and per channel its numbers and decisions (channelNotes.js).
// Of the notes only .md files are synced (never audio, video or pictures). Nothing is ever deleted: a note deleted on one side stays on the
// other and is not brought back until it changes there. When a note changed on both sides
// since the last sync, the project's version is kept and the vault's version is saved next to it as "<name> (vault).md".
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isOfficeNote, officeNotes, writeChannelNotes } from '../apps/server/src/channelNotes.js';
import { finalVideo } from '../apps/server/src/finalVideo.js';
import { awayChannels } from '../apps/server/src/removedChannels.js';
import { ruleFolder, syncRules } from '../apps/server/src/ruleNotes.js';
import { removeMovedCopies, calendarNote, isCalendarNote, syncData, writeCalendarNote } from '../apps/server/src/vaultData.js';
import { videoFolders } from '../apps/server/src/videoFolders.js';
import { msg } from './lang.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['assets', 'audio', 'sound', 'output', 'covers', 'brand', 'stats', 'node_modules', '.versions']);
const hashOf = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const vaultCopy = / \(vault( \d+)?\)\.md$/;
const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; } };

function markdownFiles(base) {
  const found = [];
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) walk(full); } else if (entry.name.endsWith('.md') && !vaultCopy.test(entry.name)) found.push(path.relative(base, full).split(path.sep).join('/'));
    }
  };
  walk(base);
  return found;
}

/** A note per channel listing its videos with links, so the vault shows the whole channel at a glance. */
function writeIndex(channelsDir, target) {
  for (const channel of existsSync(channelsDir) ? readdirSync(channelsDir, { withFileTypes: true }) : []) {
    if (!channel.isDirectory()) continue;
    const rows = videoFolders(path.join(channelsDir, channel.name)).map(({ name, dir, kind }) => {
      const publish = readJson(path.join(dir, 'publish.json'), {});
      const status = existsSync(path.join(dir, 'upload.json')) || existsSync(path.join(dir, 'posted.json')) || existsSync(path.join(dir, 'marked.json')) ? 'uploaded' : finalVideo(dir) ? 'rendered' : existsSync(path.join(dir, 'script.md')) ? 'script' : 'idea';
      const link = existsSync(path.join(dir, 'script.md')) ? `[[videos/${name}/script\\|${publish.title ?? name}]]` : (publish.title ?? name);
      return `| ${link} | ${kind} | ${status} | ${publish.publishAt ?? ''} |`;
    });
    const note = [
      '---', 'tags: [channel-office]', `channel: ${channel.name}`, '---', '',
      `# ${channel.name}`, '',
      '[[profile]] · [[plan]] · [[memory|Hatırlanacaklar / To remember]] · [[lessons]] · [[variety]] · [[Statistics|İstatistikler / Statistics]] · [[Work|Yapılan işler / Work done]]', '',
      '| Video | Kind | Status | Publish |', '| --- | --- | --- | --- |', ...rows, '',
      '_Written by FrameCrew on every sync. Edit the other notes, not this one._', '',
    ].join('\n');
    const file = path.join(target, channel.name, 'Videos.md');
    if (existsSync(file) && readFileSync(file, 'utf8') === note) continue;
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, note);
  }
}

/**
 * Channels in `away` were removed from the office: their notes stay in the vault and are not brought back.
 * With `settledMs`, notes changed less than that ago wait for the next round: someone is still writing them.
 * Two-way sync of .md files between `projectDir` and `vaultDir`. `state` holds each file's hash at the last sync.
 * Returns { copiedToVault, copiedToProject, conflicts, state }.
 */
export function syncNotes(projectDir, vaultDir, state = {}, { dryRun = false, settledMs = 0, away = new Set() } = {}) {
  const result = { copiedToVault: [], copiedToProject: [], conflicts: [], state: { ...state } };
  const projectFiles = markdownFiles(projectDir);
  const channelCalledRules = existsSync(path.join(projectDir, ruleFolder));
  const vaultFiles = markdownFiles(vaultDir).filter((file) => (channelCalledRules || !file.startsWith(`${ruleFolder}/`)) && !away.has(file.split('/')[0]));
  if (isCalendarNote(path.join(vaultDir, calendarNote)) && vaultFiles.includes(calendarNote)) vaultFiles.splice(vaultFiles.indexOf(calendarNote), 1); // generated in the vault
  // An empty side was not emptied note by note (a new vault folder, a fresh copy of the office): fill it again.
  const canForget = projectFiles.length > 0 && vaultFiles.length > 0;
  const fresh = (file) => settledMs > 0 && existsSync(file) && Date.now() - statSync(file).mtimeMs < settledMs;
  const files = new Set([...projectFiles, ...vaultFiles]);
  for (const relative of [...files].sort()) {
    if (relative.endsWith('/Videos.md') && !existsSync(path.join(projectDir, relative))) continue; // generated in the vault
    const inProject = path.join(projectDir, relative);
    const inVault = path.join(vaultDir, relative);
    if (officeNotes.includes(relative.split('/').slice(1).join('/')) && !existsSync(inProject) && isOfficeNote(inVault)) continue; // generated in the vault
    if (fresh(inProject) || fresh(inVault)) continue;
    const copy = (from, to, list) => { list.push(relative); if (!dryRun) { mkdirSync(path.dirname(to), { recursive: true }); copyFileSync(from, to); } };
    const a = existsSync(inProject) ? hashOf(inProject) : null;
    const b = existsSync(inVault) ? hashOf(inVault) : null;
    const last = state[relative];
    if (canForget && last && ((a === last && !b) || (b === last && !a))) continue; // deleted on the other side
    if (a && !b) copy(inProject, inVault, result.copiedToVault);
    else if (b && !a) copy(inVault, inProject, result.copiedToProject);
    else if (a !== b) {
      if (a === last) copy(inVault, inProject, result.copiedToProject);
      else if (b === last) copy(inProject, inVault, result.copiedToVault);
      else {
        // Changed on both sides: keep the project's text, save the vault's text next to it, then align the vault.
        result.conflicts.push(relative);
        if (!dryRun) {
          // An earlier copy the user has not looked at yet is kept too.
          let number = 1;
          const kept = () => inVault.replace(/\.md$/, number === 1 ? ' (vault).md' : ` (vault ${number}).md`);
          while (existsSync(kept())) number += 1;
          copyFileSync(inVault, kept());
          copyFileSync(inProject, inVault);
        }
      }
    }
    if (!dryRun && existsSync(inProject)) result.state[relative] = hashOf(inProject);
  }
  return result;
}

/** The copies of notes that were changed on both sides, waiting for the user to compare and delete them. */
function vaultCopies(base, dir = base) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name.startsWith('.') ? [] : vaultCopies(base, full);
    return vaultCopy.test(entry.name) ? [path.relative(base, full).split(path.sep).join('/')] : [];
  });
}

const targetOf = ({ vault, folder }) => path.join(vault, folder || (existsSync(path.join(vault, 'Channel Office')) ? 'Channel Office' : 'Framecrew'));

/** The office's folder in the user's vault; null without a vault. */
export function notesFolder(officeRoot) {
  const { obsidian } = readJson(path.join(officeRoot, 'workspace', 'office.config.json'), {});
  return obsidian?.vault && existsSync(obsidian.vault) ? targetOf(obsidian) : null;
}

/** One sync of an office folder with its vault. Returns the result of syncNotes, the vault folder and the copies left to compare. */
export function syncOffice(officeRoot, obsidian, options = {}) {
  const target = targetOf(obsidian);
  const channelsDir = path.join(officeRoot, 'workspace', 'channels');
  const stateFile = path.join(officeRoot, 'workspace', '.office', 'notes-sync.json');
  const before = readJson(stateFile, {});
  const away = awayChannels(channelsDir);
  if (!options.dryRun) removeMovedCopies(channelsDir, target);
  const notes = syncNotes(channelsDir, target, before, { ...options, away });
  // A channel folder of that name (made before 1.30.0) keeps its place in the vault.
  const { language } = readJson(path.join(officeRoot, 'workspace', 'office.config.json'), {});
  const rules = existsSync(path.join(channelsDir, ruleFolder)) ? null : syncRules(officeRoot, target, notes.state, { ...options, language });
  const data = syncData(channelsDir, target, rules?.state ?? notes.state, { ...options, away });
  const both = (key) => [...notes[key], ...(rules?.[key] ?? []), ...(data[key] ?? [])];
  const result = { copiedToVault: both('copiedToVault'), copiedToProject: both('copiedToProject'), conflicts: both('conflicts'), problems: rules?.problems ?? [], state: data.state };
  if (!options.dryRun) {
    if (JSON.stringify(before) !== JSON.stringify(result.state)) {
      mkdirSync(path.dirname(stateFile), { recursive: true });
      writeFileSync(stateFile, `${JSON.stringify(result.state, null, 2)}\n`);
    }
    writeIndex(channelsDir, target);
    writeChannelNotes(channelsDir, target, { language });
    writeCalendarNote(channelsDir, target, { language });
  }
  return { ...result, target, toCompare: vaultCopies(target) };
}

/** What the open office does every two minutes. Without a vault (or while its drive is away) nothing happens. */
export function autoSync(officeRoot) {
  const { obsidian } = readJson(path.join(officeRoot, 'workspace', 'office.config.json'), {});
  if (!obsidian?.vault || obsidian.autoSync === false || !existsSync(path.join(obsidian.vault, '.obsidian'))) return null;
  return syncOffice(officeRoot, obsidian, { settledMs: 20_000 });
}

/** The vault of this office, for the settings of FrameCrew Desktop. 'away': set, but the folder is not there now. */
export function readVault(officeRoot) {
  const { obsidian } = readJson(path.join(officeRoot, 'workspace', 'office.config.json'), {});
  if (!obsidian?.vault) return { status: 'off', vault: null, target: null };
  const status = !existsSync(path.join(obsidian.vault, '.obsidian')) ? 'away' : obsidian.autoSync === false ? 'manual' : 'on';
  return { status, vault: obsidian.vault, target: targetOf(obsidian) };
}

const filled = (dir) => existsSync(dir) && readdirSync(dir).some((name) => !name.startsWith('.'));

/**
 * Chooses the vault, or none (null): then the notes stay where they are and are no longer synced. A vault may already hold the notes of
 * an office: `notes` says whether they are this one's ('same', e.g. after a move) or another's ('separate': a folder of its own is used).
 * Returns { error: 'notVault' | 'taken' } when nothing was changed.
 */
export function chooseVault(officeRoot, { vault, notes } = {}) {
  const file = path.join(officeRoot, 'workspace', 'office.config.json');
  const config = readJson(file, {});
  const { vault: now, lastVault, folder } = config.obsidian ?? {};
  const before = now ?? lastVault;
  // Turned off, the office remembers its folder in that vault.
  let obsidian = { ...(before && { lastVault: before }), ...(folder && { folder }) };
  if (vault !== null) {
    if (typeof vault !== 'string' || !path.isAbsolute(vault) || !existsSync(path.join(vault, '.obsidian'))) return { error: 'notVault' };
    if (before && path.resolve(before) === path.resolve(vault)) obsidian = { vault: before, ...(folder && { folder }) };
    else {
      let target = targetOf({ vault });
      if (filled(target) && notes !== 'same') {
        if (notes !== 'separate') return { error: 'taken' };
        for (let number = 2; filled(target); number += 1) target = path.join(vault, `Framecrew ${number}`);
      }
      obsidian = { vault, folder: path.basename(target) };
      // What was the same in another vault says nothing about this one: where the two differ, both texts are kept.
      rmSync(path.join(officeRoot, 'workspace', '.office', 'notes-sync.json'), { force: true });
    }
  }
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify({ ...config, obsidian }, null, 2)}\n`);
  return readVault(officeRoot);
}

function main([command]) {
  const config = readJson(path.join(root, 'workspace', 'office.config.json'), {});
  const vault = config.obsidian?.vault;
  if (!vault) {
    console.log(msg('Obsidian ayarlı değil. office.config.json içine şunu ekle: "obsidian": { "vault": "<kasa klasörü>", "folder": "Framecrew" }', 'Obsidian is not set. Add to office.config.json: "obsidian": { "vault": "<vault folder>", "folder": "Framecrew" }'));
    return;
  }
  if (!existsSync(path.join(vault, '.obsidian'))) console.log(msg(`Uyarı: ${vault} bir Obsidian kasası gibi görünmüyor (.obsidian klasörü yok).`, `Warning: ${vault} does not look like an Obsidian vault (no .obsidian folder).`));
  const dryRun = command !== 'sync';
  const { target, ...result } = syncOffice(root, config.obsidian, { dryRun });
  const line = (label, list) => list.length && console.log(`${label} (${list.length}): ${list.slice(0, 12).join(', ')}${list.length > 12 ? ' ...' : ''}`);
  console.log(`${msg('Kasa', 'Vault')}: ${target}${dryRun ? msg(' (deneme, hiçbir şey değişmedi)', ' (dry run, nothing changed)') : ''}`);
  line(msg('Kasaya', 'To the vault'), result.copiedToVault);
  line(msg('Projeye', 'To the project'), result.copiedToProject);
  line(msg('İki tarafta da değişmiş (kasa sürümü "(vault).md" olarak saklandı)', 'Changed on both sides (vault version kept as "(vault).md")'), result.conflicts);
  line(msg('Kullanılamayan kural notları (çok uzun ya da adı bir ajanın adı değil)', 'Rule notes that cannot be used (too long, or not named after an agent)'), result.problems.map(({ note }) => note));
  if (!result.problems.length && !result.copiedToVault.length && !result.copiedToProject.length && !result.conflicts.length) console.log(msg('Her şey güncel.', 'Everything is up to date.'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
