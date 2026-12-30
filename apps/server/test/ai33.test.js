import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { withAi33 } from '../../../scripts/ai33.mjs';
import { connectClaude } from '../../../scripts/flow.mjs';

const entry = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'ai33', 'src', 'index.js');

/** Stands in for ai33.pro: counts what was sent (and would have cost credits). */
async function fakeAi33(t) {
  const fake = { sent: 0, credits: 100, tasks: new Map(), refuseFiles: false, hold: false };
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const part of request) body += part;
    const send = (status, data) => response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
    const { pathname, searchParams } = new URL(request.url, 'http://x');
    if (pathname.startsWith('/files/')) { if (fake.refuseFiles) send(500, {}); else response.end(`sound ${pathname}`); return; }
    if (request.headers['xi-api-key'] !== 'test-key') { send(401, { message: 'invalid api key' }); return; }
    const field = (name) => new RegExp(`name="${name}"\\r\\n\\r\\n([\\s\\S]*?)\\r\\n--`).exec(body)?.[1];
    const files = `http://127.0.0.1:${server.address().port}/files`;
    if (pathname === '/v1/credits') send(200, { credits: fake.credits });
    else if (pathname === '/v1/health-check') send(200, { data: { minimax: 'good' } });
    else if (pathname === '/v3/voices') send(200, { data: [{ voice_id: `${searchParams.get('provider')}_a`, name: 'A' }] });
    else if (pathname.startsWith('/v3/text-to-speech')) {
      const text = field('text');
      fake.sent += 1;
      const id = `task-${fake.sent}`;
      fake.tasks.set(id, { text, polls: text.includes('SLOW') ? 6 : 1, cost: 2, srt: field('with_transcript') === 'true', speakers: field('speakers') });
      fake.credits -= 2;
      send(200, { task_id: id });
    } else if (pathname === '/v3/dictionaries/preview') send(200, { output: 'said' });
    else if (pathname === '/v1/tasks') send(200, { total: fake.tasks.size, data: [...fake.tasks.keys()].map((id) => ({ id, status: 'done' })) });
    else {
      const id = pathname.replace('/v1/task/', '');
      const task = fake.tasks.get(id);
      if (!task) { send(404, { message: 'not found' }); return; }
      task.polls -= 1;
      if (fake.hold || task.polls >= 0) send(200, { id, status: 'doing', progress: 30 });
      else if (task.text.includes('FAIL')) send(200, { id, status: 'error', error_message: 'voice engine failed', credit_cost: 0 });
      else send(200, { id, status: 'done', credit_cost: task.cost, metadata: { audio_url: `${files}/${id}.mp3`, ...(task.srt && { srt_url: `${files}/${id}.srt` }) } });
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  fake.url = `http://127.0.0.1:${server.address().port}`;
  return fake;
}

async function office(t) {
  const fake = await fakeAi33(t);
  const root = mkdtempSync(path.join(tmpdir(), 'office-ai33-'));
  const clients = [];
  t.after(async () => { await Promise.all(clients.map((client) => client.close())); rmSync(root, { recursive: true, force: true, maxRetries: 5 }); });
  const video = 'workspace/channels/bread/videos/crust';
  mkdirSync(path.join(root, video), { recursive: true });
  const open = async (env = {}) => {
    const client = new Client({ name: 'test', version: '0' });
    clients.push(client);
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [entry], stderr: 'ignore', env: { PATH: process.env.PATH, AI33_BASE_URL: fake.url, AI33_OFFICE: root, AI33_OUTPUT: path.join(root, 'out'), AI33_MCP_HOME: path.join(root, 'home'), AI33_POLL_MS: '30', AI33_API_KEY: 'test-key', ...env } }));
    const call = async (name, args = {}) => {
      const { isError, content: [{ text }] } = await client.callTool({ name, arguments: args });
      if (isError) throw new Error(text);
      return JSON.parse(text);
    };
    return { client, call };
  };
  const audio = path.join(root, video, 'audio');
  return { fake, root, video, open, audio, files: () => (existsSync(audio) ? readdirSync(audio).sort() : []) };
}

const voice_id = 'edge_a';

test('ai33: recordings go straight into the audio folder of the video, and a repeat costs nothing', async (t) => {
  const o = await office(t);
  const { client, call } = await o.open();
  assert.equal((await client.listTools()).tools.length, 9);
  assert.equal((await call('ai33_status')).credits, 100);
  assert.equal((await call('ai33_voices', { provider: 'edge' })).voices[0].voice_id, 'edge_a');
  const batch = (lines, more = {}) => call('ai33_speak_batch', { video: o.video, voice_id, lines: lines.map((text) => ({ text })), ...more });

  const first = await batch(['One', 'FAIL', 'Three'], { with_transcript: true });
  assert.deepEqual([first.progress, first.failed.map((item) => item.name), first.credits_spent], ['2/3', ['02'], 4]);
  assert.deepEqual(o.files(), ['01.mp3', '01.srt', '03.mp3', '03.srt']);
  const second = await batch(['One', 'Two', 'Three']);
  assert.deepEqual([second.skipped, second.files.length, o.fake.sent], [['01', '03'], 1, 4]);

  const limited = await batch(['a', 'b', 'c'], { start_number: 10, concurrency: 1, max_credits: 2 });
  assert.deepEqual([limited.files.length, limited.stopped], [1, ['11', '12']]);
  await assert.rejects(call('ai33_speak', { video: o.video, voice_id, text: 'One', name: '01' }), /overwrite/);
  await assert.rejects(call('ai33_speak_batch', { video: o.video, voice_id, lines: [{ text: 'a', name: 'x' }, { text: 'b', name: 'x' }] }), /"x"/);
  assert.equal(o.fake.sent, 5);

  // Made again without subtitles: those of the old recording would be wrong.
  await call('ai33_speak', { video: o.video, voice_id, text: 'One, better', name: '01', overwrite: true });
  assert.match(readFileSync(path.join(o.audio, '01.mp3'), 'utf8'), /task-6/);
  assert.ok(!o.files().includes('01.srt'));
});

test('ai33: only a video folder of this office is written to, everything else goes to a folder of its own', async (t) => {
  const o = await office(t);
  const { call } = await o.open();
  for (const video of ['../elsewhere', 'workspace/channels', 'workspace/channels/bread', 'workspace/channels/bread/videos/none', o.root]) {
    await assert.rejects(call('ai33_speak', { video, voice_id, text: 'x' }), /workspace\/channels/);
  }
  assert.equal(o.fake.sent, 0);
  const { files } = await call('ai33_speak', { project: '../../try', name: '../out', voice_id, text: 'x' });
  assert.ok(files[0].startsWith(path.join(o.root, 'out') + path.sep));
  const talk = await call('ai33_dialogue', { video: o.video, text: 'A> Hi\nB> Hello', speakers: [{ voice_id: 'edge_a' }, { voice_id: 'edge_b' }] });
  assert.ok(talk.files[0].endsWith('01.mp3') && o.fake.tasks.get('task-2').speakers.includes('edge_b'));
});

test('ai33: a recording that was sent before the program closed is fetched, not paid for again', async (t) => {
  const o = await office(t);
  const ask = { video: o.video, voice_id, lines: [{ text: 'SLOW one' }, { text: 'SLOW two' }] };
  o.fake.hold = true;
  const before = await o.open({ AI33_PATIENCE_MS: '100' });
  assert.equal((await before.call('ai33_speak_batch', ask)).still_working, true);
  while (o.fake.sent < 2) await new Promise((resolve) => setTimeout(resolve, 20));
  await new Promise((resolve) => setTimeout(resolve, 60));
  await before.client.close();
  assert.deepEqual(o.files(), []);

  o.fake.hold = false;
  const after = await o.open();
  const done = await after.call('ai33_speak_batch', ask);
  assert.deepEqual([done.recovered_without_new_credits, done.credits_spent, o.fake.sent], [['01', '02'], 0, 2]);
  assert.deepEqual(o.files(), ['01.mp3', '02.mp3']);

  // The words of the video are not kept in the record of tasks.
  assert.ok(!readFileSync(path.join(o.root, 'home', 'ledger.jsonl'), 'utf8').includes('SLOW'));
  // A recording the user threw away is made anew, and so is one with other words.
  rmSync(path.join(o.audio, '01.mp3'));
  assert.equal((await after.call('ai33_speak_batch', ask)).credits_spent, 2);
  assert.equal(o.fake.sent, 3);
});

test('ai33: a file that did not arrive is fetched later; a task ai33 no longer has is made again', async (t) => {
  const o = await office(t);
  const { call } = await o.open();
  const ask = { video: o.video, voice_id, text: 'One', name: '01' };
  o.fake.refuseFiles = true;
  assert.equal((await call('ai33_speak', ask)).failed.length, 1);
  o.fake.refuseFiles = false;
  assert.deepEqual([(await call('ai33_speak', ask)).recovered_without_new_credits, o.fake.sent], [['01'], 1]);
  o.fake.refuseFiles = true;
  await call('ai33_speak', { ...ask, name: '02' });
  o.fake.refuseFiles = false;
  o.fake.tasks.clear();
  assert.deepEqual([(await call('ai33_speak', { ...ask, name: '02' })).credits_spent, o.fake.sent], [2, 3]);
  // The same call twice at once makes one recording.
  const both = await Promise.all([1, 2].map(() => call('ai33_speak', { ...ask, text: 'SLOW', name: '03' })));
  assert.deepEqual([both.flatMap((result) => result.files).length, both.flatMap((result) => result.skipped).length, o.fake.sent], [1, 1, 4]);
  assert.equal((await call('ai33_task', { task_id: 'task-3', download: true, video: o.video, name: '09' })).credits_spent, 0);
  await assert.rejects(call('ai33_wait', { job_ids: ['job-99'] }), /job-99/);
  appendFileSync(path.join(o.root, 'home', 'ledger.jsonl'), 'half a li');
  assert.equal((await call('ai33_speak', { ...ask, name: '10' })).files.length, 1);
});

test('ai33: without a key it says how to save one, and never shows it', async (t) => {
  const o = await office(t);
  const none = await o.open({ AI33_API_KEY: '' });
  assert.match((await none.call('ai33_status')).how, /npm run ai33 -- key/);
  await assert.rejects(none.call('ai33_speak', { video: o.video, voice_id, text: 'x' }), /npm run ai33 -- key/);
  // A key that is saved meanwhile counts at once.
  mkdirSync(path.join(o.root, 'home'), { recursive: true });
  writeFileSync(path.join(o.root, 'home', 'api-key'), 'test-key\n');
  assert.equal((await none.call('ai33_status')).credits, 100);
  const wrong = await o.open({ AI33_API_KEY: 'secret-words' });
  const { credits } = await wrong.call('ai33_status');
  assert.match(credits, /401/);
  assert.doesNotMatch(credits, /secret-words/);
});

test('ai33: another key is saved on a page of its own, only when ai33 accepts it', async (t) => {
  const fake = await fakeAi33(t);
  const home = mkdtempSync(path.join(tmpdir(), 'office-ai33-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  Object.assign(process.env, { AI33_MCP_HOME: home, AI33_BASE_URL: fake.url });
  const { keyState, openKeyPage } = await import('../../ai33/src/keyPage.js');
  const { createOfficeServer } = await import('../src/server.js');
  const { OfficeHub } = await import('../src/officeHub.js');
  const configFile = path.join(home, 'config.json');
  writeFileSync(configFile, JSON.stringify({ providers: { voice: 'ai33' } }));
  const server = createOfficeServer(new OfficeHub(), { configFile, ai33: { keyState, openKeyPage } }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => server.close());
  const ask = async (address, init) => (await fetch(`http://127.0.0.1:${server.address().port}${address}`, init)).json();
  assert.deepEqual(await ask('/ai33'), { chosen: true, saved: false, accepted: null, credits: null });
  writeFileSync(path.join(home, 'api-key'), 'an-old-key');
  assert.deepEqual(await ask('/ai33'), { chosen: true, saved: true, accepted: false, credits: null });

  const { page } = await ask('/ai33/key', { method: 'POST' });
  assert.equal((await ask('/ai33/key', { method: 'POST' })).page, page, 'a second press opens the same page');
  const paste = async (secret) => (await fetch(page, { method: 'POST', body: new URLSearchParams({ secret }) })).text();
  for (const wrong of ['short', 'not-the-right-key']) assert.match(await paste(wrong), /role="alert"/);
  assert.equal(readFileSync(path.join(home, 'api-key'), 'utf8'), 'an-old-key');
  assert.match(await paste(' test-key '), /100/);
  const state = await ask('/ai33');
  assert.deepEqual(state, { chosen: true, saved: true, accepted: true, credits: 100 });
  assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/ai33/key`, { method: 'POST', headers: { origin: 'https://elsewhere.example' } })).status, 403);
});

test('the ai33 tool is connected only when it is chosen, beside a plugin of the user\'s own', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'office-ai33-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, 'workspace')); mkdirSync(path.join(root, 'apps', 'ai33', 'src'), { recursive: true });
  writeFileSync(path.join(root, 'apps', 'ai33', 'src', 'index.js'), '');
  const file = path.join(root, '.mcp.json');
  const theirs = { office: { command: 'node' }, ai33: { command: 'theirs' } };
  const choose = (voice) => { writeFileSync(path.join(root, 'workspace', 'office.config.json'), JSON.stringify({ providers: { voice } })); connectClaude(root); return JSON.parse(readFileSync(file, 'utf8')).mcpServers; };
  writeFileSync(file, JSON.stringify({ mcpServers: theirs }));
  assert.deepEqual(choose('ai33'), { ...theirs, FrameCrewAi33: { command: 'node', args: ['apps/ai33/src/index.js'] } });
  assert.ok(path.isAbsolute(withAi33(root).FrameCrewAi33.args[0]), 'other tools start it from another folder');
  assert.deepEqual(choose('elevenlabs'), theirs);
});
