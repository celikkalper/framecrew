import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { OfficeHub } from '../src/officeHub.js';
import { approvedQuality, forgetDraftApproval, noteDraftDecision, removeDraft } from '../src/renderApproval.js';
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
  assert.equal((await post(`/approvals/${id}/decision`, { approved: true, optionId: '4k' })).status, 200);
  assert.equal(approvedQuality(dir), '4k');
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
