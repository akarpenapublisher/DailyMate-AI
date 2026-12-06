import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  MapPin,
  SlidersHorizontal,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useDailyMate } from '../context/DailyMateContext';
import { EmptyState } from '../components/common/EmptyState';
import { formatIDR, formatTanggalID, getHariTanggalWIB } from '../utils/formatters';
import { calculateDepartureTime, generateSmartScheduleProposals } from '../utils/scheduling';

export function DashboardPage() {
  const {
    user,
    agendas,
    tasks,
    projects,
    transactions,
    bills,
    automationRules,
    widgets,
    toggleWidget,
    setActiveNav,
    setQuickAddOpen,
    getAuthHeaders,
    buildAiContextPayload,
    notify,
  } = useDailyMate();

  const wib = getHariTanggalWIB();
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [briefingText, setBriefingText] = useState<string | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);

  const isVisible = (id: (typeof widgets)[number]['id']) =>
    widgets.find((w) => w.id === id)?.visible ?? true;

  const todayAgendas = useMemo(
    () =>
      agendas
        .filter((a) => a.startDate === wib.isoDate && a.status !== 'Cancelled')
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [agendas, wib.isoDate]
  );

  const upcomingEvents = useMemo(
    () =>
      agendas
        .filter((a) => a.startDate > wib.isoDate && a.status !== 'Cancelled')
        .sort((a, b) => `${a.startDate}${a.startTime}`.localeCompare(`${b.startDate}${b.startTime}`))
        .slice(0, 4),
    [agendas, wib.isoDate]
  );

  const nextSchedule = useMemo(() => {
    return (
      todayAgendas.find((a) => a.endTime >= wib.jam24) ||
      agendas
        .filter((a) => a.startDate >= wib.isoDate && a.status !== 'Cancelled')
        .sort((a, b) => `${a.startDate}${a.startTime}`.localeCompare(`${b.startDate}${b.startTime}`))[0]
    );
  }, [todayAgendas, agendas, wib.jam24, wib.isoDate]);

  const priorityTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.status !== 'Completed' &&
          t.status !== 'Cancelled' &&
          (t.priority === 'Urgent' || t.priority === 'High')
      ),
    [tasks]
  );

  const overdueTasks = useMemo(
    () =>
      tasks.filter(
        (t) => t.status !== 'Completed' && t.status !== 'Cancelled' && t.deadline && t.deadline < wib.isoDate
      ),
    [tasks, wib.isoDate]
  );

  const unpaidBills = useMemo(() => bills.filter((b) => b.status !== 'paid'), [bills]);

  const financeMetrics = useMemo(() => {
    const income = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    return { income, expense, net: income - expense };
  }, [transactions]);

  const familyActivities = useMemo(
    () => agendas.filter((a) => a.category === 'Family' || a.visibility === 'shared').slice(0, 4),
    [agendas]
  );

  const aiSuggestions = useMemo(
    () => generateSmartScheduleProposals(tasks, agendas, wib.isoDate, automationRules),
    [tasks, agendas, wib.isoDate, automationRules]
  );

  const travelNotice = useMemo(() => {
    const withLoc = todayAgendas.find((a) => a.location) || nextSchedule;
    if (!withLoc || !withLoc.location) return null;
    const estMinutes = 35;
    const departAt = calculateDepartureTime(withLoc.startTime, estMinutes, 15);
    return {
      title: withLoc.title,
      location: withLoc.location,
      startTime: withLoc.startTime,
      estMinutes,
      departAt,
    };
  }, [todayAgendas, nextSchedule]);

  const generateBriefing = async () => {
    setBriefingLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/v1/ai/briefing', {
        method: 'POST',
        headers,
        body: JSON.stringify({ context: buildAiContextPayload() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal membuat AI Daily Briefing.');
      setBriefingText(data.briefing);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat Daily Briefing.', 'error');
    } finally {
      setBriefingLoading(false);
    }
  };

  const displayName = user?.displayName?.split(' ')[0] || 'Pengguna';

  return (
    <div className="space-y-6">
      {/* Greeting & Controls Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
        <div>
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            {wib.hari}, {wib.tanggalFormatted} · {wib.jam24} WIB
          </p>
          <h2 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white mt-0.5">
            {wib.salam}, {displayName}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {todayAgendas.length} agenda hari ini · {overdueTasks.length} tugas terlambat ·{' '}
            {unpaidBills.length} tagihan aktif
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void generateBriefing()}
            disabled={briefingLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium disabled:opacity-60"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {briefingLoading ? 'Menyusun Briefing...' : 'AI Daily Briefing'}
          </button>
          <button
            type="button"
            onClick={() => setCustomizeOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Widget
          </button>
        </div>
      </div>

      {/* Widget Visibility Customizer */}
      {customizeOpen && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Kustomisasi Visibilitas Widget Dashboard
            </h3>
            <button
              type="button"
              onClick={() => setCustomizeOpen(false)}
              className="text-xs text-blue-600 dark:text-blue-400 font-medium"
            >
              Selesai
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {widgets.map((w) => (
              <label
                key={w.id}
                className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none"
              >
                <input
                  type="checkbox"
                  checked={w.visible}
                  onChange={() => toggleWidget(w.id)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>{w.label}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* AI Daily Briefing Output */}
      {briefingText && (
        <div className="bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/70 rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-blue-900 dark:text-blue-200">
              <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              AI Daily Briefing — Gemini Intelligence
            </div>
            <button
              type="button"
              onClick={() => setBriefingText(null)}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Sembunyikan
            </button>
          </div>
          <div className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
            {briefingText}
          </div>
        </div>
      )}

      {/* Key Metrics Strip (Next Event + Priority/Overdue + Cashflow) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Jadwal Berikutnya</span>
            <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          {nextSchedule ? (
            <div className="mt-2">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {nextSchedule.title}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-1">
                {formatTanggalID(nextSchedule.startDate)} · {nextSchedule.startTime}–{nextSchedule.endTime} WIB
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-500">Tidak ada jadwal tersisa.</p>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Tugas Prioritas & Terlambat</span>
            <AlertCircle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-4">
            <div>
              <span className="text-2xl font-display font-bold tabular-nums text-slate-900 dark:text-white">
                {priorityTasks.length}
              </span>
              <span className="ml-1.5 text-xs text-slate-500">Prioritas</span>
            </div>
            <div>
              <span className="text-2xl font-display font-bold tabular-nums text-red-600 dark:text-red-400">
                {overdueTasks.length}
              </span>
              <span className="ml-1.5 text-xs text-slate-500">Terlambat</span>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Arus Kas Bersih (IDR)</span>
            <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-display font-bold tabular-nums text-slate-900 dark:text-white">
            {formatIDR(financeMetrics.net)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
            Masuk {formatIDR(financeMetrics.income)} · Keluar {formatIDR(financeMetrics.expense)}
          </p>
        </div>
      </div>

      {/* Main Customizable Widgets Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {isVisible('today_agenda') && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600" />
                Agenda Hari Ini
              </h3>
              <button
                type="button"
                onClick={() => setActiveNav('calendar')}
                className="text-xs text-blue-600 dark:text-blue-400 font-medium inline-flex items-center gap-1"
              >
                Lihat Kalender <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            {todayAgendas.length === 0 ? (
              <EmptyState
                title="Belum ada agenda hari ini"
                description="Tambahkan agenda pertama Anda — agenda akan tersimpan di DailyMate dan, bila Google Calendar terhubung, otomatis muncul di kalender Google Anda."
                actionLabel="Tambah Agenda"
                onAction={() => setActiveNav('calendar')}
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {todayAgendas.map((ag) => (
                  <div key={ag.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {ag.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {ag.category} · {ag.status}
                        {ag.location ? ` · ${ag.location}` : ''}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-medium text-slate-600 dark:text-slate-300 shrink-0">
                      {ag.startTime}–{ag.endTime}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {isVisible('my_tasks') && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-blue-600" />
                Tugas Prioritas & Terlambat
              </h3>
              <button
                type="button"
                onClick={() => setActiveNav('tasks')}
                className="text-xs text-blue-600 dark:text-blue-400 font-medium inline-flex items-center gap-1"
              >
                Kelola Tugas <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {tasks
                .filter((t) => t.status !== 'Completed' && t.status !== 'Cancelled')
                .slice(0, 4)
                .map((task) => {
                  const isLate = Boolean(task.deadline && task.deadline < wib.isoDate);
                  return (
                    <div key={task.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {task.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                          {task.priority} · {task.status}
                          {task.deadline ? ` · Batas ${formatTanggalID(task.deadline)}` : ''}
                        </p>
                      </div>
                      {isLate && (
                        <span className="text-xs font-medium text-red-600 dark:text-red-400 shrink-0">
                          Terlambat
                        </span>
                      )}
                    </div>
                  );
                })}
            </div>
          </section>
        )}

        {isVisible('upcoming_events') && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
              Agenda Mendatang
            </h3>
            {upcomingEvents.length === 0 ? (
              <EmptyState
                title="Belum ada agenda mendatang"
                description="Agenda yang Anda buat akan muncul di sini, lengkap dengan tanggal dan jamnya."
                actionLabel="Tambah Agenda"
                onAction={() => setActiveNav('calendar')}
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {upcomingEvents.map((ev) => (
                  <div key={ev.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {ev.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{ev.category}</p>
                    </div>
                    <span className="text-xs font-mono text-slate-600 dark:text-slate-300 shrink-0">
                      {formatTanggalID(ev.startDate)} · {ev.startTime}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {isVisible('family_activities') && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                Aktivitas Keluarga
              </h3>
              <button
                type="button"
                onClick={() => setActiveNav('family')}
                className="text-xs text-blue-600 dark:text-blue-400 font-medium"
              >
                Family Manager
              </button>
            </div>
            {familyActivities.length === 0 ? (
              <EmptyState
                icon={Users}
                title="Belum ada jadwal keluarga"
                description="Tambahkan anggota keluarga dan agenda bersama agar jadwal keluarga tampil di sini."
                actionLabel="Kelola Keluarga"
                onAction={() => setActiveNav('family')}
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {familyActivities.map((fam) => (
                  <div key={fam.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {fam.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Visibilitas: {fam.visibility} {fam.location ? `· ${fam.location}` : ''}
                      </p>
                    </div>
                    <span className="text-xs font-mono text-slate-600 dark:text-slate-300 shrink-0">
                      {formatTanggalID(fam.startDate)} · {fam.startTime}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {isVisible('project_progress') && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-blue-600" />
                Progres Proyek
              </h3>
              <button
                type="button"
                onClick={() => setActiveNav('projects')}
                className="text-xs text-blue-600 dark:text-blue-400 font-medium"
              >
                Lihat Proyek
              </button>
            </div>
            <div className="space-y-4">
              {projects.slice(0, 3).map((p) => (
                <div key={p.id}>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <span className="font-medium text-slate-900 dark:text-slate-100 truncate">{p.title}</span>
                    <span className="text-xs font-mono font-semibold text-blue-600 dark:text-blue-400">
                      {p.progress}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full bg-blue-600 rounded-full" style={{ width: `${p.progress}%` }} />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono">
                    Target {formatTanggalID(p.targetCompletion)} · {p.status}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {(isVisible('upcoming_bills') || isVisible('finance_summary')) && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-blue-600" />
                Pengingat Pembayaran & Tagihan
              </h3>
              <button
                type="button"
                onClick={() => setActiveNav('finance')}
                className="text-xs text-blue-600 dark:text-blue-400 font-medium"
              >
                Finance Manager
              </button>
            </div>
            {unpaidBills.length === 0 ? (
              <p className="text-sm text-slate-500">Semua tagihan telah lunas.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {unpaidBills.map((bill) => (
                  <div key={bill.id} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{bill.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        Jatuh tempo {formatTanggalID(bill.dueDate)}
                      </p>
                    </div>
                    <span className="text-sm font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {formatIDR(bill.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {isVisible('travel_schedule') && travelNotice && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-blue-600" />
                Estimasi Perjalanan
              </h3>
              <button
                type="button"
                onClick={() => setActiveNav('travel')}
                className="text-xs text-blue-600 dark:text-blue-400 font-medium"
              >
                Buka Peta & Rute
              </button>
            </div>
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{travelNotice.title}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{travelNotice.location}</p>
            <p className="text-xs font-mono text-blue-700 dark:text-blue-300 mt-3">
              Rekomendasi berangkat pukul {travelNotice.departAt} WIB (estimasi {travelNotice.estMinutes} mnt + buffer 15 mnt sebelum {travelNotice.startTime} WIB).
            </p>
          </section>
        )}

        {isVisible('ai_suggestions') && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-600" />
                Rekomendasi Smart Scheduling AI
              </h3>
              <button
                type="button"
                onClick={() => setQuickAddOpen(true)}
                className="text-xs text-blue-600 dark:text-blue-400 font-medium"
              >
                Buka Perintah AI
              </button>
            </div>
            {aiSuggestions.length === 0 ? (
              <p className="text-sm text-slate-500">Semua tugas telah terjadwal atau selesai.</p>
            ) : (
              <div className="space-y-3">
                {aiSuggestions.slice(0, 3).map((s) => (
                  <div
                    key={s.taskId}
                    className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-2.5 last:border-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {s.taskTitle}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{s.reason}</p>
                    </div>
                    <span className="text-xs font-mono font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                      {s.startTime}–{s.endTime}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
