import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { aboutTrack, creditFor, searchAddress, seconds } from '../src/audioLibrary.js';

const script = fileURLToPath(new URL('../../../scripts/music.mjs', import.meta.url));
const chrome = [process.env.OFFICE_CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((file) => file && existsSync(file));

test('lengths, the search address and the credit of a track', () => {
  assert.deepEqual(['2:31', '1:02:03', '0:00/2:31', ''].map(seconds), [151, 3723, 151, null]);
  const filter = JSON.parse(new URL(searchAddress('https://studio.test/creator_music', 'calm "piano"')).searchParams.get('filter'));
  assert.deepEqual(filter, [{ name: 'LICENSE_TERMS', value: ['NO_COST'] }, { name: 'QUERY', value: 'calm "piano"' }]);
  assert.equal(creditFor({ title: 'A', artist: 'B', licence: 'YouTube Audio Library' }), null);
  assert.match(creditFor({ title: 'A', artist: 'B', licence: 'Creative Commons Attribution 4.0' }), /^A by B .* 4\.0 license\. https:.*by\/4\.0\/$/);
});

test('what a track page says, as Studio writes it in Turkish', () => {
  assert.deepEqual(aboutTrack(['Kitaplığınız', 'Jingle Bells Calm', 'Kevin MacLeod', '0:002:23', '105 BPM', 'Klasik', 'Rahat', 'Atıf yapılmasını gerektiren Creative Commons lisansı, bu parça için otomatik olarak etkinleştirilecek.', 'Creative Commons Attribution 4.0', 'Bu ses parçasını kullanabilirsiniz.', 'Blue Skies', '2:44']), {
    title: 'Jingle Bells Calm', artist: 'Kevin MacLeod', about: 'Klasik, Rahat', bpm: 105, seconds: 143, licence: 'Creative Commons Attribution 4.0',
    credit: 'Jingle Bells Calm by Kevin MacLeod is licensed under a Creative Commons Attribution 4.0 license. https://creativecommons.org/licenses/by/4.0/' });
});

const cell = (text) => `<div role="cell">${text}</div>`;
const row = ({ id, title, artist = '', about, length, licence = 'YouTube Library Licence' }) => `<div role="row">${cell('<b></b>')}${cell(`<div>${id ? `<a href="/channel/UC1/creator_music/track/${id}">${title}</a>` : title}</div><div>${artist}</div>`)}${cell(about)}${cell('90 BPM')}${cell(length)}${cell(`<ytmus-terms-icon>${licence}</ytmus-terms-icon><button id="download-button" onclick="location='/file?${encodeURIComponent(title)}'">x</button>`)}</div>`;
const page = (body) => `<input type="search" placeholder="Studio"><main>${body}</main>`;
const tracks = [{ id: 'aaaaaaaaaaa', title: 'Soft Rain', artist: 'Ada', about: 'Rahat', length: '3:10' }, { id: 'bbbbbbbbbbb', title: 'Credit Me', artist: 'Bo', about: 'Rahat', length: '4:00', licence: 'Creative Commons Attribution 4.0' }, { id: 'ccccccccccc', title: 'Short', artist: 'Cy', about: 'Mutlu', length: '0:40' }];
const effects = [{ title: 'Page Turn Slow', about: 'Foley', length: '0:03' }, { title: 'Page Turn', about: 'Foley', length: '0:02' }];

test('search, take, reuse, effects and errors in a real Chrome with a page like the library', { skip: !chrome && 'no Chrome', timeout: 120_000 }, async (t) => {
  let signedIn = true; const files = [];
  const site = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://x');
    const send = (body) => { response.setHeader('content-type', 'text/html; charset=utf-8'); response.end(body); };
    if (url.pathname === '/file') { files.push(decodeURIComponent(url.search.slice(1))); response.setHeader('content-disposition', 'attachment; filename="x.mp3"'); return response.end(`sound of ${files.at(-1)}`); }
    // Like Studio: signed out, its open pages lead to the sign-in as well.
    if (!signedIn && url.pathname.startsWith('/channel/')) { response.writeHead(302, { location: '/signin' }); return response.end(); }
    if (url.pathname === '/audiolibrary') { response.writeHead(302, { location: signedIn ? '/channel/UC1/creator_music' : '/signin' }); return response.end(); }
    if (url.pathname.endsWith('/search')) return send(page(tracks.map(row).join('')));
    if (url.pathname.endsWith('/sfx')) return send(page(`<input type="search" onkeydown="if(event.key==='Enter')setTimeout(()=>{shown.innerHTML=found.innerHTML},400)"><div id="shown">${row({ title: 'Thunder', about: 'Weather', length: '1:00' })}</div><template id="found">${effects.map(row).join('')}</template>`));
    const track = tracks.find(({ id }) => url.pathname.endsWith(`/track/${id}`));
    if (track) return send(page(`<div>${track.title}</div><div>${track.artist}</div><button id="download-button" onclick="location='/file?${encodeURIComponent(track.title)}'"></button><div>0:00</div><div>${track.length}</div><div>90 BPM</div><div>${track.about}</div><div>${track.licence ?? 'You can use this track in every video, monetised ones too.'}</div>`));
    return send(page('')); 
  });
  await new Promise((resolve) => site.listen(0, '127.0.0.1', resolve));
  const office = mkdtempSync(path.join(os.tmpdir(), 'office-music-'));
  const video = path.join(office, 'workspace', 'channels', 'bread', 'videos', 'one');
  mkdirSync(video, { recursive: true });
  t.after(() => { site.close(); site.closeAllConnections(); rmSync(office, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); });
  const env = { ...process.env, OFFICE_ROOT: office, OFFICE_CHROME: chrome, OFFICE_MUSIC_HEADLESS: '1', OFFICE_MUSIC_CLOSE_S: '10', OFFICE_MUSIC_PORT: String(20000 + (process.pid % 20000)), OFFICE_MUSIC_PROFILE: path.join(office, 'profile'), OFFICE_MUSIC_URL: `http://127.0.0.1:${site.address().port}/audiolibrary` };
  const runAs = (chat, ...args) => new Promise((resolve) => execFile(process.execPath, [script, ...args], { env: { ...env, FRAMECREW_CHAT: chat }, timeout: 60_000 }, (error, out, wrong) => resolve({ ok: !error, text: out + wrong })));
  const run = (...args) => runAs('one', ...args);
  // The id of the running Chrome: the same one means that no command closed it and opened another.
  const running = () => fetch(`http://127.0.0.1:${env.OFFICE_MUSIC_PORT}/json/version`).then((answer) => answer.json()).then((about) => about.webSocketDebuggerUrl, () => null);
  const inVideo = (name) => readFileSync(path.join(video, 'sound', name), 'utf8');

  const found = await run('search', 'calm', '--min', '60');
  assert.match(found.text, /aaaaaaaaaaa \| Soft Rain - Ada \| Rahat \| 90 BPM \| 3:10/);
  assert.doesNotMatch(found.text, /Credit Me|Short/);
  const opened = await running();
  assert.ok(opened, 'the window stays open for the next command');
  const folder = 'workspace/channels/bread/videos/one';
  const [first, second] = await Promise.all([run('get', 'aaaaaaaaaaa', folder), run('get', 'aaaaaaaaaaa', folder)]);
  assert.ok(first.ok && second.ok, first.text + second.text);
  assert.equal(inVideo('music.mp3'), 'sound of Soft Rain');
  assert.deepEqual(files, ['Soft Rain'], 'two chats that ask for the same track get one download');
  assert.ok((await run('get', 'aaaaaaaaaaa', folder)).ok);
  assert.equal(files.length, 1, 'a track in the library is not downloaded again');
  assert.match((await run('get', 'bbbbbbbbbbb', folder)).text, /"attribution": \["Credit Me by Bo /);
  assert.match((await run('list')).text, /Soft Rain - Ada .*bread\/videos\/one/);
  assert.ok((await run('effect', 'Page Turn', folder, 'turn.mp3')).ok);
  assert.equal(inVideo('turn.mp3'), 'sound of Page Turn');
  assert.equal(await running(), opened, 'one window for searches, music and effects');
  // Another channel: what the office has comes first, and an effect it has is not downloaded again.
  const other = path.join(office, 'workspace', 'channels', 'sea', 'videos', 'two');
  mkdirSync(path.join(other, 'sound'), { recursive: true });
  const downloads = files.length;
  assert.ok((await run('effect', 'page turn', 'workspace/channels/sea/videos/two')).ok);
  assert.equal(files.length, downloads);
  const [shared, online] = (await run('search', 'rain')).text.split(/Ses Kitaplığı:|Audio Library:/);
  assert.match(shared, /Soft Rain - Ada .*bread\/videos\/one/);
  assert.match(online, /aaaaaaaaaaa/);
  writeFileSync(path.join(other, 'sound', 'music.mp3'), 'by hand');
  writeFileSync(path.join(other, 'sound.json'), JSON.stringify({ music: { title: 'Dream - The Tides', source: 'Procedural synthesis' } }));
  assert.ok(!(await run('keep', 'workspace/channels/sea/videos/two')).ok, 'music of another source is not shared');
  writeFileSync(path.join(other, 'sound.json'), JSON.stringify({ music: { title: 'Dream - The Tides', source: 'YouTube Audio Library' } }));
  assert.ok((await run('keep', 'workspace/channels/sea/videos/two')).ok);
  assert.ok((await run('get', 'file-dream-the-tides', folder)).ok);
  assert.equal(inVideo('music.mp3'), 'by hand');
  assert.match((await run('list')).text, /Dream - The Tides .*sea\/videos\/two, bread\/videos\/one/);
  for (const args of [['get', 'zzzzzzzzzzz', folder], ['get', 'aaaaaaaaaaa', '../elsewhere'], ['effect', 'Nothing', folder], ['get', '../../x', folder], ['upload']]) assert.equal((await run(...args)).ok, false, args.join(' '));
  // Two chats work in the window: it closes at once when the second one is done as well.
  assert.ok((await runAs('two', 'search', 'calm')).ok);
  assert.ok((await run('search', 'calm')).ok);
  assert.ok((await run('done')).ok);
  assert.ok(await running(), 'the other chat still works');
  assert.ok((await runAs('two', 'done')).ok);
  assert.equal(await running(), null);
  signedIn = false;
  const refused = await run('search', 'calm');
  assert.ok(!refused.ok && /giriş|signed in/i.test(refused.text), refused.text);
  // The window waits for the user to sign in, however long it takes; the next command goes on in it.
  const waiting = await running();
  await new Promise((resolve) => setTimeout(resolve, 16_000));
  assert.equal(await running(), waiting);
  signedIn = true;
  assert.ok((await run('search', 'calm')).ok);
  assert.equal(await running(), waiting);
  // Nobody uses it any more: it closes by itself.
  for (let tries = 0; tries < 60 && await running(); tries += 1) await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal(await running(), null);
});
