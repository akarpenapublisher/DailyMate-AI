import { Calendar, CheckSquare, FileText, Sparkles, Wallet, X } from 'lucide-react';
import React, { useState } from 'react';
import { useDailyMate } from '../../context/DailyMateContext';
import type { AgendaCategory, PriorityLevel } from '../../types/dailymate';
import { getHariTanggalWIB } from '../../utils/formatters';

type QuickTab = 'ai' | 'agenda' | 'task' | 'finance' | 'note';

export function QuickAddModal() {
  const {
    quickAddOpen,
    setQuickAddOpen,
    addAgenda,
    addTask,
    addTransaction,
    addNote,
    getAuthHeaders,
    buildAiContextPayload,
    executeProposedAiAction,
    notify,
  } = useDailyMate();

  const wib = getHariTanggalWIB();
  const [tab, setTab] = useState<QuickTab>('ai');
  const [busy, setBusy] = useState(false);

  // AI command state
  const [aiInput, setAiInput] = useState('');
  const [aiReply, setAiReply] = useState<string | null>(null);

  // Agenda form
  const [agTitle, setAgTitle] = useState('');
  const [agCat, setAgCat] = useState<AgendaCategory>('Personal');
  const [agDate, setAgDate] = useState(wib.isoDate);
  const [agStart, setAgStart] = useState('09:00');
  const [agEnd, setAgEnd] = useState('10:00');
  const [agLoc, setAgLoc] = useState('');

  // Task form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPrio, setTaskPrio] = useState<PriorityLevel>('High');
  const [taskDeadline, setTaskDeadline] = useState(wib.isoDate);

  // Finance form
  const [txType, setTxType] = useState<'expense' | 'income'>('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('Belanja Keluarga');
  const [txDesc, setTxDesc] = useState('');

  // Note form
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');

  if (!quickAddOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (tab === 'ai') {
        if (!aiInput.trim()) return;
        const headers = await getAuthHeaders();
        const res = await fetch('/api/v1/assistant/message', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            message: aiInput,
            context: buildAiContextPayload(),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Gagal memproses perintah AI.');
        if (data.proposedAction && !data.requiresConfirmation) {
          const doneMsg = await executeProposedAiAction(data, true);
          setAiReply(`${data.reply}\n\n${doneMsg}`);
          notify(doneMsg, 'success');
        } else {
          setAiReply(data.reply);
        }
        setAiInput('');
        return;
      }

      if (tab === 'agenda') {
        if (!agTitle.trim()) return;
        await addAgenda({
          title: agTitle.trim(),
          category: agCat,
          startDate: agDate,
          startTime: agStart,
          endDate: agDate,
          endTime: agEnd,
          timezone: 'Asia/Jakarta',
          location: agLoc.trim() || undefined,
          priority: 'Medium',
          status: 'Planned',
          visibility: 'private',
        });
        notify('Agenda baru berhasil ditambahkan.', 'success');
        setAgTitle('');
        setQuickAddOpen(false);
      } else if (tab === 'task') {
        if (!taskTitle.trim()) return;
        await addTask({
          title: taskTitle.trim(),
          status: 'To Do',
          priority: taskPrio,
          deadline: taskDeadline,
          progress: 0,
          visibility: 'private',
        });
        notify('Tugas baru berhasil ditambahkan.', 'success');
        setTaskTitle('');
        setQuickAddOpen(false);
      } else if (tab === 'finance') {
        const amt = Number(txAmount);
        if (!amt || amt <= 0 || !txDesc.trim()) return;
        await addTransaction({
          type: txType,
          amount: amt,
          category: txCategory,
          description: txDesc.trim(),
          date: wib.isoDate,
          visibility: 'private',
        });
        notify('Transaksi keuangan berhasil dicatat.', 'success');
        setTxAmount('');
        setTxDesc('');
        setQuickAddOpen(false);
      } else if (tab === 'note') {
        if (!noteTitle.trim() || !noteContent.trim()) return;
        await addNote({
          title: noteTitle.trim(),
          content: noteContent.trim(),
          category: 'quick_note',
          visibility: 'private',
        });
        notify('Catatan cepat disimpan.', 'success');
        setNoteTitle('');
        setNoteContent('');
        setQuickAddOpen(false);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan data.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: QuickTab; label: string; icon: React.ReactNode }> = [
    { id: 'ai', label: 'Perintah AI', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'agenda', label: 'Agenda', icon: <Calendar className="w-3.5 h-3.5" /> },
    { id: 'task', label: 'Tugas', icon: <CheckSquare className="w-3.5 h-3.5" /> },
    { id: 'finance', label: 'Keuangan', icon: <Wallet className="w-3.5 h-3.5" /> },
    { id: 'note', label: 'Catatan', icon: <FileText className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Quick Add — DailyMate AI
          </h3>
          <button
            type="button"
            onClick={() => setQuickAddOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 px-5 pt-3 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
          {tab === 'ai' && (
            <div className="space-y-3">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Ketik instruksi bahasa Indonesia alami
              </label>
              <textarea
                rows={3}
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                placeholder="Contoh: Besok jam 14:00 jadwalkan rapat vendor di SCBD, atau catat pengingat bayar listrik 500 ribu tanggal 10."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
              {aiReply && (
                <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60 p-3 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                  {aiReply}
                </div>
              )}
            </div>
          )}

          {tab === 'agenda' && (
            <div className="space-y-3">
              <input
                type="text"
                required
                value={agTitle}
                onChange={(e) => setAgTitle(e.target.value)}
                placeholder="Judul agenda (mis. Rapat Proyek Q1)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={agCat}
                  onChange={(e) => setAgCat(e.target.value as AgendaCategory)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {['Personal', 'Office', 'Business', 'Projects', 'Organization', 'Family'].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={agDate}
                  onChange={(e) => setAgDate(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="time"
                  value={agStart}
                  onChange={(e) => setAgStart(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono"
                />
                <input
                  type="time"
                  value={agEnd}
                  onChange={(e) => setAgEnd(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
              <input
                type="text"
                value={agLoc}
                onChange={(e) => setAgLoc(e.target.value)}
                placeholder="Lokasi (opsional)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          )}

          {tab === 'task' && (
            <div className="space-y-3">
              <input
                type="text"
                required
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Judul tugas baru"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={taskPrio}
                  onChange={(e) => setTaskPrio(e.target.value as PriorityLevel)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="Urgent">Urgent</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
                <input
                  type="date"
                  value={taskDeadline}
                  onChange={(e) => setTaskDeadline(e.target.value)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
            </div>
          )}

          {tab === 'finance' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={txType}
                  onChange={(e) => setTxType(e.target.value as 'expense' | 'income')}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  <option value="expense">Pengeluaran</option>
                  <option value="income">Pemasukan</option>
                </select>
                <input
                  type="number"
                  required
                  min={1}
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  placeholder="Nominal (IDR)"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>
              <input
                type="text"
                value={txCategory}
                onChange={(e) => setTxCategory(e.target.value)}
                placeholder="Kategori"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                required
                value={txDesc}
                onChange={(e) => setTxDesc(e.target.value)}
                placeholder="Deskripsi transaksi"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          )}

          {tab === 'note' && (
            <div className="space-y-3">
              <input
                type="text"
                required
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Judul catatan atau ide"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
              <textarea
                rows={3}
                required
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Isi catatan..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setQuickAddOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-60"
            >
              {busy ? 'Menyimpan...' : tab === 'ai' ? 'Kirim ke DailyMate AI' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
