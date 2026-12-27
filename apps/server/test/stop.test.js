import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/** Runs the close command against a server that says it is the office of `root`; returns whether it was asked to close. */
async function stop(root) {
  let asked = false;
  const server = createServer((request, response) => {
    if (request.method === 'POST' && request.url.startsWith('/shutdown')) asked = true;
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify({ ok: true, root }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const child = spawn(process.execPath, [path.join(project, 'scripts/stop-office.mjs')], { env: { ...process.env, OFFICE_PORT: String(server.address().port) }, stdio: 'ignore' });
  const [code] = await once(child, 'exit');
  server.close();
  server.closeAllConnections();
  assert.equal(code, 0);
  return asked;
}

test('the close command closes the office of its own folder and never that of another one', async () => {
  assert.equal(await stop(project), true);
  assert.equal(await stop(path.join(tmpdir(), 'another-office')), false);
});
