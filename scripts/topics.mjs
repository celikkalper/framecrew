// What a channel has already published, for whoever looks for a new idea.
//   npm run topics -- "<channel folder>"                      brings published.md up to date (reads from YouTube, changes nothing there)
//   npm run topics -- "<channel folder>" "<title>" ["<title>" ...]   shows the videos nearest to each idea, also those being made or planned
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCalendar } from '../apps/server/src/calendar.js';
import { nearest, readPublished } from '../apps/server/src/publishedVideos.js';
import { refreshChannel } from '../apps/server/src/youtubeStatus.js';
import { msg } from './lang.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [target, ...ideas] = process.argv.slice(2);
const dir = target ? path.resolve(root, target) : null;
if (!dir || !existsSync(dir) || !existsSync(path.join(dir, 'profile.md'))) {
  console.error(msg('Kanal klasörünü ver: npm run topics -- "workspace/channels/<kanal>" ["<başlık>" ...]', 'Give a channel folder: npm run topics -- "workspace/channels/<channel>" ["<title>" ...]'));
  process.exit(1);
}
const slug = path.basename(dir);
const base = path.dirname(dir);
let problem = null;
if (!ideas.length || !readPublished(dir)) problem = (await refreshChannel(slug, { root: base })).error ?? null;
const published = readPublished(dir) ?? [];
if (problem) {
  const why = { notConnected: msg('YouTube bağlı değil', 'YouTube is not connected'), otherChannel: msg('bağlantı başka bir kanala ait', 'the connection belongs to another channel'), noAnswer: msg('YouTube boş cevap verdi, bilinenler olduğu gibi kaldı', 'YouTube gave an empty answer, what was known stays') };
  console.log(msg(`YouTube'dan yenilenemedi (${why[problem] ?? problem}).${published.length ? ' Eldeki liste kullanılıyor.' : ' Yalnızca bu ofiste yapılan videolar biliniyor; kanalda başka video varsa kullanıcıya sor.'}`,
    `Not refreshed from YouTube (${why[problem] ?? problem}).${published.length ? ' Using the list there is.' : ' Only videos made in this office are known; if the channel has others, ask the user.'}`));
}
if (!ideas.length) console.log(published.length ? msg(`${published.length} video: ${path.join(target, 'published.md')}`, `${published.length} videos: ${path.join(target, 'published.md')}`) : msg('Kanalda henüz yayınlanmış video yok.', 'The channel has no published video yet.'));

// What is being made or planned here is taken as well.
const ids = new Set(published.map((video) => video.videoId));
const titles = new Set(published.map((video) => video.title.toLocaleLowerCase()));
const here = readCalendar(base).items.filter((item) => item.channel === slug && !titles.has(item.title.toLocaleLowerCase()) && !ids.has(/[\w-]{11}$/.exec(item.url ?? '')?.[0]))
  .map((item) => ({ title: item.title, date: item.at, here: item.status }));
for (const idea of ideas) {
  // The idea itself may already stand in the plan.
  const found = nearest(idea, [...published, ...here.filter((item) => item.title.toLocaleLowerCase() !== idea.toLocaleLowerCase())]);
  console.log(`\n${idea}`);
  if (!found.length) console.log(msg('  Kelimelerine göre yakın video yok.', '  No video near it by its words.'));
  for (const { video, score } of found) console.log(`  ${score >= 0.6 ? msg('ÇOK YAKIN', 'VERY CLOSE') : msg('yakın', 'near')} %${Math.round(score * 100)}  ${video.title} (${[video.date?.slice(0, 10), video.here].filter(Boolean).join(', ') || '-'})`);
}
if (ideas.length) console.log(msg('\nBu yalnızca kelimeleri karşılaştırır. Aynı konunun başka kelimelerle anlatıldığı videolar için published.md dosyasını oku.', '\nThis compares words only. Read published.md for the same subject told in other words.'));
