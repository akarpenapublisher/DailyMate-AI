import { Bell, Plus, RotateCw } from 'lucide-react';
import React, { useState } from 'react';
import { useDailyMate } from '../context/DailyMateContext';
import type { NotificationChannel, PriorityLevel, ReminderType } from '../types/dailymate';
import { getHariTanggalWIB } from '../utils/formatters';

export function RemindersPage() {
  const { reminders, notificationLogs, addReminder, retryReminder, notify } = useDailyMate();
  const wib = getHariTanggalWIB();

  const [title, setTitle] = useState('');
  const [type, setType] = useState<ReminderType>('agenda');
  const [channel, setChannel] = useState<NotificationChannel>('fcm');
  const [scheduledAt, setScheduledAt] = useState(`${wib.isoDate} 09:00`);
  const [priority, setPriority] = useState<PriorityLevel>('High');
  const [dedupKey, setDedupKey] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await addReminder({
      title: title.trim(),
      type,
      channel,
      scheduledAt,
      priority,
      status: 'Scheduled',
      dedupKey: dedupKey.trim() || undefined,
      visibility: 'private',
    });
    setTitle('');
    setDedupKey('');
    notify('Pengingat dijadwalkan.', 'success');
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={(e) => void handleAdd(e)}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-5 gap-3"
      >
        <input
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Judul pengingat"
          className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
        />
        <select
          value={channel}
          onChange={(e) => setChannel(e.target.value as NotificationChannel)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
        >
          <option value="fcm">Push Notification (FCM)</option>
          <option value="whatsapp_muse">WhatsApp via Muse AI</option>
          <option value="email">Email</option>
          <option value="google_calendar">Google Calendar</option>
        </select>
        <select
          value={type}
          onChange={(e) => setType(e.target.value as ReminderType)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
        >
          <option value="agenda">Agenda</option>
          <option value="task_deadline">Batas Tugas</option>
          <option value="bill">Tagihan</option>
          <option value="travel">Keberangkatan</option>
          <option value="family">Keluarga</option>
          <option value="daily_briefing">Daily Briefing</option>
        </select>
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          Jadwalkan
        </button>

        <input
          type="text"
          value={scheduledAt}
          onChange={(e) => setScheduledAt(e.target.value)}
          placeholder="YYYY-MM-DD HH:mm"
          className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-xs font-mono"
        />
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value as PriorityLevel)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
        >
          <option value="Urgent">Urgent</option>
          <option value="High">High</option>
          <option value="Medium">Medium</option>
          <option value="Low">Low</option>
        </select>
        <input
          type="text"
          value={dedupKey}
          onChange={(e) => setDedupKey(e.target.value)}
          placeholder="Dedup Key opsional (cegah duplikat)"
          className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-xs font-mono"
        />
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Bell className="w-4 h-4 text-blue-600" />
            Daftar Pengingat Terjadwal
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {reminders.map((r) => (
              <div key={r.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{r.title}</p>
                  <p className="text-xs text-slate-500 font-mono">
                    {r.scheduledAt} WIB · {r.channel} · {r.status}
                    {r.dedupKey ? ` · key:${r.dedupKey}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void retryReminder(r.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                >
                  <RotateCw className="w-3 h-3" />
                  Retry
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold">Log Pengiriman Multi-Channel</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {notificationLogs.map((log) => (
              <div key={log.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">{log.channel}</span>
                  <span
                    className={
                      log.status === 'delivered'
                        ? 'text-emerald-600'
                        : log.status === 'failed'
                          ? 'text-red-600'
                          : 'text-amber-600'
                    }
                  >
                    {log.status}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">{log.message}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
