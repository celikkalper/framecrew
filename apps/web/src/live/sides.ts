import { agentsOf, departments } from '../domain/catalog';
import type { OfficeState } from '../domain/officeState';
import type { Department } from '../domain/types';
import type { Command } from '../i18n/strings';
import type { Channel, Social } from './liveJobs';

/** What the user does in this office: asked once in a new one, in workspace/office.config.json. */
export type Work = 'youtube' | 'social' | 'both';
export const works: Work[] = ['youtube', 'social', 'both'];
/** The two tabs of a channel. Instagram and TikTok share one. */
export type Side = 'youtube' | 'social';
export const sideOf = (social: Social): Side => (social === 'youtube' ? 'youtube' : 'social');

/** Where a new channel or profile may go, before there is one. */
export const placesOf = (work: Work | null): Social[] => (work === 'youtube' ? ['youtube'] : work === 'social' ? ['instagram', 'tiktok'] : ['youtube', 'instagram', 'tiktok']);

/** Nobody here has anything to do with YouTube: the screen then says "profile" and leaves YouTube out. */
export const withoutYouTube = (channels: Channel[], work: Work | null): boolean => (channels.length ? work !== 'youtube' && work !== 'both' && channels.every((channel) => !channel.youtube) : work === 'social');

/** What to type on this side of a channel; without a channel only what begins one. */
export function commandsFor(all: Command[], { channel, social, work }: { channel: Channel | null; social: Social; work: Work | null }): Command[] {
  const shared = all.filter(([, , place, when]) => !place && (channel || when !== 'channel'));
  if (!channel) return [...all.filter(([, , place, when]) => place && when === 'start' && placesOf(work).includes(place)), ...shared];
  const own = all.filter(([, , place, when]) => place === social && (when !== 'video' || channel.youtube));
  // What is there mostly needs a new video or post; setting up another one comes last.
  if (social !== 'youtube') own.reverse();
  return [...own.filter(([, , , when]) => when !== 'start'), ...own.filter(([, , , when]) => when === 'start'), ...shared];
}

/** The teams that work for these places, the social media team first on its own side. One that works right now is always there. */
export function teamsFor(places: Social[], office: OfficeState): Department[] {
  const youtube = places.includes('youtube');
  const social = places.some((place) => place !== 'youtube');
  const busy = new Set(Object.entries(office.agents).filter(([, agent]) => agent.status !== 'idle').map(([id]) => id));
  const shown = departments.filter(({ id }) => (id === 'social' ? social : id === 'strategy' ? youtube : true) || agentsOf(id).some((agent) => busy.has(agent.id)));
  return youtube ? shown : [...shown].sort((a, b) => Number(b.id === 'social') - Number(a.id === 'social'));
}
