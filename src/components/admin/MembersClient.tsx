'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AdminShell } from './AdminShell';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Segmented } from '@/components/ui/Segmented';
import { useToast } from '@/components/ui/Toast';
import { formatShortDate, istToday } from '@/lib/dates';
import { t, type Lang } from '@/lib/i18n';
import type { MemberSummary } from '@/server/members';
import {
  adminMarkAction,
  createMemberAction,
  deleteMemberAction,
  downloadMembersFeesCsvAction,
  getStudentHistoryAction,
  importMembersCsvAction,
  markMemberPaidAction,
  resetMemberPinAction,
  toggleMemberAdminAction,
  undoDeleteMemberAction,
  updateMemberAction,
} from '@/app/admin/actions';

export function MembersClient({
  lang,
  members,
  nextIdPreview,
  initialFilter = 'all',
}: {
  lang: Lang;
  members: MemberSummary[];
  nextIdPreview: number;
  initialFilter?: 'all' | 'pending' | 'admins';
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();
  const today = istToday();

  const [filter, setFilter] = useState<'all' | 'pending' | 'admins'>(initialFilter);
  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [newRoom, setNewRoom] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newMonthlyFee, setNewMonthlyFee] = useState('3000');
  const [newFeesPaid, setNewFeesPaid] = useState('0');
  const [newDueDate, setNewDueDate] = useState('');
  const [newIsAdmin, setNewIsAdmin] = useState(false);
  const [oneTimePinMsg, setOneTimePinMsg] = useState<string | null>(null);

  const [editing, setEditing] = useState<MemberSummary | null>(null);
  const [editName, setEditName] = useState('');
  const [editRoom, setEditRoom] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editMonthlyFee, setEditMonthlyFee] = useState('0');
  const [editFeesPaid, setEditFeesPaid] = useState('0');
  const [editDueDate, setEditDueDate] = useState('');
  const [editRenewalDate, setEditRenewalDate] = useState('');
  const [editIsAdmin, setEditIsAdmin] = useState(false);

  const [detailMember, setDetailMember] = useState<MemberSummary | null>(null);
  const [historyRows, setHistoryRows] = useState<
    { date: string; lunchAbsent: boolean; dinnerAbsent: boolean }[]
  >([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [deleting, setDeleting] = useState<MemberSummary | null>(null);

  // CSV Import state
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvRaw, setCsvRaw] = useState('');
  const [csvResult, setCsvResult] = useState<
    { id: number; name: string; room: string; pin: string }[] | null
  >(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return members.filter((m) => {
      if (filter === 'pending' && m.monthly_fee - m.fees_paid <= 0) return false;
      if (filter === 'admins' && !m.is_admin) return false;
      if (!q) return true;
      return (
        String(m.id).includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.room.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q)
      );
    });
  }, [members, query, filter]);

  const parsedCsvPreview = useMemo(() => {
    return csvRaw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split(',').map((p) => p.trim());
        return { name: parts[0] ?? '', room: parts[1] ?? '' };
      })
      .filter((r) => r.name.length > 0 && r.name.toLowerCase() !== 'name');
  }, [csvRaw]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      showToast(t(lang, 'Enter the name.'));
      return;
    }
    const res = await createMemberAction({
      name: newName,
      room: newRoom,
      phone: newPhone,
      email: newEmail,
      monthlyFee: Number(newMonthlyFee) || 0,
      feesPaid: Number(newFeesPaid) || 0,
      feeDueDate: newDueDate,
      isAdmin: newIsAdmin,
    });
    if (!res.ok) {
      showToast(t(lang, res.error));
      return;
    }
    setNewName('');
    setNewRoom('');
    setNewPhone('');
    setNewEmail('');
    setNewMonthlyFee('3000');
    setNewFeesPaid('0');
    setNewDueDate('');
    setNewIsAdmin(false);
    setOneTimePinMsg(
      t(lang, 'Added {n} as user ID {i}. PIN: {p}. Shown once.', {
        n: res.student.name,
        i: res.student.id,
        p: res.pin,
      })
    );
    startTransition(() => router.refresh());
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const res = await updateMemberAction({
      id: editing.id,
      name: editName,
      room: editRoom,
      phone: editPhone,
      email: editEmail,
      monthlyFee: Number(editMonthlyFee) || 0,
      feesPaid: Number(editFeesPaid) || 0,
      feeDueDate: editDueDate,
      lastRenewalDate: editRenewalDate,
      isAdmin: editIsAdmin,
    });
    if (!res.ok) {
      showToast(t(lang, res.error));
      return;
    }
    setEditing(null);
    showToast(t(lang, 'Saved'));
    startTransition(() => router.refresh());
  };

  const openDetails = async (m: MemberSummary) => {
    setDetailMember(m);
    setHistoryLoading(true);
    try {
      const rows = await getStudentHistoryAction(m.id);
      setHistoryRows(rows);
    } finally {
      setHistoryLoading(false);
    }
  };

  const toggleHistoryMeal = async (
    studentId: number,
    date: string,
    meal: 'lunch' | 'dinner',
    currentlyAbsent: boolean
  ) => {
    const nextAbsent = !currentlyAbsent;
    setHistoryRows((prev) =>
      prev.map((r) =>
        r.date === date
          ? {
              ...r,
              lunchAbsent: meal === 'lunch' ? nextAbsent : r.lunchAbsent,
              dinnerAbsent: meal === 'dinner' ? nextAbsent : r.dinnerAbsent,
            }
          : r
      )
    );
    await adminMarkAction({
      rawIds: String(studentId),
      date,
      meals: [meal],
      absent: nextAbsent,
    });
    showToast(t(lang, 'Saved'));
    startTransition(() => router.refresh());
  };

  const handleToggleAdmin = async (m: MemberSummary) => {
    await toggleMemberAdminAction(m.id, !m.is_admin);
    showToast(t(lang, 'Saved'));
    startTransition(() => router.refresh());
  };

  const handleMarkPaid = async (m: MemberSummary) => {
    await markMemberPaidAction(m.id);
    showToast(t(lang, 'Marked paid'));
    startTransition(() => router.refresh());
  };

  const handleResetPin = async (m: MemberSummary) => {
    const res = await resetMemberPinAction(m.id);
    if (!res.ok) return;
    setOneTimePinMsg(
      t(lang, 'New PIN for {n}: {p}. Shown once.', {
        n: `${m.id} ${res.name}`,
        p: res.pin,
      })
    );
  };

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    const target = deleting;
    setDeleting(null);
    const res = await deleteMemberAction(target.id);
    if (!res.ok) return;

    showToast(t(lang, '{n} deleted', { n: res.name }), {
      undoLabel: t(lang, 'Undo'),
      onUndo: async () => {
        await undoDeleteMemberAction(target.id);
        router.refresh();
      },
    });
    startTransition(() => router.refresh());
  };

  const handleCsvImport = async () => {
    if (parsedCsvPreview.length === 0) return;
    const res = await importMembersCsvAction(parsedCsvPreview);
    if (!res.ok) {
      showToast(t(lang, res.error));
      return;
    }
    setCsvResult(res.created);
    showToast(t(lang, '{n} students imported', { n: res.created.length }));
    startTransition(() => router.refresh());
  };

  const handleCopyCsvPins = async () => {
    if (!csvResult) return;
    const text = csvResult
      .map((r) => `${r.id}\t${r.name}\t${r.room}\t${r.pin}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      showToast(t(lang, 'Copied. Paste it into Excel or Google Sheets.'));
    } catch {
      showToast(t(lang, 'Copying is blocked in this view.'));
    }
  };

  const handleDownloadMembersCsv = async () => {
    const res = await downloadMembersFeesCsvAction();
    if (!res.ok) return;
    const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mess-members-fees.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AdminShell lang={lang}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="wide-h1">{t(lang, 'Members')}</h1>
          <p className="text-[var(--soft)]">
            {t(lang, '{n} students', { n: members.length })}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button onClick={handleDownloadMembersCsv}>
            {t(lang, 'Download all members & fees (CSV)')}
          </Button>
          <Button
            onClick={() => {
              setCsvResult(null);
              setCsvRaw('');
              setCsvOpen(true);
            }}
          >
            {t(lang, 'Import CSV')}
          </Button>
        </div>
      </div>

      {oneTimePinMsg && (
        <Card className="border-[var(--red)] bg-[var(--redbg)] flex items-center justify-between gap-3 flex-wrap">
          <p className="font-bold text-[var(--red)]">{oneTimePinMsg}</p>
          <Button onClick={() => setOneTimePinMsg(null)}>
            {t(lang, 'Close')}
          </Button>
        </Card>
      )}

      <div className="grid grid-cols-1 min-[640px]:grid-cols-2 gap-[18px] items-start">
        <Card>
          <form onSubmit={handleAdd} className="grid gap-3">
            <h2>{t(lang, 'Add a student')}</h2>
            <label className="grid gap-1 font-medium">
              {t(lang, 'Full name')}
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
                maxLength={80}
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="grid gap-1 font-medium">
                {t(lang, 'Room')}
                <input
                  value={newRoom}
                  onChange={(e) => setNewRoom(e.target.value)}
                  maxLength={40}
                  className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
                />
              </label>
              <label className="grid gap-1 font-medium">
                {t(lang, 'Mobile (optional)')}
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  maxLength={20}
                  className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
                />
              </label>
            </div>
            <label className="grid gap-1 font-medium">
              {t(lang, 'Email (optional)')}
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                maxLength={120}
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="grid gap-1 font-medium">
                {t(lang, 'Monthly fee')}
                <input
                  type="number"
                  min={0}
                  value={newMonthlyFee}
                  onChange={(e) => setNewMonthlyFee(e.target.value)}
                  className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
                />
              </label>
              <label className="grid gap-1 font-medium">
                {t(lang, 'Fees paid')}
                <input
                  type="number"
                  min={0}
                  value={newFeesPaid}
                  onChange={(e) => setNewFeesPaid(e.target.value)}
                  className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
                />
              </label>
            </div>
            <label className="grid gap-1 font-medium">
              {t(lang, 'Fee due date')}
              <input
                type="date"
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>
            <label className="flex items-center gap-2.5 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={newIsAdmin}
                onChange={(e) => setNewIsAdmin(e.target.checked)}
                className="w-6 h-6 accent-[var(--red)]"
              />
              {t(lang, 'Make admin')}
            </label>
            <Button type="submit" variant="primary" disabled={isPending}>
              {t(lang, 'Add as user ID {n}', { n: nextIdPreview })}
            </Button>
          </form>
        </Card>

        <Card className="grid gap-3">
          <Segmented
            ariaLabel={t(lang, 'Members')}
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: t(lang, 'All') },
              { value: 'pending', label: t(lang, 'Fees pending') },
              { value: 'admins', label: t(lang, 'Admins') },
            ]}
          />

          <label className="grid gap-1 font-medium">
            {t(lang, 'Search by ID, name or room')}
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(lang, 'Search by ID, name or room')}
              className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
            />
          </label>

          {filtered.length === 0 ? (
            <p className="text-[var(--soft)]">
              {t(lang, 'No student matches that search.')}
            </p>
          ) : (
            <div className="min-[900px]:max-h-[600px] min-[900px]:overflow-y-auto">
              {filtered.map((m) => {
                const pending = Math.max(0, m.monthly_fee - m.fees_paid);
                const overdue = Boolean(
                  pending > 0 && m.fee_due_date && m.fee_due_date < today
                );
                const daysUntilDue = m.fee_due_date
                  ? Math.round(
                      (Date.parse(m.fee_due_date + 'T00:00:00Z') -
                        Date.parse(today + 'T00:00:00Z')) /
                        86_400_000
                    )
                  : null;
                return (
                  <div
                    key={m.id}
                    className="flex items-center gap-2.5 border-t border-[var(--line)] py-2.5 flex-wrap"
                  >
                    <b className="w-[38px] font-[family-name:var(--font-baloo)] text-[20px]">
                      {m.id}
                    </b>
                    <div className="flex-1 min-w-[160px]">
                      <div className="font-medium flex items-center gap-1.5 flex-wrap">
                        <span>{m.name}</span>
                        {m.is_admin && (
                          <span className="inline-block rounded-[8px] px-2.5 py-0.5 text-[13px] font-bold bg-[var(--sun)] text-[var(--on)]">
                            {t(lang, 'Admin')}
                          </span>
                        )}
                        {overdue && (
                          <span className="inline-block rounded-[8px] px-2 py-0.5 text-[12px] font-bold bg-[var(--redbg)] text-[var(--red)]">
                            {t(lang, 'Overdue')}
                          </span>
                        )}
                      </div>
                      {filter === 'pending' ? (
                        <div className="text-[14px] text-[var(--soft)]">
                          <span className="text-[var(--red)] font-bold">
                            ₹{pending} {t(lang, 'pending')}
                          </span>
                          {m.fee_due_date && daysUntilDue !== null && (
                            <span className="ml-2">
                              · {t(lang, 'Due')}: {formatShortDate(m.fee_due_date, lang)} (
                              {daysUntilDue < 0
                                ? t(lang, '{n} days overdue', { n: Math.abs(daysUntilDue) })
                                : daysUntilDue === 0
                                ? t(lang, 'Due today')
                                : t(lang, 'in {n} days', { n: daysUntilDue })}
                              )
                            </span>
                          )}
                        </div>
                      ) : (
                        <>
                          <div className="text-[13px] text-[var(--soft)]">
                            {m.room ? `${t(lang, 'Room {r}', { r: m.room })} · ` : ''}
                            {t(lang, 'Joined')}: {formatShortDate(m.join_date, lang)}
                            {m.phone ? ` · ${m.phone}` : ''}
                          </div>
                          <div className="text-[13px] text-[var(--soft)]">
                            ₹{m.fees_paid} / ₹{m.monthly_fee}
                            {pending > 0 && (
                              <span className="text-[var(--red)] font-medium ml-1.5">
                                ({t(lang, 'Fees pending')}: ₹{pending})
                              </span>
                            )}
                            {m.last_renewal_date && (
                              <span className="ml-1.5">
                                · {t(lang, 'Last renewal date')}: {formatShortDate(m.last_renewal_date, lang)}
                              </span>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                    {filter === 'pending' ? (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {(() => {
                          const dueStr = m.fee_due_date
                            ? formatShortDate(m.fee_due_date, lang)
                            : '';
                          const msg =
                            lang === 'mr'
                              ? `नमस्कार ${m.name}, तुमची मेस फी ₹${pending} बाकी आहे${dueStr ? ` (देय तारीख: ${dueStr})` : ''}. कृपया लवकरात लवकर जमा करा. धन्यवाद!`
                              : lang === 'hi'
                              ? `नमस्ते ${m.name}, आपकी मेस फीस ₹${pending} बाकी है${dueStr ? ` (देय तिथि: ${dueStr})` : ''}। कृपया जल्द जमा करें। धन्यवाद!`
                              : `Hi ${m.name}, your mess fee of ₹${pending} is pending${dueStr ? ` (due ${dueStr})` : ''}. Please pay soon. Thank you!`;
                          const digits = (m.phone || '').replace(/\D/g, '');
                          const phoneParam =
                            digits.length === 10
                              ? `91${digits}`
                              : digits.length > 10
                              ? digits
                              : '';
                          const waHref = `https://wa.me/${phoneParam}?text=${encodeURIComponent(msg)}`;
                          return (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center min-h-[44px] px-3.5 py-2 rounded-[10px] font-bold text-[15px] bg-[#25D366] text-white no-underline hover:opacity-90"
                            >
                              {t(lang, 'WhatsApp')}
                            </a>
                          );
                        })()}
                        <Button
                          variant="primary"
                          disabled={isPending}
                          onClick={() => handleMarkPaid(m)}
                        >
                          {t(lang, 'Mark paid')}
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {pending > 0 && (
                          <Button
                            variant="primary"
                            disabled={isPending}
                            onClick={() => handleMarkPaid(m)}
                          >
                            {t(lang, 'Mark paid')}
                          </Button>
                        )}
                        <Button onClick={() => openDetails(m)}>
                          {t(lang, 'Details & history')}
                        </Button>
                        <Button
                          onClick={() => {
                            setEditing(m);
                            setEditName(m.name);
                            setEditRoom(m.room);
                            setEditPhone(m.phone);
                            setEditEmail(m.email);
                            setEditMonthlyFee(String(m.monthly_fee));
                            setEditFeesPaid(String(m.fees_paid));
                            setEditDueDate(m.fee_due_date ?? '');
                            setEditRenewalDate(m.last_renewal_date ?? '');
                            setEditIsAdmin(m.is_admin);
                          }}
                        >
                          {t(lang, 'Edit')}
                        </Button>
                        <Button onClick={() => handleToggleAdmin(m)}>
                          {t(lang, m.is_admin ? 'Remove admin' : 'Make admin')}
                        </Button>
                        <Button onClick={() => handleResetPin(m)}>
                          {t(lang, 'Reset PIN')}
                        </Button>
                        <Button variant="warn" onClick={() => setDeleting(m)}>
                          {t(lang, 'Delete')}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <Dialog
        open={Boolean(detailMember)}
        onClose={() => setDetailMember(null)}
        title={
          detailMember
            ? `${detailMember.id} · ${detailMember.name}`
            : undefined
        }
      >
        {detailMember && (
          <div className="grid gap-3 max-h-[75vh] overflow-y-auto">
            <div className="border border-[var(--line)] rounded-[12px] p-3 grid gap-1 text-[14px]">
              <div>
                <strong>{t(lang, 'Room')}:</strong> {detailMember.room || '—'}
              </div>
              <div>
                <strong>{t(lang, 'Joined')}:</strong>{' '}
                {formatShortDate(detailMember.join_date, lang)}
              </div>
              <div>
                <strong>{t(lang, 'Last renewal date')}:</strong>{' '}
                {detailMember.last_renewal_date
                  ? formatShortDate(detailMember.last_renewal_date, lang)
                  : '—'}
              </div>
              <div>
                <strong>{t(lang, 'Mobile (optional)')}:</strong>{' '}
                {detailMember.phone || '—'}
              </div>
              <div>
                <strong>{t(lang, 'Email (optional)')}:</strong>{' '}
                {detailMember.email || '—'}
              </div>
              <div>
                <strong>{t(lang, 'Fees paid')}:</strong> ₹{detailMember.fees_paid}{' '}
                / ₹{detailMember.monthly_fee} (
                <span className="text-[var(--red)] font-medium">
                  {t(lang, 'Fees pending')}: ₹
                  {Math.max(0, detailMember.monthly_fee - detailMember.fees_paid)}
                </span>
                )
              </div>
              {detailMember.fee_due_date && (
                <div>
                  <strong>{t(lang, 'Fee due date')}:</strong>{' '}
                  {formatShortDate(detailMember.fee_due_date, lang)}
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-2">{t(lang, 'Attendance history (tap to edit)')}</h3>
              {historyLoading ? (
                <p className="text-[var(--soft)]">...</p>
              ) : (
                <div className="grid gap-1.5">
                  {historyRows.map((row) => (
                    <div
                      key={row.date}
                      className="grid grid-cols-[minmax(0,1fr)_88px_88px] gap-1.5 items-center py-1 border-t border-[var(--line)]"
                    >
                      <span className="text-[14px] font-medium">
                        {formatShortDate(row.date, lang)}
                      </span>
                      <Button
                        variant={row.lunchAbsent ? 'warn' : 'default'}
                        className="px-2 py-1 text-[13px]"
                        onClick={() =>
                          toggleHistoryMeal(
                            detailMember.id,
                            row.date,
                            'lunch',
                            row.lunchAbsent
                          )
                        }
                      >
                        {row.lunchAbsent ? t(lang, 'Absent') : t(lang, 'Lunch')}
                      </Button>
                      <Button
                        variant={row.dinnerAbsent ? 'warn' : 'default'}
                        className="px-2 py-1 text-[13px]"
                        onClick={() =>
                          toggleHistoryMeal(
                            detailMember.id,
                            row.date,
                            'dinner',
                            row.dinnerAbsent
                          )
                        }
                      >
                        {row.dinnerAbsent ? t(lang, 'Absent') : t(lang, 'Dinner')}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <Button onClick={() => setDetailMember(null)}>
                {t(lang, 'Close')}
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      <Dialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={
          editing ? t(lang, 'Edit user ID {n}', { n: editing.id }) : undefined
        }
      >
        <form onSubmit={handleSaveEdit} className="grid gap-3">
          <label className="grid gap-1 font-medium">
            {t(lang, 'Full name')}
            <input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              required
              maxLength={80}
              className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
            />
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="grid gap-1 font-medium">
              {t(lang, 'Room')}
              <input
                value={editRoom}
                onChange={(e) => setEditRoom(e.target.value)}
                maxLength={40}
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>
            <label className="grid gap-1 font-medium">
              {t(lang, 'Mobile (optional)')}
              <input
                type="tel"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                maxLength={20}
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>
          </div>
          <label className="grid gap-1 font-medium">
            {t(lang, 'Email (optional)')}
            <input
              type="email"
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              maxLength={120}
              className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
            />
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="grid gap-1 font-medium">
              {t(lang, 'Monthly fee')}
              <input
                type="number"
                min={0}
                value={editMonthlyFee}
                onChange={(e) => setEditMonthlyFee(e.target.value)}
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>
            <label className="grid gap-1 font-medium">
              {t(lang, 'Fees paid')}
              <input
                type="number"
                min={0}
                value={editFeesPaid}
                onChange={(e) => setEditFeesPaid(e.target.value)}
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="grid gap-1 font-medium">
              {t(lang, 'Fee due date')}
              <input
                type="date"
                value={editDueDate}
                onChange={(e) => setEditDueDate(e.target.value)}
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>
            <label className="grid gap-1 font-medium">
              {t(lang, 'Last renewal date')}
              <input
                type="date"
                value={editRenewalDate}
                onChange={(e) => setEditRenewalDate(e.target.value)}
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>
          </div>
          <label className="flex items-center gap-2.5 font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={editIsAdmin}
              onChange={(e) => setEditIsAdmin(e.target.checked)}
              className="w-6 h-6 accent-[var(--red)]"
            />
            {t(lang, 'Make admin')}
          </label>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setEditing(null)}>{t(lang, 'Cancel')}</Button>
            <Button type="submit" variant="primary" disabled={isPending}>
              {t(lang, 'Save')}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title={deleting ? t(lang, 'Delete {n}?', { n: deleting.name }) : undefined}
      >
        <div className="grid gap-4">
          {deleting && (
            <p className="text-[var(--soft)]">
              {t(
                lang,
                'User ID {n} can no longer log in and is not counted from today. Earlier reports stay correct.',
                { n: deleting.id }
              )}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button onClick={() => setDeleting(null)}>{t(lang, 'Keep')}</Button>
            <Button
              variant="warn"
              onClick={handleConfirmDelete}
              disabled={isPending}
            >
              {t(lang, 'Delete')}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        title={t(lang, 'Import CSV')}
      >
        {!csvResult ? (
          <div className="grid gap-3">
            <label className="grid gap-1 font-medium">
              {t(lang, 'Paste CSV (name, room)')}
              <textarea
                rows={5}
                value={csvRaw}
                onChange={(e) => setCsvRaw(e.target.value)}
                placeholder={'Aarav Kulkarni, A-101\nSneha Deshmukh, A-102'}
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>
            {parsedCsvPreview.length > 0 && (
              <div className="max-h-[160px] overflow-y-auto border border-[var(--line)] rounded-[10px] p-2 text-[14px]">
                <div className="font-bold mb-1">
                  {t(lang, 'Preview')} ({parsedCsvPreview.length})
                </div>
                {parsedCsvPreview.slice(0, 10).map((r, idx) => (
                  <div key={idx}>
                    {r.name} {r.room ? `(${r.room})` : ''}
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button onClick={() => setCsvOpen(false)}>{t(lang, 'Close')}</Button>
              <Button
                variant="primary"
                disabled={isPending || parsedCsvPreview.length === 0}
                onClick={handleCsvImport}
              >
                {t(lang, 'Import {n} students', { n: parsedCsvPreview.length })}
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-3">
            <div className="max-h-[240px] overflow-y-auto border border-[var(--line)] rounded-[10px] p-2 text-[14px] font-mono">
              {csvResult.map((r) => (
                <div key={r.id}>
                  ID {r.id} | {r.name} ({r.room}) | PIN: {r.pin}
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button onClick={handleCopyCsvPins}>
                {t(lang, 'Copy IDs and PINs')}
              </Button>
              <Button variant="primary" onClick={() => setCsvOpen(false)}>
                {t(lang, 'Close')}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </AdminShell>
  );
}
