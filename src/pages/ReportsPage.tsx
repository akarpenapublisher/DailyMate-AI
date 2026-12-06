import { BarChart3 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useDailyMate } from '../context/DailyMateContext';
import { formatIDR } from '../utils/formatters';

type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly';

export function ReportsPage() {
  const { agendas, tasks, projects, transactions } = useDailyMate();
  const [period, setPeriod] = useState<ReportPeriod>('monthly');

  const stats = useMemo(() => {
    const completedTasks = tasks.filter((t) => t.status === 'Completed').length;
    const totalTasks = tasks.length;
    const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    const categoryCounts: Record<string, number> = {};
    for (const ag of agendas) {
      categoryCounts[ag.category] = (categoryCounts[ag.category] || 0) + 1;
    }

    const totalIncome = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const totalExpense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);

    const avgProjectProgress =
      projects.length > 0
        ? Math.round(projects.reduce((s, p) => s + p.progress, 0) / projects.length)
        : 0;

    return {
      completedTasks,
      totalTasks,
      completionRate,
      categoryCounts,
      totalIncome,
      totalExpense,
      avgProjectProgress,
    };
  }, [agendas, tasks, projects, transactions]);

  const maxCategoryCount = Math.max(1, ...Object.values(stats.categoryCounts));

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-blue-600" />
          Laporan Produktivitas, Proyek, Keluarga & Keuangan
        </h2>
        <div className="flex items-center gap-1.5">
          {(['daily', 'weekly', 'monthly', 'yearly'] as ReportPeriod[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium ${
                period === p
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {p === 'daily' ? 'Harian' : p === 'weekly' ? 'Mingguan' : p === 'monthly' ? 'Bulanan' : 'Tahunan'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Penyelesaian Tugas</p>
          <p className="mt-1 text-2xl font-display font-bold font-mono">{stats.completionRate}%</p>
          <p className="text-xs text-slate-500 font-mono">
            {stats.completedTasks} dari {stats.totalTasks} tugas
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Rata-rata Progres Proyek</p>
          <p className="mt-1 text-2xl font-display font-bold font-mono text-blue-600">
            {stats.avgProjectProgress}%
          </p>
          <p className="text-xs text-slate-500 font-mono">{projects.length} proyek aktif</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Total Pemasukan ({period})</p>
          <p className="mt-1 text-xl font-display font-bold font-mono text-emerald-600">
            {formatIDR(stats.totalIncome)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Total Pengeluaran ({period})</p>
          <p className="mt-1 text-xl font-display font-bold font-mono text-red-600 dark:text-red-400">
            {formatIDR(stats.totalExpense)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold">Distribusi Waktu per Kategori Agenda</h3>
          <div className="space-y-3">
            {Object.entries(stats.categoryCounts).map(([cat, count]) => (
              <div key={cat}>
                <div className="flex justify-between text-xs mb-1">
                  <span>{cat}</span>
                  <span className="font-mono font-semibold">{count} agenda</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full"
                    style={{ width: `${Math.round((count / maxCategoryCount) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold">Rasio Arus Kas (IDR)</h3>
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>Pemasukan</span>
                <span className="font-mono">{formatIDR(stats.totalIncome)}</span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full" style={{ width: '100%' }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>Pengeluaran</span>
                <span className="font-mono">{formatIDR(stats.totalExpense)}</span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-red-500 rounded-full"
                  style={{
                    width: `${
                      stats.totalIncome > 0
                        ? Math.min(100, Math.round((stats.totalExpense / stats.totalIncome) * 100))
                        : 100
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
