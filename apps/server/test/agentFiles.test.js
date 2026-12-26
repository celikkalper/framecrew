import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const folder = path.join(root, 'setup', 'claude', 'agents');
const agents = readdirSync(folder).map((file) => ({ name: file.replace('.md', ''), text: readFileSync(path.join(folder, file), 'utf8') }));
const toolsOf = (text) => /^tools: (.*)$/m.exec(text)?.[1].trim().split(/,\s*/) ?? null;

test('every agent reads the rules and the memory of the channel', () => {
  for (const { name, text } of agents) {
    const section = text.split('## Channel rules and memory')[1] ?? '';
    assert.ok(section.includes('`rules.md`') && section.includes('`memory.md`'), name);
  }
});

test('an agent with a list of tools has the ones its text asks for', () => {
  for (const { name, text } of agents) {
    const tools = toolsOf(text);
    if (!tools) continue;
    if (/`[\w-]+` skills?\b/.test(text)) assert.ok(tools.includes('Skill'), `${name} needs Skill`);
    // The scriptwriter's text only mentions a command that the main session runs.
    if (/npm run /.test(text) && name !== 'scriptwriter') assert.ok(tools.includes('Bash'), `${name} needs Bash`);
  }
});

test('the guides and commands the agents name exist', () => {
  const { scripts } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  for (const { name, text } of agents) {
    for (const [guide] of text.matchAll(/setup\/guides\/[\w-]+\.md/g)) assert.ok(existsSync(path.join(root, guide)), `${name}: ${guide}`);
    for (const [, command] of text.matchAll(/npm run ([\w:]+)/g)) assert.ok(scripts[command], `${name}: ${command}`);
  }
});

test('an agent that names a credit-spending research tool waits for the approval', () => {
  for (const { name, text } of agents) if (/vidIQ|NexLev/i.test(text)) assert.match(text, /credits approved/, name);
});
