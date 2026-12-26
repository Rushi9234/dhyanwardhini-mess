import { describe, expect, it } from 'vitest';
import { t, normalizeLang } from '@/lib/i18n';
import {
  istToday,
  addDays,
  diffDays,
  formatTime12,
  isYmd,
  monthBounds,
} from '@/lib/dates';
import { parseIds } from '@/lib/parse-ids';

describe('i18n', () => {
  it('substitutes placeholders in English, Hindi, and Marathi', () => {
    expect(t('en', 'Hi {n}', { n: 'Aarav' })).toBe('Hi Aarav');
    expect(t('hi', 'Hi {n}', { n: 'आरव' })).toBe('नमस्ते आरव');
    expect(t('mr', 'Hi {n}', { n: 'आरव' })).toBe('नमस्कार आरव');
  });

  it('handles dotted keys and falls back to English or key', () => {
    expect(t('en', 'Closed at {t}', { t: '10:30 AM' })).toBe('Closed at 10:30 AM');
    expect(t('hi', 'Wrong password.')).toBe('पासवर्ड गलत है।');
    expect(t('mr', 'Wrong password.')).toBe('पासवर्ड चुकीचा आहे.');
    expect(normalizeLang('invalid')).toBe('en');
  });
});

describe('dates', () => {
  it('computes IST today accurately across UTC midnight boundary', () => {
    // 2026-06-15 19:00 UTC is 2026-06-16 00:30 IST
    const d = new Date(Date.UTC(2026, 5, 15, 19, 0, 0));
    expect(istToday(d)).toBe('2026-06-16');
  });

  it('adds and diffs YYYY-MM-DD dates cleanly', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(diffDays('2026-03-01', '2026-03-05')).toBe(4);
    expect(isYmd('2026-02-29')).toBe(false);
    expect(isYmd('2024-02-29')).toBe(true);
  });

  it('formats 12h time and month bounds', () => {
    expect(formatTime12('10:30')).toBe('10:30 AM');
    expect(formatTime12('17:30')).toBe('5:30 PM');
    const bounds = monthBounds('2026-04-15', 0);
    expect(bounds.firstDay).toBe('2026-04-01');
    expect(bounds.lastDay).toBe('2026-04-30');
    expect(bounds.days).toHaveLength(30);
  });
});

describe('parseIds', () => {
  it('parses lists, ranges, duplicates, and rejects bad tokens', () => {
    const res = parseIds('13, 1, 2, 3, 20-25, 13, 999');
    expect(res.ids).toEqual([13, 1, 2, 3, 20, 21, 22, 23, 24, 25, 999]);
    expect(res.bad).toEqual([]);
  });

  it('rejects reversed ranges, >1000 ranges, and non-numeric tokens', () => {
    const reversed = parseIds('25-20');
    expect(reversed.ids).toEqual([]);
    expect(reversed.bad).toEqual(['25-20']);

    const tooBig = parseIds('1-1001');
    expect(tooBig.ids).toEqual([]);
    expect(tooBig.bad).toEqual(['1-1001']);

    const empty = parseIds('   ,  ');
    expect(empty.ids).toEqual([]);
    expect(empty.bad).toEqual([]);

    const mixed = parseIds('5 abc 10–12');
    expect(mixed.ids).toEqual([5, 10, 11, 12]);
    expect(mixed.bad).toEqual(['abc']);
  });
});
