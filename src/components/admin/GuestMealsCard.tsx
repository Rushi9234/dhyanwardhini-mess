'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { t, type Lang } from '@/lib/i18n';
import type { GuestMealRow, Meal } from '@/server/types';
import {
  addGuestMealAction,
  downloadGuestMealsCsvAction,
  removeGuestMealAction,
} from '@/app/admin/actions';

export type GuestMealViewRow = GuestMealRow & { student_name: string };

export function GuestMealsCard({
  lang,
  today,
  initialRows,
}: {
  lang: Lang;
  today: string;
  initialRows: GuestMealViewRow[];
}) {
  const { showToast } = useToast();
  const [rows, setRows] = useState<GuestMealViewRow[]>(initialRows);
  const [studentId, setStudentId] = useState('0');
  const [guestName, setGuestName] = useState('');
  const [date, setDate] = useState(today);
  const [meal, setMeal] = useState<Meal>('lunch');
  const [count, setCount] = useState('1');
  const [rate, setRate] = useState('80');
  const [busy, setBusy] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) return;
    setBusy(true);
    try {
      const res = await addGuestMealAction({
        studentId: Number(studentId),
        guestName: guestName.trim(),
        date,
        meal,
        count: Number(count),
        rate: Number(rate),
      });
      if (!res.ok) {
        showToast(t(lang, res.error));
        return;
      }
      setRows((prev) => [{ ...res.row, student_name: `#${res.row.student_id}` }, ...prev]);
      setGuestName('');
      showToast(t(lang, 'Guest meal added.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (id: number) => {
    const res = await removeGuestMealAction(id);
    if (!res.ok) return;
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleCsv = async () => {
    const res = await downloadGuestMealsCsvAction();
    if (!res.ok) return;
    const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mess-guest-meals-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalAmount = rows.reduce((sum, r) => sum + r.count * r.rate, 0);

  return (
    <Card className="grid gap-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h2>{t(lang, 'Guest / Extra meals')}</h2>
          <p className="text-[14px] text-[var(--soft)] num">
            {rows.length} entries · ₹{totalAmount}
          </p>
        </div>
        <Button onClick={handleCsv} className="w-full sm:w-auto">
          {t(lang, 'Download guest CSV')}
        </Button>
      </div>

      <form onSubmit={handleAdd} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
        <label className="grid gap-1 text-[13px] font-medium">
          {t(lang, 'User ID')}
          <input
            type="number"
            min={0}
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            required
            className="min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-2.5 text-[16px]"
          />
        </label>
        <label className="grid gap-1 text-[13px] font-medium col-span-1 sm:col-span-2">
          {t(lang, 'Guest name')}
          <input
            type="text"
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            placeholder="Friend / Parent"
            required
            className="min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-2.5 text-[16px]"
          />
        </label>
        <label className="grid gap-1 text-[13px] font-medium">
          {t(lang, 'Date')}
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
            className="min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-2 text-[16px]"
          />
        </label>
        <label className="grid gap-1 text-[13px] font-medium">
          {t(lang, 'Meal')}
          <select
            value={meal}
            onChange={(e) => setMeal(e.target.value as Meal)}
            className="min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-2 text-[16px]"
          >
            <option value="lunch">{t(lang, 'Lunch')}</option>
            <option value="dinner">{t(lang, 'Dinner')}</option>
          </select>
        </label>
        <div className="grid grid-cols-2 gap-1">
          <label className="grid gap-1 text-[13px] font-medium">
            {t(lang, 'Plates')}
            <input
              type="number"
              min={1}
              max={20}
              value={count}
              onChange={(e) => setCount(e.target.value)}
              required
              className="min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-2 text-[16px]"
            />
          </label>
          <label className="grid gap-1 text-[13px] font-medium">
            ₹
            <input
              type="number"
              min={0}
              max={5000}
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              required
              className="min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-2 text-[16px]"
            />
          </label>
        </div>
        <Button type="submit" variant="primary" disabled={busy} className="col-span-2 sm:col-span-6">
          {t(lang, 'Add guest meal')}
        </Button>
      </form>

      {rows.length > 0 && (
        <div className="grid gap-1.5 border-t border-[var(--line)] pt-2">
          {rows.slice(0, 8).map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-2 text-[14px] py-1 border-b border-[var(--line)] last:border-b-0 flex-wrap"
            >
              <div>
                <span className="font-bold">#{r.student_id}</span>{' '}
                <span>{r.guest_name}</span>{' '}
                <span className="text-[var(--soft)] num">
                  · {r.meal_date} · {t(lang, r.meal === 'lunch' ? 'Lunch' : 'Dinner')} ×{r.count} = ₹{r.count * r.rate}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href={`/admin/receipt/${r.student_id}`}
                  className="text-[13px] font-bold text-[var(--accent)] no-underline"
                >
                  {t(lang, 'Fee Receipt')}
                </Link>
                <button
                  type="button"
                  onClick={() => handleRemove(r.id)}
                  className="text-[13px] font-bold text-[var(--red)] bg-transparent border-0 cursor-pointer min-h-[36px] px-2"
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
