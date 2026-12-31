import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { syncOffice } from '../../../scripts/notes.mjs';

const make = () => {
  const root = mkdtempSync(path.join(tmpdir(), 'vault-data-'));
  const obsidian = { vault: path.join(root, 'vault'), folder: 'Framecrew' };
  const put = (name, value) => { const file = path.join(root, name); mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value)); };
  put('vault/.obsidian/app.json', '{}'); put('workspace/office.config.json', { language: 'tr', obsidian });
  return { root, put, has: (name) => existsSync(path.join(root, name)), read: (name) => readFileSync(path.join(root, name), 'utf8'), sync: () => syncOffice(root, obsidian) };
};
const [ch, va] = ['workspace/channels/deniz', 'vault/Framecrew/deniz'];

test('the vault gets the calendar as a note and the files behind it, one way', () => {
  const { put, has, read, sync } = make();
  put(`${ch}/profile.md`, 'Kanal adı: Deniz'); put(`${ch}/schedule.json`, { days: ['tue'], time: '18:00', timezone: 'Europe/Istanbul' });
  put(`${ch}/planned.json`, [{ date: '2099-01-06', title: 'Fener | [ışık]' }]);
  put(`${ch}/videos/kaptan/script.md`, 'x'); put(`${ch}/videos/kaptan/publish.json`, { title: 'Kaptan', publishAt: '2099-02-03T15:00:00Z' });
  put(`${ch}/videos/kaptan/autopost.json`, {}); put(`${ch}/youtube.json`, { channelId: 'c' });
  sync();
  const note = read('vault/Framecrew/Calendar.md');
  assert.match(note, /# Takvim[\s\S]*Ocak 2099[\s\S]*Fener ışık \| Uzun video \| Fikir[\s\S]*Şubat 2099[\s\S]*\[\[deniz\/videos\/kaptan\/script\\\|Kaptan\]\][\s\S]*Sal · 18:00/);
  assert.ok(has(`${va}/planned.json`) && has(`${va}/videos/kaptan/publish.json`));
  assert.ok(!has(`${va}/youtube.json`) && !has(`${va}/videos/kaptan/autopost.json`));
  put(`${va}/planned.json`, '[]');
  const second = sync();
  assert.match(read(`${ch}/planned.json`), /Fener/); assert.match(read(`${va}/planned.json`), /Fener/);
  assert.ok(!has('workspace/channels/Calendar.md'));
  assert.deepEqual(second.copiedToProject, []);
  assert.deepEqual([sync().copiedToVault, sync().copiedToProject], [[], []]);
});

test('a lost office folder is filled again; what was removed on purpose stays away', () => {
  const { root, put, has, sync } = make();
  put(`${ch}/profile.md`, 'x'); put(`${ch}/planned.json`, []); put(`${ch}/schedule.json`, {}); put(`${ch}/videos/kaptan/publish.json`, { title: 'K' }); put(`${ch}/videos/kaptan/marked.json`, { status: 'published' });
  sync();
  rmSync(path.join(root, `${ch}/videos/kaptan/marked.json`)); rmSync(path.join(root, `${ch}/schedule.json`)); sync();
  assert.deepEqual([has(`${va}/videos/kaptan/marked.json`), has(`${ch}/schedule.json`), has(`${va}/schedule.json`)], [false, false, true]);
  rmSync(path.join(root, 'workspace/channels'), { recursive: true }); sync();
  assert.ok(has(`${ch}/profile.md`) && has(`${ch}/planned.json`) && has(`${ch}/videos/kaptan/publish.json`));
});

test('a note of the user called Calendar.md is left alone', () => {
  const { put, read, sync } = make();
  put(`${ch}/profile.md`, 'x'); put('vault/Framecrew/Calendar.md', 'my own'); sync(); sync();
  assert.equal(read('vault/Framecrew/Calendar.md'), 'my own');
});

test('the old copy of a Short that moved is removed from the vault, unless it says something else', () => {
  const { put, has, sync } = make();
  put(`${ch}/videos/spino/script.md`, 'x'); put(`${ch}/videos/spino/shorts/spino-short-1/publish.md`, 'same'); put(`${ch}/videos/spino/shorts/spino-short-2/publish.md`, 'new');
  sync();
  put(`${va}/videos/spino-short-1/publish.md`, 'same'); put(`${va}/videos/spino-short-2/publish.md`, 'own words');
  sync();
  assert.ok(!has(`${va}/videos/spino-short-1`) && !has(`${ch}/videos/spino-short-1`));
  assert.ok(has(`${va}/videos/spino-short-2/publish.md`) && has(`${va}/videos/spino/shorts/spino-short-1/publish.md`));
});
