// Usage:
//   npm run music -- open                                   opens the music window; the user signs in there once, by hand
//   npm run music -- search "<words>" [--min <seconds>]     tracks of the YouTube Audio Library that need no credit (--credit shows those that do, too)
//   npm run music -- effects "<words>"                      sound effects of the library
//   npm run music -- get "<track id>" "<video folder>"      puts the track into <video folder>/sound/music.mp3 and into workspace/library/music/
//   npm run music -- effect "<name>" "<video folder>" [<file name>]   puts the effect into <video folder>/sound/
//   npm run music -- list                                   the tracks already in workspace/library/music/ and the videos that used them
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from './lang.mjs';

const root = path.resolve(process.env.OFFICE_ROOT ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const channels = path.join(root, 'workspace', 'channels');
const library = path.join(root, 'workspace', 'library', 'music');
const listFile = path.join(library, 'tracks.json');
const args = process.argv.slice(2);
const option = (name) => { const at = args.indexOf(name); return at < 0 ? null : args.splice(at, 2)[1]; };
const flag = (name) => { const at = args.indexOf(name); if (at >= 0) args.splice(at, 1); return at >= 0; };
const shortest = Number(option('--min') ?? 0);
const withCredit = flag('--credit');
const [command, subject, target, wantedName] = args;

const readList = () => { try { return JSON.parse(readFileSync(listFile, 'utf8')); } catch { return []; } };
function saveList(tracks) {
  mkdirSync(library, { recursive: true });
  writeFileSync(`${listFile}.new`, `${JSON.stringify(tracks, null, 2)}\n`);
  renameSync(`${listFile}.new`, listFile);
}
const time = (seconds) => (seconds === null ? '?' : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
const fileName = (text) => text.normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'track';
function fail(text) { throw Object.assign(new Error(text), { shown: true }); }

function soundFolder(folder) {
  const videoDir = path.resolve(root, folder ?? '');
  if (!videoDir.startsWith(channels + path.sep) || !existsSync(videoDir)) fail(msg('Video klasörü workspace/channels altında olmalı.', 'The video folder must be under workspace/channels.'));
  mkdirSync(path.join(videoDir, 'sound'), { recursive: true });
  return { sound: path.join(videoDir, 'sound'), video: path.relative(channels, videoDir).split(path.sep).join('/') };
}

/** One command at a time: two chats share one window. A lock older than three minutes belongs to a command that broke off. */
async function alone(work) {
  const lock = path.join(library, '.busy');
  mkdirSync(library, { recursive: true });
  for (let tries = 0; ; tries += 1) {
    try { mkdirSync(lock); break; } catch {
      try { if (Date.now() - statSync(lock).mtimeMs > 180_000) { rmSync(lock, { recursive: true }); continue; } } catch { continue; }
      if (tries > 120) fail(msg('Müzik penceresini başka bir sohbet kullanıyor.', 'Another chat is using the music window.'));
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  try { return await work(); } finally { rmSync(lock, { recursive: true, force: true }); }
}

const messages = {
  chrome: msg('Google Chrome bulunamadı. Kurulu olması gerekir.', 'Google Chrome was not found. It has to be installed.'),
  closed: msg('Müzik penceresi açılmadı.', 'The music window did not open.'),
  signin: msg('Müzik penceresinde giriş yapılmamış. Açılan Chrome penceresinde YouTube\'a kullanıcının kendisi girmeli; sonra komut yeniden çalıştırılır.', 'Nobody is signed in in the music window. The user has to sign in to YouTube there, in the Chrome window that opened; then run the command again.'),
  download: msg('İndirme başlamadı. Bir kez daha dene; yine olmazsa kullanıcı parçayı kendisi indirsin (npm run take).', 'The download did not start. Try once more; if it fails again, the user downloads the track (npm run take).'),
  unknown: msg('Bu parça bulunamadı. Aramadaki kimliği ya da adı aynen yaz.', 'This track was not found. Write the id or the name exactly as the search shows it.'),
};

/** Opens the window, does the work and closes it again; it stays open only for the user to sign in. */
const inLibrary = (work) => alone(async () => {
  const { closeWindow, openWindow } = await import('../apps/server/src/musicWindow.js');
  const audio = await import('../apps/server/src/audioLibrary.js');
  const { browser, page } = await openWindow();
  let stays = false;
  try { return await work(audio, page, await audio.enter(page)); } catch (error) { stays = error.reason === 'signin'; throw error; } finally { if (!stays) await closeWindow(browser); }
});

function show(rows, tracks) {
  const fitting = rows.filter((row) => (row.seconds ?? 0) >= shortest && (withCredit || !row.credit));
  if (!fitting.length) console.log(msg('Uygun parça yok. Başka sözcüklerle ara (İngilizce: calm, piano, ukulele...).', 'Nothing fits. Search with other words (calm, piano, ukulele...).'));
  for (const row of fitting) {
    const known = tracks.find(({ id }) => id && id === row.id);
    console.log([row.id, `${row.title}${row.artist ? ` - ${row.artist}` : ''}`, row.about, row.bpm && `${row.bpm} BPM`, time(row.seconds), row.credit && msg('atıf gerekir', 'needs credit'),
      known?.usedIn.length && `${msg('kullanıldı', 'used in')}: ${known.usedIn.join(', ')}`].filter(Boolean).join(' | '));
  }
}

const commands = {
  open: () => alone(async () => {
    const { openWindow } = await import('../apps/server/src/musicWindow.js');
    await openWindow();
    console.log(msg('Müzik penceresi açık. YouTube\'a orada kullanıcı kendisi girer.', 'The music window is open. The user signs in to YouTube there.'));
  }),
  list: () => {
    for (const { id, title, artist, about, seconds, credit, file, usedIn } of readList()) console.log([id, `${title} - ${artist}`, about, time(seconds), file, credit && msg('atıf gerekir', 'needs credit'), usedIn.length ? `${msg('kullanıldı', 'used in')}: ${usedIn.join(', ')}` : msg('hiç kullanılmadı', 'not used yet')].filter(Boolean).join(' | '));
  },
  search: () => inLibrary(async (audio, page, home) => show(await audio.searchMusic(page, home, subject), readList())),
  effects: () => inLibrary(async (audio, page, home) => show((await audio.searchEffects(page, home, subject)).map((row) => ({ ...row, id: null })), [])),
  async get() {
    const { sound, video } = soundFolder(target);
    const kept = () => readList().find(({ id, file }) => id === subject && existsSync(path.join(library, file)));
    if (!kept()) await inLibrary(async (audio, page, home) => {
      // Another chat may have taken it while this one waited.
      if (kept()) return;
      const about = await audio.trackAbout(page, home, subject);
      const file = `${fileName(`${about.title}-${about.artist}`)}.mp3`;
      await audio.downloadMusic(page, home, subject, path.join(library, file));
      saveList([...readList().filter(({ id }) => id !== subject), { id: subject, ...about, file, usedIn: [] }]);
    });
    const track = kept();
    copyFileSync(path.join(library, track.file), path.join(sound, 'music.mp3'));
    saveList(readList().map((one) => (one.id === subject ? { ...one, usedIn: [...new Set([...one.usedIn, video])] } : one)));
    console.log(`${msg('Alındı', 'Taken')}: ${track.title} - ${track.artist} (${time(track.seconds)}) → sound/music.mp3`);
    console.log(`sound.json: "title": ${JSON.stringify(`${track.title} - ${track.artist}`)}, "source": "YouTube Audio Library", "attribution": ${JSON.stringify(track.credit ? [track.credit] : [])}`);
  },
  async effect() {
    const { sound } = soundFolder(target);
    const file = `${fileName((wantedName ?? subject).replace(/\.mp3$/i, ''))}.mp3`;
    const row = await inLibrary((audio, page, home) => audio.downloadEffect(page, home, subject, path.join(sound, file)));
    console.log(`${msg('Alındı', 'Taken')}: ${row.title} (${time(row.seconds)}) → sound/${file}${row.credit ? ` | ${row.credit}` : ''}`);
  },
};

const needs = { search: 1, effects: 1, get: 2, effect: 2 };
try {
  if (!Object.hasOwn(commands, command ?? '') || args.length - 1 < (needs[command] ?? 0)) fail(msg('Kullanım: npm run music -- open | search "<sözcükler>" [--min <saniye>] | get "<kimlik>" "<video klasörü>" | effects "<sözcükler>" | effect "<ad>" "<video klasörü>" | list', 'Usage: npm run music -- open | search "<words>" [--min <seconds>] | get "<id>" "<video folder>" | effects "<words>" | effect "<name>" "<video folder>" | list'));
  await commands[command]();
  process.exit(0);
} catch (error) {
  console.error(error.shown ? error.message : messages[error.reason] ?? `${msg('Ses Kitaplığı açılamadı', 'The Audio Library could not be used')}: ${error.message.split('\n')[0]}`);
  process.exit(1);
}
