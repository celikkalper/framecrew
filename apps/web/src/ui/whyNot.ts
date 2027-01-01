import { t } from '../i18n/strings';
import type { CalendarItem } from '../live/liveConnection';

/** Why the office could not post it to Instagram, or not send it to TikTok. */
export function whyNot(item?: Pick<CalendarItem, 'reason' | 'kind'>): string {
  const s = t().calendar;
  const words: Record<string, string> = item?.kind === 'tiktok' ? s.whyDraft : s.why;
  const reason = item?.reason ?? '';
  return Object.hasOwn(words, reason) ? words[reason]! : words.other!;
}
