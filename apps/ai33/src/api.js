// The API of ai33.pro (OpenSpeaker). Written after https://ai33.pro/app/api-document
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { msg } from '../../../scripts/lang.mjs';

// The folder of the ai33 plugin this tool grew out of, so a key that was saved there goes on working.
export const home = process.env.AI33_MCP_HOME ?? path.join(homedir(), '.ai33-mcp');
const base = (process.env.AI33_BASE_URL ?? 'https://api.ai33.pro').replace(/\/+$/, '');
const keyFile = path.join(home, 'api-key');

export const providers = ['elevenlabs', 'minimax', 'clone', 'edge', 'kokoro', 'vbee', 'fishaudio'];
export const keyHelp = msg('Anahtarı kaydetmek için: npm run ai33 -- key (tarayıcıda bir sayfa açar; anahtar sohbete yazılmaz)', 'To save the key: npm run ai33 -- key (opens a page in the browser; the key is never written in the chat)');

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function readKey() {
  const given = process.env.AI33_API_KEY?.trim();
  if (given) return given;
  return existsSync(keyFile) ? readFileSync(keyFile, 'utf8').trim() || null : null;
}

export function saveKey(key) {
  mkdirSync(home, { recursive: true });
  writeFileSync(keyFile, `${key}\n`, { mode: 0o600 });
  try { chmodSync(keyFile, 0o600); } catch { /* Windows keeps the rights of the user's own folder */ }
}

async function call(address, init = {}, key = readKey()) {
  if (!key) throw new Error(`${msg('ai33 anahtarı kayıtlı değil.', 'No ai33 key is saved.')} ${keyHelp}`);
  let response;
  let text;
  try {
    response = await fetch(base + address, { ...init, headers: { 'xi-api-key': key, ...init.headers }, signal: AbortSignal.timeout(60_000) });
    text = await response.text();
  } catch (error) {
    throw new Error(`${msg('ai33\'e ulaşılamadı', 'ai33 could not be reached')}: ${error.message}`);
  }
  let body = text;
  try { body = JSON.parse(text); } catch { /* not JSON */ }
  if (response.ok) return body;
  const detail = (typeof body === 'object' ? body?.message ?? body?.error ?? body?.detail : body.slice(0, 200)) || response.statusText;
  const hint = {
    401: msg('anahtar geçersiz olabilir; yenisi için: npm run ai33 -- key', 'the key may be wrong; for a new one: npm run ai33 -- key'),
    402: msg('kredi yetmiyor olabilir', 'there may not be enough credits'),
    429: msg('çok sık istek; biraz bekle', 'too many requests; wait a little'),
  }[response.status === 403 ? 401 : response.status];
  throw new ApiError(response.status, `ai33 ${response.status}: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}${hint ? ` (${hint})` : ''}`);
}

export const credits = async (key) => (await call('/v1/credits', {}, key)).credits;
export const health = async () => (await call('/v1/health-check')).data ?? {};

const query = (fields) => new URLSearchParams(Object.entries(fields).filter(([, value]) => value !== undefined).map(([name, value]) => [name, String(value)]));
export const voices = (fields) => call(`/v3/voices?${query(fields)}`);

/** Sends text to be spoken and returns the number of the task. `speakers` makes it a dialogue. */
export async function submit({ speakers, ...fields }) {
  const form = new FormData();
  for (const [name, value] of query({ ...fields, speakers: speakers && JSON.stringify(speakers) })) form.append(name, value);
  let answer;
  try {
    answer = await call(`/v3/text-to-speech${speakers ? '/dialogue' : ''}`, { method: 'POST', body: form });
  } catch (error) {
    if (error instanceof ApiError || !readKey()) throw error;
    // The answer got lost, not necessarily the order: making it again without a look could cost twice.
    throw new Error(`${error.message}. ${msg('ai33 işi yine de almış olabilir: tekrar etmeden önce ai33_task ile son görevlere bak.', 'ai33 may have taken the job all the same: look at the last tasks with ai33_task before you repeat it.')}`);
  }
  if (!answer?.task_id) throw new Error(`${msg('ai33 görev numarası vermedi', 'ai33 gave no task number')}: ${JSON.stringify(answer).slice(0, 200)}`);
  return answer.task_id;
}

/** Tries three times when the connection breaks; what ai33 itself refuses is passed on at once. */
export async function getTask(id) {
  for (let left = 2; ; left -= 1) {
    try { return await call(`/v1/task/${encodeURIComponent(id)}`); } catch (error) {
      if (error instanceof ApiError || !left) throw error;
      await sleep(1500);
    }
  }
}

export const listTasks = (limit) => call(`/v1/tasks?${query({ page: 1, limit })}`);

/** Waits until a task is done or has failed. */
export async function waitTask(id, timeout = 15 * 60_000) {
  const since = Date.now();
  let delay = Number(process.env.AI33_POLL_MS ?? 1500);
  const longest = Math.max(delay, 5000);
  for (;;) {
    const task = await getTask(id);
    if (task.status === 'done' || task.status === 'error') return task;
    if (Date.now() - since > timeout) throw new Error(msg(`Görev ${Math.round(timeout / 60_000)} dakikada bitmedi (${id}). Aynı isteği sonra tekrarla: yeni kredi harcamadan aynı görevi bekler.`, `The task was not done in ${Math.round(timeout / 60_000)} minutes (${id}). Repeat the same call later: it waits for the same task and spends nothing new.`));
    await sleep(delay);
    delay = Math.min(Math.round(delay * 1.3), longest);
  }
}

const json = (body) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
export const dictionaries = () => call('/v3/dictionaries');
export const createDictionary = (name, rules) => call('/v3/dictionaries', json({ name, rules }));
export const previewDictionary = (text, rules) => call('/v3/dictionaries/preview', json({ text, rules }));

/** Fetches a finished file. The key is not sent: these addresses are open. */
export async function download(url) {
  const failed = msg('Dosya indirilemedi', 'The file could not be downloaded');
  let response;
  try { response = await fetch(url, { signal: AbortSignal.timeout(120_000) }); } catch (error) { throw new Error(`${failed}: ${error.message}`); }
  if (!response.ok) throw new ApiError(response.status, `${failed} (${response.status}): ${url}`);
  return Buffer.from(await response.arrayBuffer());
}
