// Reading from TikTok through its official Login Kit and Display API, with the user's own TikTok app.
// Nothing is ever posted; with the permission for drafts a finished video can be sent to the user's TikTok inbox (tiktokDrafts.js).
//   ~/.channel-office/tiktok-client.json             the app's client key and secret
//   ~/.channel-office/tiktok/<channel folder>.json   the tokens and which account they are for; outside the project, never shown
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { connectionSlug, secretsDir } from './youtube.js';

const api = 'https://open.tiktokapis.com/v2';
/** Only reading: the account, its totals and its public videos. */
const reading = ['user.info.basic', 'user.info.profile', 'user.info.stats', 'video.list'];
/** Lets the office put a video into the account's inbox as a draft. It cannot post with it. */
export const draftScope = 'video.upload';
/** This address has to stand in the TikTok app as it is. */
export const redirectUri = 'http://127.0.0.1:3455/callback/';
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
/** Written whole or not at all: a lost refresh token means that the user has to connect again. */
function writeSecret(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(`${file}.new`, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  renameSync(`${file}.new`, file);
}

/** An error the caller can explain; `reason` is a short word. */
export class TikTokError extends Error {
  constructor(reason, message = reason) { super(message); this.reason = reason; }
}

const clientFile = (dir) => path.join(dir, 'tiktok-client.json');
const tokenFile = (dir, slug) => path.join(dir, 'tiktok', `${connectionSlug(slug)}.json`);
export const readClient = (dir = secretsDir) => { const saved = readJson(clientFile(dir)); return saved?.key && saved.secret ? saved : null; };
export const removeClient = (dir = secretsDir) => rmSync(clientFile(dir), { force: true });
export const saveClient = ({ key, secret }, dir = secretsDir) => writeSecret(clientFile(dir), { key, secret });
export const removeTikTok = (slug, dir = secretsDir) => rmSync(tokenFile(dir, slug), { force: true });
const readConnection = (slug, dir) => { const saved = readJson(tokenFile(dir, slug)); return saved?.refreshToken && saved.account?.id ? saved : null; };
/** Which channel is connected to which account. No secrets. */
export function listTikTok(dir = secretsDir) {
  const folder = path.join(dir, 'tiktok');
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter((name) => name.endsWith('.json')).sort().map((name) => ({ slug: name.slice(0, -5), account: readJson(path.join(folder, name))?.account ?? null }));
}
const mayDraft = (connection) => String(connection?.scope ?? '').split(',').includes(draftScope);
/** Did the user also allow drafts for this channel? */
export const draftsAllowed = (slug, dir = secretsDir) => mayDraft(readConnection(slug, dir));

const send = (url, init, fetchImpl) => fetchImpl(url, { ...init, signal: AbortSignal.timeout(30_000) }).catch((error) => { throw new TikTokError('offline', error.message); });

async function exchange(fields, client, fetchImpl, now) {
  const response = await send(`${api}/oauth/token/`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_key: client.key, client_secret: client.secret, ...fields }) }, fetchImpl);
  const data = await response.json().catch(() => ({}));
  if (!data.access_token) {
    const reason = ['invalid_grant', 'access_denied'].includes(data.error) ? 'token' : ['invalid_client', 'unauthorized_client'].includes(data.error) ? 'client' : response.status === 429 ? 'limit' : 'refused';
    throw new TikTokError(reason, data.error_description || data.error || `HTTP ${response.status}`);
  }
  return { accessToken: data.access_token, expiresAt: now() + (data.expires_in ?? 7200) * 1000, refreshToken: data.refresh_token, scope: data.scope ?? '' };
}

async function ask(token, place, { fields, body }, fetchImpl) {
  // The token travels in a header, so it is in no address and in no error message.
  const headers = { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) };
  const response = await send(`${api}/${place}/?${new URLSearchParams({ fields: fields.join(',') })}`, { method: body ? 'POST' : 'GET', headers, ...(body ? { body: JSON.stringify(body) } : {}) }, fetchImpl);
  return answer(response, await response.json().catch(() => ({})));
}
const problems = { access_token_invalid: 'token', scope_not_authorized: 'permission', scope_permission_missed: 'permission', rate_limit_exceeded: 'limit', spam_risk_too_many_pending_share: 'pending', spam_risk_user_banned_from_posting: 'banned' };
function answer(response, { data, error }) {
  if (response.ok && (!error || error.code === 'ok')) return data ?? {};
  throw new TikTokError(problems[error?.code] ?? (response.status >= 500 ? 'offline' : 'refused'), error?.message || error?.code || `HTTP ${response.status}`);
}

/** For drafts. The id of a post is longer than a JavaScript number can hold, so it is taken out of the text as it stands. */
async function post(token, place, body, fetchImpl) {
  const response = await send(`${api}/${place}/`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json; charset=UTF-8' }, body: JSON.stringify(body) }, fetchImpl);
  const text = await response.text().catch(() => '');
  let parsed;
  try { parsed = JSON.parse(text); } catch { parsed = {}; }
  const postId = /"public\w*_available_post_id"\s*:\s*\[\s*"?(\d+)/.exec(text)?.[1];
  return { ...answer(response, parsed), ...(postId ? { postId } : {}) };
}

const refreshing = new Map();
/** TikTok gives a new refresh token each time and forgets the old one, so two readers must share one exchange. */
function freshToken(slug, { dir, fetchImpl, now }) {
  const saved = readConnection(slug, dir);
  if (!saved) return Promise.reject(new TikTokError('notConnected'));
  if (saved.expiresAt > now() + 60_000) return Promise.resolve(saved.accessToken);
  const file = tokenFile(dir, slug);
  if (!refreshing.has(file)) {
    const client = readClient(dir);
    refreshing.set(file, (client ? exchange({ grant_type: 'refresh_token', refresh_token: saved.refreshToken }, client, fetchImpl, now) : Promise.reject(new TikTokError('client')))
      .then((token) => { writeSecret(file, { ...saved, ...token, refreshToken: token.refreshToken ?? saved.refreshToken, scope: token.scope || saved.scope }); return token.accessToken; })
      .catch((error) => {
        // Another program of the office (a command in the chat) may have been quicker; then its token is the good one.
        const other = readConnection(slug, dir);
        if (error.reason === 'token' && other && other.refreshToken !== saved.refreshToken) return other.accessToken;
        throw error;
      })
      .finally(() => refreshing.delete(file)));
  }
  return refreshing.get(file);
}

/** The account of a channel and a way to ask TikTok about it, without handing out the token. */
export function openTikTok(slug, { dir = secretsDir, fetchImpl = fetch, now = Date.now } = {}) {
  const connection = readConnection(slug, dir);
  const token = () => freshToken(slug, { dir, fetchImpl, now });
  return connection && {
    account: connection.account, drafts: mayDraft(connection),
    ask: async (place, question) => ask(await token(), place, question, fetchImpl),
    post: async (place, body) => post(await token(), place, body, fetchImpl),
  };
}

/** Opens TikTok's consent page in the browser, waits for the answer on this computer and saves the connection. Returns { account, missing }: the permissions the user did not give. */
export async function connectTikTok(slug, { open, dir = secretsDir, fetchImpl = fetch, now = Date.now, texts, minutes = 10, drafts = true, port = Number(new URL(redirectUri).port) }) {
  const client = readClient(dir);
  if (!client) throw new TikTokError('client');
  const scopes = drafts ? [...reading, draftScope] : reading;
  const verifier = randomBytes(48).toString('base64url');
  const state = randomBytes(16).toString('hex');
  const code = await new Promise((resolve, reject) => {
    const server = createServer((request, response) => {
      const url = new URL(request.url, redirectUri);
      if (url.pathname !== new URL(redirectUri).pathname || url.searchParams.get('state') !== state) { response.writeHead(404).end(); return; }
      const given = url.searchParams.get('code');
      response.writeHead(given ? 200 : 400, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', connection: 'close' }).end(`<!doctype html><meta charset="utf-8"><title>FrameCrew</title><p style="font:18px system-ui;margin:3rem">${given ? texts.done : texts.failed}</p>`);
      clearTimeout(timer);
      server.close();
      if (given) resolve(given); else reject(new TikTokError('denied', url.searchParams.get('error_description') ?? url.searchParams.get('error') ?? 'denied'));
    });
    const timer = setTimeout(() => { server.close(); reject(new TikTokError('timeout')); }, minutes * 60_000);
    server.on('error', (error) => { clearTimeout(timer); reject(new TikTokError(error.code === 'EADDRINUSE' ? 'port' : 'refused', error.message)); });
    server.listen(port, '127.0.0.1', () => {
      // TikTok wants the challenge in hex, unlike the usual base64url.
      open(`https://www.tiktok.com/v2/auth/authorize/?${new URLSearchParams({ client_key: client.key, scope: scopes.join(','), response_type: 'code', redirect_uri: redirectUri, state, code_challenge: createHash('sha256').update(verifier).digest('hex'), code_challenge_method: 'S256' })}`);
    });
  });
  const token = await exchange({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier }, client, fetchImpl, now);
  const granted = token.scope.split(',');
  const { user } = await ask(token.accessToken, 'user/info', { fields: ['open_id', 'display_name', ...(granted.includes('user.info.profile') ? ['username'] : [])] }, fetchImpl);
  if (!user?.open_id) throw new TikTokError('refused');
  const account = { id: user.open_id, username: user.username ?? null, name: user.display_name ?? '' };
  writeSecret(tokenFile(dir, slug), { ...token, account, connectedAt: new Date(now()).toISOString() });
  return { account, missing: scopes.filter((scope) => !granted.includes(scope)) };
}
