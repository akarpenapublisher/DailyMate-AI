import { Download, Share, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { usePWAInstall } from '../../hooks/usePWAInstall';

export function PWABanners() {
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  return (
    <>
      {!isOnline && (
        <div className="bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800 px-4 py-1.5 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Mode Offline aktif. Perubahan baru membutuhkan koneksi internet untuk sinkronisasi cloud.</span>
        </div>
      )}

      {!isInstalled && isInstallable && (
        <div className="bg-blue-50 dark:bg-blue-950/40 border-b border-blue-200 dark:border-blue-800 px-4 py-1.5 text-xs text-blue-900 dark:text-blue-200 flex items-center justify-between gap-3">
          <span>Pasang DailyMate AI sebagai aplikasi desktop/mobile (PWA) untuk akses cepat.</span>
          <button
            type="button"
            onClick={() => void install()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Install App
          </button>
        </div>
      )}

      {!isInstalled && !isInstallable && isIOS && showIOSGuide && (
        <div className="bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-4 py-2 text-xs text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <Share className="w-3.5 h-3.5" />
            Di Safari iOS, ketuk Bagikan lalu pilih <strong>Add to Home Screen</strong>.
          </span>
          <button type="button" onClick={() => setShowIOSGuide(false)} className="underline">
            Tutup
          </button>
        </div>
      )}
    </>
  );
}
