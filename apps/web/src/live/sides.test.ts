import { describe, expect, it } from 'vitest';
import { createOfficeState } from '../domain/officeState';
import { setLang } from '../i18n/lang';
import { sayProfile, t } from '../i18n/strings';
import type { Channel, Social } from './liveJobs';
import { commandsFor, teamsFor, withoutYouTube, type Work } from './sides';

const channel = (youtube: boolean): Channel => ({ slug: 'a', name: 'A', logo: null, connected: false, videoCount: 0, videos: [], youtube, instagram: { username: null, posts: 0 }, tiktok: null, platforms: [] });
const typed = (own: Channel | null, social: Social, work: Work | null = null) => commandsFor(t().commands, { channel: own, social, work }).map(([command]) => command);

describe('what each user sees', () => {
  it('shows nothing of YouTube to somebody who does social media alone', () => {
    for (const lang of ['tr', 'en'] as const) {
      setLang(lang); sayProfile(true);
      for (const list of [commandsFor(t().commands, { channel: null, social: 'youtube', work: 'social' }), commandsFor(t().commands, { channel: channel(false), social: 'instagram', work: 'social' })]) {
        expect(list.length).toBeGreaterThan(3);
        expect(list.flatMap(([command, meaning]) => [command, meaning]).join(' ')).not.toMatch(/YouTube|kanal|channel|from video|Videodan/i);
      }
      const { channels, pickChannel, newChannelHelp, removeChannel, calendar, statistics } = t();
      expect([channels, pickChannel, newChannelHelp, removeChannel, calendar.noChannels, calendar.allChannels, statistics.allChannels].join(' ')).not.toMatch(/kanal|channel/i);
      sayProfile(false);
    }
    setLang('tr');
  });

  it('begins with what was chosen and keeps the two sides of a channel apart', () => {
    expect(typed(null, 'youtube', 'youtube').slice(0, 2)).toEqual(['Yeni kanal kur', 'Mevcut kanalı bağla']);
    expect(typed(null, 'youtube', 'youtube').join()).not.toMatch(/Instagram|TikTok|Takvimi|Geri al/);
    expect(typed(null, 'youtube', 'both')).toEqual(expect.arrayContaining(['Yeni kanal kur', 'Instagram\'ı kur', 'TikTok\'u kur']));
    expect(typed(channel(true), 'youtube')).toContain('Yeni kanal kur');
    expect(typed(channel(true), 'youtube')[0]).not.toBe('Yeni kanal kur');
    expect(typed(channel(true), 'youtube').join()).not.toMatch(/Instagram|TikTok/);
    const posts = typed(channel(true), 'instagram');
    expect(posts[0]).toBe('Yeni gönderi: <konu>');
    expect(posts).toContain('Videodan Instagram');
    expect(posts.join()).not.toMatch(/TikTok|Yeni video|Yeni kanal/);
  });

  it('shows the teams of the side, and any team that is at work', () => {
    const office = createOfficeState();
    const ids = (places: Social[], now = office) => teamsFor(places, now).map(({ id }) => id);
    expect(ids(['youtube'])).not.toContain('social');
    expect(ids(['tiktok'])[0]).toBe('social');
    expect(ids(['tiktok'])).not.toContain('strategy');
    expect(ids(['youtube', 'instagram'])).toHaveLength(7);
    expect(ids(['youtube'], { ...office, agents: { ...office.agents, copywriter: { status: 'working', runs: [] } } })).toContain('social');
  });

  it('goes by the channels that are there, and before that by the answer', () => {
    expect([withoutYouTube([], null), withoutYouTube([], 'social'), withoutYouTube([], 'both')]).toEqual([false, true, false]);
    expect([withoutYouTube([channel(false)], null), withoutYouTube([channel(false), channel(true)], 'social'), withoutYouTube([channel(false)], 'both')]).toEqual([true, false, false]);
  });
});
