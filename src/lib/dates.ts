import { LOCALES, type Lang } from './i18n';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function isYmd(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Returns YYYY-MM-DD in Asia/Kolkata timezone. Never uses toISOString().
 */
export function istToday(at: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(at);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  return `${map.year}-${map.month}-${map.day}`;
}

export function istNowParts(at: Date = new Date()): {
  date: string;
  time: string;
  hours: number;
  minutes: number;
  seconds: number;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(at);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hours = Number(map.hour) % 24;
  const minutes = Number(map.minute);
  const seconds = Number(map.second);
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    time: `${pad2(hours)}:${pad2(minutes)}`,
    hours,
    minutes,
    seconds,
  };
}

export function parseYmdUtc(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDays(ymd: string, days: number): string {
  const dt = parseYmdUtc(ymd);
  dt.setUTCDate(dt.getUTCDate() + days);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(
    dt.getUTCDate()
  )}`;
}

export function diffDays(fromYmd: string, toYmd: string): number {
  const ms = parseYmdUtc(toYmd).getTime() - parseYmdUtc(fromYmd).getTime();
  return Math.round(ms / 86_400_000);
}

export function weekdayIndex(ymd: string): number {
  return parseYmdUtc(ymd).getUTCDay();
}

export function formatDate(
  ymd: string,
  lang: Lang,
  options: Intl.DateTimeFormatOptions
): string {
  const dt = parseYmdUtc(ymd);
  return dt.toLocaleDateString(LOCALES[lang], {
    ...options,
    timeZone: 'UTC',
  });
}

export function formatShortDate(ymd: string, lang: Lang): string {
  return formatDate(ymd, lang, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function formatLongDate(ymd: string, lang: Lang): string {
  return formatDate(ymd, lang, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatTime12(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  const suffix = h < 12 ? 'AM' : 'PM';
  return `${h % 12 || 12}:${pad2(m)} ${suffix}`;
}

export function formatIstClock(at: Date): string {
  const { hours, minutes } = istNowParts(at);
  const suffix = hours < 12 ? 'AM' : 'PM';
  return `${hours % 12 || 12}:${pad2(minutes)} ${suffix}`;
}

export function monthBounds(baseYmd: string, monthOffset: number): {
  year: number;
  month: number; // 0-indexed
  firstDay: string;
  lastDay: string;
  leadingEmpty: number;
  days: string[];
  labelDate: string;
} {
  const [y0, m0] = baseYmd.split('-').map(Number);
  const first = new Date(Date.UTC(y0, m0 - 1 + monthOffset, 1));
  const year = first.getUTCFullYear();
  const month = first.getUTCMonth();
  const last = new Date(Date.UTC(year, month + 1, 0));
  const totalDays = last.getUTCDate();
  const leadingEmpty = first.getUTCDay();
  const days: string[] = [];
  for (let d = 1; d <= totalDays; d++) {
    days.push(`${year}-${pad2(month + 1)}-${pad2(d)}`);
  }
  return {
    year,
    month,
    firstDay: days[0],
    lastDay: days[days.length - 1],
    leadingEmpty,
    days,
    labelDate: days[0],
  };
}
