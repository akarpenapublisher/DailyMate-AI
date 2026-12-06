import { AlertTriangle, X } from 'lucide-react';
import { useState } from 'react';
import { useDailyMate } from '../../context/DailyMateContext';

export function ConfirmActionModal() {
  const { confirmRequest, closeConfirmation } = useDailyMate();
  const [submitting, setSubmitting] = useState(false);

  if (!confirmRequest) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await confirmRequest.onConfirm();
      closeConfirmation();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                confirmRequest.danger
                  ? 'bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400'
                  : 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {confirmRequest.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={closeConfirmation}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          {confirmRequest.description}
        </p>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={closeConfirmation}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleConfirm()}
            className={`px-4 py-2 rounded-xl text-sm font-medium text-white transition-colors ${
              confirmRequest.danger
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {submitting ? 'Memproses...' : confirmRequest.confirmLabel || 'Konfirmasi'}
          </button>
        </div>
      </div>
    </div>
  );
}
