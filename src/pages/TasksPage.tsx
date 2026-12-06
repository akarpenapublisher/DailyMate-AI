import { Check, Plus, Sparkles, Trash2 } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useDailyMate } from '../context/DailyMateContext';
import type { PriorityLevel, TaskItem, TaskStatus } from '../types/dailymate';
import { formatTanggalID, getHariTanggalWIB } from '../utils/formatters';

type TaskViewMode = 'list' | 'kanban' | 'calendar';

export function TasksPage() {
  const {
    tasks,
    projects,
    agendas,
    automationRules,
    addTask,
    updateTask,
    deleteTask,
    addAgenda,
    getAuthHeaders,
    buildAiContextPayload,
    notify,
  } = useDailyMate();

  const wib = getHariTanggalWIB();
  const [viewMode, setViewMode] = useState<TaskViewMode>('list');
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('High');
  const [deadline, setDeadline] = useState(wib.isoDate);
  const [projectId, setProjectId] = useState('');
  const [smartLoading, setSmartLoading] = useState(false);
  const [proposals, setProposals] = useState<
    Array<{ taskId: string; taskTitle: string; suggestedDate: string; startTime: string; endTime: string; reason: string }>
  >([]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await addTask({
      title: title.trim(),
      status: 'To Do',
      priority,
      deadline: deadline || undefined,
      projectId: projectId || undefined,
      progress: 0,
      visibility: 'private',
    });
    setTitle('');
    notify('Tugas ditambahkan.', 'success');
  };

  const toggleSubtask = (task: TaskItem, subId: string) => {
    const subs = (task.subtasks || []).map((s) => (s.id === subId ? { ...s, done: !s.done } : s));
    const doneCount = subs.filter((s) => s.done).length;
    const progress = subs.length > 0 ? Math.round((doneCount / subs.length) * 100) : task.progress;
    void updateTask(task.id, {
      subtasks: subs,
      progress,
      status: progress === 100 ? 'Completed' : task.status,
    });
  };

  const runSmartSchedule = async () => {
    setSmartLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/v1/ai/schedule', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          tasks,
          agendas,
          rules: automationRules,
          targetDate: wib.isoDate,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menjalankan Smart Scheduling.');
      setProposals(data.proposals || []);
      notify(`Ditemukan ${data.proposals?.length || 0} slot waktu fokus bebas bentrok.`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal membuat jadwal cerdas.', 'error');
    } finally {
      setSmartLoading(false);
    }
  };

  const breakdownWithAi = async (task: TaskItem) => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/v1/assistant/message', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: `Pecah tugas "${task.title}" menjadi 3 subtugas praktis tanpa mengubah deadline ${task.deadline || 'yang disepakati'}.`,
          context: buildAiContextPayload(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const subTitles = Array.isArray(data.proposedAction?.payload?.subtasks)
        ? (data.proposedAction.payload.subtasks as string[])
        : ['Siapkan bahan utama', 'Eksekusi bagian inti', 'Review akhir sebelum kirim'];
      await updateTask(task.id, {
        subtasks: subTitles.map((st, idx) => ({ id: `ai-st-${Date.now()}-${idx}`, title: st, done: false })),
      });
      notify(`Subtugas AI ditambahkan ke "${task.title}" (deadline tetap terjaga).`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memecah tugas dengan AI.', 'error');
    }
  };

  const kanbanCols: TaskStatus[] = ['To Do', 'In Progress', 'Waiting', 'Completed'];

  const tasksWithDeadline = useMemo(
    () =>
      [...tasks]
        .filter((t) => Boolean(t.deadline))
        .sort((a, b) => (a.deadline || '').localeCompare(b.deadline || '')),
    [tasks]
  );

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(['list', 'kanban', 'calendar'] as TaskViewMode[]).map((vm) => (
            <button
              key={vm}
              type="button"
              onClick={() => setViewMode(vm)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium ${
                viewMode === vm
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {vm === 'list' ? 'List View' : vm === 'kanban' ? 'Kanban' : 'Kalender Deadline'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void runSmartSchedule()}
          disabled={smartLoading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium disabled:opacity-60"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {smartLoading ? 'Menganalisis Slot...' : 'Smart Schedule Tugas'}
        </button>
      </div>

      {/* Smart Scheduling Proposals */}
      {proposals.length > 0 && (
        <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-blue-900 dark:text-blue-200">
              Usulan Blok Waktu Fokus (Memerlukan Persetujuan)
            </h3>
            <button type="button" onClick={() => setProposals([])} className="text-xs text-slate-500">
              Tutup
            </button>
          </div>
          <div className="space-y-2">
            {proposals.map((p) => (
              <div
                key={p.taskId}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{p.taskTitle}</p>
                  <p className="text-xs text-slate-500 font-mono">
                    {formatTanggalID(p.suggestedDate)} · {p.startTime}–{p.endTime} WIB · {p.reason}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void addAgenda({
                      title: `Fokus Tugas: ${p.taskTitle}`,
                      category: 'Projects',
                      startDate: p.suggestedDate,
                      startTime: p.startTime,
                      endDate: p.suggestedDate,
                      endTime: p.endTime,
                      timezone: 'Asia/Jakarta',
                      priority: 'High',
                      status: 'Planned',
                      visibility: 'private',
                    });
                    setProposals((prev) => prev.filter((x) => x.taskId !== p.taskId));
                    notify(`Slot fokus untuk "${p.taskTitle}" ditambahkan ke Kalender.`, 'success');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium shrink-0"
                >
                  Setujui ke Kalender
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Create Task Bar */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-5 gap-3"
      >
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Tambah tugas baru..."
          className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
        />
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value as PriorityLevel)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
        >
          <option value="Urgent">Urgent</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>
        <input
          type="date"
          value={deadline}
          onChange={(e) => setDeadline(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
        />
        <div className="flex gap-2">
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs"
          >
            <option value="">Tanpa Proyek</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah
          </button>
        </div>
      </form>

      {/* Views */}
      {viewMode === 'list' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
          {tasks.map((task) => {
            const isOverdue =
              task.status !== 'Completed' && task.status !== 'Cancelled' && task.deadline && task.deadline < wib.isoDate;
            return (
              <div key={task.id} className="p-4 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        void updateTask(task.id, {
                          status: task.status === 'Completed' ? 'To Do' : 'Completed',
                          progress: task.status === 'Completed' ? 0 : 100,
                        })
                      }
                      className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                        task.status === 'Completed'
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {task.status === 'Completed' && <Check className="w-3.5 h-3.5" />}
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-semibold ${
                          task.status === 'Completed'
                            ? 'line-through text-slate-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        {task.priority} · {task.status} · {task.progress}%
                        {task.deadline ? ` · Batas ${formatTanggalID(task.deadline)}` : ''}
                        {isOverdue ? ' · TERLAMBAT' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void breakdownWithAi(task)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                    >
                      <Sparkles className="w-3 h-3" />
                      Pecah Subtugas AI
                    </button>
                    <select
                      value={task.status}
                      onChange={(e) =>
                        void updateTask(task.id, {
                          status: e.target.value as TaskStatus,
                          progress: e.target.value === 'Completed' ? 100 : task.progress,
                        })
                      }
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5 text-xs"
                    >
                      {['To Do', 'In Progress', 'Waiting', 'Completed', 'Cancelled'].map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void deleteTask(task.id)}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {task.subtasks && task.subtasks.length > 0 && (
                  <div className="pl-8 space-y-1">
                    {task.subtasks.map((st) => (
                      <label key={st.id} className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={st.done}
                          onChange={() => toggleSubtask(task, st.id)}
                          className="rounded border-slate-300 text-blue-600"
                        />
                        <span className={st.done ? 'line-through text-slate-400' : ''}>{st.title}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {kanbanCols.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col);
            return (
              <div
                key={col}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>{col}</span>
                  <span className="font-mono text-slate-400">{colTasks.length}</span>
                </div>
                <div className="space-y-2.5">
                  {colTasks.map((t) => (
                    <div
                      key={t.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-xl p-3 bg-slate-50/50 dark:bg-slate-950/50 space-y-1.5"
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">{t.title}</p>
                      <p className="text-[11px] text-slate-500 font-mono">
                        {t.priority} {t.deadline ? `· ${formatTanggalID(t.deadline)}` : ''}
                      </p>
                      <select
                        value={t.status}
                        onChange={(e) => void updateTask(t.id, { status: e.target.value as TaskStatus })}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px]"
                      >
                        {kanbanCols.map((s) => (
                          <option key={s} value={s}>
                            Pindah ke {s}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {viewMode === 'calendar' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
          {tasksWithDeadline.map((t) => (
            <div key={t.id} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{t.title}</p>
                <p className="text-xs text-slate-500">{t.priority} · {t.status}</p>
              </div>
              <span className="text-xs font-mono font-semibold text-blue-600 dark:text-blue-400">
                {formatTanggalID(t.deadline || '')}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
