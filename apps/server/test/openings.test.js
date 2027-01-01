import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { channelsDir } from '../src/channels.js';
import { projectRoot } from '../src/config.js';
import { OfficeHub } from '../src/officeHub.js';
import { checkOpenings, chooseOpening, noteOpening, openingChoices, openingResults, openingsText, readOpenings, watchingAt, writeOpenings } from '../src/openings.js';
import { createOfficeServer } from '../src/server.js';
import { collectChannel } from '../src/statistics.js';

const json = (file, value) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify(value)); };
const options = [
  { id: 'a', type: 'question', text: 'Why does cold coffee taste sweeter?', reason: 'Viewers know it.' },
  { id: 'b', type: 'number', text: 'Ninety-eight percent of your cup is $& water.', reason: 'A surprise.' },
  { id: 'c', type: 'scene', text: 'The kettle is still off.', reason: 'Starts at once.' },
];
const script = '# Coffee\n\n[Map: cup]\n\nWhy does cold\ncoffee taste sweeter?\n\nHeat pulls out the acids.\n';
function channel() {
  const root = mkdtempSync(path.join(tmpdir(), 'openings-'));
  const dir = path.join(root, 'a', 'videos', 'cold');
  json(path.join(dir, 'openings.json'), { options });
  writeFileSync(path.join(dir, 'script.md'), script);
  return { root, dir, home: path.join(root, 'a') };
}
const read = (dir, name) => readFileSync(path.join(dir, name), 'utf8');

test('the chosen opening replaces the one in the script and nothing else, and can be changed again', () => {
  const { dir } = channel();
  assert.deepEqual(openingChoices(dir, 'en').map(({ id, title }) => [id, title]), [['a', 'Question'], ['b', 'Striking number'], ['c', 'In the middle of it']]);
  assert.equal(chooseOpening(dir, 'b'), 'changed');
  assert.equal(read(dir, 'script.md'), script.replace('Why does cold\ncoffee taste sweeter?', () => options[1].text));
  assert.deepEqual([readOpenings(dir).chosen, readOpenings(dir).type], ['b', 'number']);
  assert.equal(openingChoices(dir, 'tr')[0].id, 'b', 'the one in the script stands first');
  assert.equal(chooseOpening(dir, 'b'), 'same');
  assert.equal(chooseOpening(dir, 'c'), 'changed');
  assert.match(read(dir, 'script.md'), /The kettle is still off\.\n\nHeat/);
  assert.equal(chooseOpening(dir, 'x'), null);
  writeFileSync(path.join(dir, 'script.md'), 'Something else.');
  assert.equal(chooseOpening(dir, 'a'), 'byHand');
  assert.equal(read(dir, 'script.md'), 'Something else.');
});

test('the check names a missing option, equal kinds, a text that is not in the script and a kind used lately', () => {
  const { dir, home } = channel();
  assert.deepEqual(checkOpenings(home, dir), []);
  json(path.join(home, 'videos', 'older', 'openings.json'), { type: 'number' });
  assert.deepEqual(checkOpenings(home, dir), ['usedLately']);
  json(path.join(dir, 'openings.json'), { options: [{ ...options[0], text: 'Not there.' }, { ...options[1], type: 'question' }, options[2]] });
  assert.deepEqual(checkOpenings(home, dir), ['sameType', 'notInScript']);
  json(path.join(dir, 'openings.json'), { options: [options[0], { id: 'b', type: 'magic', text: 'x' }] });
  assert.deepEqual(checkOpenings(home, dir), ['count']);
  assert.equal(openingChoices(dir, 'en'), null, 'one option is no choice');
  assert.equal(noteOpening(dir, 'magic'), false);
});

test('viewers at second 30 are read between the points of YouTube', () => {
  assert.equal(watchingAt([[0.1, 0.5], [0.05, 0.8], [0.2, 0.3]], 400), 65);
  assert.equal(watchingAt([[0.1, 0.5]], 100), 75, 'a Short is read at second 5');
  assert.equal(watchingAt([[0.1, 0.5]], 40), null, 'YouTube gave no point that late');
  assert.equal(watchingAt([], 400), null);
});

test('numbers speak only with enough videos, and posts are found by their address', () => {
  const { root, home } = channel();
  const now = Date.parse('2027-02-01T00:00:00Z');
  const videos = []; const starts = {};
  const add = (name, type, watching, more = {}) => {
    json(path.join(home, 'videos', name, 'openings.json'), { type });
    json(path.join(home, 'videos', name, 'upload.json'), { videoId: name });
    videos.push({ id: name, views: 500, publishedAt: '2027-01-01T00:00:00Z', ...more }); starts[name] = { watching };
  };
  const long = () => { json(path.join(home, '.office', 'statistics.json'), { videos, starts }); return openingResults(root, 'a', now).find((item) => item.place === 'long'); };
  for (const [at, value] of [60, 70, 65].entries()) add(`q${at}`, 'question', value);
  for (const [at, value] of [50, 40].entries()) add(`n${at}`, 'number', value);
  add('n-young', 'number', 90, { publishedAt: '2027-01-30T00:00:00Z' }); add('n-unseen', 'number', 90, { views: 20 });
  assert.deepEqual([long().verdict, long().known, long().counted], ['notEnough', 7, 5]);
  add('n3', 'number', 45);
  const result = long();
  assert.deepEqual([result.verdict, result.best, result.types], ['leads', 'question', [{ type: 'question', videos: 3, value: 65 }, { type: 'number', videos: 3, value: 45 }]]);
  for (const name of ['n0', 'n1', 'n3']) starts[name].watching = 62;
  assert.equal(long().verdict, 'noDifference');

  json(path.join(home, 'videos', 'cold', 'instagram', 'reel', 'openings.json'), { type: 'scene' });
  json(path.join(home, 'videos', 'cold', 'instagram', 'reel', 'posted.json'), { url: 'https://www.instagram.com/p/AbC_1/?x=1' });
  json(path.join(home, '.office', 'instagram-statistics.json'), { posts: [{ url: 'https://www.instagram.com/reel/AbC_1/', views: 900, seconds: 8.2, publishedAt: '2027-01-01T00:00:00Z' }] });
  assert.deepEqual(openingResults(root, 'a', now).find((item) => item.place === 'instagram').types, [{ type: 'scene', videos: 1, value: 8.2 }]);
  assert.match(writeOpenings(root, 'a', 'tr', now), /Veri yetersiz/);
  assert.ok(existsSync(path.join(home, 'openings.md')));
  assert.match(openingsText([], 'en'), /No video/);
});

test('YouTube is asked for the opening only when its kind is known, and once a week', async () => {
  const { root, home } = channel();
  json(path.join(home, 'videos', 'cold', 'openings.json'), { type: 'scene' });
  json(path.join(home, 'videos', 'cold', 'upload.json'), { videoId: 'video1111' });
  const asked = [];
  let refuse = false;
  const table = (names, rows) => ({ columnHeaders: names.map((name) => ({ name })), rows });
  const fetchImpl = async (url) => {
    const query = new URL(url).searchParams;
    const answer = (data, status = 200) => ({ ok: status < 300, status, json: async () => data });
    if (query.get('dimensions') === 'elapsedVideoTimeRatio') { asked.push(query.get('filters')); return refuse ? answer({ error: { message: 'no' } }, 400) : answer(table(['elapsedVideoTimeRatio', 'audienceWatchRatio'], [[0.01, 1], [0.05, 0.6], [1, 0.2]])); }
    if (url.includes('youtubeanalytics')) return answer(table(['day'], []));
    if (url.includes('/channels?')) return answer({ items: [{ id: 'UC1', statistics: {}, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] });
    if (url.includes('/playlistItems?')) return answer({ items: ['video1111', 'video2222'].map((videoId) => ({ contentDetails: { videoId } })) });
    return answer({ items: ['video1111', 'video2222'].map((id) => ({ id, snippet: { publishedAt: '2026-12-01T10:00:00Z' }, contentDetails: { duration: 'PT10M' }, statistics: { viewCount: '900' } })) });
  };
  const run = (day) => collectChannel('a', { root, connections: () => [{ slug: 'a', channelId: 'UC1' }], tokenFor: async () => 't', now: () => new Date(`2026-12-${day}T10:00:00Z`), fetchImpl });
  const starts = () => JSON.parse(read(home, '.office/statistics.json')).starts;
  await run('05'); assert.equal(starts(), undefined, 'four days old');
  await run('20'); await run('21');
  assert.deepEqual(asked, ['video==video1111']);
  assert.equal(starts().video1111.watching, 60);
  refuse = true;
  assert.equal((await run('29')).error, undefined, 'a refusal does not cost the other numbers');
  assert.equal(starts().video1111.watching, 60);
});

// The server knows folders from the project on.
const home = path.join(channelsDir, `zz-openings-${process.pid}`);
after(() => rmSync(home, { recursive: true, force: true }));
test('the script card offers the openings, and the decision changes the script', async () => {
  const dir = path.join(home, 'videos', 'cold');
  const reset = () => { json(path.join(dir, 'openings.json'), { options }); writeFileSync(path.join(dir, 'script.md'), script); };
  reset();
  const hub = new OfficeHub();
  const configFile = path.join(mkdtempSync(path.join(tmpdir(), 'config-')), 'c.json');
  json(configFile, { language: 'en' });
  const server = createOfficeServer(hub, { configFile }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const post = async (place, body) => { const response = await fetch(`http://127.0.0.1:${server.address().port}${place}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: response.status, ...await response.json() }; };
  try {
    const job = hub.start({ type: 'job.started', kind: 'video', title: 'Cold', stages: [{ id: 'scriptApproval', label: 'S', kind: 'approval' }], folder: path.relative(projectRoot, dir).replaceAll('\\', '/') }, {});
    const ask = (stageId = 'scriptApproval') => post('/approvals', { jobId: job.id, stageId, kind: 'script', title: 'Good?', body: 'x' });
    const card = (id) => job.store.approvalStatus(id);
    const first = await ask();
    assert.equal(card(first.id).approval.openings, true);
    assert.deepEqual(card(first.id).approval.options.map(({ id }) => id), ['a', 'b', 'c']);
    const unclear = await post(`/approvals/${first.id}/decision`, { approved: true });
    assert.deepEqual([unclear.status, /optionId/.test(unclear.error)], [400, true]);
    assert.equal((await post(`/approvals/${first.id}/decision`, { approved: true, optionId: 'c' })).opening, 'changed');
    assert.match(read(dir, 'script.md'), /The kettle is still off/);
    assert.equal(card(first.id).decision.opening, 'changed');
    assert.equal((await post(`/approvals/${first.id}/decision`, { approved: true, optionId: 'b' })).status, 409);
    assert.match(read(dir, 'script.md'), /The kettle is still off/, 'a second decision changes nothing');

    reset();
    const back = await ask();
    await post(`/approvals/${back.id}/decision`, { approved: false, note: 'shorter', optionId: 'b' });
    assert.equal(read(dir, 'script.md'), script, 'sent back: nothing is chosen');
    assert.equal(card((await ask('textApproval')).id).approval.options, undefined, 'the text of a post has no openings');
    json(configFile, { language: 'en', autoApprove: true });
    const auto = await ask();
    assert.deepEqual([card(auto.id).decision.optionId, card(auto.id).decision.opening], ['a', 'same']);
  } finally { server.closeAllConnections(); server.close(); }
});
