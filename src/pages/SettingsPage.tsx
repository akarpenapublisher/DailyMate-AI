import { CalendarDays, Download, MessageSquare, RefreshCw, Shield } from 'lucide-react';
import { useState } from 'react';
import { useDailyMate } from '../context/DailyMateContext';

export function SettingsPage() {
  const {
    user,
    theme,
    setTheme,
    language,
    setLanguage,
    familyMembers,
    automationRules,
    updateAutomationPolicy,
    integrations,
    webhookUrl,
    museLogs,
    refreshIntegrations,
    exportAllDataJson,
    setActiveNav,
    setAuthModalOpen,
    googleAccessToken,
    syncWithGoogleCalendar,
    notify,
  } = useDailyMate();

  const [retentionDays, setRetentionDays] = useState(365);
  const [notifChannels, setNotifChannels] = useState({
    whatsappMuse: true,
    fcm: true,
    email: false,
    googleCalendar: true,
  });

  const statusTextColor = (status: string) => {
    if (status === 'Connected') return 'text-emerald-600 dark:text-emerald-400';
    if (status === 'Error') return 'text-red-600 dark:text-red-400';
    if (status === 'Configuration Required') return 'text-amber-600 dark:text-amber-400';
    return 'text-slate-500';
  };

  return (
    <div className="space-y-6">
      {/* 1. Profile & 3. Privacy & Mode */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-3">
          <h3 className="text-sm font-semibold">1. Profil & Preferensi Umum</h3>
          <div className="text-xs space-y-1 text-slate-600 dark:text-slate-400">
            <p>
              Nama: <strong className="text-slate-900 dark:text-slate-100">{user?.displayName || 'Pengguna'}</strong>
            </p>
            <p>Email: {user?.email || 'Belum masuk'}</p>
            <p>Zona Waktu Default: Asia/Jakarta (WIB) · Format: DD MMMM YYYY · 24 Jam · IDR</p>
          </div>
          <div className="flex flex-wrap gap-2 pt-1">
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as 'light' | 'dark' | 'system')}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs"
            >
              <option value="light">Tema: Light Mode</option>
              <option value="dark">Tema: Dark Mode</option>
              <option value="system">Tema: Ikuti Sistem</option>
            </select>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'id' | 'en')}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs"
            >
              <option value="id">Bahasa: Indonesia</option>
              <option value="en">Language: English</option>
            </select>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold">2 & 3. Anggota Keluarga & Privasi</h3>
          <p className="text-xs text-slate-500">
            {familyMembers.length} anggota terdaftar. Data keuangan dan memori AI bersifat privat secara default.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveNav('family')}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
            >
              Kelola Anggota Keluarga
            </button>
            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              {user ? 'Live Mode — terhubung ke Firestore' : 'Mode Lokal — data tersimpan di perangkat ini'}
            </span>
            {!user && (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-3 py-1.5 rounded-xl border border-blue-200 text-blue-600 text-xs font-medium"
              >
                Masuk Akun Firebase/Google
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 4, 5, 6, 7: Notifications, AI Preferences, AI Memory, Automation */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-3">
          <h3 className="text-sm font-semibold">4. Preferensi Notifikasi</h3>
          <div className="space-y-2 text-xs">
            {(
              [
                ['whatsappMuse', 'WhatsApp via Muse AI (memerlukan konfigurasi webhook & API)'],
                ['fcm', 'Push Notification Web / PWA (FCM)'],
                ['email', 'Email Notification Provider'],
                ['googleCalendar', 'Google Calendar Event Reminders'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifChannels[key]}
                  onChange={(e) =>
                    setNotifChannels((prev) => ({ ...prev, [key]: e.target.checked }))
                  }
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold">5, 6 & 7. Preferensi AI, Memori & Otomatisasi</h3>
          <div className="space-y-2">
            {automationRules.slice(0, 3).map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate">{r.label}</span>
                <select
                  value={r.policyLevel}
                  onChange={(e) =>
                    void updateAutomationPolicy(
                      r.id,
                      e.target.value as 'auto' | 'confirm' | 'restricted'
                    )
                  }
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1"
                >
                  <option value="auto">Auto</option>
                  <option value="confirm">Confirm</option>
                  <option value="restricted">Restricted</option>
                </select>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setActiveNav('ai')}
              className="text-xs text-blue-600 dark:text-blue-400 font-medium"
            >
              Kelola Long-Term AI Memory & Audit Logs →
            </button>
          </div>
        </div>
      </section>

      {/* 8–14: Integrations Status (Truthful Connection States) */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Shield className="w-4 h-4 text-blue-600" />
            8–14. Status Integrasi & Konektor Ekosistem (Status Nyata Server)
          </h3>
          <button
            type="button"
            onClick={() => {
              void refreshIntegrations();
              notify('Status integrasi diperbarui dari server.', 'info');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Cek Status
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {integrations.map((intg) => (
            <div
              key={intg.provider}
              className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{intg.name}</span>
                <span className={`text-xs font-mono font-semibold ${statusTextColor(intg.status)}`}>
                  {intg.status}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">{intg.details}</p>
              <ul className="text-[11px] text-slate-500 list-disc pl-4 pt-1 space-y-0.5">
                {intg.setupGuide.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Google Calendar — koneksi & sinkronisasi agenda */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <CalendarDays className="w-4 h-4 text-blue-600" />
          Google Calendar — Sinkronisasi Agenda
          <span
            className={`text-xs font-mono font-semibold ${
              googleAccessToken
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {googleAccessToken ? 'Terhubung' : 'Belum terhubung'}
          </span>
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Bila terhubung, setiap agenda yang dibuat, diubah, atau dihapus di DailyMate otomatis
          dibuat, diubah, atau dihapus juga di Google Calendar Anda — dan event dari Google
          Calendar bisa diimpor ke DailyMate. Koneksi memakai akun Google yang sama dengan
          tombol &ldquo;Masuk dengan Google&rdquo; (izin Calendar). Panduan lengkap ada di file{' '}
          <code className="font-mono bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded">
            GOOGLE_CALENDAR_SETUP.md
          </code>{' '}
          di repositori.
        </p>
        <div className="flex flex-wrap gap-2">
          {!googleAccessToken ? (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              Hubungkan Google Calendar
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void syncWithGoogleCalendar()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sinkronkan Sekarang
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveNav('calendar')}
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium"
          >
            Buka Halaman Kalender
          </button>
        </div>
      </section>

      {/* 12. Settings > Integrations > Muse AI */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-blue-600" />
          Integrasi Command Center — Muse AI (WhatsApp)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2">
            <p className="font-medium text-slate-700 dark:text-slate-300">Webhook Endpoint URL</p>
            <code className="block rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 font-mono break-all">
              {webhookUrl || `${window.location.origin}/api/v1/muse/webhook`}
            </code>
            <p className="text-slate-500">
              Header otentikasi: <code>X-Muse-Signature</code> (HMAC-SHA256) atau <code>X-Muse-Secret</code>, dan{' '}
              <code>X-Idempotency-Key</code> untuk pencegahan duplikasi.
            </p>
          </div>
          <div className="space-y-2">
            <p className="font-medium text-slate-700 dark:text-slate-300">Log Koneksi Webhook Terbaru</p>
            {museLogs.length === 0 ? (
              <p className="text-slate-500">Belum ada permintaan webhook Muse AI masuk pada sesi ini.</p>
            ) : (
              <div className="max-h-32 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[11px]">
                {museLogs.map((l) => (
                  <div key={l.id} className="py-1.5">
                    [{l.status}] {l.event} — {l.detail}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 15, 16, 17: Data Export, Data Retention, Backup */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">15, 16 & 17. Ekspor Data, Retensi & Backup</h3>
          <p className="text-xs text-slate-500">
            Atur masa retensi data log & memori AI (hari) serta unduh cadangan lengkap JSON.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs flex items-center gap-2 font-mono">
            Retensi (hari):
            <input
              type="number"
              min={30}
              max={3650}
              value={retentionDays}
              onChange={(e) => setRetentionDays(Number(e.target.value) || 365)}
              className="w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5"
            />
          </label>
          <button
            type="button"
            onClick={exportAllDataJson}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
          >
            <Download className="w-3.5 h-3.5" />
            Export & Backup JSON
          </button>
        </div>
      </section>
    </div>
  );
}
