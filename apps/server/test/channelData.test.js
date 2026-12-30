import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { syncOffice } from '../../../scripts/notes.mjs';
import { syncFlowProjects } from '../src/flowProjects.js';
import { OfficeHub } from '../src/officeHub.js';
import { removeChannel, restoreChannel } from '../src/removedChannels.js';
import { readStatistics, collectChannel } from '../src/statistics.js';
import { createVersionStore } from '../src/versions.js';

const make = (files = {}) => {
  const root = mkdtempSync(path.join(tmpdir(), 'own-'));
  const at = (name) => path.join(root, 'workspace', name);
  const put = (name, value) => { mkdirSync(path.dirname(at(name)), { recursive: true }); writeFileSync(at(name), typeof value === 'string' ? value : JSON.stringify(value)); };
  mkdirSync(at('.office'), { recursive: true }); mkdirSync(at('channels'), { recursive: true });
  for (const [name, value] of Object.entries(files)) put(name, value);
  return { root, at, put, has: (name) => existsSync(at(name)), read: (name) => readFileSync(at(name), 'utf8'), list: (name) => (existsSync(at(name)) ? readdirSync(at(name)).sort() : []), channels: at('channels'), hub: () => new OfficeHub({ dataDir: at('.office'), channelsDir: at('channels') }), store: () => createVersionStore({ channelsDir: at('channels') }) };
};
const start = (hub, title, folder) => hub.start({ type: 'job.started', kind: 'video', title, stages: [{ id: 'a', label: 'A', kind: 'work' }], ...(folder && { folder }) });
const loaves = 'workspace/channels/bread/videos/loaves';

test('a job goes to its channel as soon as that is known, and is found there after a restart', () => {
  const office = make();
  const hub = office.hub();
  const job = start(hub, 'New channel');
  assert.deepEqual(office.list('.office/jobs'), [`${job.id}.json`, `${job.id}.jsonl`]);
  job.store.emit({ type: 'stage.entered', stageId: 'a', folder: loaves });
  assert.equal(office.list('.office/jobs').length, 2, 'the folder is not there yet');
  office.put('channels/bread/profile.md', 'x');
  job.store.emit({ type: 'agent.progressed', agentId: 'writer', text: 'x' });
  assert.deepEqual([office.list('.office/jobs'), office.list('channels/bread/.office/jobs')], [[], [`${job.id}.json`, `${job.id}.jsonl`]]);
  const again = office.hub();
  assert.deepEqual(again.list().map((item) => [item.id, item.store.events.length]), [[job.id, 3]]);
  again.remove(job.id);
  assert.deepEqual(office.list('channels/bread/.office/jobs'), []);
});

test('jobs of an older office move, also when an earlier move was cut short', () => {
  const lines = (title) => [{ type: 'job.started', kind: 'video', title, stages: [], folder: loaves, at: Date.now() }, { type: 'stage.entered', stageId: 'a', at: Date.now() }].map((event) => `${JSON.stringify(event)}\n`).join('');
  const office = make({ 'channels/bread/profile.md': 'x', '.office/jobs/job-aaaaaa.json': { id: 'job-aaaaaa', startedAt: 1 }, '.office/jobs/job-aaaaaa.jsonl': lines('One'), '.office/jobs/job-bbbbbb.json': { id: 'job-bbbbbb', startedAt: 2 }, '.office/jobs/job-bbbbbb.jsonl': lines('Two') });
  office.put('channels/bread/.office/jobs/job-bbbbbb.jsonl', 'half'); // its .json was not written yet
  office.put('channels/bread/.office/jobs/._job-aaaaaa.json', 'what a Mac leaves on other disks');
  const hub = office.hub();
  assert.deepEqual(hub.list().map((job) => [hub.title(job), job.store.events.length]), [['One', 2], ['Two', 2]]);
  assert.deepEqual(office.list('.office/jobs'), []);
  office.put('.office/jobs/job-aaaaaa.json', { id: 'job-aaaaaa', startedAt: 1 }); office.put('.office/jobs/job-aaaaaa.jsonl', '');
  assert.equal(office.hub().list().find((job) => job.id === 'job-aaaaaa').store.events.length, 2);
  assert.deepEqual(office.list('.office/jobs'), []);
});

test('a channel folder copied to another open office brings its job along, and back again with what happened there', () => {
  const [home, away] = [make({ 'channels/bread/profile.md': 'x' }), make()];
  const [here, there] = [home.hub(), away.hub()];
  const job = start(here, 'Crust', loaves);
  const approval = job.store.requestApproval({ title: 'Script' });
  cpSync(home.at('channels/bread'), away.at('channels/bread'), { recursive: true });
  assert.equal(there.adopt(), true);
  assert.equal(there.list().length, 0, 'the copy may still be running');
  assert.equal(there.adopt(), false);
  const [copy] = there.list();
  assert.deepEqual([copy.id, copy.store.pendingApprovals().map(({ id }) => id)], [job.id, [approval.id]]);
  copy.store.decide(approval.id, { approved: true, note: 'good' });
  there.adopt(); there.adopt();
  assert.equal(there.list()[0], copy, 'its own writing is no copy');
  cpSync(away.at('channels/bread'), home.at('channels/bread'), { recursive: true, force: true });
  here.adopt(); here.adopt();
  assert.deepEqual(here.list().map((item) => [item.id, item.store.pendingApprovals().length, item.store.events.length]), [[job.id, 0, 3]]);
});

test('the work goes on when the channel folder is gone for a moment', () => {
  const office = make({ 'channels/bread/profile.md': 'x' });
  const hub = office.hub();
  const job = start(hub, 'Crust', loaves);
  renameSync(office.at('channels/bread'), office.at('elsewhere'));
  job.store.emit({ type: 'stage.entered', stageId: 'a' });
  job.store.emit({ type: 'agent.progressed', agentId: 'writer', text: 'x' });
  assert.ok(!office.has('channels/bread'), 'no empty channel folder appears');
  assert.equal(office.hub().list()[0].store.events.length, 3);
  assert.equal(removeChannel('bread', { root: office.channels }).error, 'notFound');
});

test('a removed channel takes its finished jobs along and brings them back', () => {
  const office = make({ 'channels/bread/profile.md': 'x' });
  const hub = office.hub();
  const job = start(hub, 'Crust', loaves);
  job.store.emit({ type: 'job.finished' });
  removeChannel('bread', { root: office.channels }); hub.forget(job.id);
  assert.deepEqual([hub.list().length, office.hub().list().length], [0, 0]);
  restoreChannel('bread', { root: office.channels }); hub.adopt('bread');
  assert.equal(hub.title(hub.list()[0]), 'Crust');
});

test('statistics of an older office are used and move; a channel removed meanwhile gets no new folder', async () => {
  const numbers = { channelId: 'c', checkedAt: '2026-12-30T10:00:00Z', totals: { subscribers: 5 }, snapshots: [{ date: '2026-12-01', subscribers: 1 }] };
  const office = make({ 'channels/bread/youtube.json': { title: 'Bread' }, '.office/statistics/bread.json': numbers, '.office/statistics/other.json': numbers });
  assert.equal(readStatistics({ root: office.channels }).channels.length, 1);
  assert.deepEqual(JSON.parse(office.read('channels/bread/.office/statistics.json')), numbers);
  assert.deepEqual(office.list('.office/statistics'), ['other.json']);
  const answers = async (url) => { rmSync(office.at('channels/bread'), { recursive: true, force: true }); return new Response(JSON.stringify(String(url).includes('mine=true') ? { items: [{ id: 'c' }] } : { items: [], rows: [] })); };
  await collectChannel('bread', { root: office.channels, connections: () => [{ slug: 'bread', channelId: 'c' }], tokenFor: async () => 't', fetchImpl: answers });
  assert.ok(!office.has('channels/bread'));
});

const hashOf = (text) => createHash('sha256').update(text).digest('hex');
function oldPoints(contents) {
  const files = { '.versions/hash-cache.json': {} };
  for (const [id, folder, texts] of contents) {
    files[`.versions/points/${id}.json`] = { id, at: Number(id.split('-')[0]), folder, reason: 'stage', files: Object.fromEntries(Object.entries(texts).map(([name, text]) => [name, { hash: hashOf(text), size: text.length }])) };
    for (const text of Object.values(texts)) files[`.versions/objects/${hashOf(text)}`] = text;
  }
  return files;
}

test('restore points move into the channels, removed ones too, and go back as before', async () => {
  const office = make({
    ...oldPoints([['1000-aaaaaa', 'bread/videos/loaves', { 'script.md': 'one', 'shared.md': 'same' }], ['2000-bbbbbb', 'cake/videos/tart', { 'shared.md': 'same' }], ['3000-cccccc', 'gone/videos/x', { 'script.md': 'lost' }], ['4000-dddddd', 'away/videos/y', { 'script.md': 'away' }]]),
    'channels/bread/videos/loaves/script.md': 'two', 'channels/cake/videos/tart/script.md': 'x', 'removed-channels/away/profile.md': 'x', '.versions/moved-aside/5/bread/videos/loaves/old.md': 'aside', [`.versions/objects/${'e'.repeat(64)}`]: 'nobody',
  });
  assert.equal(office.store().list().length, 4, 'listed before the move as well');
  assert.equal(await office.store().migrate(), 3);
  assert.deepEqual([office.list('.versions/points'), office.list('.versions/objects'), office.has('.versions/moved-aside'), office.has('.office/hash-cache.json')], [['3000-cccccc.json'], [hashOf('lost')], false, true]);
  assert.deepEqual(office.list('channels/bread/.office/versions/objects'), [hashOf('one'), hashOf('same')].sort());
  assert.deepEqual([office.list('channels/cake/.office/versions/points'), office.list('removed-channels/away/.office/versions/points')], [['2000-bbbbbb.json'], ['4000-dddddd.json']]);
  assert.equal(office.read('channels/bread/.office/versions/moved-aside/5/bread/videos/loaves/old.md'), 'aside');
  assert.equal(await office.store().migrate(), 0);
  const store = office.store();
  await store.restore('1000-aaaaaa');
  assert.deepEqual([office.read(loaves.slice(10) + '/script.md'), office.read('channels/bread/videos/loaves/shared.md')], ['one', 'same']);
  // The folder alone is enough on another computer, also under another name.
  const other = make();
  cpSync(office.at('channels/bread'), other.at('channels/toast'), { recursive: true });
  assert.deepEqual(other.store().list('toast/videos/loaves').map((point) => point.reason), ['beforeRestore', 'stage']);
  other.put('channels/toast/videos/loaves/script.md', 'three');
  await other.store().restore('1000-aaaaaa');
  assert.equal(other.read('channels/toast/videos/loaves/script.md'), 'one');
});

test('a point that cannot be read keeps everything in the old place that somebody could need', async () => {
  const office = make({ ...oldPoints([['1000-aaaaaa', 'bread/videos/loaves', { 'script.md': 'one' }]]), '.versions/points/2000-bbbbbb.json': '{broken', 'channels/bread/profile.md': 'x' });
  assert.equal(await office.store().migrate(), 1);
  assert.deepEqual([office.list('.versions/objects'), office.list('.versions/points')], [[hashOf('one')], ['2000-bbbbbb.json']]);
  assert.deepEqual(office.list('channels/bread/.office/versions/objects'), [hashOf('one')]);
});

test('the Flow project of a video travels with its channel', () => {
  const [home, away] = [make({ 'channels/margin/profile.md': 'x', 'channels/margin-notes/profile.md': 'x' }), make()];
  const flow = (office) => office.at('flow-home');
  home.put('flow-home/projects.json', { 'margin-28': 'p1', 'margin-notes-1': 'p2', 'test-1': 'p3' });
  syncFlowProjects({ root: home.channels, home: flow(home) });
  assert.deepEqual([JSON.parse(home.read('channels/margin/.office/flow-projects.json')), JSON.parse(home.read('channels/margin-notes/.office/flow-projects.json'))], [{ 'margin-28': 'p1' }, { 'margin-notes-1': 'p2' }]);
  cpSync(home.at('channels/margin'), away.at('channels/margin'), { recursive: true });
  away.put('flow-home/projects.json', { 'margin-29': 'p4' });
  assert.equal(syncFlowProjects({ root: away.channels, home: flow(away) }), 1);
  assert.deepEqual(JSON.parse(away.read('flow-home/projects.json')), { 'margin-28': 'p1', 'margin-29': 'p4' });
  away.put('flow-home/projects.json', { 'margin-28': 'newer' });
  syncFlowProjects({ root: away.channels, home: flow(away) });
  assert.equal(JSON.parse(away.read('channels/margin/.office/flow-projects.json'))['margin-28'], 'newer');
});

test('the vault gets the numbers and the decisions as notes and as a backup, and nothing comes back from the notes', () => {
  const office = make({
    'office.config.json': { language: 'tr' }, 'channels/bread/profile.md': 'Kanal adı: Ekmek',
    'channels/bread/.office/statistics.json': { checkedAt: '2026-12-30T10:00:00Z', totals: { subscribers: 5, views: 90, videos: 1 }, days: [{ date: '2026-12-01', views: 40, minutes: 60, gained: 1, likes: 2, comments: 0 }], videos: [{ title: 'Crust | Crumb', publishedAt: '2026-12-01T10:00:00Z', views: 40, likes: 2, comments: 0 }] },
    'channels/bread/.office/tiktok-statistics.json': { checkedAt: '2026-12-30T10:00:00Z', totals: { followers: 7, likes: 3, videos: 1 }, videos: [{ title: 'Knead', publishedAt: '2026-12-02T10:00:00Z', views: 12, likes: 3, comments: 1 }] },
  });
  const obsidian = { vault: office.at('vault'), folder: 'Framecrew' };
  const sync = () => syncOffice(office.root, obsidian);
  const hub = office.hub();
  const job = start(hub, 'Kabuk', loaves);
  const { id } = job.store.requestApproval({ title: 'Kapak', options: [{ id: 'b', label: 'Mavi' }] });
  job.store.decide(id, { approved: true, optionId: 'b', note: 'yazı büyüsün' });
  job.store.emit({ type: 'agent.finished', agentId: 'scriptwriter', output: 'script.md hazır' });
  sync();
  const [work, numbers] = ['vault/Framecrew/bread/Work.md', 'vault/Framecrew/bread/Statistics.md'];
  assert.match(office.read(work), /# Ekmek: Yapılan işler[\s\S]*## Kabuk[\s\S]*Kapak → \*\*onaylandı\*\*: Mavi\. Notun: yazı büyüsün[\s\S]*\*\*scriptwriter:\*\* script\.md hazır/);
  assert.match(office.read(numbers), /Abone: 5[\s\S]*\| 2026-12 \| 40 \| 1 \| 1 \| 2 \| 0 \|[\s\S]*\| Crust Crumb \| 2026-12-01 \| 40 \|[\s\S]*## TikTok[\s\S]*Takipçi: 7[\s\S]*\| Knead \| 2026-12-02 \| 12 \|/);
  assert.ok(office.has('vault/Framecrew/bread/.office/statistics.json') && office.has('vault/Framecrew/bread/.office/tiktok-statistics.json') && !office.has('vault/Framecrew/bread/.office/jobs'));
  hub.remove(job.id);
  start(hub, 'Hamur', loaves);
  const [before, second] = [office.read(work), sync()];
  assert.match(office.read(work), /## Hamur[\s\S]*## Kabuk[\s\S]*yazı büyüsün/);
  assert.notEqual(before, office.read(work));
  assert.equal(office.read(work).match(/FrameCrew yazar/g).length, 1);
  assert.deepEqual([second.copiedToProject, sync().copiedToProject, office.has('channels/bread/Work.md')], [[], [], false]);
  const same = office.read(work); sync(); assert.equal(office.read(work), same);
  rmSync(office.channels, { recursive: true }); mkdirSync(office.channels); sync();
  assert.deepEqual([office.has('channels/bread/.office/statistics.json'), office.has('channels/bread/Statistics.md')], [true, false]);
});
