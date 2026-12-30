// Reads the numbers of TikTok accounts through TikTok's official interface with the user's own TikTok app. Posts nothing.
//   npm run tiktok -- connect "<channel folder>"        the user signs in at TikTok in the browser; the first time a page asks for the app's key and secret (never in the chat)
//   npm run tiktok -- app                               asks for the key and secret again, for another TikTok app
//   npm run tiktok -- status                            which channels are connected
//   npm run tiktok -- statistics ["<channel folder>"]   followers, views, likes, comments and shares, for the Statistics tab; only reads
//   npm run tiktok -- disconnect "<channel folder>"     forgets the connection on this computer
import { spawn } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectTikTok, collectTikToks, readTikTok } from '../apps/server/src/tiktokStatistics.js';
import { statisticsDir } from '../apps/server/src/statistics.js';
import { connectTikTok, listTikTok, readClient, redirectUri, removeClient, removeTikTok, saveClient } from '../apps/server/src/tiktok.js';
import { askForSecret } from '../apps/server/src/tokenPage.js';
import { msg } from './lang.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const channels = path.join(root, 'workspace', 'channels');
const [command, target] = process.argv.slice(2);
const reasons = {
  notConnected: msg('Bu kanalın TikTok hesabı bağlı değil: npm run tiktok -- connect "<kanal klasörü>"', 'This channel has no TikTok connection: npm run tiktok -- connect "<channel folder>"'),
  token: msg('TikTok bu bağlantıyı artık kabul etmiyor. Yeniden bağla: npm run tiktok -- connect "<kanal klasörü>"', 'TikTok no longer accepts this connection. Connect again: npm run tiktok -- connect "<channel folder>"'),
  client: msg('TikTok uygulamanın anahtarını kabul etmedi. Yeniden gir: npm run tiktok -- app', 'TikTok did not accept the key of the app. Enter it again: npm run tiktok -- app'),
  permission: msg('TikTok bu izni vermedi. Bağlanırken bütün izinler açık kalmalı.', 'TikTok did not give this permission. Leave all of them on when connecting.'),
  denied: msg('TikTok sayfasında izin verilmedi; bağlanmadı.', 'Permission was not given on TikTok\'s page; nothing is connected.'),
  timeout: msg('Süre doldu; TikTok\'tan yanıt gelmedi. TikTok sayfası hata gösterdiyse anahtarı, yönlendirme adresini ve hesabın "Target users" listesinde olduğunu kontrol et.', 'Time is up; no answer came from TikTok. If its page showed an error, check the key, the redirect address and that the account is among the "Target users".'),
  port: msg(`Bağlantı için gereken adres kullanımda (${redirectUri}). Yarım kalmış bir bağlantıyı kapatıp yeniden dene.`, `The address needed for connecting is in use (${redirectUri}). Close a connection that was left half done and try again.`),
  limit: msg('TikTok\'un sınırı doldu; birazdan yeniden dene.', 'TikTok\'s limit is used up; try again shortly.'),
  offline: msg('TikTok\'a ulaşılamadı. İnternet bağlantısını kontrol et.', 'TikTok could not be reached. Check the internet connection.'),
  refused: msg('TikTok isteği kabul etmedi.', 'TikTok refused the request.'),
};
const explain = (error) => [reasons[error.reason] ?? error.message, error.reason === 'refused' ? error.message : null].filter(Boolean).join(' ');
const fail = (text) => { console.error(text); process.exitCode = 1; };

function channelOf(value) {
  const folder = path.resolve(root, value ?? '');
  if (!value || path.dirname(folder) !== channels || !existsSync(folder)) throw new Error(msg(`Kanal klasörü workspace/channels altında yok: ${value ?? ''}`, `No such channel folder under workspace/channels: ${value ?? ''}`));
  return { folder, slug: path.basename(folder) };
}

function openBrowser(url) {
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url.replace(/&/g, '^&')]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true }).on('error', () => {}).unref();
  console.log(msg(`Tarayıcıda bir sayfa açılıyor. Açılmazsa bu adresi kendin aç: ${url}`, `A page opens in the browser. If it does not, open this address yourself: ${url}`));
}

async function askForApp() {
  const { secret, name } = await askForSecret({
    open: openBrowser,
    texts: {
      title: msg('TikTok uygulaman', 'Your TikTok app'),
      intro: msg('developers.tiktok.com\'daki uygulamanın "Credentials" bölümünden iki değeri buraya yapıştır. Deneme alanı (Sandbox) kullanıyorsan onunkileri al.', 'Paste the two values from "Credentials" of your app at developers.tiktok.com. If you use a Sandbox, take the ones of the Sandbox.'),
      name: 'Client key', label: 'Client secret', button: msg('Kaydet', 'Save'),
      safe: msg('Değerler yalnızca bu bilgisayarda saklanır ve yalnızca TikTok\'a gönderilir.', 'The values are kept only on this computer and sent only to TikTok.'),
      done: () => msg('Kaydedildi', 'Saved'), close: msg('Bu sayfayı kapatabilirsin.', 'You can close this page.'), which: '',
      timeout: msg('Süre doldu; değerler girilmedi.', 'Time is up; nothing was entered.'),
    },
    check: async (value, key) => {
      if (!/^\w{8,}$/.test(key) || !/^\w{16,}$/.test(value)) throw new Error(msg('Bunlar TikTok değerlerine benzemiyor. İkisini de baştan sona kopyaladığından emin ol.', 'These do not look like TikTok\'s values. Make sure you copied both of them whole.'));
      return [{ id: 'app', label: 'TikTok' }];
    },
  });
  saveClient({ key: name, secret });
}

async function connect() {
  const { folder, slug } = channelOf(target);
  if (!readClient()) await askForApp();
  const { account, missing } = await connectTikTok(slug, { open: openBrowser, texts: { done: msg('Bağlandı. Bu sayfayı kapatabilirsin.', 'Connected. You can close this page.'), failed: msg('Bağlanmadı. Bu sayfayı kapatabilirsin.', 'Not connected. You can close this page.') } })
    .catch((error) => { if (error.reason === 'client') removeClient(); throw error; });
  writeFileSync(path.join(folder, 'tiktok.json'), `${JSON.stringify({ username: account.username, name: account.name, connectedAt: new Date().toISOString() }, null, 2)}\n`);
  const label = account.username ? `@${account.username}` : account.name;
  console.log(msg(`Bağlandı: ${slug} → ${label}`, `Connected: ${slug} → ${label}`));
  if (missing.length) console.log(msg(`Verilmeyen izinler: ${missing.join(', ')}. Bu sayılar görünmez; yeniden bağlanıp hepsini açık bırak.`, `Permissions not given: ${missing.join(', ')}. Those numbers stay empty; connect again and leave all of them on.`));
  const other = listTikTok().find((item) => item.slug !== slug && item.account?.id === account.id);
  if (other) console.log(msg(`Dikkat: aynı hesap başka bir klasöre de bağlı: ${other.slug}`, `Note: the same account is also connected to another folder: ${other.slug}`));
}

async function run() {
  if (command === 'connect') return connect();
  if (command === 'app') return askForApp();
  if (command === 'disconnect') {
    const { folder, slug } = channelOf(target);
    removeTikTok(slug);
    rmSync(path.join(folder, 'tiktok.json'), { force: true });
    return console.log(msg('Bağlantı bu bilgisayardan silindi. TikTok tarafında da kaldırmak için: TikTok > Ayarlar > Güvenlik ve izinler > Uygulama ve hizmet izinleri.', 'The connection was deleted from this computer. To remove it at TikTok too: TikTok > Settings > Security & permissions > Apps and services permissions.'));
  }
  if (command === 'status') {
    const all = listTikTok();
    if (!all.length) console.log(msg('Hiçbir kanal için TikTok bağlantısı yok.', 'No channel has a TikTok connection yet.'));
    for (const { slug, account } of all) console.log(`${slug} → ${account?.username ? `@${account.username}` : account?.name ?? '?'}`);
    return undefined;
  }
  if (command === 'statistics') {
    const results = target ? [await collectTikTok(channelOf(target).slug)] : await collectTikToks();
    if (!results.length) return console.log(reasons.notConnected);
    for (const { channel, error, state } of results) {
      if (error) { fail(`${channel}: ${reasons[error] ?? error}`); continue; }
      const { username, numbers } = readTikTok(channel, { dir: statisticsDir, connected: true });
      const sum = (name) => numbers.videos.reduce((all, video) => all + video[name], 0);
      console.log(`${channel} → ${username ? `@${username}` : numbers.name}: ${numbers.totals.followers ?? '?'} ${msg('takipçi', 'followers')}, ${numbers.totals.videos ?? '?'} ${msg('video', 'videos')}, ${sum('views')} ${msg('izlenme', 'views')}, ${sum('likes')} ${msg('beğeni', 'likes')}`);
      if (state === 'noPermission') console.log(`  ${reasons.permission}`);
    }
    return undefined;
  }
  return fail(msg('Komutlar: connect, app, status, statistics, disconnect', 'Commands: connect, app, status, statistics, disconnect'));
}
try { await run(); } catch (error) { fail(explain(error)); }
