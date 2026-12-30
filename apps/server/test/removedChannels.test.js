import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { syncOffice } from '../../../scripts/notes.mjs';
import { listChannels } from '../src/channels.js';
import { OfficeHub } from '../src/officeHub.js';
import { deleteChannel, listRemoved, removeChannel, restoreChannel } from '../src/removedChannels.js';
import { noteAlive, resetRenderProgress } from '../src/renderProgress.js';
import { createOfficeServer } from '../src/server.js';

const make = (files) => {
  const office = mkdtempSync(path.join(tmpdir(), 'removed-'));
  const put = (name, value) => { const file = path.join(office, name); mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value)); };
  for (const [name, value] of Object.entries(files)) put(name, value);
  return { office, put, root: path.join(office, 'workspace', 'channels'), has: (name) => existsSync(path.join(office, name)) };
};
const bread = { 'workspace/channels/bread/profile.md': 'Channel name: Bread Lab', 'workspace/channels/bread/videos/crust/script.md': '12345' };

test('a channel is moved away whole, listed, and put back as it was', async () => {
  const { root, has } = make({ ...bread, 'workspace/channels/trains/profile.md': 'x' });
  assert.deepEqual(removeChannel('bread', { root, now: 7 }), { ok: true });
  assert.deepEqual(listChannels(root).map((channel) => channel.slug), ['trains']);
  assert.deepEqual(await listRemoved(root), [{ slug: 'bread', name: 'Bread Lab', videoCount: 1, removedAt: 7, bytes: 28 }]);
  assert.deepEqual(restoreChannel('bread', { root }), { ok: true });
  assert.ok(has('workspace/channels/bread/videos/crust/script.md'));
  assert.deepEqual(await listRemoved(root), []);
});

test('nothing is written over, and no name leads out of the folder', () => {
  const { root, put, has } = make({ ...bread, 'workspace/office.config.json': '{}' });
  for (const slug of ['..', '../channels', 'bread/videos', '', '.', 'nobody']) for (const act of [removeChannel, restoreChannel, deleteChannel]) assert.deepEqual(act(slug, { root }), { error: 'notFound' });
  assert.deepEqual(deleteChannel('bread', { root }), { error: 'notFound' }, 'a channel of the office is not deleted');
  removeChannel('bread', { root });
  put('workspace/channels/bread/profile.md', 'new');
  assert.deepEqual([removeChannel('bread', { root }), restoreChannel('bread', { root })], [{ error: 'taken' }, { error: 'taken' }]);
  assert.deepEqual(deleteChannel('bread', { root }), { ok: true });
  assert.ok(!has('workspace/removed-channels/bread') && has('workspace/channels/bread/profile.md'));
});

test('the Obsidian vault does not bring a removed or deleted channel back', () => {
  const { office, root, put, has } = make({ ...bread, 'workspace/channels/bread/planned.json': [], 'vault/.obsidian/app.json': '{}' });
  const sync = () => syncOffice(office, { vault: path.join(office, 'vault'), folder: 'Framecrew' });
  sync();
  removeChannel('bread', { root });
  sync(); // now the office has no channel at all
  put('vault/Framecrew/bread/profile.md', 'changed in the vault'); sync();
  assert.ok(!has('workspace/channels/bread'));
  restoreChannel('bread', { root }); sync();
  assert.equal(readFileSync(path.join(root, 'bread', 'profile.md'), 'utf8'), 'changed in the vault');
  removeChannel('bread', { root }); deleteChannel('bread', { root }); sync();
  assert.ok(!has('workspace/channels/bread') && has('vault/Framecrew/bread/profile.md'));
});

test('a channel with running work stays; finished jobs leave the screen with it', async (t) => {
  const { root } = make(bread);
  const hub = new OfficeHub();
  const server = createOfficeServer(hub, { configFile: path.join(path.dirname(root), 'c.json'), channelsRoot: root }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { resetRenderProgress(); server.close(); server.closeAllConnections(); });
  const ask = async (method, place) => { const response = await fetch(`http://127.0.0.1:${server.address().port}/channels/${place}`, { method }); return [response.status, await response.json()]; };
  const job = hub.start({ type: 'job.started', kind: 'video', title: 'Crust', stages: [], folder: 'workspace/channels/bread/videos/crust' });
  assert.deepEqual(await ask('POST', 'bread/remove'), [409, { error: 'busy' }]);
  job.store.emit({ type: 'job.finished' });
  noteAlive({ folder: path.join(root, 'bread', 'videos', 'crust'), phase: 'frames', beat: true });
  assert.deepEqual(await ask('POST', 'bread/remove'), [409, { error: 'busy' }]);
  resetRenderProgress();
  assert.equal((await ask('POST', 'bread/remove'))[0], 200);
  assert.deepEqual(hub.list(), []);
  assert.equal((await ask('GET', 'removed'))[1].channels[0].name, 'Bread Lab');
  assert.equal((await ask('POST', 'removed/bread/restore'))[0], 200);
  assert.equal((await ask('DELETE', 'bread'))[0], 404);
  await ask('POST', 'bread/remove');
  assert.equal((await ask('DELETE', 'removed/bread'))[0], 200);
  assert.deepEqual((await ask('GET', 'removed'))[1].channels, []);
  assert.equal((await ask('POST', `${encodeURIComponent('../..')}/remove`))[0], 404);
});

test('the platforms of a channel come from its files and its profile; remarks in brackets do not count', () => {
  const name = (line) => `Channel name: A\n- **Platformlar:** ${line}`;
  const { root } = make({
    'workspace/channels/a/profile.md': name('YouTube, YouTube Shorts *(Instagram Reels ve TikTok ileride)*'), 'workspace/channels/b/profile.md': name('TikTok, Facebook, X, LinkedIn'),
    'workspace/channels/c/profile.md': 'Channel name: C\nPlatforms: Instagram', 'workspace/channels/d/videos/tiktok/one/script.md': 'x', 'workspace/channels/e/profile.md': name('YouTube (uzun; bkz.'),
  });
  assert.deepEqual(listChannels(root).map(({ slug, platforms }) => [slug, ...platforms]).sort(), [['a', 'youtube'], ['b', 'tiktok', 'facebook', 'x', 'linkedin'], ['c', 'instagram'], ['d', 'tiktok'], ['e', 'youtube']]);
  assert.deepEqual(listChannels(root).find(({ slug }) => slug === 'c').instagram, { username: null, posts: 0 });
  assert.deepEqual(listChannels(root).find(({ slug }) => slug === 'd').tiktok, { username: null, posts: 1 });
});

test('Instagram and YouTube are told apart', () => {
  const { root } = make({
    ...bread, 'workspace/channels/bread/instagram/account.json': { username: 'breadlab' }, 'workspace/channels/bread/instagram/posts/keep/text.md': 'x',
    'workspace/channels/only/instagram/profile.md': 'x', 'workspace/channels/plain/profile.md': 'x',
  });
  assert.deepEqual(listChannels(root).map(({ slug, videoCount, videos, instagram, youtube }) => [slug, videoCount, videos.length, instagram, youtube]),
    [['bread', 1, 1, { username: 'breadlab', posts: 1 }, true], ['only', 0, 0, { username: null, posts: 0 }, false], ['plain', 0, 0, null, true]]);
});
