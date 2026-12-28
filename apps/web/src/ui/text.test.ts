import { describe, expect, it } from 'vitest';
import { setLang } from '../i18n/lang';
import { lengthText } from './text';

describe('length of a video or sound', () => {
  it('always carries its unit', () => {
    setLang('tr');
    expect(lengthText(1218.9)).toBe('20:19 dk');
    expect(lengthText(0.4)).toBe('1 sn');
    expect(lengthText(59.6)).toBe('1:00 dk');
    expect(lengthText(3661)).toBe('1:01:01 sa');
    setLang('en');
    expect(lengthText(7.9)).toBe('8 s');
    expect(lengthText(425)).toBe('7:05 min');
  });
});
