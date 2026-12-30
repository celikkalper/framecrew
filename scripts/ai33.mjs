// The office's own voice tool for ai33.pro (apps/ai33). It needs no installation: its packages are those of apps/server.
//   npm run ai33              connects it to this folder's AI tool when `voice` is `ai33` in workspace/office.config.json; otherwise takes it out again
//   npm run ai33 -- key       opens a page where the user pastes the ai33 key (never in the chat)
//   npm run ai33 -- status    is the key saved, and how many credits are left
// It has a name of its own, so an ai33 plugin the user added is not touched.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { msg } from './lang.mjs';

export const ai33Tool = 'FrameCrewAi33';
const entry = 'apps/ai33/src/index.js';

export function usesAi33(root) {
  try { return JSON.parse(readFileSync(path.join(root, 'workspace', 'office.config.json'), 'utf8')).providers?.voice === 'ai33' && existsSync(path.join(root, entry)); } catch { return false; }
}

/** The list of tools with ours in it, or without it when ai33 is not chosen. */
export function withAi33(root, servers = {}, { relative = false } = {}) {
  const { [ai33Tool]: _ours, ...rest } = servers;
  return usesAi33(root) ? { ...rest, [ai33Tool]: { command: 'node', args: [relative ? entry : path.join(root, entry).split(path.sep).join('/')] } } : rest;
}

function openBrowser(url) {
  const [command, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true }).on('error', () => {}).unref();
  console.log(msg(`Tarayıcıda bir sayfa açılıyor. Açılmazsa bu adresi kendin aç: ${url}`, `A page opens in the browser. If it does not, open this address yourself: ${url}`));
}

async function key() {
  const { askForKey } = await import('../apps/ai33/src/keyPage.js');
  const { label } = await askForKey(openBrowser);
  console.log(msg(`ai33 anahtarı kaydedildi. ${label}`, `The ai33 key is saved. ${label}`));
}

async function status() {
  const { credits, keyHelp, readKey } = await import('../apps/ai33/src/api.js');
  if (!readKey()) { console.log(`${msg('ai33 anahtarı kayıtlı değil.', 'No ai33 key is saved.')} ${keyHelp}`); return; }
  const left = await credits();
  console.log(msg(`ai33 anahtarı kayıtlı. Kalan kredi: ${left}`, `The ai33 key is saved. Credits left: ${left}`));
}

async function connect() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const servers = await (await import('./flow.mjs')).connect(root);
  if (!usesAi33(root)) { console.log(msg('Seslendirme için ai33 seçili değil, araç bağlanmadı.', 'ai33 is not chosen for the voice, so the tool is not connected.')); return; }
  if (servers?.[ai33Tool]) console.log(msg('Ofisin ai33 aracı (FrameCrewAi33) bu klasöre bağlı. Yeni bir sohbet başlatınca geçerli olur.', 'The office\'s ai33 tool (FrameCrewAi33) is connected to this folder. It counts from the next chat on.'));
  const { keyHelp, readKey } = await import('../apps/ai33/src/api.js');
  if (!readKey()) console.log(keyHelp);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const command = process.argv[2] ?? 'connect';
  const work = { connect, key, status }[command];
  if (!work) { console.error(msg('Komutlar: key, status', 'Commands: key, status')); process.exit(1); }
  // Not awaited: flow.mjs reads this file too, and would wait for it to be done.
  work().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
