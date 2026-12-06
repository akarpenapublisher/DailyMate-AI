import type { LucideIcon } from 'lucide-react';
import { CalendarDays } from 'lucide-react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

/**
 * Empty state standar DailyMate: ikon lembut, judul, penjelasan singkat,
 * dan tombol aksi. Dipakai di semua halaman yang datanya masih kosong
 * (aplikasi dimulai tanpa data dummy).
 */
export function EmptyState({
  icon: Icon = CalendarDays,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="dm-empty">
      <span className="flex items-center justify-center w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
        <Icon className="w-6 h-6" />
      </span>
      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h4>
      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="dm-btn dm-btn-primary mt-1"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
