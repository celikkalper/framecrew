// The opening of a video and what the channel's numbers say about openings.
//   npm run openings -- "<channel folder>"                which kind of opening held viewers best (writes openings.md)
//   npm run openings -- check "<video folder>"            looks at the three openings before the script card
//   npm run openings -- choose "<video folder>" <id>      puts the chosen one into script.md (the office does this by itself on the card)
//   npm run openings -- note "<video folder>" <type>      the kind of opening of an older video
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkOpenings, chooseOpening, lastOpenings, noteOpening, openedVideos, openingTypes, writeOpenings } from '../apps/server/src/openings.js';
import { channelOfVideo, videoFolders } from '../apps/server/src/videoFolders.js';
import { msg } from './lang.mjs';

const channels = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'workspace', 'channels');
const fail = (text) => { console.error(text); process.exit(1); };
const args = process.argv.slice(2);
const command = ['check', 'choose', 'note'].includes(args[0]) ? args.shift() : 'results';
const [target, value] = args;
const dir = target ? path.resolve(target) : null;
if (!dir || !dir.startsWith(channels + path.sep) || !existsSync(dir)) fail(msg('workspace/channels altında bir klasör ver: npm run openings -- ["check"|"choose"|"note"] "<klasör>"', 'Give a folder under workspace/channels: npm run openings -- ["check"|"choose"|"note"] "<folder>"'));

if (command === 'results') {
  const slug = path.relative(channels, dir).split(path.sep)[0];
  console.log(writeOpenings(channels, slug, msg('tr', 'en')));
  const noted = new Set(openedVideos(path.join(channels, slug)).map(({ name }) => name));
  const open = videoFolders(path.join(channels, slug)).filter((video) => !noted.has(video.name) && ['upload.json', 'posted.json', 'marked.json'].some((name) => existsSync(path.join(video.dir, name))) && existsSync(path.join(video.dir, 'script.md')));
  if (open.length) console.log(msg(`Açılış türü yazılmamış yayınlar (npm run openings -- note "<video klasörü>" ${Object.keys(openingTypes).join('|')}):`, `Published without a noted kind (npm run openings -- note "<video folder>" ${Object.keys(openingTypes).join('|')}):`) + open.map(({ name }) => `\n  ${name}`).join(''));
} else if (command === 'check') {
  const channelDir = channelOfVideo(dir);
  const last = lastOpenings(channelDir, dir).map(({ name, type }) => `${name}: ${type}`).join(', ');
  const why = {
    count: msg(`openings.json içinde üç geçerli seçenek olmalı (id, type, text, reason). Türler: ${Object.keys(openingTypes).join(', ')}`, `openings.json needs three valid options (id, type, text, reason). Types: ${Object.keys(openingTypes).join(', ')}`),
    sameType: msg('Üç açılış üç ayrı türden olmalı.', 'The three openings must be of three different types.'),
    notInScript: msg('İlk seçeneğin metni script.md içinde kelimesi kelimesine durmuyor.', 'The text of the first option does not stand in script.md word for word.'),
    usedLately: msg(`Bir tür son üç videoda kullanılmış (${last}). Kanalda türü style.md ya da memory.md sabitliyorsa sorun değil.`, `A type was used in the last three videos (${last}). Fine when style.md or memory.md fixes the type for the channel.`),
  };
  const found = checkOpenings(channelDir, dir);
  console.log(found.length ? found.map((code) => `- ${why[code]}`).join('\n') : msg('Açılışlar uygun.', 'The openings are fine.'));
  if (found.some((code) => code !== 'usedLately')) process.exitCode = 1;
} else if (command === 'choose') {
  const result = chooseOpening(dir, value);
  if (!result) fail(msg(`openings.json içinde böyle bir seçenek yok: ${value ?? '-'}`, `No such option in openings.json: ${value ?? '-'}`));
  console.log({ same: msg('Bu açılış zaten senaryoda.', 'This opening already stands in the script.'), changed: msg('script.md değiştirildi.', 'script.md was changed.'), byHand: msg('Seçim yazıldı, ama eski açılış script.md içinde bulunamadı: elle değiştir.', 'The choice is noted, but the old opening was not found in script.md: change it by hand.') }[result]);
} else {
  if (!noteOpening(dir, value)) fail(msg(`Tür şunlardan biri olmalı: ${Object.keys(openingTypes).join(', ')}`, `The type must be one of: ${Object.keys(openingTypes).join(', ')}`));
  console.log(msg('Yazıldı.', 'Noted.'));
}
