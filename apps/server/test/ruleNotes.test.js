import assert from 'node:assert/strict';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { autoSync, chooseVault, readVault, syncOffice } from '../../../scripts/notes.mjs';
import { agentIdByName } from '../src/agentNames.js';
import { rulesLimit } from '../src/agentSettings.js';
import { OfficeStore } from '../src/officeStore.js';
import { readRules, saveRules } from '../src/rules.js';
import { createOfficeServer } from '../src/server.js';

const temp = (name) => mkdtempSync(path.join(tmpdir(), `${name}-`));
const write = (file, text) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, text); };
const read = (file) => readFileSync(file, 'utf8');
const heading = /^## (Senin kuralların|Your rules)$/m;
const newVault = () => { const vault = temp('vault'); mkdirSync(path.join(vault, '.obsidian')); return vault; };

function office() {
  const [root, vault] = [temp('office'), newVault()];
  mkdirSync(path.join(root, 'setup'));
  copyFileSync(new URL('../../../setup/rule-summaries.json', import.meta.url), path.join(root, 'setup', 'rule-summaries.json'));
  const file = path.join(root, 'workspace', 'agent-settings.json');
  const note = (name) => path.join(vault, 'Framecrew', 'rules', `${name}.md`);
  return {
    root, vault, note,
    save: (id, text) => saveRules({ id, text }, file),
    own: (id) => readRules({ file }).items.find((item) => item.id === id).own,
    /** The rules of a note, as written below the heading. */
    body: (name) => read(note(name)).split(heading).at(-1).trim(),
    type: (name, text) => write(note(name), `${read(note(name)).split(heading)[0]}## Your rules\n\n${text}\n`),
    sync: (options) => syncOffice(root, { vault }, options),
  };
}

test('own rules go to the vault and come back from it', () => {
  const o = office();
  o.save('general', 'Plain words');
  o.save('factChecker', 'Two sources');
  assert.deepEqual(o.sync().copiedToVault, Object.keys({ general: 0, ...agentIdByName }).map((name) => `rules/${name}.md`));
  assert.deepEqual([o.body('general'), o.body('fact-checker')], ['Plain words', 'Two sources']);
  assert.match(read(o.note('general')), /\[Scriptwriter\]\(scriptwriter\.md\)/);
  assert.equal(existsSync(path.join(o.root, 'workspace', 'channels', 'rules')), false);
  o.type('general', 'Plain words\n\nShort sentences');
  assert.deepEqual(o.sync().copiedToProject, ['rules/general.md']);
  assert.equal(o.own('general'), 'Plain words\n\nShort sentences');
  o.save('general', 'From the app');
  o.sync();
  assert.equal(o.body('general'), 'From the app');
  const quiet = o.sync();
  assert.deepEqual([quiet.copiedToVault, quiet.copiedToProject, quiet.conflicts, quiet.problems], [[], [], [], []]);
});

test('a rule can be written in Obsidian first, with properties and Windows line ends', () => {
  const o = office();
  o.sync();
  assert.equal(o.body('general'), '');
  o.type('general', 'First rule');
  write(o.note('editor'), '---\r\ntags: [a]\r\n---\r\nNo whoosh\r\nHard cuts\r\n');
  o.sync();
  assert.deepEqual([o.own('general'), o.own('editor')], ['First rule', 'No whoosh\nHard cuts']);
  o.save('editor', 'Soft cuts');
  o.sync();
  assert.match(read(o.note('editor')), /^---\ntags: \[a\]\n---\n\n> \[!info\] Editor[\s\S]*## Your rules\n\nSoft cuts\n$/);
});

test('every agent has a note with its built-in rules, which are not taken for the user\'s', () => {
  const o = office();
  const summaries = JSON.parse(read(path.join(o.root, 'setup', 'rule-summaries.json')));
  o.sync();
  for (const [name, id] of Object.entries({ general: 'general', ...agentIdByName })) {
    for (const rule of summaries[id].en) assert.ok(read(o.note(name)).includes(`> - ${rule}\n`), `${name}: ${rule}`);
    assert.equal(o.own(id), '');
  }
  // Another language, and an update that changes a rule: the box is renewed and nothing becomes the user's.
  write(path.join(o.root, 'workspace', 'office.config.json'), '{"language":"tr"}');
  o.save('editor', 'No whoosh');
  o.sync();
  assert.match(read(o.note('editor')), /Kurgucu: hazır kurallar[\s\S]*## Senin kuralların\n\nNo whoosh\n$/);
  summaries.editor.tr[0] = 'Yeni kural.';
  write(path.join(o.root, 'setup', 'rule-summaries.json'), JSON.stringify(summaries));
  o.sync();
  assert.match(read(o.note('editor')), /> - Yeni kural\.\n/);
  assert.equal(o.own('editor'), 'No whoosh');
});

test('what is written into the box or without the heading is kept as a rule of the user', () => {
  const o = office();
  o.save('editor', 'No whoosh');
  o.sync();
  const before = read(o.note('editor'));
  write(o.note('editor'), before.replace('\n\n## Your rules', '\n> - Added in the box\n\n## Your rules'));
  o.sync();
  assert.equal(o.own('editor'), 'Added in the box\nNo whoosh');
  write(o.note('editor'), read(o.note('editor')).replace('## Your rules\n', ''));
  o.sync();
  assert.equal(o.own('editor'), 'Added in the box\nNo whoosh');
  assert.equal(read(o.note('editor')), before.replace('No whoosh', 'Added in the box\nNo whoosh'));
});

test('a note of 1.30.0 keeps its rule and gets the box', () => {
  const o = office();
  write(o.note('general'), '%%\nBütün ajanların uyacağı kuralların. Bu açıklamanın altına yaz.\nEn fazla 4000 karakter. Kuralı kaldırmak için metni sil; notun kendisini silersen geri gelir.\n\nTek bir ajan için bu klasörde şu adla bir not aç:\neditor: Kurgucu\nseo-specialist: SEO uzmanı\n%%\n\nton: samimi\nKısa cümle\n');
  o.sync();
  assert.equal(o.own('general'), 'ton: samimi\nKısa cümle');
  assert.doesNotMatch(read(o.note('general')), /%%|bu klasörde/);
});

test('deleting the note keeps the rule, emptying it takes the rule back', () => {
  const o = office();
  o.save('editor', 'No whoosh');
  o.sync();
  rmSync(path.join(o.vault, 'Framecrew'), { recursive: true });
  o.sync();
  assert.deepEqual([o.own('editor'), o.body('editor')], ['No whoosh', 'No whoosh']);
  o.type('editor', '');
  o.sync();
  assert.equal(o.own('editor'), '');
});

test('changed on both sides: the office counts and the note is kept beside it', () => {
  const o = office();
  o.save('general', 'one');
  o.sync();
  for (const text of ['a', 'b']) {
    o.save('general', `office ${text}`);
    o.type('general', `vault ${text}`);
    assert.deepEqual(o.sync().conflicts, ['rules/general.md']);
  }
  assert.deepEqual([o.own('general'), o.body('general'), o.body('general (vault)'), o.body('general (vault 2)')], ['office b', 'office b', 'vault a', 'vault b']);
  assert.deepEqual(o.sync().toCompare, ['rules/general (vault 2).md', 'rules/general (vault).md']);
});

test('a note that is too long or belongs to no agent changes nothing and is named', () => {
  const o = office();
  o.save('general', 'Stays');
  o.sync();
  const long = 'x'.repeat(rulesLimit + 1);
  o.type('general', long);
  write(o.note('senarist'), 'Short');
  for (let round = 0; round < 2; round += 1) assert.deepEqual(o.sync().problems, [{ note: 'rules/general.md', problem: 'long' }, { note: 'rules/senarist.md', problem: 'unknown' }]);
  assert.deepEqual([o.own('general'), o.body('general')], ['Stays', long]);
  o.type('general', 'Shorter');
  o.sync();
  assert.equal(o.own('general'), 'Shorter');
});

test('a dry run and a note that is being written change nothing; a channel called rules stays a channel', () => {
  const o = office();
  o.save('general', 'one');
  o.sync({ dryRun: true });
  assert.equal(existsSync(o.note('general')), false);
  o.sync();
  o.type('general', 'half a sent');
  o.sync({ settledMs: 20_000 });
  assert.equal(o.own('general'), 'one');
  utimesSync(o.note('general'), new Date(Date.now() - 60_000), new Date(Date.now() - 60_000));
  o.sync({ settledMs: 20_000 });
  assert.equal(o.own('general'), 'half a sent');
  const other = office();
  write(path.join(other.root, 'workspace', 'channels', 'rules', 'plan.md'), 'plan');
  other.sync();
  assert.deepEqual(readdirSync(path.join(other.vault, 'Framecrew', 'rules')).sort(), ['Videos.md', 'plan.md']);
});

test('the vault is chosen, and notes of another office in it are not mixed with these', () => {
  const o = office();
  const config = path.join(o.root, 'workspace', 'office.config.json');
  write(config, JSON.stringify({ language: 'tr', providers: { voice: 'ai33' } }));
  assert.equal(readVault(o.root).status, 'off');
  assert.deepEqual(chooseVault(o.root, { vault: temp('plain') }), { error: 'notVault' });
  assert.deepEqual(chooseVault(o.root, { vault: 'notes' }), { error: 'notVault' });
  assert.deepEqual(chooseVault(o.root, {}), { error: 'notVault' });
  assert.deepEqual(chooseVault(o.root, { vault: o.vault }), { status: 'on', vault: o.vault, target: path.join(o.vault, 'Framecrew') });
  assert.deepEqual(JSON.parse(read(config)), { language: 'tr', providers: { voice: 'ai33' }, obsidian: { vault: o.vault, folder: 'Framecrew' } });
  autoSync(o.root);
  assert.match(read(o.note('general')), /## Senin kuralların/);

  const second = office();
  second.save('general', 'Mine');
  o.save('general', 'Theirs');
  autoSync(o.root);
  assert.deepEqual(chooseVault(second.root, { vault: o.vault }), { error: 'taken' });
  assert.equal(readVault(second.root).status, 'off');
  assert.equal(chooseVault(second.root, { vault: o.vault, notes: 'separate' }).target, path.join(o.vault, 'Framecrew 2'));
  autoSync(second.root);
  assert.match(read(path.join(o.vault, 'Framecrew 2', 'rules', 'general.md')), /Mine/);

  // The same vault again keeps its folder, also after it was off; off leaves the notes where they are.
  assert.equal(chooseVault(second.root, { vault: o.vault }).target, path.join(o.vault, 'Framecrew 2'));
  assert.deepEqual(chooseVault(second.root, { vault: null }), { status: 'off', vault: null, target: null });
  assert.equal(autoSync(second.root), null);
  assert.ok(existsSync(path.join(o.vault, 'Framecrew 2', 'rules', 'general.md')));
  assert.equal(chooseVault(second.root, { vault: o.vault }).target, path.join(o.vault, 'Framecrew 2'));
  chooseVault(second.root, { vault: null });
  const third = newVault();
  assert.equal(chooseVault(second.root, { vault: third }).target, path.join(third, 'Framecrew'));
});

test('notes that were there before never overwrite a different rule', () => {
  const o = office();
  o.save('general', 'one');
  chooseVault(o.root, { vault: o.vault });
  syncOffice(o.root, { vault: o.vault });
  const other = newVault();
  write(path.join(other, 'Framecrew', 'rules', 'general.md'), 'old rule');
  assert.equal(chooseVault(o.root, { vault: other, notes: 'same' }).target, path.join(other, 'Framecrew'));
  assert.deepEqual(syncOffice(o.root, { vault: other }).conflicts, ['rules/general.md']);
  assert.equal(o.own('general'), 'one');
  assert.equal(read(path.join(other, 'Framecrew', 'rules', 'general (vault).md')), 'old rule');
});

test('the office tells and changes its vault', async () => {
  const [root, vault] = [temp('office'), newVault()];
  let synced = 0;
  const server = createOfficeServer(new OfficeStore(), { configFile: path.join(root, 'config.json'), agentsRoot: root, vaultRoot: root, syncVault: () => { synced += 1; } }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const address = `http://127.0.0.1:${server.address().port}/obsidian`;
  const post = (body, headers = {}) => fetch(address, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  try {
    assert.equal((await (await fetch(address)).json()).status, 'off');
    assert.equal((await post({ vault: root })).status, 400);
    assert.equal((await post({ vault }, { origin: 'https://example.com' })).status, 403);
    assert.equal(synced, 0);
    assert.equal((await (await post({ vault })).json()).status, 'on');
    assert.equal(synced, 1);
    assert.equal((await (await post({ vault: null })).json()).status, 'off');
    const other = newVault();
    write(path.join(other, 'Framecrew', 'ch', 'plan.md'), 'plan');
    assert.equal((await post({ vault: other })).status, 409);
    assert.equal((await (await post({ vault: other, notes: 'same' })).json()).target, path.join(other, 'Framecrew'));
  } finally { server.close(); }
});
