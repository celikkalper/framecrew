// Brings the agents of .claude/agents up to date with setup/claude/agents. Runs at the end of `npm run setup`, so an update needs no step in the chat.
// A folder that was not set up yet ("Set up office") is left alone, and so is a file the user changed: it is named instead.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from './lang.mjs';

const source = 'setup/claude/agents';
const read = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
/** The name git gives this content. */
const blobOf = (text) => createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0${text}`).digest('hex');

/** Every content the office itself ever gave its agents. */
function givenBlobs(root) {
  const { stdout = '', status } = spawnSync('git', ['log', '--format=', '--raw', '--no-abbrev', '--no-renames', '--', source], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, windowsHide: true });
  return new Set(status === 0 ? stdout.split('\n').map((line) => line.split(' ')[3]).filter(Boolean) : []);
}

export function refreshAgentFiles(root) {
  const target = path.join(root, '.claude', 'agents');
  const result = { updated: [], kept: [] };
  if (!existsSync(path.join(target, 'scriptwriter.md'))) return result;
  let given;
  for (const name of readdirSync(path.join(root, source)).filter((file) => file.endsWith('.md'))) {
    const text = read(path.join(root, source, name));
    const file = path.join(target, name);
    const before = existsSync(file) ? read(file) : null;
    if (before === text) continue;
    if (before !== null) {
      given ??= givenBlobs(root);
      if (!given.has(blobOf(before))) { result.kept.push(name); continue; }
    }
    writeFileSync(file, text);
    result.updated.push(name);
  }
  return result;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { updated, kept } = refreshAgentFiles(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
  if (updated.length) console.log(msg(`Ajan dosyaları yenilendi: ${updated.length}. Yeni bir sohbet başlatınca geçerli olur.`, `Agent files refreshed: ${updated.length}. They count from the next chat on.`));
  if (kept.length) console.log(msg(`Bu ajan dosyalarını sen değiştirmişsin, oldukları gibi kaldılar: ${kept.join(', ')}`, `You changed these agent files, so they stay as they are: ${kept.join(', ')}`));
}
