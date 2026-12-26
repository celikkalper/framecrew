import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { refreshAgentFiles } from '../../../scripts/agent-files.mjs';
import { agentIdByName } from '../src/agentNames.js';
import { readAgentSettings, rulesLimit, updateAgentSettings } from '../src/agentSettings.js';
import { OfficeStore } from '../src/officeStore.js';
import { readRules, saveRules } from '../src/rules.js';
import { createOfficeServer } from '../src/server.js';

const temp = (name) => mkdtempSync(path.join(tmpdir(), `${name}-`));
const write = (file, text) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };

test('every agent and the general rules are shown with a name, a summary in both languages and the full text', () => {
  const { items } = readRules({ file: path.join(temp('rules'), 'none.json') });
  assert.deepEqual(items.map(({ id }) => id), ['general', ...Object.values(agentIdByName)]);
  for (const { id, name, summary, text, own } of items) {
    assert.ok(name.tr && name.en && name.en !== id, id);
    assert.ok(summary.tr.length >= 3 && summary.tr.length === summary.en.length, id);
    assert.ok(text.length > 300 && !text.startsWith('---'), id);
    assert.equal(own, '');
  }
});

test('own rules are kept next to the other settings and an empty text takes them back', () => {
  const file = path.join(temp('rules'), 'agent-settings.json');
  updateAgentSettings('editor', { enabled: false, notes: 'An older note' }, file);
  const own = (id) => readRules({ file }).items.find((item) => item.id === id).own;
  assert.equal(own('editor'), 'An older note');
  assert.deepEqual(saveRules({ id: 'general', text: '  Say "siz"\n' }, file), { id: 'general', own: 'Say "siz"' });
  assert.deepEqual(saveRules({ id: 'editor', text: 'No whoosh' }, file), { id: 'editor', own: 'No whoosh' });
  updateAgentSettings('planner', { notes: 'Two ideas' }, file);
  assert.deepEqual([own('general'), own('editor'), own('planner')], ['Say "siz"', 'No whoosh', 'Two ideas']);
  assert.equal(readAgentSettings(file).editor.enabled, false);
  saveRules({ id: 'general', text: '' }, file);
  assert.equal(own('general'), '');
  for (const wrong of [{ id: 'nobody', text: 'x' }, { id: 'editor' }, { id: 'editor', text: 'x'.repeat(rulesLimit + 1) }, undefined]) assert.equal(saveRules(wrong, file), null);
  assert.equal(own('editor'), 'No whoosh');
});

test('the office gives and takes the rules', async () => {
  const dir = temp('rules');
  const server = createOfficeServer(new OfficeStore(), { configFile: path.join(dir, 'config.json'), agentSettingsFile: path.join(dir, 'agent-settings.json'), agentsRoot: dir }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const address = `http://127.0.0.1:${server.address().port}/rules`;
  const post = (body) => fetch(address, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  try {
    assert.equal((await post({ id: 'general', text: 'Plain words' })).status, 200);
    assert.equal((await post({ id: 'nobody', text: 'x' })).status, 400);
    const { items, limit } = await (await fetch(address)).json();
    assert.equal(items[0].own, 'Plain words');
    assert.equal(limit, rulesLimit);
  } finally { server.close(); }
});

test('an update brings the agent files, but not over one the user changed', () => {
  const root = temp('office');
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false', ...args], { cwd: root, stdio: 'ignore' });
  const source = (name) => path.join(root, 'setup', 'claude', 'agents', `${name}.md`);
  const target = (name) => path.join(root, '.claude', 'agents', `${name}.md`);
  git('init', '-q');
  for (const name of ['scriptwriter', 'editor', 'planner']) write(source(name), `${name} one\n`);
  git('add', '-A'); git('commit', '-qm', 'one');
  for (const name of ['scriptwriter', 'editor', 'planner', 'researcher']) write(source(name), `${name} two\n`);
  git('add', '-A'); git('commit', '-qm', 'two');
  assert.deepEqual(refreshAgentFiles(root), { updated: [], kept: [] });
  assert.equal(existsSync(target('scriptwriter')), false);
  write(target('scriptwriter'), 'scriptwriter one\r\n');
  write(target('editor'), 'my editor\n');
  write(target('planner'), 'planner two\n');
  write(target('mine'), 'an agent of my own\n');
  assert.deepEqual(refreshAgentFiles(root), { updated: ['researcher.md', 'scriptwriter.md'], kept: ['editor.md'] });
  assert.equal(readFileSync(target('scriptwriter'), 'utf8'), 'scriptwriter two\n');
  assert.equal(readFileSync(target('editor'), 'utf8'), 'my editor\n');
  assert.equal(readFileSync(target('mine'), 'utf8'), 'an agent of my own\n');
  assert.deepEqual(refreshAgentFiles(root), { updated: [], kept: ['editor.md'] });
});
