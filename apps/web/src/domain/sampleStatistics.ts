import { pick as L } from '../i18n/lang';
import { sampleCalendar } from './sampleChannels';
import type { InstagramAccount, InstagramDay, InstagramPost } from './instagramStatistics';
import type { TikTokAccount } from './tiktokStatistics';
import { shiftDay, type BestVideo, type DayNumbers, type Period, type Statistics, type VideoNumbers } from './statistics';

const sizes: Record<string, { views: number; subscribers: number; growth: number; percentage: number; rpm: number }> = {
  'bread-lab': { views: 620, subscribers: 4180, growth: 1.35, percentage: 47, rpm: 4.2 }, 'night-trains': { views: 940, subscribers: 7320, growth: 1.1, percentage: 43, rpm: 5.6 }, 'old-maps': { views: 310, subscribers: 1650, growth: 0.88, percentage: 38, rpm: 0 },
};

/** Older videos, so the demo can show what "3x" means: [title, days ago, views]. */
const older = (): Record<string, [string, number, number][]> => ({
  'bread-lab': [[L('Hamur neden dinlendirilir?', 'Why does dough need rest?'), 16, 3900], [L('Eski usul maya nasıl tutulur?', 'How was yeast kept in the past?'), 23, 4600], [L('Bir ekmeğin 24 saati', '24 hours in the life of a loaf'), 30, 4100], [L('Taş fırın neden farklı?', 'What makes a stone oven different?'), 37, 2100]],
  'night-trains': [[L('Rayların sesi nereden gelir?', 'Where does the sound of the rails come from?'), 12, 9800], [L('Kompartımanda uyumak', 'Sleeping in a compartment'), 19, 7600], [L('Son buharlı gece treni', 'The last steam night train'), 26, 17400], [L('Gece makinisti ne görür?', 'What does a night driver see?'), 33, 8200], [L('Unutulan istasyon', 'The forgotten station'), 40, 3500]],
  'old-maps': [[L('Harita nasıl kopyalanırdı?', 'How were maps copied?'), 13, 2900], [L('Pusula gülü neden süslü?', 'Why is the compass rose so ornate?'), 20, 2600], [L('Kâğıttan önce haritalar', 'Maps before paper'), 27, 3100], [L('Yanlış çizilen kıta', 'The continent drawn wrong'), 34, 6900]],
});

const accounts: Record<string, { username: string; followers: number; views: number; posts: [string, InstagramPost['kind'], number, number][] }> = {
  'bread-lab': { username: 'bread.lab', followers: 2360, views: 540, posts: [[L('Ekşi mayanın ilk 24 saati', 'The first 24 hours of a sourdough starter'), 'reel', 3, 8400], [L('Hamur neden çöker? 5 işaret', 'Why dough collapses: 5 signs'), 'carousel', 6, 3100], [L('Fırına girmeden önceki son kesik', 'The last cut before the oven'), 'reel', 11, 5200], [L('Un torbası nasıl okunur?', 'How to read a bag of flour'), 'image', 17, 1250]] },
  'old-maps': { username: 'old.maps', followers: 84, views: 70, posts: [[L('Haritanın kenarındaki canavarlar', 'The monsters at the edge of the map'), 'carousel', 5, 640]] },
};

function sampleInstagram(slug: string, end: string, checkedAt: string): Omit<InstagramAccount, 'slug' | 'name'> | null {
  const account = accounts[slug];
  if (!account) return null;
  const days = Array.from({ length: 180 }, (_, index): InstagramDay => {
    const views = Math.round(account.views * (1 + 0.25 * Math.sin(index * 0.8) + 0.15 * Math.sin(index * 0.19)) * 1.25 ** ((index - 90) / 60));
    return { date: shiftDay(end, index - 179), views, reach: Math.round(views * 0.7), interactions: Math.round(views * 0.08), visits: Math.round(views * 0.03), ...(account.followers >= 100 && index > 151 ? { gained: Math.round(views / 60) } : {}) };
  });
  const reached = (from: number, to: number) => Math.round(days.slice(from, to).reduce((all, day) => all + day.reach!, 0) * 0.62);
  return { connected: true, username: account.username, numbers: {
    checkedAt, state: 'ok', totals: { followers: account.followers, posts: 12 + account.posts.length }, snapshots: Array.from({ length: 9 }, (_, index) => ({ date: shiftDay(end, index - 8), followers: account.followers - 8 + index })), days,
    reach: { 7: { now: reached(173, 180), before: reached(166, 173) }, 28: { now: reached(152, 180), before: reached(124, 152) } },
    posts: account.posts.map(([title, kind, back, views], index) => ({ id: `${slug}-post-${index}`, title, url: null, publishedAt: `${shiftDay(end, -back)}T16:00:00Z`, kind, likes: Math.round(views / 19), comments: Math.round(views / 260), views, reach: Math.round(views * 0.78), saved: Math.round(views / 55), shares: Math.round(views / 90), interactions: Math.round(views / 13), ...(kind === 'reel' ? { seconds: 7.4 + index } : {}) })),
    stories: account.followers < 100 ? [] : [{ id: `${slug}-story-1`, title: L('Yeni video çıktı', 'The new video is out'), url: null, publishedAt: `${shiftDay(end, 0)}T09:00:00Z`, views: 310, reach: 274, replies: 4, shares: 6 }, { id: `${slug}-story-2`, title: L('Hangisini pişirelim?', 'Which one shall we bake?'), url: null, publishedAt: `${shiftDay(end, -2)}T18:00:00Z`, views: 268, reach: 240, replies: 11, shares: 2 }],
  } };
}

const tiktoks: Record<string, { username: string; followers: number; views: number; videos: [string, number, number][] }> = {
  'bread-lab': { username: 'breadlab', followers: 5120, views: 2900, videos: [[L('Ekmeği buzdolabına koyma', 'Keep bread out of the fridge'), 2, 41200], [L('Hamuru parmağınla dene', 'Test the dough with a finger'), 8, 18900], [L('Kabuk neden çatlar?', 'Why does the crust crack?'), 15, 73400], [L('Un ile suyun ilk dakikası', 'The first minute of flour and water'), 24, 9600]] },
};
/** The office has looked for 60 days: enough to compare 7 and 28 days. */
function sampleTikTok(slug: string, end: string, checkedAt: string): Omit<TikTokAccount, 'slug' | 'name'> | null {
  const account = tiktoks[slug];
  if (!account) return null;
  const days = Array.from({ length: 60 }, (_, index) => { const views = Math.round(account.views * (1 + 0.4 * Math.sin(index * 0.7) + 0.2 * Math.sin(index * 0.21)) * 1.3 ** ((index - 30) / 30)); return { date: shiftDay(end, index - 59), views, likes: Math.round(views / 14), comments: Math.round(views / 310), shares: Math.round(views / 120) }; });
  const videos = account.videos.map(([title, back, views], index) => ({ id: `${slug}-tiktok-${index}`, title, url: null, publishedAt: `${shiftDay(end, -back)}T17:00:00Z`, length: 24 + index * 7, views, likes: Math.round(views / 13), comments: Math.round(views / 280), shares: Math.round(views / 110) }));
  return { connected: true, username: account.username, numbers: { checkedAt, state: 'ok', name: account.username, totals: { followers: account.followers, likes: 21400, videos: 9 + videos.length }, snapshots: [{ date: shiftDay(end, -60), followers: account.followers - 60 * 11 }, ...days.map(({ date }, index) => ({ date, followers: account.followers - (59 - index) * 11 }))], days, videos } };
}

/** Made-up numbers for the demo on the website; the same at every visit. */
export function sampleStatistics(now = new Date()): Statistics {
  const { channels, items } = sampleCalendar(now);
  const end = shiftDay(now.toISOString().slice(0, 10), -2);
  return { channels: channels.map(({ slug, name, logo }, order) => {
    const size = sizes[slug]!;
    const days = Array.from({ length: 180 }, (_, index): DayNumbers => {
      const wave = 1 + 0.18 * Math.sin((index + order * 2) * 0.9) + 0.12 * Math.sin(index * 0.23 + order) + (index % 7 === order + 2 ? 0.35 : 0);
      const views = Math.round(size.views * wave * size.growth ** ((index - 90) / 60));
      return { date: shiftDay(end, index - 179), views, minutes: Math.round(views * 4.6), percentage: size.percentage, gained: Math.round(views / 85), lost: Math.round(views / 420), likes: Math.round(views / 23), comments: Math.round(views / 200), ...(size.rpm && index < 179 ? { revenue: Math.round(views * size.rpm / 10) / 100 } : {}) };
    });
    const videos = items.filter((item) => item.channel === slug && item.status === 'published' && item.views !== null).map((item): VideoNumbers => ({ id: item.id.replace(/\W+/g, '-'), title: item.title, publishedAt: item.at, short: item.short, views: item.views!, likes: Math.round(item.views! / 22), comments: Math.round(item.views! / 190) }));
    older()[slug]!.forEach(([title, back, views], index) => videos.push({ id: `${slug}-older-${index}`, title, publishedAt: `${shiftDay(end, -back)}T15:00:00Z`, short: false, views, likes: Math.round(views / 24), comments: Math.round(views / 210) }));
    const best = Object.fromEntries(([7, 28, 90] as Period[]).map((period) => [period, videos.map((video): BestVideo => { const views = Math.round(video.views * ({ 7: 0.2, 28: 0.7, 90: 1 }[period]) * (Date.parse(video.publishedAt!) < now.getTime() - 10 * 86_400_000 ? 0.4 : 1)); return { id: video.id, views, minutes: 0, percentage: size.percentage + (video.short ? 30 : 4), gained: 0, ...(size.rpm ? { revenue: views * size.rpm / 1000 } : {}) }; })]));
    const total = days.reduce((sum, day) => sum + day.views, 0);
    const checkedAt = new Date(now.getTime() - 20 * 60_000).toISOString();
    return { slug, name, logo, connected: true, instagram: sampleInstagram(slug, end, checkedAt), tiktok: sampleTikTok(slug, end, checkedAt), numbers: { checkedAt, analytics: 'ok', revenue: size.rpm ? 'ok' : 'notMonetized', totals: { subscribers: size.subscribers, views: total, videos: 12 + order * 5 }, snapshots: [], days, best, videos } };
  }) };
}

// Kept in the page: the demo must not ask a server.
export const sampleStatisticsSource = { load: () => Promise.resolve(sampleStatistics()), refresh: () => Promise.resolve({ results: [] as { channel: string; error?: string }[], statistics: sampleStatistics() }) };
