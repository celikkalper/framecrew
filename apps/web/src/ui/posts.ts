import type { CalendarItem } from '../live/liveConnection';

export type PostGroup = 'next' | 'making' | 'out';

/** What goes out next (soonest first; what needs the user on top), what is being made, and the newest that are out. */
export function postGroups(items: CalendarItem[], most = 6): { id: PostGroup; items: CalendarItem[] }[] {
  const at = (item: CalendarItem) => (item.at ? new Date(item.at).getTime() : Infinity);
  const soonest = (a: CalendarItem, b: CalendarItem) => (at(a) === at(b) ? 0 : at(a) - at(b));
  const failed = (item: CalendarItem) => Number(['notPosted', 'inbox'].includes(item.status));
  const out = items.filter((item) => item.status === 'published').sort((a, b) => soonest(b, a));
  const next = items.filter((item) => ['scheduled', 'notPosted', 'inbox'].includes(item.status)).sort((a, b) => failed(b) - failed(a) || soonest(a, b));
  const making = items.filter((item) => !['published', 'scheduled', 'notPosted', 'inbox'].includes(item.status)).sort(soonest);
  return ([{ id: 'next', items: next }, { id: 'making', items: making }, { id: 'out', items: out }] as const).map((group) => ({ id: group.id, items: group.items.slice(0, most) })).filter((group) => group.items.length > 0);
}
