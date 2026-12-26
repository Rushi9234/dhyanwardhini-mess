'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { AdminShell } from './AdminShell';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/Toast';
import { t, type Lang } from '@/lib/i18n';
import type { MemberSummary } from '@/server/members';
import {
  createMemberAction,
  deleteMemberAction,
  importMembersCsvAction,
  resetMemberPinAction,
  undoDeleteMemberAction,
  updateMemberAction,
} from '@/app/admin/actions';

export function MembersClient({
  lang,
  members,
  nextIdPreview,
}: {
  lang: Lang;
  members: MemberSummary[];
  nextIdPreview: number;
}) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [query, setQuery] = useState('');
  const [newName, setNewName] = useState('');
  const [newRoom, setNewRoom] = useState('');
  const [oneTimePinMsg, setOneTimePinMsg] = useState<string | null>(null);

  const [editing, setEditing] = useState<MemberSummary | null>(null);
  const [editName, setEditName] = useState('');
  const [editRoom, setEditRoom] = useState('');

  const [deleting, setDeleting] = useState<MemberSummary | null>(null);

  // CSV Import state
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvRaw, setCsvRaw] = useState('');
  const [csvResult, setCsvResult] = useState<
    { id: number; name: string; room: string; pin: string }[] | null
  >(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        String(m.id).includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.room.toLowerCase().includes(q)
    );
  }, [members, query]);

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
    const res = await createMemberAction({ name: newName, room: newRoom });
    if (!res.ok) {
      showToast(t(lang, res.error));
      return;
    }
    setNewName('');
    setNewRoom('');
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
    });
    if (!res.ok) {
      showToast(t(lang, res.error));
      return;
    }
    setEditing(null);
    showToast(t(lang, 'Saved'));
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

  return (
    <AdminShell lang={lang}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="wide-h1">{t(lang, 'Members')}</h1>
          <p className="text-[var(--soft)]">
            {t(lang, '{n} students', { n: members.length })}
          </p>
        </div>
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
            <label className="grid gap-1 font-medium">
              {t(lang, 'Room')}
              <input
                value={newRoom}
                onChange={(e) => setNewRoom(e.target.value)}
                maxLength={40}
                className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
              />
            </label>
            <Button type="submit" variant="primary" disabled={isPending}>
              {t(lang, 'Add as user ID {n}', { n: nextIdPreview })}
            </Button>
          </form>
        </Card>

        <Card className="grid gap-3">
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
            <div className="max-h-[480px] overflow-y-auto">
              {filtered.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center gap-2.5 border-t border-[var(--line)] py-2 flex-wrap"
                >
                  <b className="w-[38px] font-[family-name:var(--font-baloo)] text-[20px]">
                    {m.id}
                  </b>
                  <div className="flex-1 min-w-[130px]">
                    <div className="font-medium">{m.name}</div>
                    {m.room && (
                      <div className="text-[14px] text-[var(--soft)]">
                        {t(lang, 'Room {r}', { r: m.room })}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Button
                      onClick={() => {
                        setEditing(m);
                        setEditName(m.name);
                        setEditRoom(m.room);
                      }}
                    >
                      {t(lang, 'Edit')}
                    </Button>
                    <Button onClick={() => handleResetPin(m)}>
                      {t(lang, 'Reset PIN')}
                    </Button>
                    <Button variant="warn" onClick={() => setDeleting(m)}>
                      {t(lang, 'Delete')}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Dialog
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={
          editing ? t(lang, 'Edit user ID {n}', { n: editing.id }) : undefined
        }
      >
        <form onSubmit={handleSaveEdit} className="grid gap-3.5">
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
          <label className="grid gap-1 font-medium">
            {t(lang, 'Room')}
            <input
              value={editRoom}
              onChange={(e) => setEditRoom(e.target.value)}
              maxLength={40}
              className="w-full min-h-[44px] border border-[var(--soft)] rounded-[10px] bg-[var(--card)] px-3 py-2 text-[16px]"
            />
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
