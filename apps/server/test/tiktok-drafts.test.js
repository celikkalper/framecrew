import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';

process.env.CHANNEL_OFFICE_SECRETS = mkdtempSync(path.join(tmpdir(), 'tt-secrets-'));
const { openTikTok } = await import('../src/tiktok.js');
const { approveDraft, early, lookAfterDrafts, pieces, readDraft, sendDraft, sendDue } = await import('../src/tiktokDrafts.js');
const { readCalendar } = await import('../src/calendar.js');
const { createVersionStore } = await import('../src/versions.js');
const { createPhone, remindersFor } = await import('../src/phone.js');

const start = Date.parse('2027-01-08T16:00:00Z');
const MB = 1024 * 1024;
const json = (file, value) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(value)); };
const read = (...parts) => JSON.parse(readFileSync(path.join(...parts), 'utf8'));
const connect = (slug, scope) => json(path.join(process.env.CHANNEL_OFFICE_SECRETS, 'tiktok', `${slug}.json`), { accessToken: 'act', expiresAt: Date.now() + 1e10, refreshToken: 'rft', scope, account: { id: 'me', username: 'hatch', name: 'Hatch' } });
connect('hatch', 'user.info.basic,video.list,video.upload');
connect('old', 'user.info.basic,video.list');

function video(more = {}, slug = 'hatch') {
  const root = mkdtempSync(path.join(tmpdir(), 'tt-'));
  const dir = path.join(root, slug, 'videos', 'tiktok', 'egg');
  mkdirSync(path.join(dir, 'output'), { recursive: true });
  writeFileSync(path.join(dir, 'output', 'video.mp4'), 'film');
  json(path.join(dir, 'publish.json'), { title: 'Egg', platform: 'tiktok', text: { caption: 'An egg. #egg', hashtags: ['egg', '#dino'], aiLabel: true }, publishAt: new Date(start).toISOString(), ...more });
  return { root, dir, folders: [{ slug, dir }] };
}

/** The part of TikTok's interface that drafts use. */
function tiktok({ status = () => ({ status: 'SEND_TO_USER_INBOX' }), init = null, put = null } = {}) {
  const calls = [];
  const good = (data) => new Response(JSON.stringify({ data, error: { code: 'ok' } }));
  const fetchImpl = async (url, { method, headers, body }) => {
    const place = new URL(url).pathname;
    if (method === 'PUT') {
      assert.equal(headers.authorization, undefined, 'the token is not sent to the upload address');
      calls.push({ place: 'put', range: headers['content-range'], size: body.size });
      return put?.(calls) ?? new Response('', { status: 201 });
    }
    assert.equal(headers.authorization, 'Bearer act');
    assert.ok(!place.includes('/video/init/') || place.includes('/inbox/'), 'never posts directly');
    const sent = JSON.parse(body);
    calls.push({ place: place.replace('/v2/post/publish/', ''), sent });
    if (place.endsWith('/init/')) return init?.() ?? good({ publish_id: `p${calls.length}`, upload_url: 'https://open-upload.tiktokapis.com/video/?upload_id=1' });
    const answer = status(sent.publish_id, calls);
    return answer instanceof Response ? answer : new Response(answer.raw ?? JSON.stringify({ data: answer, error: { code: 'ok' } }));
  };
  const open = (slug) => openTikTok(slug, { fetchImpl });
  return { calls, options: { open, fetchImpl, wait: async () => {} }, count: (place) => calls.filter((call) => call.place === place).length };
}
const refusal = (code, status = 403) => new Response(JSON.stringify({ error: { code, message: code } }), { status });

test('a file is cut the way TikTok wants it', () => {
  assert.deepEqual(pieces(3), { chunk: 3, count: 1 });
  assert.deepEqual(pieces(64 * MB), { chunk: 64 * MB, count: 1 });
  assert.deepEqual(pieces(64 * MB + 1), { chunk: 32 * MB, count: 2 });
  assert.deepEqual(pieces(100 * MB), { chunk: 32 * MB, count: 3 });
});

test('a draft goes to the inbox once, and its caption stays for the user', async () => {
  const { root, dir } = video();
  const fake = tiktok({ status: (_id, calls) => ({ status: calls.length < 5 ? 'PROCESSING_UPLOAD' : 'SEND_TO_USER_INBOX' }) });
  const sent = await sendDraft(dir, { slug: 'hatch', ...fake.options });
  assert.deepEqual([sent.state, sent.caption], ['inbox', 'An egg. #egg\n\n#dino']);
  assert.deepEqual(fake.calls[0].sent, { source_info: { source: 'FILE_UPLOAD', video_size: 4, chunk_size: 4, total_chunk_count: 1 } });
  assert.deepEqual(fake.calls[1], { place: 'put', range: 'bytes 0-3/4', size: 4 });
  assert.ok(!existsSync(path.join(dir, 'posting.json')) && !existsSync(path.join(dir, 'posted.json')));
  await assert.rejects(sendDraft(dir, { slug: 'hatch', ...fake.options }), { reason: 'inInbox' });
  assert.equal(fake.count('inbox/video/init/'), 1);

  const calendar = readCalendar(root, { now: start - 1000 });
  assert.deepEqual([calendar.items[0].status, calendar.items[0].caption, calendar.items[0].aiLabel], ['inbox', sent.caption, true]);
  assert.ok(calendar.attention.some((notice) => notice.kind === 'inbox'));
});

test('a large file goes in pieces, and a broken piece is sent again', async () => {
  const { dir } = video();
  truncateSync(path.join(dir, 'output', 'video.mp4'), 70 * MB);
  const fake = tiktok({ put: (calls) => (calls.filter((call) => call.place === 'put').length === 2 ? new Response('', { status: 503 }) : null) });
  await sendDraft(dir, { slug: 'hatch', ...fake.options });
  const total = 70 * MB;
  assert.deepEqual(fake.calls.filter((call) => call.place === 'put').map((call) => call.range), [`bytes 0-${32 * MB - 1}/${total}`, `bytes ${32 * MB}-${total - 1}/${total}`, `bytes ${32 * MB}-${total - 1}/${total}`]);
});

test('an interrupted upload does not fill the inbox twice', async () => {
  const { dir } = video();
  const cut = tiktok({ status: () => refusal('access_token_invalid', 401) });
  await assert.rejects(sendDraft(dir, { slug: 'hatch', ...cut.options }), { reason: 'token' });
  assert.ok(read(dir, 'posting.json').publishId);
  const fake = tiktok();
  assert.equal((await sendDraft(dir, { slug: 'hatch', ...fake.options })).state, 'inbox');
  assert.equal(fake.count('inbox/video/init/'), 0);
});

test('what cannot be sent says why, before anything goes out', async () => {
  const fake = tiktok();
  const refused = async (dir, reason, slug = 'hatch') => assert.rejects(sendDraft(dir, { slug, ...fake.options }), { reason });
  await refused(video().dir, 'notConnected', 'nobody');
  await refused(video({}, 'old').dir, 'noDrafts', 'old');
  await refused(video({ text: { caption: 'x', hashtags: [] } }).dir, 'aiLabel');
  await refused(video({ text: { hashtags: ['a'], aiLabel: false } }).dir, 'noText');
  await refused(video({ text: { caption: '#a #b #c', hashtags: ['d', 'e', 'f'], aiLabel: false } }).dir, 'hashtags');
  const photos = path.join(mkdtempSync(path.join(tmpdir(), 'tt-')), 'hatch', 'tiktok', 'posts', 'facts');
  json(path.join(photos, 'publish.json'), { caption: 'x', aiLabel: false });
  json(path.join(photos, 'post.json'), { format: 'carousel' });
  assert.throws(() => readDraft(photos), { reason: 'photos' });
  assert.equal(fake.calls.length, 0);

  const { dir } = video();
  await assert.rejects(sendDraft(dir, { slug: 'hatch', ...tiktok({ init: () => refusal('spam_risk_too_many_pending_share') }).options }), { reason: 'pending' });
  await assert.rejects(sendDraft(dir, { slug: 'hatch', ...tiktok({ status: () => ({ status: 'FAILED', fail_reason: 'frame_rate_check_failed' }) }).options }), { reason: 'format' });
  assert.ok(!existsSync(path.join(dir, 'posting.json')), 'it can be tried again');
});

test('the office sends what was approved, shortly before its time', async () => {
  const { root, dir, folders } = video();
  const fake = tiktok();
  const told = [];
  const due = (now) => sendDue(folders, { ...fake.options, now: () => now, tell: async (news) => { told.push(news); } });
  await approveDraft(dir, start - 1e7);
  assert.deepEqual([readCalendar(root, { now: start - 1e7 }).items[0].status, readCalendar(root, { now: start - 1e7 }).items[0].auto], ['scheduled', true]);
  assert.equal(await due(start - early - 1000), 0);
  assert.equal(await due(start - early), 1);
  assert.equal(await due(start), 0);
  assert.deepEqual([told.length, told[0].state, told[0].caption], [1, 'inbox', 'An egg. #egg\n\n#dino']);
});

test('a change after the approval stops it, and so does a day too late', async () => {
  for (const [spoil, now, reason] of [[(dir) => writeFileSync(path.join(dir, 'output', 'video.mp4'), 'other'), start, 'changed'], [() => {}, start + 25 * 3600_000, 'late']]) {
    const { root, dir, folders } = video();
    await approveDraft(dir, start - 1e7);
    spoil(dir);
    const fake = tiktok();
    const told = [];
    assert.equal(await sendDue(folders, { ...fake.options, now: () => now, tell: async (news) => { told.push(news.reason); } }), 0);
    assert.deepEqual([told, fake.calls.length], [[reason], 0]);
    const [item] = readCalendar(root, { now }).items;
    assert.deepEqual([item.status, item.reason], ['notPosted', reason]);
  }
});

test('without internet it tries again later', async () => {
  const { dir, folders } = video();
  await approveDraft(dir, start - 1e7);
  const offline = tiktok({ init: () => refusal('internal_error', 500) });
  const options = { ...offline.options, tell: async () => assert.fail('nothing to tell yet') };
  await sendDue(folders, { ...options, now: () => start });
  await sendDue(folders, { ...options, now: () => start + 60_000 });
  assert.equal(offline.calls.length, 1);
  assert.equal(await sendDue(folders, { ...tiktok().options, now: () => start + 6 * 60_000 }), 1);
});

test('once the user has posted it, the calendar has the link with every digit of the id', async () => {
  const { root, dir, folders } = video();
  await sendDraft(dir, { slug: 'hatch', ...tiktok().options, now: () => start });
  assert.equal(await lookAfterDrafts(folders, { open: tiktok().options.open, now: () => start }), 0);
  const raw = '{"data":{"status":"PUBLISH_COMPLETE","publicaly_available_post_id":[7501234567890123457]},"error":{"code":"ok"}}';
  assert.equal(await lookAfterDrafts(folders, { open: tiktok({ status: () => ({ raw }) }).options.open, now: () => start }), 1);
  assert.equal(read(dir, 'posted.json').url, 'https://www.tiktok.com/@hatch/video/7501234567890123457');
  assert.ok(!existsSync(path.join(dir, 'draft.json')));
  assert.equal(readCalendar(root, { now: start }).items[0].status, 'published');
});

test('going back in the video does not forget its draft', async () => {
  const { root, dir } = video();
  const store = createVersionStore({ channelsDir: root });
  const point = await store.save(dir);
  json(path.join(dir, 'draft.json'), { publishId: 'p1', status: 'inbox' });
  await store.restore(point.id);
  assert.equal(read(dir, 'draft.json').publishId, 'p1');
});

test('the phone gets the caption as a message of its own and rings at the time', async () => {
  const sent = [];
  const folder = mkdtempSync(path.join(tmpdir(), 'tt-phone-'));
  json(path.join(folder, 'config.json'), { language: 'tr', phone: { reminders: [60] } });
  json(path.join(process.env.CHANNEL_OFFICE_SECRETS, 'phone.json'), { code: 'framecrew-test-code' });
  const phone = createPhone({ configFile: path.join(folder, 'config.json'), stateFile: path.join(folder, 'state.json'), fetchImpl: async (_url, { body }) => { sent.push(JSON.parse(body)); return new Response('{}'); } });
  await phone.tellDraft({ name: 'Hatch', title: 'Yumurta', caption: 'Bir yumurta.\n\n#yumurta', aiLabel: true });
  assert.equal(sent.length, 2);
  assert.match(sent[0].message, /etiketini/);
  assert.equal(sent[1].message, 'Bir yumurta.\n\n#yumurta');

  const calendar = { channels: [{ slug: 'hatch', name: 'Hatch' }], items: [{ id: 'hatch/tiktok/egg', channel: 'hatch', title: 'Egg', at: new Date(start).toISOString(), kind: 'tiktok', status: 'inbox', auto: false }] };
  assert.deepEqual(remindersFor(calendar, { reminders: [60], language: 'tr', now: start - 2 * 3600_000 }).map(({ minutes, key }) => key ?? minutes), ['hatch/tiktok/egg|60', 'hatch/tiktok/egg|0']);
});
