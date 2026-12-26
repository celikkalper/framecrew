import { readFileSync } from 'node:fs';
import path from 'node:path';
import { projectRoot } from './config.js';
import { agentIdByName, agentIds } from './agentNames.js';
import { readAgentSettings, readOwnerRules, rulesLimit, updateAgentSettings, updateOwnerRules } from './agentSettings.js';

const read = (file) => { try { return readFileSync(file, 'utf8').replaceAll('\r\n', '\n'); } catch { return ''; } };
/** The "## Rules" part of CLAUDE.md. */
const generalText = (root) => /\n## Rules\n([\s\S]*?)(?=\n## )/.exec(read(path.join(root, 'CLAUDE.md')))?.[1].trim() ?? '';
const agentText = (root, name) => read(path.join(root, 'setup', 'claude', 'agents', `${name}.md`)).replace(/^---\n[\s\S]*?\n---\n/, '').trim();

/**
 * What the office tells its agents, for reading, and what the user adds, for changing: the general rules first, then one entry per agent.
 * The user's rules lie in workspace/agent-settings.json, so an update never touches them.
 */
export function readRules({ root = projectRoot, file } = {}) {
  const summaries = (() => { try { return JSON.parse(read(path.join(root, 'setup', 'rule-summaries.json'))); } catch { return {}; } })();
  const settings = readAgentSettings(file);
  const entry = (id, text, own) => {
    const { name = [id, id], tr = [], en = [] } = summaries[id] ?? {};
    return { id, name: { tr: name[0], en: name[1] }, summary: { tr, en }, text, own };
  };
  return {
    limit: rulesLimit,
    items: [entry('general', generalText(root), readOwnerRules(file)), ...Object.entries(agentIdByName).map(([name, id]) => entry(id, agentText(root, name), settings[id].notes))],
  };
}

/** Saves the user's own rules for everybody ('general') or for one agent; an empty text goes back to the office's rules alone. Null: not possible. */
export function saveRules({ id, text } = {}, file) {
  if (typeof text !== 'string' || text.length > rulesLimit) return null;
  if (id === 'general') return { id, own: updateOwnerRules(text.trim(), file) };
  return agentIds.has(id) ? { id, own: updateAgentSettings(id, { notes: text.trim() }, file).notes } : null;
}
