// Usage:
//   npm run music -- open                                   opens the music window; the user signs in there once, by hand
//   npm run music -- search "<words>" [--min <seconds>]     tracks of the YouTube Audio Library that need no credit (--credit shows those that do, too)
//   npm run music -- effects "<words>"                      sound effects of the library
//   npm run music -- get "<track id>" "<video folder>"      puts the track into <video folder>/sound/music.mp3 and into workspace/library/music/
//   npm run music -- effect "<name>" "<video folder>" [<file name>]   puts the effect into <video folder>/sound/
//   npm run music -- keep "<video folder>"                   puts the music a video already has into the shared library, with the title and source from its sound.json
//   npm run music -- done                                   this chat needs no more music and effects: closes the music window, unless another chat still works in it
//   npm run music -- list                                   the tracks and effects all channels share (workspace/library/) and the videos that used them
// search and effects show what the office already has first. The window works minimised and stays open until every chat that used it has said it is done, or nobody has used it for ten minutes.
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { msg } from './lang.mjs';

/** The window stays open that long after a command of a chat that never says it is done. */
const unused = Number(process.env.OFFICE_MUSIC_CLOSE_S ?? 600) * 1000;
const root = path.resolve(process.env.OFFICE_ROOT ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const channels = path.join(root, 'workspace', 'channels');
const shared = path.join(root, 'workspace', 'library');
const library = path.join(shared, 'music');
const effectFolder = path.join(shared, 'sfx');
const args = process.argv.slice(2);
const option = (name) => { const at = args.indexOf(name); return at < 0 ? null : args.splice(at, 2)[1]; };
const flag = (name) => { const at = args.indexOf(name); if (at >= 0) args.splice(at, 1); return at >= 0; };
const shortest = Number(option('--min') ?? 0);
const withCredit = flag('--credit');
const [command, subject, target, wantedName] = args;

const listOf = (folder) => path.join(folder, 'tracks.json');
/** What lies in a shared folder; an entry whose file the user deleted is left out. */
const readList = (folder = library) => { try { return JSON.parse(readFileSync(listOf(folder), 'utf8')).filter(({ file }) => existsSync(path.join(folder, file))); } catch { return []; } };
function saveList(tracks, folder = library) {
  mkdirSync(folder, { recursive: true });
  writeFileSync(`${listOf(folder)}.new`, `${JSON.stringify(tracks, null, 2)}\n`);
  renameSync(`${listOf(folder)}.new`, listOf(folder));
}
const used = (track, video) => ({ ...track, usedIn: [...new Set([...track.usedIn, video])] });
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

/** The chats that work in the window and when each last did. FrameCrew Desktop gives every chat its own name; the others count as one. */
const chat = process.env.FRAMECREW_CHAT || 'chat';
const working = ({ readNote }, change = {}) => Object.fromEntries(Object.entries({ ...readNote().working, ...change }).filter(([, at]) => at && Date.now() - at < unused));

/** A process of its own closes the window later: the next command, seconds from now, finds it open. The newest one does it, the ones before it end. */
function closeLater({ note }) {
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), 'close-unused'], { cwd: os.homedir(), detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  note({ used: Date.now(), signin: false, closer: child.pid });
}

/** Opens the window, or takes the open one, and does the work. When nobody is signed in it comes to the front and waits for the user. */
const inLibrary = (work) => alone(async () => {
  const office = await import('../apps/server/src/musicWindow.js');
  const audio = await import('../apps/server/src/audioLibrary.js');
  office.note({ used: Date.now(), working: working(office, { [chat]: Date.now() }) });
  const { page } = await office.openWindow();
  let signin = false;
  try {
    const home = await audio.enter(page);
    if (office.readNote().signin) await office.hideWindow(page);
    return await work(audio, page, home);
  } catch (error) { signin = error.reason === 'signin'; throw error; } finally {
    if (signin) { office.note({ signin }); await office.showWindow(page); } else closeLater(office);
  }
});

const line = ({ id, title, artist, about, seconds, credit, usedIn }) => [id, artist ? `${title} - ${artist}` : title, about, time(seconds), credit && msg('atıf gerekir', 'needs credit'), usedIn.length ? `${msg('kullanıldı', 'used in')}: ${usedIn.join(', ')}` : msg('hiç kullanılmadı', 'not used yet')].filter(Boolean).join(' | ');

function showShared(tracks) {
  if (!tracks.length) return;
  console.log(msg('Ofiste var, bütün kanallar kullanabilir (önce bunlara bak):', 'Already in the office, for every channel (look at these first):'));
  for (const track of tracks) console.log(`  ${line(track)}`);
  console.log(msg('\nSes Kitaplığı:', '\nAudio Library:'));
}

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
    const { libraryUrl, note, openWindow, showWindow } = await import('../apps/server/src/musicWindow.js');
    note({ signin: true });
    const { page } = await openWindow();
    if (!/^https?:/.test(page.url())) await page.goto(libraryUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await showWindow(page);
    console.log(msg('Müzik penceresi açık. YouTube\'a orada kullanıcı kendisi girer.', 'The music window is open. The user signs in to YouTube there.'));
  }),
  done: () => alone(async () => {
    const office = await import('../apps/server/src/musicWindow.js');
    const others = working(office, { [chat]: 0 });
    office.note({ working: others });
    const open = await office.isOpen();
    if (open && Object.keys(others).length) return console.log(msg('Müzik penceresi açık kalıyor: başka bir sohbet kullanıyor.', 'The music window stays open: another chat is using it.'));
    if (open && office.readNote().signin) return console.log(msg('Müzik penceresi açık kalıyor: kullanıcının giriş yapması bekleniyor.', 'The music window stays open: it waits for the user to sign in.'));
    if (open) await office.closeWindow((await office.openWindow()).browser);
    console.log(msg('Müzik penceresi kapandı.', 'The music window is closed.'));
  }),
  /** Not for agents: started by the commands above. It ends with the window, or leaves it to the user who signs in. */
  async 'close-unused'() {
    const { closeWindow, isOpen, openWindow, readNote, note } = await import('../apps/server/src/musicWindow.js');
    const free = () => !readNote().signin && Date.now() - readNote().used > unused;
    const replaced = () => { const { closer = process.pid } = readNote(); return closer !== process.pid; };
    await new Promise((resolve) => setTimeout(resolve, 1000));
    while (await isOpen() && !readNote().signin && !replaced()) {
      await new Promise((resolve) => setTimeout(resolve, Math.min(5000, unused)));
      if (!free()) continue;
      await alone(async () => {
        if (!free() || !await isOpen()) return;
        await closeWindow((await openWindow()).browser);
        // It stays while the user has pages of their own in it: looked at again after the same time.
        note({ used: Date.now() });
      }).catch(() => {});
    }
  },
  list: () => {
    for (const [name, tracks] of [[msg('Müzik', 'Music'), readList()], [msg('Efekt', 'Effects'), readList(effectFolder)]]) {
      console.log(`${name}: ${tracks.length || msg('henüz yok', 'none yet')}`);
      for (const track of tracks) console.log(`  ${line(track)}`);
    }
  },
  async keep() {
    const { sound, video } = soundFolder(subject);
    const file = path.join(sound, 'music.mp3');
    let music;
    try { music = [JSON.parse(readFileSync(path.join(sound, '..', 'sound.json'), 'utf8')).music].flat()[0]; } catch { /* said below */ }
    if (!existsSync(file) || !music?.title || !/audio library/i.test(music.source ?? '')) fail(msg('Bu videoda Ses Kitaplığı kaynaklı, adı sound.json\'da yazan bir müzik yok.', 'This video has no music from the Audio Library whose title stands in sound.json.'));
    await alone(async () => {
      const [title, ...artist] = music.title.split(' - ');
      const kept = `${fileName(music.title)}.mp3`;
      const known = readList().find((track) => track.file === kept);
      if (!known) copyFileSync(file, path.join(library, kept));
      const track = known ?? { id: `file-${fileName(music.title).toLowerCase()}`, title, artist: artist.join(' - '), about: '', bpm: null, seconds: null, licence: music.source, credit: null, file: kept, usedIn: [] };
      saveList([...readList().filter((one) => one.file !== kept), used(track, video)]);
      console.log(`${msg('Ortak klasörde', 'In the shared library')}: ${line(used(track, video))}`);
    });
  },
  search() {
    showShared(readList().filter((track) => track.seconds === null || track.seconds >= shortest));
    return inLibrary(async (audio, page, home) => show(await audio.searchMusic(page, home, subject), readList()));
  },
  effects() {
    showShared(readList(effectFolder));
    return inLibrary(async (audio, page, home) => show((await audio.searchEffects(page, home, subject)).map((row) => ({ ...row, id: null })), []));
  },
  async get() {
    const { sound, video } = soundFolder(target);
    const kept = () => readList().find(({ id }) => id === subject);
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
    await alone(async () => saveList(readList().map((one) => (one.id === subject ? used(one, video) : one))));
    console.log(`${msg('Alındı', 'Taken')}: ${track.title} - ${track.artist} (${time(track.seconds)}) → sound/music.mp3`);
    console.log(`sound.json: "title": ${JSON.stringify(`${track.title} - ${track.artist}`)}, "source": "YouTube Audio Library", "attribution": ${JSON.stringify(track.credit ? [track.credit] : [])}`);
  },
  async effect() {
    const { sound, video } = soundFolder(target);
    const file = `${fileName((wantedName ?? subject).replace(/\.mp3$/i, ''))}.mp3`;
    const kept = () => readList(effectFolder).find(({ title }) => title.toLowerCase() === subject.toLowerCase());
    if (!kept()) await inLibrary(async (audio, page, home) => {
      if (kept()) return;
      const own = `${fileName(subject)}.mp3`;
      mkdirSync(effectFolder, { recursive: true });
      const { title, about, seconds, licence, credit } = await audio.downloadEffect(page, home, subject, path.join(effectFolder, own));
      saveList([...readList(effectFolder), { title, about, seconds, licence, credit, file: own, usedIn: [] }], effectFolder);
    });
    const row = kept();
    copyFileSync(path.join(effectFolder, row.file), path.join(sound, file));
    await alone(async () => saveList(readList(effectFolder).map((one) => (one.title === row.title ? used(one, video) : one)), effectFolder));
    console.log(`${msg('Alındı', 'Taken')}: ${row.title} (${time(row.seconds)}) → sound/${file}${row.credit ? ` | ${row.credit}` : ''}`);
  },
};

const needs = { search: 1, effects: 1, get: 2, effect: 2, keep: 1 };
try {
  if (!Object.hasOwn(commands, command ?? '') || args.length - 1 < (needs[command] ?? 0)) fail(msg('Kullanım: npm run music -- open | search "<sözcükler>" [--min <saniye>] | get "<kimlik>" "<video klasörü>" | effects "<sözcükler>" | effect "<ad>" "<video klasörü>" | keep "<video klasörü>" | done | list', 'Usage: npm run music -- open | search "<words>" [--min <seconds>] | get "<id>" "<video folder>" | effects "<words>" | effect "<name>" "<video folder>" | keep "<video folder>" | done | list'));
  await commands[command]();
  process.exit(0);
} catch (error) {
  console.error(error.shown ? error.message : messages[error.reason] ?? `${msg('Ses Kitaplığı açılamadı', 'The Audio Library could not be used')}: ${error.message.split('\n')[0]}`);
  process.exit(1);
}
