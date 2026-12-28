import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { countFiles, durationsOf, progressOf, WorkHistory } from '../src/workProgress.js';
import { OfficeHub } from '../src/officeHub.js';

const minute = 60_000;
const events = [
  { type: 'job.started', at: 0, stages: [{ id: 'visuals', kind: 'work' }, { id: 'ok', kind: 'approval' }, { id: 'edit', kind: 'work' }] },
  { type: 'stage.entered', stageId: 'visuals', at: 0 },
  { type: 'agent.started', agentId: 'visualDirector', at: 0 },
  { type: 'agent.finished', agentId: 'visualDirector', at: 10 * minute },
  { type: 'stage.entered', stageId: 'ok', at: 12 * minute },
  { type: 'stage.entered', stageId: 'edit', at: 60 * minute },
];

test('finished work is measured, the time of the user is not', () => {
  assert.deepEqual(durationsOf(events), [{ key: 'visualDirector', stageId: 'visuals', seconds: 600 }, { key: 'stage:visuals', stageId: 'visuals', seconds: 720 }]);
});

test('the estimate is the middle of earlier runs, of the same stage when known; without any there is none', () => {
  const history = new WorkHistory();
  assert.equal(history.typical('editor', 'edit'), null);
  history.add([100, 200, 900].map((seconds) => ({ key: 'editor', stageId: 'edit', seconds })));
  history.add([{ key: 'editor', stageId: 'final', seconds: 5000 }]);
  assert.equal(history.typical('editor', 'edit'), 200);
  assert.equal(history.typical('editor', 'final'), 5000);
  assert.equal(history.typical('editor', 'other'), 550);
});

test('files made since the start give the pace', () => {
  assert.deepEqual(countFiles({ unit: 'visuals', made: [10, 1000, 2000, null, null] }, 500), { unit: 'visuals', done: 2, total: 4, endsAt: 4000 });
  assert.deepEqual(countFiles({ unit: 'visuals', made: [1000, null] }, 500), { unit: 'visuals', done: 1, total: 2 });
  assert.equal(countFiles({ unit: 'visuals', made: [10, 20] }, 500), null, 'all there before: nothing to count');
});

test('visuals and recordings of a video folder are counted', () => {
  const folder = mkdtempSync(path.join(os.tmpdir(), 'work-'));
  mkdirSync(path.join(folder, 'assets')); mkdirSync(path.join(folder, 'audio'));
  writeFileSync(path.join(folder, 'scenes.json'), JSON.stringify({ scenes: [{ id: 1, visual: 'assets/01.png' }, { id: 2, shots: [{ visual: 'assets/02a.png' }, { visual: 'assets/02b.png' }] }] }));
  for (const [name, at] of [['assets/01.png', 100], ['assets/02a.png', 160], ['audio/01.mp3', 100]]) { writeFileSync(path.join(folder, name), 'x'); utimesSync(path.join(folder, name), at, at); }
  const running = [{ type: 'job.started', at: 0, stages: [] }, { type: 'agent.started', agentId: 'visualDirector', at: 50_000 }, { type: 'agent.started', agentId: 'voiceArtist', at: 50_000 }];
  const progress = progressOf(running, folder, new WorkHistory());
  assert.deepEqual(progress.visualDirector, { unit: 'visuals', done: 2, total: 3, endsAt: 220_000 });
  assert.deepEqual(progress.voiceArtist, { unit: 'recordings', done: 1, total: 2 });
  rmSync(folder, { recursive: true, force: true });
});

test('what Flow has saved for the video shows before the agent has put it in place', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'work-'));
  const before = { home: process.env.FLOW_MCP_HOME, out: process.env.FLOW_MCP_OUTPUT };
  process.env.FLOW_MCP_HOME = root; process.env.FLOW_MCP_OUTPUT = path.join(root, 'out');
  const folder = path.join(root, 'channels', 'nest', 'videos', 'winter');
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(root, 'projects.json'), JSON.stringify({ 'nest-winter': 'p1', 'nest-clips': 'p1', other: 'p2' }));
  for (const [name, at] of [['nest-winter/scene-01.jpeg', 100], ['nest-winter/old.jpeg', 10], ['nest-winter/notes.json', 100], ['nest-clips/scene-01.mp4', 100], ['other/scene-01.jpeg', 100]]) {
    const file = path.join(root, 'out', name);
    mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, 'x'); utimesSync(file, at, at);
  }
  try {
    const running = [{ type: 'job.started', at: 0, stages: [] }, { type: 'agent.started', agentId: 'visualDirector', at: 50_000 }];
    assert.deepEqual(progressOf(running, folder, new WorkHistory()).visualDirector, { flow: 2 });
    writeFileSync(path.join(folder, 'scenes.json'), JSON.stringify({ scenes: [{ id: 1, visual: 'assets/01.png' }] }));
    assert.deepEqual(progressOf(running, folder, new WorkHistory()).visualDirector, { unit: 'visuals', done: 0, total: 1, flow: 2 });
  } finally {
    for (const [name, value] of [['FLOW_MCP_HOME', before.home], ['FLOW_MCP_OUTPUT', before.out]]) if (value === undefined) delete process.env[name]; else process.env[name] = value;
    rmSync(root, { recursive: true, force: true });
  }
});

test('the hub learns from a finished agent and tells the screen the next estimate', () => {
  let now = 0;
  const hub = new OfficeHub({ now: () => now });
  const job = hub.start({ type: 'job.started', kind: 'video', title: 'A', stages: [] });
  job.store.emit({ type: 'agent.started', agentId: 'researcher', task: '' });
  assert.deepEqual(hub.info(job).progress, { researcher: {} });
  now = 4 * minute;
  job.store.emit({ type: 'agent.finished', agentId: 'researcher', output: '' });
  now = 5 * minute;
  job.store.emit({ type: 'agent.started', agentId: 'researcher', task: '' });
  assert.equal(hub.info(job).progress.researcher.endsAt, 9 * minute);
});
