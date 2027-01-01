import { expect, test } from 'vitest';
import { t } from '../i18n/strings';
import { whyNot } from './whyNot';

test('a TikTok draft has reasons of its own, and an unknown one still says something', () => {
  const s = t().calendar;
  expect(whyNot({ kind: 'tiktok', reason: 'pending' })).toBe(s.whyDraft.pending);
  expect(whyNot({ kind: 'tiktok', reason: 'token' })).not.toBe(whyNot({ kind: 'instagram', reason: 'token' }));
  expect(whyNot({ kind: 'instagram', reason: 'nobody knows' })).toBe(s.why.other);
  expect(whyNot({ kind: 'tiktok', reason: 'toString' })).toBe(s.whyDraft.other);
});
