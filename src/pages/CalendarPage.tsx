import {
  AlertTriangle,
  Calendar as CalendarIcon,
  Copy,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useDailyMate } from '../context/DailyMateContext';
import { EmptyState } from '../components/common/EmptyState';
import type { AgendaCategory, AgendaItem, AgendaStatus, PriorityLevel, VisibilityLevel } from '../types/dailymate';
import { formatTanggalID, getHariTanggalWIB } from '../utils/formatters';
import { detectAgendaConflicts } from '../utils/scheduling';

type CalendarViewMode = 'daily' | 'weekly' | 'monthly' | 'list';

export function CalendarPage() {
  const {
    agendas,
    addAgenda,
    updateAgenda,
    deleteAgenda,
    duplicateAgenda,
    syncWithGoogleCalendar,
    googleAccessToken,
    setAuthModalOpen,
    requestConfirmation,
    notify,
  } = useDailyMate();

  const wib = getHariTanggalWIB();
  const [viewMode, setViewMode] = useState<CalendarViewMode>('list');
  const [selectedDate, setSelectedDate] = useState(wib.isoDate);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [formOpen, setFormOpen] = useState(false);

  // Create form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<AgendaCategory>('Personal');
  const [startDate, setStartDate] = useState(wib.isoDate);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [location, setLocation] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('Medium');
  const [visibility, setVisibility] = useState<VisibilityLevel>('private');
  const [recurrence, setRecurrence] = useState('');

  const conflictCheck = useMemo(
    () =>
      detectAgendaConflicts(
        { id: 'draft', startDate, startTime, endTime },
        agendas
      ),
    [agendas, startDate, startTime, endTime]
  );

  const filteredAgendas = useMemo(() => {
    return agendas
      .filter((a) => (categoryFilter === 'All' ? true : a.category === categoryFilter))
      .filter((a) => {
        if (viewMode === 'daily') return a.startDate === selectedDate;
        if (viewMode === 'weekly') {
          const base = new Date(`${selectedDate}T00:00:00+07:00`).getTime();
          const cur = new Date(`${a.startDate}T00:00:00+07:00`).getTime();
          return cur >= base - 86400_000 && cur <= base + 7 * 86400_000;
        }
        if (viewMode === 'monthly') return a.startDate.slice(0, 7) === selectedDate.slice(0, 7);
        return true;
      })
      .sort((a, b) => `${a.startDate}${a.startTime}`.localeCompare(`${b.startDate}${b.startTime}`));
  }, [agendas, categoryFilter, viewMode, selectedDate]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await addAgenda({
      title: title.trim(),
      description: description.trim() || undefined,
      category,
      startDate,
      startTime,
      endDate: startDate,
      endTime,
      timezone: 'Asia/Jakarta',
      location: location.trim() || undefined,
      priority,
      status: 'Planned',
      visibility,
      recurrence: recurrence || undefined,
    });
    notify('Agenda berhasil dibuat.', 'success');
    setTitle('');
    setDescription('');
    setLocation('');
    setFormOpen(false);
  };

  const handleStatusChange = (agenda: AgendaItem, nextStatus: AgendaStatus) => {
    if (agenda.status === 'Confirmed' && nextStatus === 'Cancelled') {
      requestConfirmation({
        title: 'Batalkan Agenda Terkonfirmasi?',
        description: `Agenda "${agenda.title}" sudah berstatus Confirmed. Yakin ingin mengubah status menjadi Cancelled?`,
        confirmLabel: 'Batalkan Agenda',
        danger: true,
        onConfirm: async () => {
          await updateAgenda(agenda.id, { status: nextStatus }, false, true);
          notify('Status agenda diperbarui.', 'info');
        },
      });
      return;
    }
    void updateAgenda(agenda.id, { status: nextStatus }, false, true);
  };

  const monthDays = useMemo(() => {
    const [y, m] = selectedDate.split('-').map(Number);
    const total = new Date(y, m, 0).getDate();
    return Array.from({ length: total }, (_, idx) => {
      const dd = String(idx + 1).padStart(2, '0');
      const mm = String(m).padStart(2, '0');
      return `${y}-${mm}-${dd}`;
    });
  }, [selectedDate]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['daily', 'weekly', 'monthly', 'list'] as CalendarViewMode[]).map((vm) => (
            <button
              key={vm}
              type="button"
              onClick={() => setViewMode(vm)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
                viewMode === vm
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {vm === 'daily'
                ? 'Harian'
                : vm === 'weekly'
                  ? 'Mingguan'
                  : vm === 'monthly'
                    ? 'Bulanan'
                    : 'Daftar Agenda'}
            </button>
          ))}
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-mono"
          />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs"
          >
            <option value="All">Semua Kategori</option>
            {['Personal', 'Office', 'Business', 'Projects', 'Organization', 'Family'].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void syncWithGoogleCalendar()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {googleAccessToken ? 'Sinkron Google Calendar' : 'Hubungkan Google Calendar'}
          </button>
          <button
            type="button"
            onClick={() => setFormOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            Agenda Baru
          </button>
        </div>
      </div>

      {/* Google Calendar connection status */}
      <div className="dm-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 shrink-0">
            <CalendarIcon className="w-4.5 h-4.5" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Google Calendar{' '}
              <span className={googleAccessToken ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                · {googleAccessToken ? 'Terhubung' : 'Belum terhubung'}
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              {googleAccessToken
                ? 'Agenda baru, perubahan, dan pembatalan di DailyMate otomatis dikirim ke Google Calendar Anda. Gunakan tombol Sinkron untuk mengimpor event dari Google Calendar.'
                : 'Masuk dengan Google agar setiap agenda yang Anda catat otomatis tersimpan juga di Google Calendar — dan event dari Google Calendar bisa diimpor ke DailyMate.'}
            </p>
          </div>
        </div>
        {!googleAccessToken && (
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="dm-btn dm-btn-primary shrink-0"
          >
            Hubungkan Google Calendar
          </button>
        )}
      </div>

      {/* Create Agenda Form */}
      {formOpen && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
        >
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Buat Agenda Baru</h3>
          {conflictCheck.hasConflict && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Peringatan Bentrok Jadwal:</strong> Bertabrakan dengan{' '}
                {conflictCheck.conflictingAgendas.map((c) => `"${c.title}" (${c.startTime}–${c.endTime})`).join(', ')}.
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Judul agenda"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as AgendaCategory)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
            >
              {['Personal', 'Office', 'Business', 'Projects', 'Organization', 'Family'].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm font-mono"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
              />
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
              />
            </div>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Lokasi (opsional)"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                {['Urgent', 'High', 'Medium', 'Low'].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as VisibilityLevel)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="private">Private</option>
                <option value="shared">Shared (Keluarga)</option>
                <option value="restricted">Restricted</option>
              </select>
              <select
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="">Sekali</option>
                <option value="daily">Harian</option>
                <option value="weekly">Mingguan</option>
                <option value="monthly">Bulanan</option>
              </select>
            </div>
          </div>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Deskripsi / catatan persiapan"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              Simpan Agenda
            </button>
          </div>
        </form>
      )}

      {/* Monthly Grid Preview */}
      {viewMode === 'monthly' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="grid grid-cols-7 gap-1.5">
            {monthDays.map((dayStr) => {
              const count = agendas.filter((a) => a.startDate === dayStr && a.status !== 'Cancelled').length;
              const isSelected = dayStr === selectedDate;
              return (
                <button
                  key={dayStr}
                  type="button"
                  onClick={() => {
                    setSelectedDate(dayStr);
                    setViewMode('daily');
                  }}
                  className={`p-2 rounded-xl border text-left transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40'
                      : 'border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <span className="text-xs font-mono font-semibold">{dayStr.slice(8)}</span>
                  {count > 0 && (
                    <p className="text-[10px] text-blue-600 dark:text-blue-400 mt-1 truncate">
                      {count} agenda
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Agenda List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
        {filteredAgendas.length === 0 ? (
          <EmptyState
            title="Belum ada agenda pada filter ini"
            description="Buat agenda pertama Anda — agenda akan tersimpan di DailyMate dan, bila Google Calendar terhubung, otomatis muncul di kalender Google Anda."
            actionLabel="Agenda Baru"
            onAction={() => setFormOpen(true)}
          />
        ) : (
          filteredAgendas.map((item) => {
            const overlap = detectAgendaConflicts(item, agendas);
            return (
              <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </h4>
                    {overlap.hasConflict && (
                      <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                        · Bentrok jadwal
                      </span>
                    )}
                    {item.googleCalendarEventId && (
                      <span className="text-xs text-blue-600 dark:text-blue-400">· Synced Google</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    {formatTanggalID(item.startDate)} · {item.startTime}–{item.endTime} WIB · {item.category} ·{' '}
                    {item.priority} · {item.visibility}
                    {item.location ? ` · ${item.location}` : ''}
                  </p>
                  {item.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">{item.description}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={item.status}
                    onChange={(e) => handleStatusChange(item, e.target.value as AgendaStatus)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                  >
                    {['Planned', 'Confirmed', 'In Progress', 'Completed', 'Cancelled', 'Rescheduled'].map(
                      (st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      )
                    )}
                  </select>
                  <button
                    type="button"
                    onClick={() => void duplicateAgenda(item)}
                    title="Duplikasi agenda"
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteAgenda(item.id, false, false)}
                    title="Hapus agenda"
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
