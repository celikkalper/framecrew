import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { agentIdByName } from './agentNames.js';
import { readAgentSettings, readOwnerRules, rulesLimit } from './agentSettings.js';
import { saveRules } from './rules.js';

/** The folder of the user's own rules in the vault, beside the channels. */
export const ruleFolder = 'rules';
const idByNote = { general: 'general', ...agentIdByName };

const plain = (text) => text.replaceAll('\r\n', '\n').trim();
const hashOf = (text) => createHash('sha256').update(text).digest('hex');
const summariesOf = (root) => { try { return JSON.parse(readFileSync(path.join(root, 'setup', 'rule-summaries.json'), 'utf8')); } catch { return {}; } };
const headings = ['## Senin kuralların', '## Your rules'];

/** The office's part of a note: its built-in rules in a box, then the heading below which the user writes. */
function readyPart(summaries, name, language) {
  const tr = language === 'tr';
  const called = (note) => summaries[idByNote[note]]?.name?.[tr ? 0 : 1] ?? note;
  const rules = summaries[idByNote[name]]?.[tr ? 'tr' : 'en'] ?? [];
  const general = name === 'general';
  const box = [
    `[!info] ${called(name)}: ${tr ? 'hazır kurallar' : 'built-in rules'}`,
    ...rules.map((rule) => `- ${rule}`), '',
    tr ? `Bu kutu ofisle gelir ve kendini yeniler. Kendi kuralını alttaki başlığın altına yaz; ${general ? 'bütün ajanlar uyar' : 'yalnızca bu ajan uyar'}. Çelişirse seninki geçerli olur; onay, parola ve telif kuralları hep kalır.`
      : `This box comes with the office and renews itself. Write your own rules below the heading; ${general ? 'every agent follows them' : 'only this agent follows them'}. Yours win where the two differ; approval, passwords and copyright always stay.`,
    tr ? `En fazla ${rulesLimit} karakter. Kuralını kaldırmak için metnini sil.` : `At most ${rulesLimit} characters. To take your rule back, delete its text.`,
    ...(general ? ['', `${tr ? 'Ajanlar' : 'Agents'}: ${Object.keys(agentIdByName).map((note) => `[${called(note)}](${note}.md)`).join(', ')}`] : []),
  ];
  return `${box.map((line) => `> ${line}`.trimEnd()).join('\n')}\n\n${headings[tr ? 0 : 1]}`;
}

const bare = (line) => line.replace(/^\s*(>\s?)*\s*/, '').replace(/^[-*]\s+/, '').trim();
/** The explanation 1.30.0 wrote at the top, between two lines of %%. */
const oldLine = (line) => /^(Bütün ajanların uyacağı kuralların\.|Yalnızca bu ajanın uyacağı|En fazla \d+ karakter\.|Tek bir ajan için bu klasörde|Your rules for |At most \d+ characters\.|For one agent, make a note)/.test(line) || Object.hasOwn(agentIdByName, line.split(':')[0]);

/** Takes a note apart: its properties, and the user's rules. What the user added or changed inside the office's box counts as theirs, so nothing typed is lost. */
function takeApart(note, office) {
  const [properties] = /^\uFEFF?(?:---\n[\s\S]*?\n---(?:\n|$))?/.exec(note);
  const lines = note.slice(properties.length).split('\n');
  const heading = lines.findIndex((line) => headings.includes(line.trim()));
  const known = new Set(office.flatMap((text) => text.split('\n').map(bare)));
  let old = false;
  const above = lines.slice(0, heading < 0 ? lines.length : heading).filter((line) => {
    if (line.trim() === '%%') { old = !old; return false; }
    return !line.trim().startsWith('>') || bare(line) ? !(old && oldLine(line.trim())) && !(bare(line) && known.has(bare(line))) : false;
  }).map((line) => (line.trim().startsWith('>') ? bare(line) : line));
  return { properties: properties.trim(), theirs: plain([plain(above.join('\n')), ...(heading < 0 ? [] : [plain(lines.slice(heading + 1).join('\n'))])].filter(Boolean).join('\n')) };
}

/**
 * Keeps the user's own rules (workspace/agent-settings.json) and their notes in the vault the same: `rules/general.md` for all agents,
 * `rules/<agent>.md` for one. `state` holds the hash of each text at the last sync. When both changed, the office's text counts and
 * the note is kept as "<name> (vault).md". Above them every note shows the office's built-in rules, only for reading. `problems` names notes that cannot be used: too long, or not the name of an agent.
 */
export function syncRules(officeRoot, target, state = {}, { dryRun = false, settledMs = 0, language = 'en' } = {}) {
  const file = path.join(officeRoot, 'workspace', 'agent-settings.json');
  const dir = path.join(target, ruleFolder);
  const result = { copiedToVault: [], copiedToProject: [], conflicts: [], problems: [], state: { ...state } };
  const settings = readAgentSettings(file);
  const summaries = summariesOf(officeRoot);
  for (const [name, id] of Object.entries(idByNote)) {
    const relative = `${ruleFolder}/${name}.md`;
    const noteFile = path.join(dir, `${name}.md`);
    const own = plain(id === 'general' ? readOwnerRules(file) : settings[id].notes);
    const there = existsSync(noteFile);
    if (there && settledMs > 0 && Date.now() - statSync(noteFile).mtimeMs < settledMs) continue;
    const note = there ? readFileSync(noteFile, 'utf8').replaceAll('\r\n', '\n') : '';
    const ready = readyPart(summaries, name, language);
    // The box as it was written last may hold rules that an update has changed since.
    const boxKey = `${relative}#box`;
    const { properties, theirs } = takeApart(note, [ready, readyPart(summaries, name, language === 'tr' ? 'en' : 'tr'), state[boxKey] ?? '']);
    const noteWith = (text) => `${[properties, ready, text].filter(Boolean).join('\n\n')}\n`;
    const save = (text) => { if (!dryRun) { mkdirSync(dir, { recursive: true }); writeFileSync(noteFile, noteWith(text)); } };
    const write = () => { result.copiedToVault.push(relative); save(own); };
    let now = own;
    if (!there) write();
    else if (theirs !== own) {
      const last = state[relative];
      if (theirs.length > rulesLimit) { result.problems.push({ note: relative, problem: 'long' }); continue; }
      if (last ? last === hashOf(own) : !own) {
        result.copiedToProject.push(relative);
        if (!dryRun) saveRules({ id, text: theirs }, file);
        now = theirs;
      } else if (last ? last === hashOf(theirs) : !theirs) write();
      else {
        result.conflicts.push(relative);
        if (!dryRun) {
          let number = 1;
          const kept = () => path.join(dir, `${name}${number === 1 ? ' (vault)' : ` (vault ${number})`}.md`);
          while (existsSync(kept())) number += 1;
          copyFileSync(noteFile, kept());
          save(own);
        }
      }
    }
    if (dryRun) continue;
    // The box is renewed after an update, in another language and when something in it was changed.
    if (readFileSync(noteFile, 'utf8').replaceAll('\r\n', '\n') !== noteWith(now)) save(now);
    Object.assign(result.state, { [relative]: hashOf(now), [boxKey]: ready });
  }
  for (const entry of existsSync(dir) ? readdirSync(dir) : []) {
    if (entry.endsWith('.md') && !/ \(vault( \d+)?\)\.md$/.test(entry) && !Object.hasOwn(idByNote, entry.slice(0, -3))) result.problems.push({ note: `${ruleFolder}/${entry}`, problem: 'unknown' });
  }
  return result;
}
