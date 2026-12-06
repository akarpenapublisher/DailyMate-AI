import type {
  AgendaItem,
  AIMemoryItem,
  AuditLogItem,
  AutomationRuleItem,
  BillItem,
  BudgetItem,
  DashboardWidgetConfig,
  FamilyMemberItem,
  FinanceAccountItem,
  KnowledgeNoteItem,
  MilestoneItem,
  NotificationLogItem,
  ProjectItem,
  ReminderItem,
  TaskItem,
  TransactionItem,
} from '../types/dailymate';

/**
 * Data awal DailyMate.
 *
 * Sejak Desember 2026 aplikasi TIDAK lagi memakai data contoh/dummy.
 * Semua koleksi data pengguna dimulai KOSONG — hanya data nyata yang
 * dimasukkan pengguna (atau dibaca dari Google Calendar / Firestore)
 * yang akan tampil. Yang tersisa di sini hanyalah konfigurasi:
 * aturan kebijakan otomatisasi dan tata letak widget dashboard default.
 *
 * Nama fungsi `INITIAL_DEMO_DATA` dipertahankan agar pemanggil lama
 * (context & server) tidak perlu diubah, tetapi isinya kini kosong.
 */

export const DEMO_OWNER_ID = 'local-user';
export const DEMO_FAMILY_ID = 'local-family';

export interface DailyMateDataset {
  agendas: AgendaItem[];
  projects: ProjectItem[];
  milestones: MilestoneItem[];
  tasks: TaskItem[];
  familyMembers: FamilyMemberItem[];
  financeAccounts: FinanceAccountItem[];
  transactions: TransactionItem[];
  budgets: BudgetItem[];
  bills: BillItem[];
  reminders: ReminderItem[];
  notificationLogs: NotificationLogItem[];
  notes: KnowledgeNoteItem[];
  memories: AIMemoryItem[];
  automationRules: AutomationRuleItem[];
  auditLogs: AuditLogItem[];
  defaultWidgets: DashboardWidgetConfig[];
}

export const INITIAL_DEMO_DATA = (): DailyMateDataset => {
  const automationRules: AutomationRuleItem[] = [
    {
      id: 'rule-smart-task',
      ownerId: DEMO_OWNER_ID,
      actionType: 'smart_schedule_task',
      label: 'Penjadwalan Otomatis Tugas Fleksibel',
      policyLevel: 'confirm',
      protectedRestStart: '12:00',
      protectedRestEnd: '13:00',
    },
    {
      id: 'rule-reminder-routine',
      ownerId: DEMO_OWNER_ID,
      actionType: 'create_routine_reminder',
      label: 'Pembuatan Pengingat Rutinitas & Tagihan',
      policyLevel: 'auto',
    },
    {
      id: 'rule-delete-confirmed',
      ownerId: DEMO_OWNER_ID,
      actionType: 'delete_or_reschedule_confirmed',
      label: 'Ubah / Hapus Agenda Terkonfirmasi',
      policyLevel: 'restricted',
    },
    {
      id: 'rule-finance-action',
      ownerId: DEMO_OWNER_ID,
      actionType: 'external_financial_action',
      label: 'Transaksi / Komitmen Finansial Eksternal',
      policyLevel: 'restricted',
    },
  ];

  const defaultWidgets: DashboardWidgetConfig[] = [
    { id: 'today_agenda', label: "Today's Agenda", visible: true },
    { id: 'upcoming_events', label: 'Upcoming Events', visible: true },
    { id: 'my_tasks', label: 'My Tasks', visible: true },
    { id: 'family_activities', label: 'Family Activities', visible: true },
    { id: 'project_progress', label: 'Project Progress', visible: true },
    { id: 'finance_summary', label: 'Finance Summary', visible: true },
    { id: 'upcoming_bills', label: 'Upcoming Bills', visible: true },
    { id: 'ai_suggestions', label: 'AI Suggestions', visible: true },
    { id: 'travel_schedule', label: 'Travel Schedule', visible: true },
  ];

  return {
    agendas: [],
    projects: [],
    milestones: [],
    tasks: [],
    familyMembers: [],
    financeAccounts: [],
    transactions: [],
    budgets: [],
    bills: [],
    reminders: [],
    notificationLogs: [],
    notes: [],
    memories: [],
    automationRules,
    auditLogs: [],
    defaultWidgets,
  };
};
