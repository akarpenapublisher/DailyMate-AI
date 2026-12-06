import { CheckCircle2, Plus, Sparkles } from 'lucide-react';
import React, { useState } from 'react';
import { useDailyMate } from '../context/DailyMateContext';
import type { ProjectStatus } from '../types/dailymate';
import { formatTanggalID, getHariTanggalWIB } from '../utils/formatters';

type ProjectView = 'cards' | 'kanban' | 'timeline' | 'list';

export function ProjectsPage() {
  const {
    projects,
    milestones,
    tasks,
    addProject,
    updateProject,
    addMilestone,
    toggleMilestoneStatus,
    getAuthHeaders,
    buildAiContextPayload,
    notify,
  } = useDailyMate();

  const wib = getHariTanggalWIB();
  const [view, setView] = useState<ProjectView>('cards');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Business');
  const [targetDate, setTargetDate] = useState(wib.isoDate);
  const [msInputs, setMsInputs] = useState<Record<string, string>>({});
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await addProject({
      title: title.trim(),
      category,
      startDate: wib.isoDate,
      targetCompletion: targetDate,
      status: 'Active',
      progress: 0,
      visibility: 'private',
    });
    setTitle('');
    notify('Proyek baru ditambahkan.', 'success');
  };

  const analyzeBottlenecks = async () => {
    try {
      const headers = await getAuthHeaders();
      const summary = projects
        .map((p) => `${p.title} (${p.progress}%, target ${p.targetCompletion}, status ${p.status})`)
        .join('; ');
      const res = await fetch('/api/v1/assistant/message', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: `Analisis progres proyek berikut dan sebutkan potensi bottleneck serta 2 langkah mitigasi singkat: ${summary}`,
          context: buildAiContextPayload(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setAiAnalysis(data.reply);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menganalisis proyek.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(['cards', 'kanban', 'timeline', 'list'] as ProjectView[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium ${
                view === v
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {v === 'cards' ? 'Cards' : v === 'kanban' ? 'Kanban' : v === 'timeline' ? 'Timeline' : 'List'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => void analyzeBottlenecks()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
        >
          <Sparkles className="w-3.5 h-3.5" />
          AI Project Planner & Bottleneck
        </button>
      </div>

      {aiAnalysis && (
        <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-2xl p-4 text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
          {aiAnalysis}
        </div>
      )}

      <form
        onSubmit={(e) => void handleCreate(e)}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3"
      >
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Nama proyek baru"
          className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
        >
          <option value="Business">Business</option>
          <option value="Office">Office</option>
          <option value="Family">Family</option>
          <option value="Personal">Personal</option>
        </select>
        <div className="flex gap-2">
          <input
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
            className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-medium inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            Buat
          </button>
        </div>
      </form>

      {view === 'cards' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {projects.map((proj) => {
            const projMilestones = milestones.filter((m) => m.projectId === proj.id);
            const projTasks = tasks.filter((t) => t.projectId === proj.id);
            return (
              <div
                key={proj.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      {proj.title}
                    </h3>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">
                      {proj.category} · {proj.status} · Target {formatTanggalID(proj.targetCompletion)}
                    </p>
                  </div>
                  <select
                    value={proj.status}
                    onChange={(e) => void updateProject(proj.id, { status: e.target.value as ProjectStatus })}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs"
                  >
                    {['Planning', 'Active', 'On Hold', 'Completed', 'Archived'].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-500">Progres ({projTasks.length} tugas terkait)</span>
                    <span className="font-mono font-semibold text-blue-600">{proj.progress}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={proj.progress}
                    onChange={(e) => void updateProject(proj.id, { progress: Number(e.target.value) })}
                    className="w-full accent-blue-600"
                  />
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Milestone</p>
                  {projMilestones.map((ms) => (
                    <button
                      key={ms.id}
                      type="button"
                      onClick={() => void toggleMilestoneStatus(ms.id)}
                      className="w-full flex items-center justify-between text-left text-xs py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                    >
                      <span className="flex items-center gap-2">
                        <CheckCircle2
                          className={`w-3.5 h-3.5 ${
                            ms.status === 'Reached' ? 'text-emerald-600' : 'text-slate-300'
                          }`}
                        />
                        <span className={ms.status === 'Reached' ? 'line-through text-slate-400' : ''}>
                          {ms.title}
                        </span>
                      </span>
                      <span className="font-mono text-slate-500">{formatTanggalID(ms.dueDate)}</span>
                    </button>
                  ))}

                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={msInputs[proj.id] || ''}
                      onChange={(e) => setMsInputs((prev) => ({ ...prev, [proj.id]: e.target.value }))}
                      placeholder="Tambah milestone baru..."
                      className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = (msInputs[proj.id] || '').trim();
                        if (!val) return;
                        void addMilestone({
                          projectId: proj.id,
                          title: val,
                          dueDate: proj.targetCompletion,
                          status: 'Pending',
                        });
                        setMsInputs((prev) => ({ ...prev, [proj.id]: '' }));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium"
                    >
                      Tambah
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view !== 'cards' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
          {projects.map((p) => (
            <div key={p.id} className="p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold">{p.title}</p>
                <p className="text-xs text-slate-500 font-mono">
                  {formatTanggalID(p.startDate)} → {formatTanggalID(p.targetCompletion)} · {p.status}
                </p>
              </div>
              <span className="text-sm font-mono font-bold text-blue-600">{p.progress}%</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
