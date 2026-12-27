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
/** Properties and the office's explanation at the top of a note are not part of the rules. */
const headOf = (note) => /^\uFEFF?(---\n[\s\S]*?\n---(?:\n|$))?\s*(%%[\s\S]*?%%)?\s*/.exec(note)[0];
const names = (root) => { try { return JSON.parse(readFileSync(path.join(root, 'setup', 'rule-summaries.json'), 'utf8')); } catch { return {}; } };

function explanation(root, name, language) {
  const tr = language === 'tr';
  const all = names(root);
  const called = (note) => all[idByNote[note]]?.name?.[tr ? 0 : 1] ?? note;
  const lines = tr
    ? [name === 'general' ? 'Bütün ajanların uyacağı kuralların. Bu açıklamanın altına yaz.' : `Yalnızca bu ajanın uyacağı kuralların: ${called(name)}. Bu açıklamanın altına yaz.`,
      `En fazla ${rulesLimit} karakter. Kuralı kaldırmak için metni sil; notun kendisini silersen geri gelir.`]
    : [name === 'general' ? 'Your rules for every agent. Write below this explanation.' : `Your rules for this agent only: ${called(name)}. Write below this explanation.`,
      `At most ${rulesLimit} characters. To take a rule back, delete the text; if you delete the note itself, it comes back.`];
  if (name === 'general') lines.push('', tr ? 'Tek bir ajan için bu klasörde şu adla bir not aç:' : 'For one agent, make a note with this name in this folder:', ...Object.keys(agentIdByName).map((note) => `${note}: ${called(note)}`));
  return `%%\n${lines.join('\n')}\n%%\n\n`;
}

/**
 * Keeps the user's own rules (workspace/agent-settings.json) and their notes in the vault the same: `rules/general.md` for all agents,
 * `rules/<agent>.md` for one. `state` holds the hash of each text at the last sync. When both changed, the office's text counts and
 * the note is kept as "<name> (vault).md". `problems` names notes that cannot be used: too long, or not the name of an agent.
 */
export function syncRules(officeRoot, target, state = {}, { dryRun = false, settledMs = 0, language = 'en' } = {}) {
  const file = path.join(officeRoot, 'workspace', 'agent-settings.json');
  const dir = path.join(target, ruleFolder);
  const result = { copiedToVault: [], copiedToProject: [], conflicts: [], problems: [], state: { ...state } };
  const settings = readAgentSettings(file);
  for (const [name, id] of Object.entries(idByNote)) {
    const relative = `${ruleFolder}/${name}.md`;
    const noteFile = path.join(dir, `${name}.md`);
    const own = plain(id === 'general' ? readOwnerRules(file) : settings[id].notes);
    const there = existsSync(noteFile);
    if (!there && !own && id !== 'general') continue;
    if (there && settledMs > 0 && Date.now() - statSync(noteFile).mtimeMs < settledMs) continue;
    const note = there ? readFileSync(noteFile, 'utf8').replaceAll('\r\n', '\n') : '';
    const head = headOf(note);
    const theirs = plain(note.slice(head.length));
    const write = () => {
      result.copiedToVault.push(relative);
      if (dryRun) return;
      mkdirSync(dir, { recursive: true });
      writeFileSync(noteFile, `${head.trim() ? `${head.trim()}\n\n` : explanation(officeRoot, name, language)}${own ? `${own}\n` : ''}`);
    };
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
          writeFileSync(noteFile, `${head.trim() ? `${head.trim()}\n\n` : explanation(officeRoot, name, language)}${own}\n`);
        }
      }
    }
    if (!dryRun) result.state[relative] = hashOf(now);
  }
  for (const entry of existsSync(dir) ? readdirSync(dir) : []) {
    if (entry.endsWith('.md') && !/ \(vault( \d+)?\)\.md$/.test(entry) && !Object.hasOwn(idByNote, entry.slice(0, -3))) result.problems.push({ note: `${ruleFolder}/${entry}`, problem: 'unknown' });
  }
  return result;
}
