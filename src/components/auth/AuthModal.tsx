import { Lock, Mail, X } from 'lucide-react';
import React, { useState } from 'react';
import { useDailyMate } from '../../context/DailyMateContext';
import {
  registerEmailPassword,
  resetUserPassword,
  signInEmailPassword,
} from '../../services/firebase';

export function AuthModal() {
  const { authModalOpen, setAuthModalOpen, handleGoogleSignIn, notify } = useDailyMate();
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!authModalOpen) return null;

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      if (authTab === 'login') {
        await signInEmailPassword(email, password);
        setAuthModalOpen(false);
        notify('Berhasil masuk ke Live Mode.', 'success');
      } else if (authTab === 'register') {
        await registerEmailPassword(email, password, displayName || 'Pengguna DailyMate');
        setAuthModalOpen(false);
        notify('Akun dibuat. Untuk keamanan penuh Firestore, gunakan juga verifikasi email atau Google Sign-In.', 'info');
      } else {
        await resetUserPassword(email);
        notify('Email pemulihan kata sandi telah dikirim.', 'success');
        setAuthTab('login');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('operation-not-allowed')) {
        setErrorMsg('Login Email/Password belum diaktifkan di Firebase Auth Console. Gunakan tombol Google Sign-In di atas.');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Masuk ke DailyMate AI (Live Mode)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Aktifkan sinkronisasi Cloud Firestore, Google Calendar, dan Google Drive.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Official Google Sign-In Button */}
        <div className="mt-5">
          <button
            type="button"
            onClick={() => void handleGoogleSignIn()}
            className="gsi-material-button w-full"
          >
            <div className="gsi-material-button-content-wrapper">
              <div className="gsi-material-button-icon">
                <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
              </div>
              <span>Sign in with Google (Calendar & Drive)</span>
            </div>
          </button>
        </div>

        <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          <span>atau email</span>
          <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
        </div>

        <div className="flex gap-3 text-xs font-medium mb-3">
          {(['login', 'register', 'reset'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setAuthTab(t);
                setErrorMsg(null);
              }}
              className={
                authTab === t
                  ? 'text-blue-600 dark:text-blue-400 underline underline-offset-4'
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }
            >
              {t === 'login' ? 'Masuk' : t === 'register' ? 'Daftar' : 'Lupa Sandi'}
            </button>
          ))}
        </div>

        <form onSubmit={(e) => void handleEmailAuth(e)} className="space-y-3">
          {authTab === 'register' && (
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Nama lengkap"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          )}
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          {authTab !== 'reset' && (
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Kata sandi (min. 6 karakter)"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          )}

          {errorMsg && (
            <p className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 rounded-lg p-2.5">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium disabled:opacity-60"
          >
            {loading
              ? 'Memproses...'
              : authTab === 'login'
                ? 'Masuk dengan Email'
                : authTab === 'register'
                  ? 'Buat Akun Baru'
                  : 'Kirim Tautan Reset'}
          </button>
        </form>
      </div>
    </div>
  );
}
