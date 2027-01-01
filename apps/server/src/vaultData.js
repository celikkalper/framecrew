// What the Obsidian vault holds besides the notes (scripts/notes.mjs):
//   Calendar.md          the calendar of all channels, to read; written by the office, never read back
//   <channel>/Statistics.md, Work.md   numbers and decisions, to read (channelNotes.js)
//   <channel>/...json    a copy of the files the calendar and the videos are made of, so a lost office folder can be filled again.
// The office's file always counts: a copy changed in the vault changes nothing here. Connections and what is waiting to be posted stay out.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { readCalendar } from './calendar.js';
import { isPost, videoFolders } from './videoFolders.js';

export const calendarNote = 'Calendar.md';
const MARK = 'written-by: framecrew';
const channelFiles = ['.office/statistics.json', '.office/instagram-statistics.json', '.office/tiktok-statistics.json', '.office/flow-projects.json', 'planned.json', 'schedule.json', 'instagram/schedule.json', 'tiktok/schedule.json', 'palette.json', 'youtube-videos.json'];
const videoFiles = ['publish.json', 'upload.json', 'posted.json', 'marked.json', 'youtube-status.json', 'scenes.json', 'sound.json', 'post.json', 'palette.json', 'ideas.json'];
const hashOf = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

function dataFiles(base) {
  if (!existsSync(base)) return [];
  return readdirSync(base, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).flatMap(({ name }) => {
    const channel = path.join(base, name);
    return [...channelFiles.map((file) => path.join(channel, file)), ...videoFolders(channel).flatMap(({ dir }) => videoFiles.map((file) => path.join(dir, file)))];
  }).filter((file) => existsSync(file)).map((file) => path.relative(base, file).split(path.sep).join('/'));
}

/**
 * A Short that moved into the folder of its long video may have left a second copy in the vault, which would come back as an idea of its own.
 * Files that also lie, letter for letter, in its new place are removed; anything that differs stays.
 */
export function removeMovedCopies(projectDir, vaultDir) {
  if (!existsSync(vaultDir)) return [];
  const removed = [];
  const clear = (old, target) => {
    for (const entry of readdirSync(old, { withFileTypes: true })) {
      const [from, to] = [path.join(old, entry.name), path.join(target, entry.name)];
      if (entry.isDirectory()) clear(from, to);
      else if (existsSync(to) && statSync(to).isFile() && hashOf(from) === hashOf(to)) { rmSync(from); removed.push(path.relative(vaultDir, from).split(path.sep).join('/')); }
    }
    if (!readdirSync(old).length) rmdirSync(old);
  };
  for (const { name: slug } of readdirSync(vaultDir, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))) {
    const videos = path.join(vaultDir, slug, 'videos');
    if (!existsSync(videos)) continue;
    const moved = new Map(videoFolders(path.join(vaultDir, slug)).filter(({ name }) => name.includes('/') && !isPost(name)).map(({ name, dir }) => [path.posix.basename(name), dir]));
    for (const { name } of readdirSync(videos, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
      if (moved.has(name) && !existsSync(path.join(projectDir, slug, 'videos', name))) clear(path.join(videos, name), moved.get(name));
    }
  }
  return removed;
}

/** Copies the data files to the vault, and back only where the office never had them (a new or emptied folder). `state` is the one of the notes. */
export function syncData(projectDir, vaultDir, state = {}, { dryRun = false, settledMs = 0, away = new Set() } = {}) {
  const result = { copiedToVault: [], copiedToProject: [], state: { ...state } };
  const own = dataFiles(projectDir);
  const emptied = own.length === 0;
  const copy = (from, to) => { if (!dryRun) { mkdirSync(path.dirname(to), { recursive: true }); copyFileSync(from, to); } };
  for (const relative of [...new Set([...own, ...dataFiles(vaultDir).filter((file) => !away.has(file.split('/')[0]))])].sort()) {
    const [inProject, inVault] = [path.join(projectDir, relative), path.join(vaultDir, relative)];
    if (existsSync(inProject)) {
      if (settledMs > 0 && Date.now() - statSync(inProject).mtimeMs < settledMs) continue;
      const hash = hashOf(inProject);
      if (!existsSync(inVault) || hashOf(inVault) !== hash) { result.copiedToVault.push(relative); copy(inProject, inVault); }
      if (!dryRun) result.state[relative] = hash;
    } else if (emptied || !state[relative]) {
      result.copiedToProject.push(relative);
      copy(inVault, inProject);
      if (!dryRun) result.state[relative] = hashOf(inVault);
    } else if (relative.endsWith('/marked.json') && existsSync(path.dirname(inProject)) && hashOf(inVault) === state[relative]) {
      // The user took the mark back; the copy would say otherwise.
      if (!dryRun) { rmSync(inVault); delete result.state[relative]; }
    }
  }
  return result;
}

const texts = {
  tr: {
    title: 'Takvim', head: ['Tarih', 'Saat', 'Kanal', 'Video', 'Tür', 'Durum'], none: 'Henüz tarihi olan bir şey yok.', undated: 'Tarihi olmayanlar', rhythm: 'Yayın günleri', planned: 'planlanan',
    foot: 'Bu notu FrameCrew yazar ve her eşitlemede yeniler; burada yapılan değişiklik takvime geçmez.',
    kind: { long: 'Uzun video', shorts: 'Kısa video', instagram: 'Instagram', tiktok: 'TikTok' }, days: { mon: 'Pzt', tue: 'Sal', wed: 'Çar', thu: 'Per', fri: 'Cum', sat: 'Cmt', sun: 'Paz' },
    status: { idea: 'Fikir', production: 'Üretimde', ready: 'Hazır, yüklenmedi', uploaded: 'Gizli, tarihi yok', scheduled: 'Zamanlandı', unconfirmed: 'Günü geçti, doğrulanmadı', published: 'Yayında', unlisted: 'Liste dışı', notPublic: 'Yayına çıkmadı', missing: 'YouTube\'da bulunamadı', notPosted: 'Paylaşılamadı', inbox: 'Taslak TikTok\'ta' },
  },
  en: {
    title: 'Calendar', head: ['Date', 'Time', 'Channel', 'Video', 'Kind', 'State'], none: 'Nothing has a date yet.', undated: 'Without a date', rhythm: 'Publish days', planned: 'planned',
    foot: 'FrameCrew writes this note and renews it with every sync; changes made here do not reach the calendar.',
    kind: { long: 'Long video', shorts: 'Short', instagram: 'Instagram', tiktok: 'TikTok' }, days: { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' },
    status: { idea: 'Idea', production: 'In production', ready: 'Ready, not uploaded', uploaded: 'Private, no date', scheduled: 'Scheduled', unconfirmed: 'Day has passed, not checked', published: 'Public', unlisted: 'Unlisted', notPublic: 'Did not go public', missing: 'Not found on YouTube', notPosted: 'Did not go out', inbox: 'Draft in TikTok' },
  },
};

export const isCalendarNote = (file) => { try { return readFileSync(file, 'utf8').slice(0, 200).includes(MARK); } catch { return false; } };

/** The calendar as a note; months with their videos, times as on this computer's clock. */
export function calendarText(channelsDir, { language = 'tr', now = Date.now(), zone = Intl.DateTimeFormat().resolvedOptions().timeZone } = {}) {
  const t = texts[language] ?? texts.en;
  const locale = language === 'tr' ? 'tr-TR' : 'en-GB';
  const { channels, items } = readCalendar(channelsDir, { now, zone });
  const plain = (text) => String(text).replace(/[[\]|]/g, ' ').replace(/\s+/g, ' ').trim();
  const nameOf = (slug) => plain(channels.find((channel) => channel.slug === slug)?.name ?? slug);
  const format = (at, options) => new Intl.DateTimeFormat(locale, { timeZone: zone, ...options }).format(new Date(at));
  const link = ({ channel, video, title }) => {
    const place = video && (isPost(video) ? `${channel}/${video}` : `${channel}/videos/${video}`);
    const note = place && ['script', 'text', 'publish'].find((name) => existsSync(path.join(channelsDir, place, `${name}.md`)));
    return note ? `[[${place}/${note}\\|${plain(title)}]]` : plain(title);
  };
  const state = (item) => `${t.status[item.status] ?? item.status}${item.tentative && item.status !== 'idea' ? ` (${t.planned})` : ''}`;
  const row = (cells) => `| ${cells.join(' | ')} |`;
  const table = (head, rows) => [row(head), row(head.map(() => '---')), ...rows.map(row), ''];
  const months = new Map();
  for (const item of items.filter(({ at }) => at)) {
    const month = format(item.at, { month: 'long', year: 'numeric' });
    months.set(month, [...(months.get(month) ?? []), [format(item.at, { day: 'numeric', month: 'short', weekday: 'short' }), format(item.at, { hour: '2-digit', minute: '2-digit' }), nameOf(item.channel), link(item), t.kind[item.kind], state(item)]]);
  }
  const undated = items.filter(({ at }) => !at);
  const rhythm = channels.filter(({ schedule }) => schedule);
  return [
    '---', MARK, 'tags: [channel-office]', '---', '', `# ${t.title}`, '',
    ...(months.size ? [...months].flatMap(([month, rows]) => [`## ${month}`, '', ...table(t.head, rows)]) : [t.none, '']),
    ...(undated.length ? [`## ${t.undated}`, '', ...table(t.head.slice(2), undated.map((item) => [nameOf(item.channel), link(item), t.kind[item.kind], state(item)])) ] : []),
    ...(rhythm.length ? [`## ${t.rhythm}`, '', ...rhythm.map(({ slug, schedule }) => `- ${nameOf(slug)}: ${schedule.days.map((day) => t.days[day] ?? day).join(', ')} · ${schedule.time} (${schedule.timezone})`), ''] : []),
    `_${t.foot}_`, '',
  ].join('\n');
}

/** Writes the note when something changed. A note of the user's own with that name is left alone. */
export function writeCalendarNote(channelsDir, target, options) {
  const file = path.join(target, calendarNote);
  if (!existsSync(channelsDir) || (existsSync(file) && !isCalendarNote(file))) return;
  const text = calendarText(channelsDir, options);
  if (existsSync(file) && readFileSync(file, 'utf8') === text) return;
  mkdirSync(target, { recursive: true });
  writeFileSync(file, text);
}
