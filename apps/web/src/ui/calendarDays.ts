import type { CalendarData, CalendarItem, CalendarNotice, VideoKind } from '../live/liveConnection';

export const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** The days of a month in whole weeks from Monday, with the neighbouring months' days that fill the first and last week. */
export function monthDays(year: number, month: number): Date[] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const count = Math.ceil((lead + new Date(year, month + 1, 0).getDate()) / 7) * 7;
  return Array.from({ length: count }, (_, index) => new Date(year, month, 1 - lead + index));
}

/** The week of a day, from Monday. */
export const weekDays = (day: Date): Date[] => Array.from({ length: 7 }, (_, index) => new Date(day.getFullYear(), day.getMonth(), day.getDate() - ((day.getDay() + 6) % 7) + index));

export type CalendarSpan = 'month' | 'week' | 'day' | 'list';
/** The day to look from after a press on the arrows; the list goes by months. */
export function moved(day: Date, span: CalendarSpan, step: number): Date {
  return span === 'month' || span === 'list' ? new Date(day.getFullYear(), day.getMonth() + step, 1) : new Date(day.getFullYear(), day.getMonth(), day.getDate() + step * (span === 'week' ? 7 : 1));
}

export interface DayEntry { at: string; channel: string; item: CalendarItem | null }

export const kindOf = (item: Pick<CalendarItem, 'kind' | 'short'>): VideoKind => item.kind ?? (item.short ? 'shorts' : 'long');

/** What happens on each day (in the viewer's own time zone); a null item is a free publish day. */
export function entriesByDay(data: CalendarData, hidden: ReadonlySet<string>, off: ReadonlySet<VideoKind> = new Set()): Map<string, DayEntry[]> {
  const entries: DayEntry[] = [
    ...data.items.filter((item) => item.at && !off.has(kindOf(item))).map((item) => ({ at: item.at!, channel: item.channel, item })),
    ...(off.has('long') ? [] : data.slots).map((slot) => ({ ...slot, item: null })), // the free days are for long videos
  ].filter((entry) => !hidden.has(entry.channel)).sort((a, b) => a.at.localeCompare(b.at));
  const days = new Map<string, DayEntry[]>();
  for (const entry of entries) {
    const key = dayKey(new Date(entry.at));
    days.set(key, [...(days.get(key) ?? []), entry]);
  }
  return days;
}

const urgency: CalendarNotice['kind'][] = ['notPosted', 'inbox', 'soon', 'overdue', 'notPublic', 'missing'];
const order: CalendarNotice['kind'][] = ['reconnect', 'clash', 'unconfirmed', 'emptySlot', 'noRhythm'];

/** Videos that need an action now, one by one and the nearest first; the rest gathered so that a sentence
 * is not repeated for every channel. Videos without a date are not here: they have a list of their own. */
export function groupNotices(notices: CalendarNotice[]): { urgent: CalendarNotice[]; groups: { kind: CalendarNotice['kind']; notices: CalendarNotice[] }[] } {
  return {
    urgent: notices.filter((notice) => urgency.includes(notice.kind)).sort((a, b) => urgency.indexOf(a.kind) - urgency.indexOf(b.kind) || (a.at ?? '').localeCompare(b.at ?? '')),
    groups: order.map((kind) => ({ kind, notices: notices.filter((notice) => notice.kind === kind) })).filter((group) => group.notices.length > 0),
  };
}
