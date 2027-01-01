// Reads the numbers of TikTok accounts and sends finished videos to the user's TikTok inbox as drafts, through TikTok's official interface
// with the user's own TikTok app. It never posts: the user does that in the TikTok app.
//   npm run tiktok -- connect "<channel folder>"        the user signs in at TikTok in the browser; the first time a page asks for the app's key and secret (never in the chat)
//   npm run tiktok -- app                               asks for the key and secret again, for another TikTok app
//   npm run tiktok -- status                            which channels are connected
//   npm run tiktok -- statistics ["<channel folder>"]   followers, views, likes, comments and shares, for the Statistics tab; only reads
//   npm run tiktok -- check "<video folder>"            shows what would be sent, sends nothing
//   npm run tiktok -- send "<video folder>" [--again]   sends it to the inbox now, after the user approved it
//   npm run tiktok -- queue "<video folder>"            the open office sends it 10 minutes before its time (publishAt)
//   npm run tiktok -- unqueue "<video folder>"          takes that back
//   npm run tiktok -- disconnect "<channel folder>"     forgets the connection on this computer
import { spawn } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectTikTok, collectTikToks, readTikTok } from '../apps/server/src/tiktokStatistics.js';
import { connectTikTok, draftsAllowed, draftScope, listTikTok, readClient, redirectUri, removeClient, removeTikTok, saveClient } from '../apps/server/src/tiktok.js';
import { approveDraft, readDraft, sendDraft, withdrawDraft } from '../apps/server/src/tiktokDrafts.js';
import { askForSecret } from '../apps/server/src/tokenPage.js';
import { createPhone } from '../apps/server/src/phone.js';
import { readPorts } from '../apps/server/src/ports.js';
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
  noDrafts: msg(`Bu bağlantının taslak izni yok. TikTok'ta uygulamana "Content Posting API" ürününü ve ${draftScope} iznini ekle (docs/tiktok-setup.md), sonra yeniden bağla: npm run tiktok -- connect "<kanal klasörü>"`, `This connection may not send drafts. Add the product "Content Posting API" and the scope ${draftScope} to your app at TikTok (docs/tiktok-setup.md), then connect again: npm run tiktok -- connect "<channel folder>"`),
  pending: msg('TikTok 24 saatte en çok 5 paylaşılmamış taslak tutuyor. Gelen kutundaki taslakları paylaş ya da sil, sonra yeniden dene.', 'TikTok keeps at most 5 drafts from 24 hours that are not posted. Post or delete those in your inbox, then try again.'),
  banned: msg('TikTok bu hesabın paylaşım yapmasına izin vermiyor.', 'TikTok does not let this account post.'),
  photos: msg('Resimli gönderi taslak olarak gönderilemiyor; TikTok programlardan yalnızca video alıyor. Bu gönderiyi elle paylaş.', 'A photo post cannot be sent as a draft; TikTok takes only videos this way. Post it by hand.'),
  noVideo: msg('Bu klasörde bitmiş video yok (output/).', 'There is no finished video in this folder (output/).'),
  tooLarge: msg('Video 4 GB\'tan büyük; TikTok kabul etmiyor.', 'The video is larger than 4 GB; TikTok does not take it.'),
  noText: msg('publish.json içinde TikTok açıklaması yok (caption).', 'publish.json has no TikTok caption.'),
  hashtags: msg('En çok 5 etiket (hashtag) olabilir.', 'At most 5 hashtags are allowed.'),
  longText: msg('Açıklama 4000 karakterden uzun.', 'The caption is longer than 4000 characters.'),
  aiLabel: msg('publish.json içinde aiLabel yok: yapay zekâ etiketi gerekiyorsa true, gerekmiyorsa false yaz.', 'publish.json has no aiLabel: write true when the label for AI-made content is needed, otherwise false.'),
  format: msg('TikTok bu video dosyasını kabul etmedi (biçim ya da kare hızı).', 'TikTok did not accept this video file (format or frame rate).'),
  duration: msg('Videonun süresi TikTok için uygun değil.', 'The length of the video does not suit TikTok.'),
  already: msg('Bu video zaten paylaşıldı.', 'This video is already posted.'),
  inInbox: msg('Bu videonun taslağı zaten TikTok\'ta. Kullanıcı gelen kutusunda bulamıyorsa: send "<video klasörü>" --again', 'A draft of this video is already with TikTok. If the user cannot find it in the inbox: send "<video folder>" --again'),
  running: msg('Bu video şu anda gönderiliyor ya da önceki deneme yarıda kaldı. Gelen kutusuna bak; 30 dakika sonra yeniden denenebilir.', 'This video is being sent right now, or the earlier try was interrupted. Look in the inbox; it can be tried again after 30 minutes.'),
  noDate: msg('Yayın zamanı yok. Önce: npm run schedule -- set', 'It has no publish time. First: npm run schedule -- set'),
  past: msg('Yayın zamanı geçmiş. Yeni bir zaman ver ya da şimdi gönder (send).', 'The publish time has passed. Set a new one or send it now (send).'),
};
const explain = (error) => [reasons[error.reason] ?? error.message, error.reason === 'refused' ? error.message : null].filter(Boolean).join(' ');
const fail = (text) => { console.error(text); process.exitCode = 1; };

function channelOf(value) {
  const folder = path.resolve(root, value ?? '');
  if (!value || path.dirname(folder) !== channels || !existsSync(folder)) throw new Error(msg(`Kanal klasörü workspace/channels altında yok: ${value ?? ''}`, `No such channel folder under workspace/channels: ${value ?? ''}`));
  return { folder, slug: path.basename(folder) };
}

function videoOf(value) {
  const folder = path.resolve(root, value ?? '');
  const inside = path.relative(channels, folder).split(path.sep);
  if (!value || inside[0] === '..' || path.isAbsolute(inside[0]) || inside.length < 2 || !inside.slice(1).includes('tiktok') || !existsSync(folder)) throw new Error(msg(`TikTok videosunun klasörü gerekli (videos/tiktok/... ya da videos/<video>/tiktok/...): ${value ?? ''}`, `This needs the folder of a TikTok video (videos/tiktok/... or videos/<video>/tiktok/...): ${value ?? ''}`));
  return { folder, slug: inside[0] };
}
const nameOf = (account) => (account?.username ? `@${account.username}` : account?.name ?? '?');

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
  if (missing.includes(draftScope)) console.log(msg('Taslak gönderme izni verilmedi; yalnızca istatistikler çalışır.', 'The permission for drafts was not given; only the statistics work.'));
  if (missing.some((scope) => scope !== draftScope)) console.log(msg(`Verilmeyen izinler: ${missing.filter((scope) => scope !== draftScope).join(', ')}. Bu sayılar görünmez; yeniden bağlanıp hepsini açık bırak.`, `Permissions not given: ${missing.filter((scope) => scope !== draftScope).join(', ')}. Those numbers stay empty; connect again and leave all of them on.`));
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
    for (const { slug, account } of all) console.log(`${slug} → ${nameOf(account)} · ${draftsAllowed(slug) ? msg('istatistik ve taslak', 'statistics and drafts') : msg('yalnızca istatistik', 'statistics only')}`);
    return undefined;
  }
  if (command === 'statistics') {
    const results = target ? [await collectTikTok(channelOf(target).slug)] : await collectTikToks();
    if (!results.length) return console.log(reasons.notConnected);
    for (const { channel, error, state } of results) {
      if (error) { fail(`${channel}: ${reasons[error] ?? error}`); continue; }
      const { username, numbers } = readTikTok(channel, { connected: true });
      const sum = (name) => numbers.videos.reduce((all, video) => all + video[name], 0);
      console.log(`${channel} → ${username ? `@${username}` : numbers.name}: ${numbers.totals.followers ?? '?'} ${msg('takipçi', 'followers')}, ${numbers.totals.videos ?? '?'} ${msg('video', 'videos')}, ${sum('views')} ${msg('izlenme', 'views')}, ${sum('likes')} ${msg('beğeni', 'likes')}`);
      if (state === 'noPermission') console.log(`  ${reasons.permission}`);
    }
    return undefined;
  }
  if (!['check', 'send', 'queue', 'unqueue'].includes(command)) return fail(msg('Komutlar: connect, app, status, statistics, check, send, queue, unqueue, disconnect', 'Commands: connect, app, status, statistics, check, send, queue, unqueue, disconnect'));
  const { folder, slug } = videoOf(target);
  if (command === 'unqueue') { withdrawDraft(folder); return console.log(msg('Geri alındı; ofis bu videoyu kendisi göndermez.', 'Taken back; the office will not send this by itself.')); }
  const plan = readDraft(folder);
  const account = listTikTok().find((item) => item.slug === slug)?.account;
  const show = () => console.log([
    `${msg('Video', 'Video')}: ${plan.title}`, `${msg('Hesap', 'Account')}: ${account ? nameOf(account) : msg('bağlı değil', 'not connected')}`,
    `${msg('Zaman', 'Time')}: ${plan.at ?? '-'}`, `${msg('Yapay zekâ etiketi', 'AI label')}: ${plan.aiLabel ? msg('açılacak', 'to be turned on') : msg('gerekmiyor', 'not needed')}`, '', plan.caption,
  ].join('\n'));
  if (command === 'check') show();
  if (!account) return fail(reasons.notConnected);
  if (!draftsAllowed(slug)) return fail(reasons.noDrafts);
  if (command === 'check') return undefined;
  if (command === 'queue') {
    await approveDraft(folder);
    show();
    const open = await fetch(`http://127.0.0.1:${readPorts(root).server}/jobs`, { signal: AbortSignal.timeout(2000) }).then((response) => response.ok).catch(() => false);
    return console.log(`\n${msg('Sıraya alındı. Taslak, saatinden 10 dakika önce TikTok gelen kutusuna gider; o sırada bilgisayar ve ofis açık olmalı. Paylaşmayı kullanıcı TikTok uygulamasında yapar.', 'Queued. The draft goes to the TikTok inbox 10 minutes before its time; the computer and the office must be on then. The user posts it in the TikTok app.')}${open ? '' : ` ${msg('Ofis şu anda kapalı: npm run office', 'The office is closed right now: npm run office')}`}`);
  }
  const steps = { uploading: msg('Yükleniyor…', 'Uploading…'), processing: msg('TikTok hazırlıyor…', 'TikTok is preparing it…') };
  const { state } = await sendDraft(folder, { slug, again: process.argv.includes('--again'), say: (step) => console.log(steps[step]) });
  show();
  const workspace = path.join(root, 'workspace');
  const phone = createPhone({ configFile: path.join(workspace, 'office.config.json'), stateFile: path.join(workspace, '.office', 'phone.json') });
  const told = state === 'inbox' && await phone.tellDraft({ name: slug, title: plan.title, caption: plan.caption, aiLabel: plan.aiLabel });
  const ends = {
    inbox: msg('Taslak TikTok gelen kutusunda. Kullanıcı bildirimi açar, açıklamayı yapıştırır ve paylaşır.', 'The draft is in the TikTok inbox. The user opens the message, pastes the caption and posts it.'),
    processing: msg('Yüklendi; TikTok hâlâ hazırlıyor. Açık ofis durumu izler.', 'Uploaded; TikTok is still preparing it. The open office keeps looking.'),
    posted: msg('Bu taslak zaten paylaşılmış.', 'This draft is already posted.'),
  };
  return console.log(`\n${ends[state]}${told ? ` ${msg('Açıklama telefona gönderildi.', 'The caption was sent to the phone.')}` : ''}`);
}
try { await run(); } catch (error) { fail(explain(error)); }
