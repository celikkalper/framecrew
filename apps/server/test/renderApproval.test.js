import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { OfficeHub } from '../src/officeHub.js';
import { approvedQuality, approvedSpeed, forgetDraftApproval, noteDraftDecision, removeDraft, renderLoad, speedOptions, usualSpeed } from '../src/renderApproval.js';
import { createOfficeServer } from '../src/server.js';

const video = () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'draft-'));
  const dir = path.join(root, 'nest', 'videos', 'winter');
  mkdirSync(path.join(dir, 'output'), { recursive: true });
  writeFileSync(path.join(dir, 'output', 'video-draft.mp4'), 'draft');
  return { root, dir };
};

test('only an approved draft with a size counts, and only the draft that was shown', () => {
  const { dir } = video();
  const later = Date.now() + 1000;
  noteDraftDecision(dir, { approved: true, optionId: '2k' }, later);
  assert.equal(approvedQuality(dir), '2k');
  noteDraftDecision(dir, { approved: false }, later);
  assert.equal(approvedQuality(dir), null, 'sent back');
  noteDraftDecision(dir, { approved: true, optionId: '8k' }, later);
  assert.equal(approvedQuality(dir), null, 'no such size');
  utimesSync(path.join(dir, 'output', 'video-draft.mp4'), later / 1000 + 60, later / 1000 + 60);
  noteDraftDecision(dir, { approved: true, optionId: '4k' }, later);
  assert.equal(approvedQuality(dir), null, 'a newer draft than the one on the card');
  noteDraftDecision(dir, { approved: true, optionId: '4k' }, later + 120_000);
  assert.equal(removeDraft(dir), true);
  assert.equal(approvedQuality(dir), '4k', 'the final render can be repeated');
  forgetDraftApproval(dir);
  assert.equal(approvedQuality(dir), null);
});

test('the card of a draft offers the sizes and keeps the choice for the render', async () => {
  const { root, dir } = video();
  const hub = new OfficeHub();
  const { store } = hub.start({ type: 'job.started', kind: 'video', title: 'A', stages: [] }, {});
  const server = createOfficeServer(hub, { configFile: path.join(root, 'c.json'), channelsRoot: root }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const post = (place, body) => fetch(`http://127.0.0.1:${server.address().port}${place}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const ask = async (media) => (await (await post('/approvals', { kind: 'video', stageId: 'videoApproval', title: 'Good?', body: 'x', media })).json()).id;
  const id = await ask([path.join(dir, 'output', 'video-draft.mp4')]);
  assert.deepEqual(store.approvalStatus(id).approval.options.map((option) => option.id), ['1080p', '2k', '4k']);
  assert.equal((await post(`/approvals/${id}/decision`, { approved: true })).status, 400, 'the size is asked for');
  assert.equal(approvedQuality(dir), null);
  const { speeds, speed } = store.approvalStatus(id).approval;
  assert.deepEqual([speeds.map((option) => option.id).slice(0, 2), speed], [['calm', 'fast'], 'calm']);
  const refused = await post(`/approvals/${id}/decision`, { approved: true, optionId: '4k', speed: '' });
  assert.deepEqual([refused.status, /speed is missing/.test((await refused.json()).error)], [400, true], 'the speed is asked for');
  assert.equal((await post(`/approvals/${id}/decision`, { approved: true, optionId: '4k', speed: 'fast' })).status, 200);
  assert.deepEqual([approvedQuality(dir), approvedSpeed(dir), store.approvalStatus(id).decision.speed], ['4k', 'fast', 'fast']);
  const older = await ask([path.join(dir, 'output', 'video-draft.mp4')]);
  assert.equal((await post(`/approvals/${older}/decision`, { approved: true, optionId: '2k' })).status, 200, 'a chat that does not know the question');
  assert.deepEqual([approvedQuality(dir), approvedSpeed(dir)], ['2k', null]);
  assert.equal(store.approvalStatus(await ask([])).approval.options, undefined, 'a card without a draft stays as it was');
  server.closeAllConnections();
  server.close();
});

test('the final render refuses to start without the approval', () => {
  const { dir } = video();
  writeFileSync(path.join(dir, 'scenes.json'), '{"scenes":[]}');
  const script = fileURLToPath(new URL('../../render/render.mjs', import.meta.url));
  const run = spawnSync(process.execPath, [script, dir], { encoding: 'utf8', timeout: 60_000 });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /--draft/);
  assert.equal(existsSync(path.join(dir, 'output', 'video.mp4')), false);
});

test('the speed decides how much of the computer a render takes', () => {
  assert.deepEqual(renderLoad('calm', {}, 12), { tabs: 6, low: true, gpu: false });
  assert.deepEqual(renderLoad('calm', { cores: 4, priority: 'normal', gpu: true }, 12), { tabs: 4, low: true, gpu: false });
  assert.deepEqual(renderLoad('fast', { cores: 4, priority: 'low' }, 12), { tabs: 10, low: false, gpu: false });
  assert.deepEqual(renderLoad('gpu', {}, 2), { tabs: 1, low: false, gpu: true });
  assert.deepEqual(renderLoad(null, { cores: 4, gpu: true }, 12), { tabs: 4, low: true, gpu: true }, 'a draft follows the office');
  assert.deepEqual([{}, { cores: 4 }, { cores: 9 }, { priority: 'normal' }, { gpu: true }].map((render) => usualSpeed(render, 12, speedOptions('en', { gpuFailed: false }))), ['calm', 'calm', 'fast', 'fast', 'gpu']);
  const without = speedOptions('tr', { gpuFailed: true });
  assert.deepEqual([without.map(({ id }) => id), usualSpeed({ gpu: true }, 12, without)], [['calm', 'fast'], 'fast']);
});
