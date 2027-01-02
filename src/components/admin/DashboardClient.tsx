'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AdminShell } from './AdminShell';
import { GuestMealsCard, type GuestMealViewRow } from './GuestMealsCard';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/Segmented';
import { useToast } from '@/components/ui/Toast';
import {
  addDays,
  formatDate,
  formatShortDate,
  formatTime12,
} from '@/lib/dates';
import { t, type Lang } from '@/lib/i18n';
import type { DashboardData } from '@/server/reports';
import {
  downloadDayCsvAction,
  downloadLocalBackupAction,
  downloadMembersFeesCsvAction,
  downloadMonthlyCsvAction,
  pushBackupToDriveAction,
} from '@/app/admin/actions';

const WEEKDAY_KEYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export interface OverdueStudentAlert {
  id: number;
  name: string;
  pending: number;
  dueDate: string;
  daysOverdue: number;
}

export function DashboardClient({
  lang,
  data,
  guestMeals = [],
  overdueStudents = [],
}: {
  lang: Lang;
  data: DashboardData;
  guestMeals?: GuestMealViewRow[];
  overdueStudents?: OverdueStudentAlert[];
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [exportMonth, setExportMonth] = useState(data.today.slice(0, 7));
  const [backingUpDrive, setBackingUpDrive] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        router.refresh();
      }
    }, 60_000);
    return () => clearInterval(id);
  }, [router]);

  const navigate = (date: string, days: 7 | 14 | 30 = data.daysRange) => {
    router.push(`/admin?d=${date}&days=${days}`);
  };

  const handleDownloadCsv = async () => {
    const res = await downloadDayCsvAction(data.selectedDate);
    if (!res.ok) return;
    triggerDownload(res.csv, `mess-${data.selectedDate}.csv`, 'text/csv;charset=utf-8;');
  };

  const handleDownloadMonthlyCsv = async () => {
    const res = await downloadMonthlyCsvAction(exportMonth);
    if (!res.ok) return;
    triggerDownload(res.csv, `mess-monthly-${exportMonth}.csv`, 'text/csv;charset=utf-8;');
  };

  const handleDownloadMembersFeesCsv = async () => {
    const res = await downloadMembersFeesCsvAction();
    if (!res.ok) return;
    triggerDownload(res.csv, `mess-members-fees-${data.today}.csv`, 'text/csv;charset=utf-8;');
  };

  const handleDownloadBackup = async () => {
    const res = await downloadLocalBackupAction();
    if (!res.ok) return;
    triggerDownload(res.json, `mess-backup-${data.today}.json`, 'application/json;charset=utf-8;');
  };

  const handleDriveBackup = async () => {
    setBackingUpDrive(true);
    try {
      const res = await pushBackupToDriveAction();
      if (res.ok) {
        showToast(t(lang, 'Backup sent to Google Drive.'));
      } else if (res.reason === 'NOT_CONFIGURED') {
        showToast(t(lang, 'Set ADMIN_DRIVE_WEBHOOK_URL in env to enable Drive auto-backup.'));
      } else {
        showToast(t(lang, 'Google Drive backup failed. Download local JSON instead.'));
      }
    } finally {
      setBackingUpDrive(false);
    }
  };

  const handleCopyReport = async () => {
    const text = [
      `${formatShortDate(data.selectedDate, lang)}`,
      `${t(lang, 'Lunch')}: ${data.dayLunch.present} ${t(lang, 'present')}, ${data.dayLunch.absent} ${t(lang, 'absent')}`,
      `${t(lang, 'Dinner')}: ${data.dayDinner.present} ${t(lang, 'present')}, ${data.dayDinner.absent} ${t(lang, 'absent')}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast(t(lang, 'Copied. Paste it into Excel or Google Sheets.'));
    } catch {
      showToast(t(lang, 'Copying is blocked in this view.'));
    }
  };

  const chartData = data.chartDays.map((c) => ({
    date: c.date,
    label: formatDate(c.date, lang, { day: 'numeric', month: 'short' }),
    lunch: c.lunchAbsent,
    dinner: c.dinnerAbsent,
    closed: c.closedLunch && c.closedDinner,
  }));

  const maxWeekdayAvg = Math.max(
    1,
    ...data.weekdayAverages.map((w) => w.avgAbsent)
  );

  const mealCards = [
    {
      key: 'lunch' as const,
      title: t(lang, 'Lunch'),
      row: data.dayLunch,
      open: data.lunchOpen,
      deadline: data.lunchDeadline,
      absentees: data.lunchAbsentees,
    },
    {
      key: 'dinner' as const,
      title: t(lang, 'Dinner'),
      row: data.dayDinner,
      open: data.dinnerOpen,
      deadline: data.dinnerDeadline,
      absentees: data.dinnerAbsentees,
    },
  ];

  return (
    <AdminShell lang={lang}>
      <div className="flex items-center justify-between gap-2.5 flex-wrap">
        <h1 className="wide-h1 w-full sm:w-auto">
          {data.selectedDate === data.today
            ? t(lang, 'Today')
            : formatShortDate(data.selectedDate, lang)}
        </h1>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            aria-label={t(lang, 'Previous day')}
            onClick={() => navigate(addDays(data.selectedDate, -1))}
          >
            ◀
          </Button>
          <input
            type="date"
            aria-label={t(lang, 'Date')}
            value={data.selectedDate}
            onChange={(e) => {
              if (e.target.value) navigate(e.target.value);
            }}
            className="min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px] w-auto"
          />
          <Button
            aria-label={t(lang, 'Next day')}
            onClick={() => navigate(addDays(data.selectedDate, 1))}
          >
            ▶
          </Button>
        </div>
      </div>

      {overdueStudents.length > 0 && (
        <Card className="border-2 border-[var(--red)] bg-[var(--redbg)] grid gap-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="text-[var(--red)] text-[18px] font-bold">
              {t(lang, 'Mess month over / fee due ({n})', { n: overdueStudents.length })}
            </h2>
            <Link
              href="/admin/members?filter=pending"
              className="text-[14px] font-bold text-[var(--red)] underline"
            >
              {t(lang, 'View pending list')} →
            </Link>
          </div>
          <p className="text-[14px] text-[var(--ink)]">
            {overdueStudents
              .slice(0, 5)
              .map((s) =>
                s.daysOverdue > 0
                  ? `${s.name} (#${s.id}, ₹${s.pending}, ${s.daysOverdue}d overdue)`
                  : `${s.name} (#${s.id}, ₹${s.pending}, due today)`
              )
              .join(' · ')}
            {overdueStudents.length > 5 ? ` · +${overdueStudents.length - 5} more` : ''}
          </p>
        </Card>
      )}

      <div className="grid grid-cols-1 min-[640px]:grid-cols-2 gap-[18px]">
        {mealCards.map((mc) => {
          const pct =
            mc.row.total > 0
              ? Math.round((mc.row.present / mc.row.total) * 100)
              : 100;
          const statusLabel = mc.row.closed
            ? t(lang, 'Closed')
            : data.selectedDate < data.today ||
              (data.selectedDate === data.today && !mc.open)
            ? t(lang, 'Final count')
            : data.selectedDate === data.today
            ? t(lang, 'Open until {t}', { t: formatTime12(mc.deadline) })
            : t(lang, 'Count so far');

          return (
            <Card key={mc.key} className="grid gap-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2>{mc.title}</h2>
                <span className="tag">{statusLabel}</span>
              </div>

              {mc.row.closed ? (
                <p className="text-[var(--soft)]">{t(lang, 'No meal on this day.')}</p>
              ) : (
                <>
                  <div className="flex items-baseline justify-between gap-3 flex-wrap">
                    <div>
                      <span className="num text-[56px] min-[640px]:text-[64px] font-bold leading-[0.95]">
                        {mc.row.present}
                      </span>{' '}
                      <span className="text-[var(--soft)] font-medium">
                        {t(lang, 'present')}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="num text-[28px] font-bold text-[var(--red)]">
                        {mc.row.absent}
                      </span>{' '}
                      <span className="text-[var(--red)] font-medium">
                        {t(lang, 'absent')}
                      </span>
                      <div className="text-[14px] text-[var(--soft)]">
                        {t(lang, 'of {n} students', { n: mc.row.total })}
                      </div>
                    </div>
                  </div>

                  <div className="h-[14px] rounded-[7px] bg-[var(--red)] overflow-hidden">
                    <b
                      className="block h-full bg-[var(--sun)]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {mc.absentees.length === 0 ? (
                    <p className="text-[var(--soft)] text-[15px]">
                      {t(lang, 'Nobody is absent.')}
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {mc.absentees.map((s) => (
                        <span
                          key={s.id}
                          className="bg-[var(--redbg)] text-[var(--red)] rounded-[8px] px-2.5 py-0.5 font-medium text-[14px]"
                        >
                          {s.id} {s.name}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}
            </Card>
          );
        })}
      </div>

      <Card className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h2>
            {t(lang, 'Cook for tomorrow, {d}', {
              d: formatShortDate(data.tomorrow, lang),
            })}
          </h2>
          <p className="text-[var(--soft)] mt-1">
            {t(lang, 'Lunch')}:{' '}
            <strong className="text-[var(--ink)]">{data.tomorrowLunch.present}</strong>{' '}
            · {t(lang, 'Dinner')}:{' '}
            <strong className="text-[var(--ink)]">{data.tomorrowDinner.present}</strong>{' '}
            ({t(lang, 'expected so far')})
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          <Button className="w-full sm:w-auto" onClick={handleCopyReport}>
            {t(
              lang,
              data.selectedDate === data.today
                ? "Copy today's report"
                : "Copy this day's report"
            )}
          </Button>
          <Button className="w-full sm:w-auto" variant="primary" onClick={handleDownloadCsv}>
            {t(lang, 'Download CSV')}
          </Button>
        </div>
      </Card>

      {!data.hasData ? (
        <Card className="text-center py-8">
          <p className="text-[var(--soft)]">
            {t(
              lang,
              'Not enough data yet. Counts will appear once attendance starts.'
            )}
          </p>
        </Card>
      ) : (
        <>
          <Card className="grid gap-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div>
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[18px]">
                    <span className="w-3 h-3 rounded-[3px] bg-[var(--lunch)] inline-block" />
                    {t(lang, 'Lunch absentees')}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-bold text-[18px]">
                    <span className="w-3 h-3 rounded-[3px] bg-[var(--dinner)] inline-block" />
                    {t(lang, 'Dinner absentees')}
                  </span>
                </div>
                <p className="text-[var(--soft)] text-[14px] mt-0.5">
                  {t(lang, 'Tap a day to open it above.')}
                </p>
              </div>
              <div className="w-full sm:w-[270px]">
                <Segmented
                  ariaLabel={t(lang, 'Period')}
                  value={data.daysRange}
                  onChange={(days) => navigate(data.selectedDate, days)}
                  options={[
                    { value: 7, label: t(lang, '7 days') },
                    { value: 14, label: t(lang, '14 days') },
                    { value: 30, label: t(lang, '30 days') },
                  ]}
                />
              </div>
            </div>

            <div className="w-full h-[220px] min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                  onClick={(state) => {
                    const idx = state?.activeTooltipIndex;
                    if (typeof idx === 'number' && chartData[idx]) {
                      navigate(chartData[idx].date);
                    }
                  }}
                >
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'var(--soft)', fontSize: 12 }}
                    axisLine={{ stroke: 'var(--line)' }}
                    tickLine={false}
                    minTickGap={24}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fill: 'var(--soft)', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--card)',
                      border: '1px solid var(--line)',
                      borderRadius: '10px',
                      color: 'var(--ink)',
                    }}
                  />
                  <Bar
                    dataKey="lunch"
                    name={t(lang, 'Lunch')}
                    fill="var(--lunch)"
                    radius={[4, 4, 0, 0]}
                    cursor="pointer"
                  />
                  <Bar
                    dataKey="dinner"
                    name={t(lang, 'Dinner')}
                    fill="var(--dinner)"
                    radius={[4, 4, 0, 0]}
                    cursor="pointer"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid grid-cols-1 min-[640px]:grid-cols-2 gap-[18px]">
            <Card>
              <h2 className="mb-3">{t(lang, 'Average absentees by weekday')}</h2>
              <div className="grid gap-2">
                {data.weekdayAverages.map((w) => (
                  <div
                    key={w.weekday}
                    className="grid grid-cols-[44px_minmax(0,1fr)_40px] gap-2 items-center"
                  >
                    <span className="text-[14px] text-[var(--soft)]">
                      {t(lang, WEEKDAY_KEYS[w.weekday])}
                    </span>
                    <div className="h-[18px] bg-[var(--steel)] rounded-[4px] overflow-hidden">
                      <b
                        className="block h-full bg-[var(--dinner)] rounded-[4px]"
                        style={{
                          width: `${Math.round((w.avgAbsent / maxWeekdayAvg) * 100)}%`,
                        }}
                      />
                    </div>
                    <span className="text-right font-medium text-[14px]">
                      {w.avgAbsent}
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <h2 className="mb-3">
                {t(lang, 'Most absent, last {n} days', { n: data.daysRange })}
              </h2>
              {data.topAbsentStudents.length === 0 ? (
                <p className="text-[var(--soft)]">{t(lang, 'Nobody is absent.')}</p>
              ) : (
                <div className="divide-y divide-[var(--line)]">
                  {data.topAbsentStudents.map((s) => (
                    <div
                      key={s.id}
                      className="py-2 flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold mr-2">{s.id}</span>
                        <span>{s.name}</span>
                        {s.room && (
                          <span className="text-[var(--soft)] text-[14px] ml-2">
                            {s.room}
                          </span>
                        )}
                      </div>
                      <span className="tag">
                        {t(lang, '{n} meals', { n: s.meals })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      <Card className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-6 flex-wrap">
          <div>
            <div className="text-[14px] text-[var(--soft)]">{t(lang, 'Fees collected')}</div>
            <div className="num text-[28px] font-bold">₹{data.feeSummary.collected}</div>
          </div>
          <div>
            <div className="text-[14px] text-[var(--soft)]">{t(lang, 'Fees pending')}</div>
            <div className="num text-[28px] font-bold text-[var(--red)]">₹{data.feeSummary.pending}</div>
          </div>
          <div>
            <div className="text-[14px] text-[var(--soft)]">{t(lang, 'Due soon / overdue')}</div>
            <div className="num text-[28px] font-bold">{data.feeSummary.dueSoonCount}</div>
          </div>
        </div>
        <Link
          href="/admin/members?filter=pending"
          className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-[10px] font-bold text-[16px] bg-[var(--steel)] text-[var(--ink)] no-underline w-full sm:w-auto"
        >
          {t(lang, 'Members')} →
        </Link>
      </Card>

      <Card className="grid gap-3">
        <h2>{t(lang, 'Export records')}</h2>
        <div className="flex items-end gap-2.5 flex-wrap">
          <label className="grid gap-1 font-medium w-full sm:w-auto">
            {t(lang, 'Month')}
            <input
              type="month"
              value={exportMonth}
              onChange={(e) => {
                if (e.target.value) setExportMonth(e.target.value);
              }}
              className="min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px] w-full sm:w-auto"
            />
          </label>
          <Button className="w-full sm:w-auto" variant="primary" onClick={handleDownloadMonthlyCsv}>
            {t(lang, 'Download monthly Excel (CSV)')}
          </Button>
          <Button className="w-full sm:w-auto" onClick={handleDownloadMembersFeesCsv}>
            {t(lang, 'Download all members & fees (CSV)')}
          </Button>
          <Button className="w-full sm:w-auto" onClick={handleDownloadBackup}>
            {t(lang, 'Download local backup (JSON)')}
          </Button>
          <Button
            className="w-full sm:w-auto"
            onClick={handleDriveBackup}
            disabled={backingUpDrive}
          >
            {t(lang, 'Backup to Google Drive')}
          </Button>
        </div>
        <p className="text-[13px] text-[var(--soft)]">
          {t(lang, 'Admin-only backup. Configure ADMIN_DRIVE_WEBHOOK_URL for direct Drive sync.')}
        </p>
      </Card>

      <GuestMealsCard lang={lang} today={data.today} initialRows={guestMeals} />
    </AdminShell>
  );
}
