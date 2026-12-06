import { AlertTriangle, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AuthModal } from './components/auth/AuthModal';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';
import { ConfirmActionModal } from './components/modals/ConfirmActionModal';
import { QuickAddModal } from './components/modals/QuickAddModal';
import { DailyMateProvider, useDailyMate } from './context/DailyMateContext';
import { AIIntelligencePage } from './pages/AIIntelligencePage';
import { CalendarPage } from './pages/CalendarPage';
import { DashboardPage } from './pages/DashboardPage';
import { FamilyPage } from './pages/FamilyPage';
import { FinancePage } from './pages/FinancePage';
import { KnowledgePage } from './pages/KnowledgePage';
import { ProjectsPage } from './pages/ProjectsPage';
import { RemindersPage } from './pages/RemindersPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TasksPage } from './pages/TasksPage';
import { TravelPage } from './pages/TravelPage';

function DailyMateRouter() {
  const { activeNav } = useDailyMate();

  switch (activeNav) {
    case 'dashboard':
      return <DashboardPage />;
    case 'calendar':
      return <CalendarPage />;
    case 'tasks':
      return <TasksPage />;
    case 'projects':
      return <ProjectsPage />;
    case 'family':
      return <FamilyPage />;
    case 'travel':
      return <TravelPage />;
    case 'finance':
      return <FinancePage />;
    case 'reminders':
      return <RemindersPage />;
    case 'ai':
      return <AIIntelligencePage />;
    case 'knowledge':
      return <KnowledgePage />;
    case 'reports':
      return <ReportsPage />;
    case 'settings':
      return <SettingsPage />;
    default:
      return <DashboardPage />;
  }
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  return (
    <ErrorBoundary>
      {mapsQuotaExceeded && (
        <div className="sticky top-0 z-50 bg-amber-50 dark:bg-amber-950 border-b border-amber-300 dark:border-amber-700 px-4 py-2 text-xs text-amber-950 dark:text-amber-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Kuota demo Google Maps Platform telah terlampaui atau kunci tidak valid. Fitur rute otomatis beralih ke estimasi manual.{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold underline"
              >
                Pelajari cara mengatasi kuota Google Maps
              </a>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMapsQuotaExceeded(false)}
            aria-label="Tutup peringatan kuota"
            className="p-1 rounded hover:bg-amber-200/60 dark:hover:bg-amber-900"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <DailyMateProvider>
        <AppShell>
          <DailyMateRouter />
        </AppShell>
        <QuickAddModal />
        <AuthModal />
        <ConfirmActionModal />
      </DailyMateProvider>
    </ErrorBoundary>
  );
}
