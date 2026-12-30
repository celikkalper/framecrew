// Two notes per channel in the Obsidian vault, to read and to search; written by the office, never read back:
//   <channel>/Statistics.md   the numbers of YouTube, Instagram and TikTok and the videos seen most
//   <channel>/Work.md         the jobs: what the user decided and what each agent reported
// The files behind them are in <channel>/.office (channelData.js). A job that left the office screen keeps its part of Work.md.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { channelData, channelFolders } from './channelData.js';
import { channelName } from './channels.js';

const MARK = 'written-by: framecrew';
export const officeNotes = ['Statistics.md', 'Work.md'];
export const isOfficeNote = (file) => { try { return readFileSync(file, 'utf8').slice(0, 200).includes(MARK); } catch { return false; } };

const texts = {
  tr: {
    statistics: 'İstatistikler', work: 'Yapılan işler', checked: 'Son okuma', best: 'En çok izlenen videolar', month: 'Aylar', posts: 'Instagram gönderileri', decisions: 'Kararların', reports: 'Ajan raporları', approved: 'onaylandı', refused: 'değişiklik istendi', done: 'bitti', open: 'sürüyor', note: 'Notun',
    totals: { subscribers: 'Abone', views: 'İzlenme', videos: 'Video', followers: 'Takipçi' }, video: ['Video', 'Tarih', 'İzlenme', 'Beğeni', 'Yorum'], days: ['Ay', 'İzlenme', 'İzlenme süresi (saat)', 'Kazanılan abone', 'Beğeni', 'Yorum'], post: ['Gönderi', 'Tarih', 'İzlenme', 'Beğeni', 'Yorum'],
    foot: 'Bu notu FrameCrew yazar ve yeniler; burada yapılan değişiklik ofise geçmez.',
  },
  en: {
    statistics: 'Statistics', work: 'Work done', checked: 'Last read', best: 'Videos seen most', month: 'Months', posts: 'Instagram posts', decisions: 'Your decisions', reports: 'Reports of the agents', approved: 'approved', refused: 'changes asked for', done: 'finished', open: 'going on', note: 'Your note',
    totals: { subscribers: 'Subscribers', views: 'Views', videos: 'Videos', followers: 'Followers' }, video: ['Video', 'Date', 'Views', 'Likes', 'Comments'], days: ['Month', 'Views', 'Watch time (hours)', 'Subscribers won', 'Likes', 'Comments'], post: ['Post', 'Date', 'Views', 'Likes', 'Comments'],
    foot: 'FrameCrew writes this note and renews it; changes made here do not reach the office.',
  },
};

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const plain = (text, length = 300) => { const line = String(text ?? '').replace(/[[\]|<>]/g, ' ').replace(/\s+/g, ' ').trim(); return line.length > length ? `${line.slice(0, length - 1)}…` : line; };
const table = (head, rows) => [head, head.map(() => '---'), ...rows].map((cells) => `| ${cells.map((cell) => cell ?? '').join(' | ')} |`).concat('');
const day = (at) => { const date = new Date(at); return Number.isNaN(date.getTime()) ? '' : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; };
const sum = (rows, key) => rows.reduce((total, row) => total + (row[key] ?? 0), 0);
const page = (t, title, name, lines) => ['---', MARK, 'tags: [channel-office]', '---', '', `# ${plain(name)}: ${title}`, '', ...lines, `_${t.foot}_`, ''].join('\n');

function statisticsLines(t, youtube, instagram, tiktok) {
  const totals = (numbers) => Object.entries(t.totals).filter(([key]) => numbers?.[key] !== undefined && numbers[key] !== null).map(([key, label]) => `- ${label}: ${numbers[key]}`);
  const lines = [];
  if (youtube) {
    const months = Map.groupBy((youtube.days ?? []).filter(({ views, minutes }) => views || minutes), ({ date }) => date.slice(0, 7));
    const seen = [...(youtube.videos ?? [])].sort((a, b) => b.views - a.views).slice(0, 25);
    lines.push('## YouTube', '', `${t.checked}: ${day(youtube.checkedAt)}`, '', ...totals(youtube.totals), '',
      ...(months.size ? [`### ${t.month}`, '', ...table(t.days, [...months].map(([month, rows]) => [month, sum(rows, 'views'), Math.round(sum(rows, 'minutes') / 6) / 10, sum(rows, 'gained'), sum(rows, 'likes'), sum(rows, 'comments')]))] : []),
      ...(seen.length ? [`### ${t.best}`, '', ...table(t.video, seen.map((video) => [plain(video.title), day(video.publishedAt), video.views, video.likes, video.comments]))] : []));
  }
  if (instagram) {
    const posts = [...(instagram.posts ?? [])].sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).slice(0, 25);
    lines.push('## Instagram', '', `${t.checked}: ${day(instagram.checkedAt)}`, '', ...totals(instagram.totals), '',
      ...(posts.length ? [`### ${t.posts}`, '', ...table(t.post, posts.map((post) => [plain(post.title, 120), day(post.publishedAt), post.views, post.likes, post.comments]))] : []));
  }
  if (tiktok) {
    const seen = [...(tiktok.videos ?? [])].sort((a, b) => b.views - a.views).slice(0, 25);
    lines.push('## TikTok', '', `${t.checked}: ${day(tiktok.checkedAt)}`, '', ...totals(tiktok.totals), '',
      ...(seen.length ? [`### ${t.best}`, '', ...table(t.video, seen.map((video) => [plain(video.title, 120), day(video.publishedAt), video.views, video.likes, video.comments]))] : []));
  }
  return lines;
}

function jobPart(t, id, events) {
  const start = events.find(({ type }) => type === 'job.started');
  if (!start) return null;
  const title = events.findLast(({ type }) => type === 'job.renamed')?.title ?? start.title;
  const asked = new Map(events.filter(({ type }) => type === 'approval.requested').map(({ approval }) => [approval.id, approval]));
  const decisions = events.filter(({ type, approvalId }) => type === 'approval.decided' && asked.has(approvalId)).map(({ approvalId, decision, at }) => {
    const { title: card, options = [] } = asked.get(approvalId);
    const option = options.find((entry) => entry.id === decision?.optionId);
    const chosen = option ? `: ${plain(option.label ?? option.title ?? option.id, 120)}` : '';
    return `- ${day(at)} · ${plain(card, 160)} → **${decision?.approved ? t.approved : t.refused}**${chosen}${decision?.note ? `. ${t.note}: ${plain(decision.note, 600)}` : ''}`;
  });
  const reports = events.filter(({ type, output }) => type === 'agent.finished' && output).map(({ agentId, output }) => `- **${plain(agentId, 40)}:** ${plain(output, 500)}`);
  return [`## ${plain(title, 160)}`, `<!-- ${id} -->`, '', `${day(start.at)} · ${events.some(({ type }) => type === 'job.finished') ? t.done : t.open}`, '',
    ...(decisions.length ? [`### ${t.decisions}`, '', ...decisions, ''] : []), ...(reports.length ? [`### ${t.reports}`, '', ...reports, ''] : [])].join('\n');
}

const partId = /^<!-- (job-[\w-]+) -->$/m;
function workLines(t, dir, before) {
  const parts = new Map();
  // The heading stands right above the id; whatever is not a job's part is written anew.
  for (const part of before.split(/^(?=## )/m).slice(1)) { const id = part.match(partId)?.[1]; if (id) parts.set(id, `${part.replace(/\n_[^\n]*_\s*$/, '').trimEnd()}\n`); }
  for (const name of existsSync(dir) ? readdirSync(dir).filter((entry) => /^job-[\w-]+\.jsonl$/.test(entry)) : []) {
    const events = readFileSync(path.join(dir, name), 'utf8').split('\n').flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
    const [id, part] = [name.slice(0, -6), jobPart(t, name.slice(0, -6), events)];
    if (!part) continue;
    // Newest first.
    const known = parts.has(id);
    if (known) parts.set(id, part); else { const rest = [...parts]; parts.clear(); parts.set(id, part); for (const [key, value] of rest) parts.set(key, value); }
  }
  return [...parts.values()];
}

/** Writes the notes where something changed. Notes of the user's own with these names are left alone. */
export function writeChannelNotes(channelsDir, target, { language = 'tr' } = {}) {
  const t = texts[language] ?? texts.en;
  for (const slug of channelFolders(channelsDir)) {
    const write = (name, lines) => {
      const file = path.join(target, slug, name);
      if (existsSync(path.join(channelsDir, slug, name)) || (existsSync(file) && !isOfficeNote(file))) return;
      const before = existsSync(file) ? readFileSync(file, 'utf8') : '';
      const content = lines(before);
      if (!content.length) return;
      const text = page(t, name === 'Work.md' ? t.work : t.statistics, channelName(path.join(channelsDir, slug)), content);
      if (text === before) return;
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, text);
    };
    write('Statistics.md', () => statisticsLines(t, ...['statistics.json', 'instagram-statistics.json', 'tiktok-statistics.json'].map((name) => readJson(channelData(channelsDir, slug, name)))));
    write('Work.md', (before) => workLines(t, channelData(channelsDir, slug, 'jobs'), before));
  }
}
