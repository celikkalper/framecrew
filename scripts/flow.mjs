// The office's own Google Flow tool (apps/flow): installs it and connects it to this folder's AI tool.
//   npm run flow               when `images` or `video` is `flow` in workspace/office.config.json; otherwise takes it out again
//   npm run flow -- --replace  also where this folder already has a Flow tool of the user's own
//   --soft                     at the end of `npm run setup`: a failure does not stop the setup
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from './lang.mjs';

const entry = 'apps/flow/dist/index.js';
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return {}; } };
const isOurs = (server) => (server?.args ?? []).some((arg) => String(arg).replaceAll('\\', '/').endsWith(entry));

export function usesFlow(root) {
  const { providers = {} } = readJson(path.join(root, 'workspace', 'office.config.json'));
  return providers.images === 'flow' || providers.video === 'flow';
}

/** Chosen and installed. */
export const flowReady = (root) => usesFlow(root) && existsSync(path.join(root, entry));

/** The list of tools with ours in it, or without it when Flow is not chosen. A Flow tool of the user's own stays. */
export function withFlow(root, servers = {}, extra = {}, { replace = false, file = path.join(root, entry).split(path.sep).join('/') } = {}) {
  const { flow, ...rest } = servers;
  if (flow && !isOurs(flow) && !replace) return servers;
  return flowReady(root) ? { ...rest, flow: { command: 'node', args: [file], ...extra } } : flow && isOurs(flow) ? rest : servers;
}

export function connectClaude(root, options) {
  const file = path.join(root, '.mcp.json');
  // A folder that was not set up yet is left alone, and a file that cannot be read is not written over.
  let settings;
  try { settings = JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
  const mcpServers = withFlow(root, settings.mcpServers, {}, { ...options, file: entry });
  if (JSON.stringify(mcpServers) !== JSON.stringify(settings.mcpServers ?? {})) writeFileSync(file, `${JSON.stringify({ ...settings, mcpServers }, null, 2)}\n`);
  return mcpServers.flow ?? null;
}

async function connect(root, options) {
  const { platform = 'claude' } = readJson(path.join(root, 'workspace', 'office.config.json'));
  if (platform === 'claude') return connectClaude(root, options);
  const setup = await import('./setup-target.mjs');
  const { flow } = { gemini: setup.setupGemini, antigravity: setup.setupAntigravity, codex: setup.setupCodex }[platform]?.(options) ?? {};
  return flow ?? null;
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const soft = process.argv.includes('--soft');
  const npm = (...args) => spawnSync('npm', args, { cwd: path.join(root, 'apps', 'flow'), stdio: 'inherit', shell: true, windowsHide: true }).status === 0;
  if (usesFlow(root) && !(npm('install', '--no-audit', '--no-fund') && npm('run', 'build'))) {
    console.log(msg('Flow aracı kurulamadı, ofis onsuz çalışır. Yeniden denemek için: npm run flow', 'The Flow tool could not be installed; the office works without it. To try again: npm run flow'));
    process.exit(soft ? 0 : 1);
  }
  const flow = await connect(root, { replace: process.argv.includes('--replace') });
  if (!usesFlow(root)) { if (!soft) console.log(msg('Görsel ve klip için Flow seçili değil, araç bağlanmadı.', 'Flow is not chosen for images or clips, so the tool is not connected.')); }
  else if (isOurs(flow)) console.log(msg('Ofisin Flow aracı bu klasöre bağlı. Yeni bir sohbet başlatınca geçerli olur.', 'The office\'s Flow tool is connected to this folder. It counts from the next chat on.'));
  else if (flow) console.log(msg('Bu klasörde kendi Flow aracın bağlı, olduğu gibi kaldı. Ofisinkine geçmek için: npm run flow -- --replace', 'This folder has a Flow tool of your own, which stays. To change to the office\'s: npm run flow -- --replace'));
}

// Not awaited: setup-target.mjs reads this file too, and would wait for it to be done.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
