import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { connectClaude, withFlow } from '../../../scripts/flow.mjs';

test('the Flow tool is connected only when it is chosen, and a tool of the user\'s own stays', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'office-flow-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, 'workspace')); mkdirSync(path.join(root, 'apps', 'flow', 'dist'), { recursive: true });
  const choose = (providers) => writeFileSync(path.join(root, 'workspace', 'office.config.json'), JSON.stringify({ providers }));
  const file = path.join(root, '.mcp.json');
  const office = { command: 'node', args: ['apps/server/src/bridge.js'] };
  const servers = () => JSON.parse(readFileSync(file, 'utf8')).mcpServers;

  choose({ images: 'flow', video: 'none' });
  assert.equal(connectClaude(root), null, 'a folder that was not set up is left alone');
  writeFileSync(file, JSON.stringify({ mcpServers: { office }, own: 1 }));
  connectClaude(root);
  assert.deepEqual(servers(), { office }, 'not installed yet');
  writeFileSync(path.join(root, 'apps', 'flow', 'dist', 'index.js'), '');
  connectClaude(root);
  assert.deepEqual(servers(), { office, flow: { command: 'node', args: ['apps/flow/dist/index.js'] } });
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).own, 1);
  choose({ images: 'canva', video: 'none' });
  connectClaude(root);
  assert.deepEqual(servers(), { office });

  const theirs = { office, flow: { command: 'node', args: ['C:/tools/flow-mcp/dist/index.js'] } };
  choose({ images: 'canva', video: 'flow' });
  assert.deepEqual(withFlow(root, theirs), theirs);
  assert.match(withFlow(root, theirs, {}, { replace: true }).flow.args[0], /apps\/flow\/dist\/index\.js$/);
  choose({ images: 'manual' });
  assert.deepEqual(withFlow(root, theirs), theirs);
  writeFileSync(file, '{ broken');
  connectClaude(root);
  assert.equal(readFileSync(file, 'utf8'), '{ broken');
});
