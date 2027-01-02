'use client';

import Link from 'next/link';
import { Button } from './Button';
import { Card } from './Card';
import { MESS_CONFIG } from '@/lib/mess-config';
import { t, type Lang } from '@/lib/i18n';
import type { GuestMealRow } from '@/server/types';

export function ReceiptView({
  lang,
  backHref,
  receiptNo,
  today,
  student,
  guestMeals,
}: {
  lang: Lang;
  backHref: string;
  receiptNo: string;
  today: string;
  student: {
    id: number;
    name: string;
    room: string;
    phone: string;
    monthly_fee: number;
    fees_paid: number;
    fee_due_date: string | null;
    last_renewal_date: string | null;
  };
  guestMeals: GuestMealRow[];
}) {
  const guestTotal = guestMeals.reduce((sum, g) => sum + g.count * g.rate, 0);
  const feePending = Math.max(0, student.monthly_fee - student.fees_paid);
  const grandBalance = feePending + guestTotal;

  return (
    <div className="min-h-dvh bg-[var(--bg)] px-4 py-6">
      <div className="max-w-[680px] mx-auto grid gap-4">
        <div className="flex items-center justify-between gap-2 print:hidden">
          <Link
            href={backHref}
            className="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-[10px] font-bold text-[16px] bg-[var(--steel)] text-[var(--ink)] no-underline"
          >
            ← {t(lang, 'Back')}
          </Link>
          <Button variant="primary" onClick={() => window.print()}>
            {t(lang, 'Print / Save PDF')}
          </Button>
        </div>

        <Card className="grid gap-4 print:border print:border-black print:shadow-none">
          <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] pb-3 flex-wrap">
            <div>
              <h1 className="text-[24px] font-bold">
                {MESS_CONFIG.name} {MESS_CONFIG.subtitle}
              </h1>
              <p className="text-[14px] text-[var(--soft)]">{t(lang, 'Fee Receipt')}</p>
            </div>
            <div className="text-left sm:text-right text-[14px]">
              <div className="font-bold num">{receiptNo}</div>
              <div className="text-[var(--soft)] num">{today}</div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-[15px]">
            <div>
              <div className="text-[var(--soft)] text-[13px]">{t(lang, 'Student')}</div>
              <div className="font-bold">
                #{student.id} · {student.name}
              </div>
              {student.room && <div className="text-[var(--soft)]">{student.room}</div>}
              {student.phone && <div className="text-[var(--soft)] num">{student.phone}</div>}
            </div>
            <div className="text-right">
              <div className="text-[var(--soft)] text-[13px]">{t(lang, 'Status')}</div>
              <div
                className={`font-bold text-[16px] ${
                  grandBalance === 0 ? 'text-[var(--green)]' : 'text-[var(--red)]'
                }`}
              >
                {grandBalance === 0 ? t(lang, 'Paid') : t(lang, 'Pending')}
              </div>
              {student.fee_due_date && (
                <div className="text-[var(--soft)] text-[13px] num">
                  {t(lang, 'Due')}: {student.fee_due_date}
                </div>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[15px]">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--soft)] text-[13px]">
                  <th className="py-2">{t(lang, 'Description')}</th>
                  <th className="py-2 text-right">{t(lang, 'Amount')}</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-[var(--line)]">
                  <td className="py-2">{t(lang, 'Monthly fee')}</td>
                  <td className="py-2 text-right num font-medium">₹{student.monthly_fee}</td>
                </tr>
                <tr className="border-b border-[var(--line)]">
                  <td className="py-2">{t(lang, 'Fees paid')}</td>
                  <td className="py-2 text-right num font-medium text-[var(--green)]">
                    -₹{student.fees_paid}
                  </td>
                </tr>
                {guestMeals.map((g) => (
                  <tr key={g.id} className="border-b border-[var(--line)]">
                    <td className="py-2">
                      {t(lang, 'Guest meal')}: {g.guest_name} ({g.meal_date} · {t(lang, g.meal === 'lunch' ? 'Lunch' : 'Dinner')} ×{g.count})
                    </td>
                    <td className="py-2 text-right num font-medium">₹{g.count * g.rate}</td>
                  </tr>
                ))}
                <tr>
                  <td className="pt-3 font-bold text-[17px]">{t(lang, 'Total balance due')}</td>
                  <td
                    className={`pt-3 text-right num font-bold text-[18px] ${
                      grandBalance === 0 ? 'text-[var(--green)]' : 'text-[var(--red)]'
                    }`}
                  >
                    ₹{grandBalance}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <p className="text-[12px] text-[var(--soft)] border-t border-[var(--line)] pt-2">
            {t(lang, 'This receipt is computer generated.')}
            {guestTotal > 0 ? ` (${t(lang, 'Guest meal')} total: ₹${guestTotal})` : ''}
          </p>
        </Card>
      </div>
    </div>
  );
}
