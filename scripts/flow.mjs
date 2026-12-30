// The office's own Google Flow tool (apps/flow): installs it and connects it to this folder's AI tool.
//   npm run flow               when `images` or `video` is `flow` in workspace/office.config.json; otherwise takes it out again
// It has a name of its own, so a Flow tool the user added (often called `flow`) is neither touched nor mixed up with it.
//   --soft                     at the end of `npm run setup`: a failure does not stop the setup
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withAi33 } from './ai33.mjs';
import { msg } from './lang.mjs';

export const flowTool = 'FrameCrewFlow';
const entry = 'apps/flow/dist/index.js';
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return {}; } };
const isOurs = (server) => (server?.args ?? []).some((arg) => String(arg).replaceAll('\\', '/').endsWith(entry));

export function usesFlow(root) {
  const { providers = {} } = readJson(path.join(root, 'workspace', 'office.config.json'));
  return providers.images === 'flow' || providers.video === 'flow';
}

/** Chosen and installed. */
export const flowReady = (root) => usesFlow(root) && existsSync(path.join(root, entry));

/** The list of tools with ours in it, or without it when Flow is not chosen. */
export function withFlow(root, servers = {}, extra = {}, { file = path.join(root, entry).split(path.sep).join('/') } = {}) {
  // Ours was called `flow` at first.
  const rest = Object.fromEntries(Object.entries(servers).filter(([name, server]) => name !== flowTool && !isOurs(server)));
  return flowReady(root) ? { ...rest, [flowTool]: { command: 'node', args: [file], ...extra } } : rest;
}

/** Connects the office's own tools (Flow and ai33) as the settings say. Returns the list, or null when the folder is not set up. */
export function connectClaude(root) {
  const file = path.join(root, '.mcp.json');
  // A folder that was not set up yet is left alone, and a file that cannot be read is not written over.
  let settings;
  try { settings = JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
  const mcpServers = withAi33(root, withFlow(root, settings.mcpServers, {}, { file: entry }), { relative: true });
  if (JSON.stringify(mcpServers) !== JSON.stringify(settings.mcpServers ?? {})) writeFileSync(file, `${JSON.stringify({ ...settings, mcpServers }, null, 2)}\n`);
  return mcpServers;
}

export async function connect(root) {
  const { platform = 'claude' } = readJson(path.join(root, 'workspace', 'office.config.json'));
  if (platform === 'claude') return connectClaude(root);
  const setup = await import('./setup-target.mjs');
  return { gemini: setup.setupGemini, antigravity: setup.setupAntigravity, codex: setup.setupCodex }[platform]?.().servers ?? null;
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const soft = process.argv.includes('--soft');
  const npm = (...args) => spawnSync('npm', args, { cwd: path.join(root, 'apps', 'flow'), stdio: 'inherit', shell: true, windowsHide: true }).status === 0;
  if (usesFlow(root) && !(npm('install', '--no-audit', '--no-fund') && npm('run', 'build'))) {
    console.log(msg('Flow aracı kurulamadı, ofis onsuz çalışır. Yeniden denemek için: npm run flow', 'The Flow tool could not be installed; the office works without it. To try again: npm run flow'));
    if (!soft) process.exit(1);
  }
  const flow = (await connect(root))?.[flowTool];
  if (!usesFlow(root)) { if (!soft) console.log(msg('Görsel ve klip için Flow seçili değil, araç bağlanmadı.', 'Flow is not chosen for images or clips, so the tool is not connected.')); }
  else if (flow) console.log(msg('Ofisin Flow aracı (FrameCrewFlow) bu klasöre bağlı. Yeni bir sohbet başlatınca geçerli olur.', 'The office\'s Flow tool (FrameCrewFlow) is connected to this folder. It counts from the next chat on.'));
}

// Not awaited: setup-target.mjs reads this file too, and would wait for it to be done.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
