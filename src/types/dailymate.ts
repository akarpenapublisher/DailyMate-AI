export type AppMode = 'demo' | 'live';
export type AppLanguage = 'id' | 'en';
export type ThemeMode = 'light' | 'dark' | 'system';

export type AgendaCategory = 'Personal' | 'Office' | 'Business' | 'Projects' | 'Organization' | 'Family';
export type PriorityLevel = 'Urgent' | 'High' | 'Medium' | 'Low';
export type AgendaStatus = 'Planned' | 'Confirmed' | 'In Progress' | 'Completed' | 'Cancelled' | 'Rescheduled';
export type VisibilityLevel = 'private' | 'shared' | 'restricted';

export type TaskStatus = 'To Do' | 'In Progress' | 'Waiting' | 'Completed' | 'Cancelled';
export type ProjectStatus = 'Planning' | 'Active' | 'On Hold' | 'Completed' | 'Archived';
export type FamilyRole = 'owner' | 'adult' | 'child' | 'guest';
export type AutomationPolicy = 'auto' | 'confirm' | 'restricted';

export type IntegrationStatus =
  | 'Connected'
  | 'Not Connected'
  | 'Configuration Required'
  | 'Error'
  | 'Disabled';

export type NavSection =
  | 'dashboard'
  | 'calendar'
  | 'tasks'
  | 'projects'
  | 'family'
  | 'travel'
  | 'finance'
  | 'reminders'
  | 'ai'
  | 'knowledge'
  | 'reports'
  | 'settings';

export interface AgendaItem {
  id: string;
  ownerId: string;
  familyId?: string;
  title: string;
  description?: string;
  category: AgendaCategory;
  startDate: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endDate: string;
  endTime: string;
  timezone: string; // Asia/Jakarta
  location?: string;
  locationLat?: number;
  locationLng?: number;
  participants?: string[];
  priority: PriorityLevel;
  status: AgendaStatus;
  visibility: VisibilityLevel;
  reminderMinutes?: number;
  recurrence?: string;
  notes?: string;
  googleCalendarEventId?: string;
  idempotencyKey?: string;
  isDemo?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SubTaskItem {
  id: string;
  title: string;
  done: boolean;
}

export interface TaskItem {
  id: string;
  ownerId: string;
  familyId?: string;
  projectId?: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: PriorityLevel;
  deadline?: string; // YYYY-MM-DD
  assigneeName?: string;
  subtasks?: SubTaskItem[];
  dependencies?: string[];
  recurring?: string;
  progress: number;
  visibility: VisibilityLevel;
  notes?: string;
  isDemo?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface MilestoneItem {
  id: string;
  ownerId: string;
  projectId: string;
  title: string;
  dueDate: string;
  status: 'Pending' | 'Reached' | 'Delayed';
}

export interface ProjectItem {
  id: string;
  ownerId: string;
  familyId?: string;
  title: string;
  description?: string;
  category: string;
  startDate: string;
  targetCompletion: string;
  status: ProjectStatus;
  progress: number;
  members?: string[];
  visibility: VisibilityLevel;
  notes?: string;
  isDemo?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface FamilyMemberItem {
  id: string;
  ownerId: string;
  familyId: string;
  memberUserId?: string;
  displayName: string;
  role: FamilyRole;
  whatsappPhone?: string;
  whatsappVerified: boolean;
  canViewSharedCalendar: boolean;
  canViewFinance: boolean;
  childSafeMode: boolean;
  isDemo?: boolean;
}

export interface FinanceAccountItem {
  id: string;
  ownerId: string;
  name: string;
  type: 'Cash' | 'Bank' | 'E-Wallet' | 'Savings';
  balance: number;
  currency: 'IDR';
  visibility: 'private' | 'shared';
}

export interface TransactionItem {
  id: string;
  ownerId: string;
  type: 'income' | 'expense';
  amount: number;
  category: string;
  description: string;
  paymentMethod?: string;
  date: string; // YYYY-MM-DD
  notes?: string;
  idempotencyKey?: string;
  visibility: 'private' | 'shared';
  isDemo?: boolean;
}

export interface BudgetItem {
  id: string;
  ownerId: string;
  category: string;
  monthlyLimit: number;
  month: string; // YYYY-MM
  visibility: 'private' | 'shared';
}

export interface BillItem {
  id: string;
  ownerId: string;
  title: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  recurring?: string;
  status: 'unpaid' | 'paid' | 'overdue';
  visibility: 'private' | 'shared';
}

export type ReminderType =
  | 'agenda'
  | 'task_deadline'
  | 'overdue_task'
  | 'bill'
  | 'family'
  | 'preparation'
  | 'travel'
  | 'daily_briefing'
  | 'weekly_review';

export type NotificationChannel = 'whatsapp_muse' | 'fcm' | 'email' | 'google_calendar';

export interface ReminderItem {
  id: string;
  ownerId: string;
  title: string;
  type: ReminderType;
  channel: NotificationChannel;
  recipient?: string;
  scheduledAt: string;
  frequency?: string;
  priority: PriorityLevel;
  status: 'Scheduled' | 'Sent' | 'Failed' | 'Deduplicated';
  retryCount?: number;
  dedupKey?: string;
  visibility: 'private' | 'shared';
}

export interface NotificationLogItem {
  id: string;
  ownerId: string;
  reminderId: string;
  channel: string;
  status: 'delivered' | 'failed' | 'pending_config';
  message: string;
  createdAt: string;
}

export interface KnowledgeNoteItem {
  id: string;
  ownerId: string;
  title: string;
  content: string;
  category: 'quick_note' | 'idea' | 'important' | 'decision' | 'activity';
  tags?: string[];
  projectId?: string;
  visibility: 'private' | 'shared';
  createdAt: string;
  updatedAt: string;
}

export interface AIMemoryItem {
  id: string;
  ownerId: string;
  memoryType: 'profile' | 'routine' | 'preference' | 'activity' | 'decision' | 'project' | 'family' | 'finance';
  factType: 'fact' | 'preference' | 'inference' | 'recommendation';
  content: string;
  source: string;
  retentionDays?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AutomationRuleItem {
  id: string;
  ownerId: string;
  actionType: string;
  label: string;
  policyLevel: AutomationPolicy;
  protectedRestStart?: string;
  protectedRestEnd?: string;
}

export interface AuditLogItem {
  id: string;
  ownerId: string;
  actor: string;
  action: string;
  targetCollection: string;
  targetId?: string;
  policyLevel: AutomationPolicy | 'manual';
  reversible: boolean;
  previousState?: Record<string, unknown>;
  createdAt: string;
}

export interface TravelPlanItem {
  id: string;
  agendaId?: string;
  title: string;
  origin: string;
  destination: string;
  destinationLat?: number;
  destinationLng?: number;
  eventStartTime: string; // HH:mm
  eventDate: string;
  estimatedDurationMin?: number;
  distanceKm?: number;
  bufferMin: number;
  recommendedDeparture?: string;
  status: 'calculated' | 'manual_only' | 'maps_not_connected';
}

export interface DashboardWidgetConfig {
  id:
    | 'today_agenda'
    | 'upcoming_events'
    | 'my_tasks'
    | 'family_activities'
    | 'project_progress'
    | 'finance_summary'
    | 'upcoming_bills'
    | 'ai_suggestions'
    | 'travel_schedule';
  label: string;
  visible: boolean;
}

export interface IntegrationStateInfo {
  provider: string;
  name: string;
  status: IntegrationStatus;
  details: string;
  lastSyncAt?: string;
  setupGuide: string[];
}

export interface AssistantActionResult {
  reply: string;
  intent: string;
  confidenceNote?: string;
  requiresConfirmation?: boolean;
  proposedAction?: {
    type: string;
    payload: Record<string, unknown>;
    summary: string;
  };
  executedActions?: Array<{
    type: string;
    summary: string;
    targetId?: string;
  }>;
  memoryUpdates?: Array<{
    memoryType: AIMemoryItem['memoryType'];
    factType: AIMemoryItem['factType'];
    content: string;
  }>;
}
