import { pick as L } from '../i18n/lang';
import { sampleCalendar } from './sampleChannels';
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
    return { slug, name, logo, connected: true, numbers: { checkedAt: new Date(now.getTime() - 20 * 60_000).toISOString(), analytics: 'ok', revenue: size.rpm ? 'ok' : 'notMonetized', totals: { subscribers: size.subscribers, views: total, videos: 12 + order * 5 }, snapshots: [], days, best, videos } };
  }) };
}

// Kept in the page: the demo must not ask a server.
export const sampleStatisticsSource = { load: () => Promise.resolve(sampleStatistics()), refresh: () => Promise.resolve({ results: [] as { channel: string; error?: string }[], statistics: sampleStatistics() }) };
