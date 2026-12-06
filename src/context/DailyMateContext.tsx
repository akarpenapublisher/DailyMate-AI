import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { INITIAL_DEMO_DATA } from '../data/demoData';
import {
  auth,
  clearCachedGoogleAccessToken,
  db,
  getCachedGoogleAccessToken,
  handleFirestoreError,
  logoutFirebase,
  OperationType,
  signInWithGoogleWorkspace,
  subscribeAuth,
} from '../services/firebase';
import {
  deleteGoogleCalendarEvent,
  fetchGoogleCalendarEvents,
  pushAgendaToGoogleCalendar,
} from '../services/googleCalendarService';
import type {
  AgendaItem,
  AIMemoryItem,
  AppLanguage,
  AppMode,
  AssistantActionResult,
  AuditLogItem,
  AutomationRuleItem,
  BillItem,
  BudgetItem,
  DashboardWidgetConfig,
  FamilyMemberItem,
  FamilyRole,
  FinanceAccountItem,
  IntegrationStateInfo,
  KnowledgeNoteItem,
  MilestoneItem,
  NavSection,
  NotificationLogItem,
  ProjectItem,
  ReminderItem,
  TaskItem,
  ThemeMode,
  TransactionItem,
} from '../types/dailymate';
import { formatIDR, getHariTanggalWIB } from '../utils/formatters';
import { canModifyAgenda } from '../utils/permissions';

export interface ConfirmModalRequest {
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface DailyMateContextValue {
  mode: AppMode;
  setMode: (m: AppMode) => void;
  user: User | null;
  authReady: boolean;
  googleAccessToken: string | null;
  activeRolePreview: FamilyRole;
  setActiveRolePreview: (r: FamilyRole) => void;
  theme: ThemeMode;
  setTheme: (t: ThemeMode) => void;
  language: AppLanguage;
  setLanguage: (l: AppLanguage) => void;
  activeNav: NavSection;
  setActiveNav: (n: NavSection) => void;
  loadingLive: boolean;
  statusBanner: { type: 'info' | 'success' | 'error'; message: string } | null;
  clearStatusBanner: () => void;
  notify: (message: string, type?: 'info' | 'success' | 'error') => void;
  confirmRequest: ConfirmModalRequest | null;
  requestConfirmation: (req: ConfirmModalRequest) => void;
  closeConfirmation: () => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  quickAddOpen: boolean;
  setQuickAddOpen: (open: boolean) => void;

  // Domain Data
  agendas: AgendaItem[];
  tasks: TaskItem[];
  projects: ProjectItem[];
  milestones: MilestoneItem[];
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
  widgets: DashboardWidgetConfig[];
  integrations: IntegrationStateInfo[];
  webhookUrl: string;
  museLogs: Array<{ id: string; timestamp: string; event: string; status: string; detail: string }>;

  // Auth & Sync Actions
  handleGoogleSignIn: () => Promise<void>;
  handleLogout: () => Promise<void>;
  loadSampleDataToLiveAccount: () => Promise<void>;
  refreshLiveData: () => Promise<void>;
  refreshIntegrations: () => Promise<void>;
  syncWithGoogleCalendar: () => Promise<void>;
  toggleWidget: (id: DashboardWidgetConfig['id']) => void;

  // Domain CRUD
  addAgenda: (input: Omit<AgendaItem, 'id' | 'ownerId'>) => Promise<AgendaItem>;
  updateAgenda: (id: string, patch: Partial<AgendaItem>, isAI?: boolean, userConfirmed?: boolean) => Promise<void>;
  deleteAgenda: (id: string, isAI?: boolean, userConfirmed?: boolean) => Promise<void>;
  duplicateAgenda: (agenda: AgendaItem) => Promise<void>;

  addTask: (input: Omit<TaskItem, 'id' | 'ownerId'>) => Promise<TaskItem>;
  updateTask: (id: string, patch: Partial<TaskItem>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;

  addProject: (input: Omit<ProjectItem, 'id' | 'ownerId'>) => Promise<ProjectItem>;
  updateProject: (id: string, patch: Partial<ProjectItem>) => Promise<void>;
  addMilestone: (input: Omit<MilestoneItem, 'id' | 'ownerId'>) => Promise<void>;
  toggleMilestoneStatus: (id: string) => Promise<void>;

  addFamilyMember: (input: Omit<FamilyMemberItem, 'id' | 'ownerId' | 'familyId'>) => Promise<void>;
  updateFamilyMember: (id: string, patch: Partial<FamilyMemberItem>) => Promise<void>;

  addTransaction: (input: Omit<TransactionItem, 'id' | 'ownerId'>) => Promise<void>;
  addBill: (input: Omit<BillItem, 'id' | 'ownerId'>) => Promise<void>;
  markBillPaid: (id: string) => Promise<void>;
  addBudget: (input: Omit<BudgetItem, 'id' | 'ownerId'>) => Promise<void>;

  addReminder: (input: Omit<ReminderItem, 'id' | 'ownerId'>) => Promise<void>;
  retryReminder: (id: string) => Promise<void>;

  addNote: (input: Omit<KnowledgeNoteItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  deleteNote: (id: string) => Promise<void>;

  addMemory: (input: Omit<AIMemoryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateMemory: (id: string, content: string) => Promise<void>;
  deleteMemory: (id: string) => Promise<void>;

  updateAutomationPolicy: (id: string, policyLevel: AutomationRuleItem['policyLevel']) => Promise<void>;
  revertAuditLog: (logId: string) => Promise<void>;

  // AI Helpers
  getAuthHeaders: () => Promise<Record<string, string>>;
  buildAiContextPayload: () => Record<string, string>;
  executeProposedAiAction: (result: AssistantActionResult, confirmed: boolean) => Promise<string>;
  exportAllDataJson: () => void;
}

const DailyMateContext = createContext<DailyMateContextValue | null>(null);

function cleanUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out as Partial<T>;
}

function makeId(prefix: string): string {
  const rand = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
    : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${rand}`;
}

export function DailyMateProvider({ children }: { children: React.ReactNode }) {
  const initialDemo = useMemo(() => INITIAL_DEMO_DATA(), []);

  const [mode, setModeState] = useState<AppMode>('demo');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);
  const [activeRolePreview, setActiveRolePreview] = useState<FamilyRole>('owner');
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('dailymate_theme');
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    }
    return 'light';
  });
  const [language, setLanguage] = useState<AppLanguage>('id');
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [loadingLive, setLoadingLive] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: 'info' | 'success' | 'error';
    message: string;
  } | null>(null);
  const [confirmRequest, setConfirmRequest] = useState<ConfirmModalRequest | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  // Domain States (initialized with Demo Data when in Demo Mode)
  const [agendas, setAgendas] = useState<AgendaItem[]>(initialDemo.agendas);
  const [tasks, setTasks] = useState<TaskItem[]>(initialDemo.tasks);
  const [projects, setProjects] = useState<ProjectItem[]>(initialDemo.projects);
  const [milestones, setMilestones] = useState<MilestoneItem[]>(initialDemo.milestones);
  const [familyMembers, setFamilyMembers] = useState<FamilyMemberItem[]>(initialDemo.familyMembers);
  const [financeAccounts, setFinanceAccounts] = useState<FinanceAccountItem[]>(initialDemo.financeAccounts);
  const [transactions, setTransactions] = useState<TransactionItem[]>(initialDemo.transactions);
  const [budgets, setBudgets] = useState<BudgetItem[]>(initialDemo.budgets);
  const [bills, setBills] = useState<BillItem[]>(initialDemo.bills);
  const [reminders, setReminders] = useState<ReminderItem[]>(initialDemo.reminders);
  const [notificationLogs, setNotificationLogs] = useState<NotificationLogItem[]>(initialDemo.notificationLogs);
  const [notes, setNotes] = useState<KnowledgeNoteItem[]>(initialDemo.notes);
  const [memories, setMemories] = useState<AIMemoryItem[]>(initialDemo.memories);
  const [automationRules, setAutomationRules] = useState<AutomationRuleItem[]>(initialDemo.automationRules);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>(initialDemo.auditLogs);
  const [widgets, setWidgets] = useState<DashboardWidgetConfig[]>(initialDemo.defaultWidgets);

  const [integrations, setIntegrations] = useState<IntegrationStateInfo[]>([]);
  const [webhookUrl, setWebhookUrl] = useState<string>('');
  const [museLogs, setMuseLogs] = useState<
    Array<{ id: string; timestamp: string; event: string; status: string; detail: string }>
  >([]);

  const notify = useCallback((message: string, type: 'info' | 'success' | 'error' = 'info') => {
    setStatusBanner({ type, message });
  }, []);

  const clearStatusBanner = useCallback(() => setStatusBanner(null), []);

  const requestConfirmation = useCallback((req: ConfirmModalRequest) => {
    setConfirmRequest(req);
  }, []);

  const closeConfirmation = useCallback(() => {
    setConfirmRequest(null);
  }, []);

  // Theme application
  useEffect(() => {
    const root = document.documentElement;
    const isDark =
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    root.classList.toggle('dark', isDark);
    window.localStorage.setItem('dailymate_theme', theme);
  }, [theme]);

  const setTheme = useCallback((t: ThemeMode) => setThemeState(t), []);

  const loadDemoDataset = useCallback(() => {
    const fresh = INITIAL_DEMO_DATA();
    setAgendas(fresh.agendas);
    setTasks(fresh.tasks);
    setProjects(fresh.projects);
    setMilestones(fresh.milestones);
    setFamilyMembers(fresh.familyMembers);
    setFinanceAccounts(fresh.financeAccounts);
    setTransactions(fresh.transactions);
    setBudgets(fresh.budgets);
    setBills(fresh.bills);
    setReminders(fresh.reminders);
    setNotificationLogs(fresh.notificationLogs);
    setNotes(fresh.notes);
    setMemories(fresh.memories);
    setAutomationRules(fresh.automationRules);
    setAuditLogs(fresh.auditLogs);
    setActiveRolePreview('owner');
  }, []);

  const clearLiveDataset = useCallback(() => {
    setAgendas([]);
    setTasks([]);
    setProjects([]);
    setMilestones([]);
    setFamilyMembers([]);
    setFinanceAccounts([]);
    setTransactions([]);
    setBudgets([]);
    setBills([]);
    setReminders([]);
    setNotificationLogs([]);
    setNotes([]);
    setMemories([]);
    setAuditLogs([]);
  }, []);

  const ownerUid = mode === 'live' && user ? user.uid : 'demo-user-irfan';

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    if (mode === 'live' && user) {
      const token = await user.getIdToken();
      return {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      };
    }
    return {
      'X-DailyMate-Mode': 'demo',
      'Content-Type': 'application/json',
    };
  }, [mode, user]);

  const refreshIntegrations = useCallback(async () => {
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/v1/integrations/status', { headers });
      if (!res.ok) return;
      const data = (await res.json()) as {
        integrations?: IntegrationStateInfo[];
        webhookUrl?: string;
        museLogs?: Array<{ id: string; timestamp: string; event: string; status: string; detail: string }>;
      };
      if (data.integrations) {
        const mapped = data.integrations.map((item) => {
          if (item.provider === 'google_calendar' && googleAccessToken) {
            return {
              ...item,
              status: 'Connected' as const,
              details: 'Sesi Google Calendar & Drive OAuth 2.0 aktif pada browser ini.',
            };
          }
          return item;
        });
        setIntegrations(mapped);
      }
      if (data.webhookUrl) setWebhookUrl(data.webhookUrl);
      if (data.museLogs) setMuseLogs(data.museLogs);
    } catch {
      // Non-fatal
    }
  }, [getAuthHeaders, googleAccessToken]);

  const refreshLiveData = useCallback(async () => {
    if (!auth.currentUser) return;
    const uid = auth.currentUser.uid;
    setLoadingLive(true);
    try {
      const fetchCol = async <T,>(colName: string): Promise<T[]> => {
        try {
          const q = query(collection(db, colName), where('ownerId', '==', uid), limit(50));
          const snap = await getDocs(q);
          return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, colName);
        }
      };

      const [
        liveAgendas,
        liveTasks,
        liveProjects,
        liveMilestones,
        liveMembers,
        liveAccounts,
        liveTx,
        liveBudgets,
        liveBills,
        liveReminders,
        liveNotifLogs,
        liveNotes,
        liveMemories,
        liveRules,
        liveAudit,
      ] = await Promise.all([
        fetchCol<AgendaItem>('agendas'),
        fetchCol<TaskItem>('tasks'),
        fetchCol<ProjectItem>('projects'),
        fetchCol<MilestoneItem>('milestones'),
        fetchCol<FamilyMemberItem>('familyMembers'),
        fetchCol<FinanceAccountItem>('financeAccounts'),
        fetchCol<TransactionItem>('transactions'),
        fetchCol<BudgetItem>('budgets'),
        fetchCol<BillItem>('bills'),
        fetchCol<ReminderItem>('reminders'),
        fetchCol<NotificationLogItem>('notifications'),
        fetchCol<KnowledgeNoteItem>('notes'),
        fetchCol<AIMemoryItem>('memories'),
        fetchCol<AutomationRuleItem>('automationRules'),
        fetchCol<AuditLogItem>('auditLogs'),
      ]);

      setAgendas(liveAgendas);
      setTasks(liveTasks);
      setProjects(liveProjects);
      setMilestones(liveMilestones);
      setFamilyMembers(liveMembers);
      setFinanceAccounts(liveAccounts);
      setTransactions(liveTx);
      setBudgets(liveBudgets);
      setBills(liveBills);
      setReminders(liveReminders);
      setNotificationLogs(liveNotifLogs);
      setNotes(liveNotes);
      setMemories(liveMemories);
      if (liveRules.length > 0) setAutomationRules(liveRules);
      setAuditLogs(liveAudit);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat data Firestore.';
      if (msg.includes('permission') || msg.includes('Missing or insufficient')) {
        notify(
          'Akses Firestore ditolak atau email belum terverifikasi. Pastikan Anda masuk dengan akun Google terverifikasi.',
          'error'
        );
      } else {
        notify('Gagal memuat data Live Firestore.', 'error');
      }
    } finally {
      setLoadingLive(false);
    }
  }, [notify]);

  // Auth subscription
  useEffect(() => {
    const unsub = subscribeAuth((fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
      setGoogleAccessToken(getCachedGoogleAccessToken());
      if (fbUser) {
        setModeState('live');
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (mode === 'live' && authReady && user) {
      // Ensure user profile doc exists safely
      const initProfile = async () => {
        try {
          await setDoc(
            doc(db, 'users', user.uid),
            {
              ownerId: user.uid,
              displayName: (user.displayName || user.email || 'Pengguna').slice(0, 120),
              role: 'owner',
              timezone: 'Asia/Jakarta',
              language: 'id',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch {
          // Ignore if already exists / rule immutable check
        }
      };
      void initProfile();
      void refreshLiveData();
    } else if (mode === 'demo') {
      loadDemoDataset();
    }
  }, [mode, authReady, user, refreshLiveData, loadDemoDataset]);

  useEffect(() => {
    void refreshIntegrations();
  }, [refreshIntegrations, mode, user]);

  const setMode = useCallback(
    (nextMode: AppMode) => {
      if (nextMode === 'live' && !user) {
        setAuthModalOpen(true);
        notify('Silakan masuk terlebih dahulu untuk mengaktifkan Live Mode.', 'info');
        return;
      }
      setModeState(nextMode);
      if (nextMode === 'demo') {
        loadDemoDataset();
        notify('Beralih ke Demo Mode ([Contoh]). Data aman untuk simulasi.', 'info');
      } else {
        clearLiveDataset();
        notify('Live Mode aktif. Terhubung ke Firebase Firestore.', 'success');
      }
    },
    [user, loadDemoDataset, clearLiveDataset, notify]
  );

  const handleGoogleSignIn = useCallback(async () => {
    try {
      const { user: signedUser, accessToken } = await signInWithGoogleWorkspace();
      setUser(signedUser);
      setGoogleAccessToken(accessToken);
      setModeState('live');
      setAuthModalOpen(false);
      notify(`Berhasil masuk sebagai ${signedUser.displayName || signedUser.email} (Live Mode).`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      notify(msg, 'error');
    }
  }, [notify]);

  const handleLogout = useCallback(async () => {
    await logoutFirebase();
    clearCachedGoogleAccessToken();
    setGoogleAccessToken(null);
    setUser(null);
    setModeState('demo');
    loadDemoDataset();
    notify('Anda telah keluar. Kembali ke Demo Mode.', 'info');
  }, [loadDemoDataset, notify]);

  const appendAudit = useCallback(
    async (
      action: string,
      targetCollection: string,
      targetId: string | undefined,
      policyLevel: AuditLogItem['policyLevel'],
      previousState?: Record<string, unknown>
    ) => {
      const id = makeId('audit');
      const item: AuditLogItem = {
        id,
        ownerId: ownerUid,
        actor: 'Pengguna / DailyMate AI',
        action: action.slice(0, 120),
        targetCollection,
        targetId,
        policyLevel,
        reversible: Boolean(previousState),
        previousState,
        createdAt: new Date().toISOString(),
      };
      setAuditLogs((prev) => [item, ...prev].slice(0, 50));

      if (mode === 'live' && user) {
        try {
          await setDoc(
            doc(db, 'auditLogs', id),
            cleanUndefined({
              ownerId: user.uid,
              actor: item.actor,
              action: item.action,
              targetCollection: item.targetCollection,
              targetId: item.targetId,
              policyLevel: item.policyLevel,
              reversible: item.reversible,
              createdAt: serverTimestamp(),
            })
          );
        } catch {
          // Non-fatal audit write
        }
      }
    },
    [mode, ownerUid, user]
  );

  // Load sample template explicitly into user's Firestore account
  const loadSampleDataToLiveAccount = useCallback(async () => {
    if (mode !== 'live' || !user) {
      notify('Masuk ke Live Mode terlebih dahulu untuk menyalin template contoh.', 'error');
      return;
    }
    const sample = INITIAL_DEMO_DATA();
    setLoadingLive(true);
    try {
      const famId = makeId('fam');
      await setDoc(doc(db, 'families', famId), {
        ownerId: user.uid,
        name: 'Keluarga Utama',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const ag of sample.agendas.slice(0, 3)) {
        const id = makeId('ag');
        await setDoc(
          doc(db, 'agendas', id),
          cleanUndefined({
            ownerId: user.uid,
            familyId: famId,
            title: ag.title,
            description: ag.description,
            category: ag.category,
            startDate: ag.startDate,
            startTime: ag.startTime,
            endDate: ag.endDate,
            endTime: ag.endTime,
            timezone: ag.timezone,
            location: ag.location,
            priority: ag.priority,
            status: ag.status,
            visibility: ag.visibility,
            reminderMinutes: ag.reminderMinutes,
            notes: ag.notes,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }

      for (const t of sample.tasks.slice(0, 3)) {
        const id = makeId('task');
        await setDoc(
          doc(db, 'tasks', id),
          cleanUndefined({
            ownerId: user.uid,
            familyId: famId,
            title: t.title,
            description: t.description,
            status: t.status,
            priority: t.priority,
            deadline: t.deadline,
            assigneeName: t.assigneeName,
            progress: t.progress,
            visibility: t.visibility,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }

      await refreshLiveData();
      notify('Template jadwal & tugas contoh berhasil disalin ke akun Firestore Anda.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyalin template contoh.', 'error');
    } finally {
      setLoadingLive(false);
    }
  }, [mode, user, refreshLiveData, notify]);

  // --- AGENDA CRUD ---
  const addAgenda = useCallback(
    async (input: Omit<AgendaItem, 'id' | 'ownerId'>): Promise<AgendaItem> => {
      const id = makeId('ag');
      const newItem: AgendaItem = {
        ...input,
        id,
        ownerId: ownerUid,
        timezone: input.timezone || 'Asia/Jakarta',
        isDemo: mode === 'demo',
      };

      setAgendas((prev) => [newItem, ...prev]);
      await appendAudit(`Membuat agenda: ${input.title}`, 'agendas', id, 'manual');

      if (mode === 'live' && user) {
        try {
          await setDoc(
            doc(db, 'agendas', id),
            cleanUndefined({
              ownerId: user.uid,
              familyId: input.familyId,
              title: input.title.slice(0, 160),
              description: input.description?.slice(0, 2000),
              category: input.category,
              startDate: input.startDate,
              startTime: input.startTime,
              endDate: input.endDate,
              endTime: input.endTime,
              timezone: 'Asia/Jakarta',
              location: input.location?.slice(0, 300),
              priority: input.priority,
              status: input.status,
              visibility: input.visibility,
              reminderMinutes: input.reminderMinutes,
              recurrence: input.recurrence,
              notes: input.notes?.slice(0, 2000),
              googleCalendarEventId: input.googleCalendarEventId,
              idempotencyKey: input.idempotencyKey,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `agendas/${id}`);
        }
      }
      return newItem;
    },
    [mode, ownerUid, user, appendAudit]
  );

  const updateAgenda = useCallback(
    async (id: string, patch: Partial<AgendaItem>, isAI = false, userConfirmed = false) => {
      const existing = agendas.find((a) => a.id === id);
      if (!existing) return;

      const check = canModifyAgenda(existing, ownerUid, isAI, userConfirmed);
      if (!check.allowed) {
        notify(check.reason || 'Aksi ditolak kebijakan keamanan.', 'error');
        throw new Error(check.reason);
      }

      setAgendas((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
      await appendAudit(
        `Mengubah agenda: ${existing.title}`,
        'agendas',
        id,
        isAI ? 'confirm' : 'manual',
        existing as unknown as Record<string, unknown>
      );

      if (mode === 'live' && user) {
        try {
          const allowedPatch = cleanUndefined({
            title: patch.title,
            description: patch.description,
            category: patch.category,
            startDate: patch.startDate,
            startTime: patch.startTime,
            endDate: patch.endDate,
            endTime: patch.endTime,
            timezone: patch.timezone,
            location: patch.location,
            priority: patch.priority,
            status: patch.status,
            visibility: patch.visibility,
            reminderMinutes: patch.reminderMinutes,
            recurrence: patch.recurrence,
            notes: patch.notes,
            googleCalendarEventId: patch.googleCalendarEventId,
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'agendas', id), allowedPatch);
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `agendas/${id}`);
        }
      }
    },
    [agendas, mode, ownerUid, user, appendAudit, notify]
  );

  const deleteAgenda = useCallback(
    async (id: string, isAI = false, userConfirmed = false) => {
      const existing = agendas.find((a) => a.id === id);
      if (!existing) return;

      const check = canModifyAgenda(existing, ownerUid, isAI, userConfirmed);
      if (!check.allowed) {
        notify(check.reason || 'Tidak boleh menghapus agenda terkonfirmasi tanpa persetujuan.', 'error');
        throw new Error(check.reason);
      }

      const executeDelete = async () => {
        if (existing.googleCalendarEventId && googleAccessToken) {
          await deleteGoogleCalendarEvent(googleAccessToken, existing.googleCalendarEventId);
        }
        setAgendas((prev) => prev.filter((a) => a.id !== id));
        await appendAudit(
          `Menghapus agenda: ${existing.title}`,
          'agendas',
          id,
          isAI ? 'restricted' : 'manual',
          existing as unknown as Record<string, unknown>
        );
        if (mode === 'live' && user) {
          try {
            await deleteDoc(doc(db, 'agendas', id));
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `agendas/${id}`);
          }
        }
        notify(`Agenda "${existing.title}" dihapus.`, 'info');
      };

      if (existing.googleCalendarEventId && googleAccessToken && !userConfirmed) {
        requestConfirmation({
          title: 'Hapus dari Google Calendar & DailyMate?',
          description: `Agenda "${existing.title}" tersinkronisasi ke Google Calendar Anda. Menghapus akan menghapus acara dari kalender Google juga.`,
          confirmLabel: 'Ya, Hapus Acara',
          danger: true,
          onConfirm: executeDelete,
        });
        return;
      }

      await executeDelete();
    },
    [agendas, googleAccessToken, mode, ownerUid, user, appendAudit, notify, requestConfirmation]
  );

  const duplicateAgenda = useCallback(
    async (agenda: AgendaItem) => {
      await addAgenda({
        title: `${agenda.title} (Salinan)`,
        description: agenda.description,
        category: agenda.category,
        startDate: agenda.startDate,
        startTime: agenda.startTime,
        endDate: agenda.endDate,
        endTime: agenda.endTime,
        timezone: agenda.timezone,
        location: agenda.location,
        priority: agenda.priority,
        status: 'Planned',
        visibility: agenda.visibility,
        reminderMinutes: agenda.reminderMinutes,
        notes: agenda.notes,
      });
      notify('Agenda berhasil diduplikasi.', 'success');
    },
    [addAgenda, notify]
  );

  const syncWithGoogleCalendar = useCallback(async () => {
    if (!googleAccessToken) {
      notify('Masuk dengan Google (Sign in with Google) terlebih dahulu untuk izin Calendar.', 'info');
      setAuthModalOpen(true);
      return;
    }
    try {
      const remoteEvents = await fetchGoogleCalendarEvents(googleAccessToken, ownerUid);
      let importedCount = 0;
      let pushedCount = 0;

      // Push local agendas missing googleCalendarEventId (with confirmation)
      const unpushed = agendas.filter((a) => !a.googleCalendarEventId && a.status !== 'Cancelled');
      if (unpushed.length > 0) {
        for (const ag of unpushed.slice(0, 5)) {
          const gId = await pushAgendaToGoogleCalendar(googleAccessToken, ag);
          await updateAgenda(ag.id, { googleCalendarEventId: gId }, false, true);
          pushedCount++;
        }
      }

      // Deduplicate & merge incoming Google events
      for (const remote of remoteEvents) {
        const exists = agendas.some(
          (local) =>
            local.id === remote.id ||
            (local.googleCalendarEventId && local.googleCalendarEventId === remote.googleCalendarEventId)
        );
        if (!exists) {
          await addAgenda(remote);
          importedCount++;
        }
      }

      notify(
        `Sinkronisasi Google Calendar selesai: ${importedCount} diimpor, ${pushedCount} dikirim ke Google Calendar.`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyinkronkan Google Calendar.', 'error');
    }
  }, [googleAccessToken, ownerUid, agendas, addAgenda, updateAgenda, notify]);

  // --- TASKS CRUD ---
  const addTask = useCallback(
    async (input: Omit<TaskItem, 'id' | 'ownerId'>): Promise<TaskItem> => {
      const id = makeId('task');
      const item: TaskItem = { ...input, id, ownerId: ownerUid, isDemo: mode === 'demo' };
      setTasks((prev) => [item, ...prev]);
      if (mode === 'live' && user) {
        try {
          await setDoc(
            doc(db, 'tasks', id),
            cleanUndefined({
              ownerId: user.uid,
              familyId: input.familyId,
              projectId: input.projectId,
              title: input.title.slice(0, 160),
              description: input.description?.slice(0, 2000),
              status: input.status,
              priority: input.priority,
              deadline: input.deadline,
              assigneeName: input.assigneeName,
              progress: input.progress,
              visibility: input.visibility,
              notes: input.notes?.slice(0, 2000),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `tasks/${id}`);
        }
      }
      return item;
    },
    [mode, ownerUid, user]
  );

  const updateTask = useCallback(
    async (id: string, patch: Partial<TaskItem>) => {
      setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
      if (mode === 'live' && user) {
        try {
          await updateDoc(
            doc(db, 'tasks', id),
            cleanUndefined({
              title: patch.title,
              description: patch.description,
              status: patch.status,
              priority: patch.priority,
              deadline: patch.deadline,
              assigneeName: patch.assigneeName,
              progress: patch.progress,
              visibility: patch.visibility,
              notes: patch.notes,
              projectId: patch.projectId,
              updatedAt: serverTimestamp(),
            })
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `tasks/${id}`);
        }
      }
    },
    [mode, user]
  );

  const deleteTask = useCallback(
    async (id: string) => {
      setTasks((prev) => prev.filter((t) => t.id !== id));
      if (mode === 'live' && user) {
        try {
          await deleteDoc(doc(db, 'tasks', id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `tasks/${id}`);
        }
      }
    },
    [mode, user]
  );

  // --- PROJECTS & MILESTONES ---
  const addProject = useCallback(
    async (input: Omit<ProjectItem, 'id' | 'ownerId'>): Promise<ProjectItem> => {
      const id = makeId('proj');
      const item: ProjectItem = { ...input, id, ownerId: ownerUid, isDemo: mode === 'demo' };
      setProjects((prev) => [item, ...prev]);
      if (mode === 'live' && user) {
        try {
          await setDoc(
            doc(db, 'projects', id),
            cleanUndefined({
              ownerId: user.uid,
              familyId: input.familyId,
              title: input.title.slice(0, 160),
              description: input.description?.slice(0, 2000),
              category: input.category,
              startDate: input.startDate,
              targetCompletion: input.targetCompletion,
              status: input.status,
              progress: input.progress,
              visibility: input.visibility,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `projects/${id}`);
        }
      }
      return item;
    },
    [mode, ownerUid, user]
  );

  const updateProject = useCallback(
    async (id: string, patch: Partial<ProjectItem>) => {
      setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
      if (mode === 'live' && user) {
        try {
          await updateDoc(
            doc(db, 'projects', id),
            cleanUndefined({
              title: patch.title,
              description: patch.description,
              category: patch.category,
              startDate: patch.startDate,
              targetCompletion: patch.targetCompletion,
              status: patch.status,
              progress: patch.progress,
              visibility: patch.visibility,
              updatedAt: serverTimestamp(),
            })
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `projects/${id}`);
        }
      }
    },
    [mode, user]
  );

  const addMilestone = useCallback(
    async (input: Omit<MilestoneItem, 'id' | 'ownerId'>) => {
      const id = makeId('ms');
      const item: MilestoneItem = { ...input, id, ownerId: ownerUid };
      setMilestones((prev) => [...prev, item]);
      if (mode === 'live' && user) {
        try {
          await setDoc(doc(db, 'milestones', id), {
            ownerId: user.uid,
            projectId: input.projectId,
            title: input.title.slice(0, 160),
            dueDate: input.dueDate,
            status: input.status,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `milestones/${id}`);
        }
      }
    },
    [mode, ownerUid, user]
  );

  const toggleMilestoneStatus = useCallback(
    async (id: string) => {
      const target = milestones.find((m) => m.id === id);
      if (!target) return;
      const nextStatus: MilestoneItem['status'] = target.status === 'Reached' ? 'Pending' : 'Reached';
      setMilestones((prev) => prev.map((m) => (m.id === id ? { ...m, status: nextStatus } : m)));
      if (mode === 'live' && user) {
        await updateDoc(doc(db, 'milestones', id), { status: nextStatus, updatedAt: serverTimestamp() });
      }
    },
    [milestones, mode, user]
  );

  // --- FAMILY MEMBERS ---
  const addFamilyMember = useCallback(
    async (input: Omit<FamilyMemberItem, 'id' | 'ownerId' | 'familyId'>) => {
      const id = makeId('fm');
      const famId = familyMembers[0]?.familyId || makeId('fam');
      const item: FamilyMemberItem = { ...input, id, ownerId: ownerUid, familyId: famId };
      setFamilyMembers((prev) => [...prev, item]);
      if (mode === 'live' && user) {
        try {
          // Ensure parent family doc exists for firestore.rules Master Gate
          await setDoc(
            doc(db, 'families', famId),
            {
              ownerId: user.uid,
              name: 'Keluarga DailyMate',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
          await setDoc(
            doc(db, 'familyMembers', id),
            cleanUndefined({
              ownerId: user.uid,
              familyId: famId,
              displayName: input.displayName.slice(0, 120),
              role: input.role,
              whatsappVerified: input.whatsappVerified,
              canViewSharedCalendar: input.canViewSharedCalendar,
              canViewFinance: input.canViewFinance,
              childSafeMode: input.childSafeMode,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `familyMembers/${id}`);
        }
      }
    },
    [familyMembers, mode, ownerUid, user]
  );

  const updateFamilyMember = useCallback(
    async (id: string, patch: Partial<FamilyMemberItem>) => {
      setFamilyMembers((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
      if (mode === 'live' && user) {
        await updateDoc(
          doc(db, 'familyMembers', id),
          cleanUndefined({
            displayName: patch.displayName,
            role: patch.role,
            whatsappVerified: patch.whatsappVerified,
            canViewSharedCalendar: patch.canViewSharedCalendar,
            canViewFinance: patch.canViewFinance,
            childSafeMode: patch.childSafeMode,
            updatedAt: serverTimestamp(),
          })
        );
      }
    },
    [mode, user]
  );

  // --- FINANCE ---
  const addTransaction = useCallback(
    async (input: Omit<TransactionItem, 'id' | 'ownerId'>) => {
      const id = makeId('tx');
      const item: TransactionItem = { ...input, id, ownerId: ownerUid };
      setTransactions((prev) => [item, ...prev]);
      if (mode === 'live' && user) {
        try {
          await setDoc(
            doc(db, 'transactions', id),
            cleanUndefined({
              ownerId: user.uid,
              type: input.type,
              amount: Number(input.amount),
              category: input.category,
              description: input.description.slice(0, 300),
              paymentMethod: input.paymentMethod,
              date: input.date,
              notes: input.notes?.slice(0, 1000),
              visibility: input.visibility,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            })
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `transactions/${id}`);
        }
      }
    },
    [mode, ownerUid, user]
  );

  const addBill = useCallback(
    async (input: Omit<BillItem, 'id' | 'ownerId'>) => {
      const id = makeId('bill');
      const item: BillItem = { ...input, id, ownerId: ownerUid };
      setBills((prev) => [item, ...prev]);
      if (mode === 'live' && user) {
        await setDoc(
          doc(db, 'bills', id),
          cleanUndefined({
            ownerId: user.uid,
            title: input.title.slice(0, 160),
            amount: Number(input.amount),
            dueDate: input.dueDate,
            recurring: input.recurring,
            status: input.status,
            visibility: input.visibility,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
    },
    [mode, ownerUid, user]
  );

  const markBillPaid = useCallback(
    async (id: string) => {
      const bill = bills.find((b) => b.id === id);
      if (!bill) return;
      const nextStatus: BillItem['status'] = bill.status === 'paid' ? 'unpaid' : 'paid';
      setBills((prev) => prev.map((b) => (b.id === id ? { ...b, status: nextStatus } : b)));
      if (mode === 'live' && user) {
        await updateDoc(doc(db, 'bills', id), { status: nextStatus, updatedAt: serverTimestamp() });
      }
    },
    [bills, mode, user]
  );

  const addBudget = useCallback(
    async (input: Omit<BudgetItem, 'id' | 'ownerId'>) => {
      const id = makeId('bdg');
      const item: BudgetItem = { ...input, id, ownerId: ownerUid };
      setBudgets((prev) => [...prev, item]);
      if (mode === 'live' && user) {
        await setDoc(doc(db, 'budgets', id), {
          ownerId: user.uid,
          category: input.category,
          monthlyLimit: Number(input.monthlyLimit),
          month: input.month,
          visibility: input.visibility,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    },
    [mode, ownerUid, user]
  );

  // --- REMINDERS ---
  const addReminder = useCallback(
    async (input: Omit<ReminderItem, 'id' | 'ownerId'>) => {
      if (input.dedupKey && reminders.some((r) => r.dedupKey === input.dedupKey)) {
        notify('Pengingat duplikat dicegah otomatis (deduplication key cocok).', 'info');
        return;
      }
      const id = makeId('rem');
      const item: ReminderItem = { ...input, id, ownerId: ownerUid };
      setReminders((prev) => [item, ...prev]);

      const logId = makeId('nlog');
      const logStatus: NotificationLogItem['status'] =
        mode === 'demo' || input.channel === 'whatsapp_muse' || input.channel === 'email'
          ? 'pending_config'
          : 'delivered';
      const newLog: NotificationLogItem = {
        id: logId,
        ownerId: ownerUid,
        reminderId: id,
        channel: input.channel,
        status: logStatus,
        message:
          logStatus === 'pending_config'
            ? `Antrean dijadwalkan untuk ${input.channel} (membutuhkan mode live & kredensial provider aktif).`
            : `Pengingat dijadwalkan untuk ${input.scheduledAt}.`,
        createdAt: new Date().toISOString(),
      };
      setNotificationLogs((prev) => [newLog, ...prev]);

      if (mode === 'live' && user) {
        await setDoc(
          doc(db, 'reminders', id),
          cleanUndefined({
            ownerId: user.uid,
            title: input.title.slice(0, 160),
            type: input.type,
            channel: input.channel,
            recipient: input.recipient,
            scheduledAt: input.scheduledAt,
            priority: input.priority,
            status: input.status,
            dedupKey: input.dedupKey,
            visibility: input.visibility,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
    },
    [mode, ownerUid, reminders, user, notify]
  );

  const retryReminder = useCallback(
    async (id: string) => {
      const target = reminders.find((r) => r.id === id);
      if (!target) return;
      setReminders((prev) =>
        prev.map((r) =>
          r.id === id ? { ...r, retryCount: (r.retryCount || 0) + 1, status: 'Scheduled' } : r
        )
      );
      setNotificationLogs((prev) => [
        {
          id: makeId('nlog'),
          ownerId: ownerUid,
          reminderId: id,
          channel: target.channel,
          status: 'pending_config',
          message: `Percobaan ulang #${(target.retryCount || 0) + 1} dipicu oleh pengguna.`,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
      notify('Percobaan ulang pengingat telah dijadwalkan.', 'info');
    },
    [ownerUid, reminders, notify]
  );

  // --- PERSONAL KNOWLEDGE ---
  const addNote = useCallback(
    async (input: Omit<KnowledgeNoteItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => {
      const id = makeId('note');
      const nowIso = new Date().toISOString();
      const item: KnowledgeNoteItem = {
        ...input,
        id,
        ownerId: ownerUid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setNotes((prev) => [item, ...prev]);
      if (mode === 'live' && user) {
        await setDoc(doc(db, 'notes', id), {
          ownerId: user.uid,
          title: input.title.slice(0, 160),
          content: input.content.slice(0, 4000),
          category: input.category,
          visibility: input.visibility,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    },
    [mode, ownerUid, user]
  );

  const deleteNote = useCallback(
    async (id: string) => {
      setNotes((prev) => prev.filter((n) => n.id !== id));
      if (mode === 'live' && user) {
        await deleteDoc(doc(db, 'notes', id));
      }
    },
    [mode, user]
  );

  // --- AI MEMORY ---
  const addMemory = useCallback(
    async (input: Omit<AIMemoryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>) => {
      const id = makeId('mem');
      const nowIso = new Date().toISOString();
      const item: AIMemoryItem = {
        ...input,
        id,
        ownerId: ownerUid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setMemories((prev) => [item, ...prev]);
      if (mode === 'live' && user) {
        await setDoc(
          doc(db, 'memories', id),
          cleanUndefined({
            ownerId: user.uid,
            memoryType: input.memoryType,
            factType: input.factType,
            content: input.content.slice(0, 1000),
            source: input.source.slice(0, 120),
            retentionDays: input.retentionDays,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }
    },
    [mode, ownerUid, user]
  );

  const updateMemory = useCallback(
    async (id: string, content: string) => {
      setMemories((prev) =>
        prev.map((m) => (m.id === id ? { ...m, content, updatedAt: new Date().toISOString() } : m))
      );
      if (mode === 'live' && user) {
        await updateDoc(doc(db, 'memories', id), { content: content.slice(0, 1000), updatedAt: serverTimestamp() });
      }
    },
    [mode, user]
  );

  const deleteMemory = useCallback(
    async (id: string) => {
      setMemories((prev) => prev.filter((m) => m.id !== id));
      if (mode === 'live' && user) {
        await deleteDoc(doc(db, 'memories', id));
      }
    },
    [mode, user]
  );

  // --- AUTOMATION & UNDO ---
  const updateAutomationPolicy = useCallback(
    async (id: string, policyLevel: AutomationRuleItem['policyLevel']) => {
      const target = automationRules.find((r) => r.id === id);
      setAutomationRules((prev) => prev.map((r) => (r.id === id ? { ...r, policyLevel } : r)));
      if (mode === 'live' && user && target) {
        await setDoc(
          doc(db, 'automationRules', id),
          {
            ownerId: user.uid,
            actionType: target.actionType,
            policyLevel,
            protectedRestStart: target.protectedRestStart || '12:00',
            protectedRestEnd: target.protectedRestEnd || '13:00',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
    },
    [automationRules, mode, user]
  );

  const revertAuditLog = useCallback(
    async (logId: string) => {
      const log = auditLogs.find((l) => l.id === logId);
      if (!log || !log.previousState || log.targetCollection !== 'agendas') {
        notify('Log ini tidak memiliki snapshot pemulihan langsung.', 'info');
        return;
      }
      const prevAgenda = log.previousState as unknown as AgendaItem;
      const exists = agendas.some((a) => a.id === prevAgenda.id);
      if (exists) {
        await updateAgenda(prevAgenda.id, prevAgenda, false, true);
      } else {
        await addAgenda(prevAgenda);
      }
      notify(`Perubahan "${log.action}" berhasil dibatalkan (Undo).`, 'success');
    },
    [agendas, auditLogs, addAgenda, updateAgenda, notify]
  );

  const toggleWidget = useCallback((id: DashboardWidgetConfig['id']) => {
    setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w)));
  }, []);

  // --- AI CONTEXT & EXECUTION ---
  const buildAiContextPayload = useCallback(() => {
    const wib = getHariTanggalWIB();
    const todayAgendas = agendas
      .filter((a) => a.startDate >= wib.isoDate)
      .slice(0, 10)
      .map((a) => `${a.startDate} ${a.startTime}-${a.endTime}: ${a.title} (${a.category}, ${a.status})`)
      .join('; ');

    const openTasks = tasks
      .filter((t) => t.status !== 'Completed' && t.status !== 'Cancelled')
      .slice(0, 10)
      .map((t) => `${t.title} [${t.priority}, deadline: ${t.deadline || '-'}, status: ${t.status}]`)
      .join('; ');

    const income = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const unpaidBills = bills
      .filter((b) => b.status !== 'paid')
      .map((b) => `${b.title} (${formatIDR(b.amount)}, jatuh tempo ${b.dueDate})`)
      .join('; ');

    return {
      userName: user?.displayName || 'Irfan Maulana',
      agendasSummary: todayAgendas || 'Tidak ada agenda mendatang.',
      tasksSummary: openTasks || 'Semua tugas selesai.',
      financeSummary: `Pemasukan tercatat: ${formatIDR(income)}, Pengeluaran tercatat: ${formatIDR(expense)}, Tagihan belum dibayar: ${unpaidBills || 'Tidak ada'}.`,
      memoriesSummary: memories.map((m) => `[${m.factType}] ${m.content}`).join(' | '),
      policiesSummary: automationRules.map((r) => `${r.actionType}=${r.policyLevel}`).join(', '),
    };
  }, [agendas, tasks, transactions, bills, memories, automationRules, user]);

  const executeProposedAiAction = useCallback(
    async (result: AssistantActionResult, confirmed: boolean): Promise<string> => {
      const action = result.proposedAction;
      if (!action) return 'Tidak ada tindakan yang perlu dijalankan.';
      const p = action.payload;
      const wib = getHariTanggalWIB();

      if (action.type === 'create_agenda') {
        await addAgenda({
          title: String(p.title || 'Agenda Baru'),
          category: (p.category as AgendaItem['category']) || 'Personal',
          startDate: String(p.startDate || wib.isoDate),
          startTime: String(p.startTime || '09:00'),
          endDate: String(p.startDate || wib.isoDate),
          endTime: String(p.endTime || '10:00'),
          timezone: 'Asia/Jakarta',
          location: p.location ? String(p.location) : undefined,
          priority: (p.priority as AgendaItem['priority']) || 'Medium',
          status: 'Planned',
          visibility: (p.visibility as AgendaItem['visibility']) || 'private',
        });
        return `Agenda "${String(p.title)}" berhasil ditambahkan ke Kalender.`;
      }

      if (action.type === 'create_task') {
        const subRaw = Array.isArray(p.subtasks) ? p.subtasks : [];
        await addTask({
          title: String(p.title || 'Tugas Baru'),
          status: 'To Do',
          priority: (p.priority as TaskItem['priority']) || 'Medium',
          deadline: p.deadline ? String(p.deadline) : undefined,
          subtasks: subRaw.map((s, idx) => ({ id: `st-${Date.now()}-${idx}`, title: String(s), done: false })),
          progress: 0,
          visibility: 'private',
        });
        return `Tugas "${String(p.title)}" berhasil ditambahkan ke Task Manager.`;
      }

      if (action.type === 'create_bill_reminder') {
        const title = String(p.title || 'Tagihan Baru');
        const dueDate = String(p.dueDate || wib.isoDate);
        const amount = Number(p.amount) > 0 ? Number(p.amount) : 100000;
        await addBill({
          title,
          amount,
          dueDate,
          status: 'unpaid',
          visibility: 'private',
        });
        await addReminder({
          title: `Jatuh Tempo: ${title}`,
          type: 'bill',
          channel: 'fcm',
          scheduledAt: `${dueDate} 09:00`,
          priority: 'High',
          status: 'Scheduled',
          dedupKey: `bill-${title}-${dueDate}`,
          visibility: 'private',
        });
        return `Tagihan & pengingat "${title}" berhasil dibuat.`;
      }

      if (action.type === 'record_transaction') {
        if (!confirmed) {
          throw new Error('Pencatatan transaksi keuangan memerlukan konfirmasi pengguna.');
        }
        await addTransaction({
          type: p.type === 'income' ? 'income' : 'expense',
          amount: Math.max(1, Number(p.amount) || 0),
          category: String(p.category || 'Umum'),
          description: String(p.description || 'Transaksi dari DailyMate AI'),
          date: String(p.date || wib.isoDate),
          visibility: 'private',
        });
        return `Transaksi "${String(p.description)}" senilai ${formatIDR(Number(p.amount) || 0)} berhasil dicatat.`;
      }

      if (action.type === 'save_knowledge_note') {
        await addNote({
          title: String(p.title || 'Catatan Cepat'),
          content: String(p.content || ''),
          category: (p.category as KnowledgeNoteItem['category']) || 'quick_note',
          visibility: 'private',
        });
        return `Catatan "${String(p.title)}" disimpan ke Personal Knowledge.`;
      }

      if (action.type === 'add_memory') {
        await addMemory({
          memoryType: (p.memoryType as AIMemoryItem['memoryType']) || 'preference',
          factType: p.factType === 'fact' ? 'fact' : 'preference',
          content: String(p.content || ''),
          source: 'Percakapan AI Assistant',
        });
        return `Memori baru berhasil disimpan ke Long-Term AI Memory.`;
      }

      return 'Tindakan selesai dievaluasi.';
    },
    [addAgenda, addTask, addBill, addReminder, addTransaction, addNote, addMemory]
  );

  const exportAllDataJson = useCallback(() => {
    const payload = {
      exportedAt: new Date().toISOString(),
      mode,
      timezone: 'Asia/Jakarta',
      agendas,
      tasks,
      projects,
      milestones,
      familyMembers,
      financeAccounts,
      transactions,
      budgets,
      bills,
      reminders,
      notes,
      memories,
      automationRules,
      auditLogs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dailymate-backup-${getHariTanggalWIB().isoDate}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Backup data JSON berhasil diunduh.', 'success');
  }, [
    mode,
    agendas,
    tasks,
    projects,
    milestones,
    familyMembers,
    financeAccounts,
    transactions,
    budgets,
    bills,
    reminders,
    notes,
    memories,
    automationRules,
    auditLogs,
    notify,
  ]);

  const value: DailyMateContextValue = {
    mode,
    setMode,
    user,
    authReady,
    googleAccessToken,
    activeRolePreview,
    setActiveRolePreview,
    theme,
    setTheme,
    language,
    setLanguage,
    activeNav,
    setActiveNav,
    loadingLive,
    statusBanner,
    clearStatusBanner,
    notify,
    confirmRequest,
    requestConfirmation,
    closeConfirmation,
    authModalOpen,
    setAuthModalOpen,
    quickAddOpen,
    setQuickAddOpen,
    agendas,
    tasks,
    projects,
    milestones,
    familyMembers,
    financeAccounts,
    transactions,
    budgets,
    bills,
    reminders,
    notificationLogs,
    notes,
    memories,
    automationRules,
    auditLogs,
    widgets,
    integrations,
    webhookUrl,
    museLogs,
    handleGoogleSignIn,
    handleLogout,
    loadSampleDataToLiveAccount,
    refreshLiveData,
    refreshIntegrations,
    syncWithGoogleCalendar,
    toggleWidget,
    addAgenda,
    updateAgenda,
    deleteAgenda,
    duplicateAgenda,
    addTask,
    updateTask,
    deleteTask,
    addProject,
    updateProject,
    addMilestone,
    toggleMilestoneStatus,
    addFamilyMember,
    updateFamilyMember,
    addTransaction,
    addBill,
    markBillPaid,
    addBudget,
    addReminder,
    retryReminder,
    addNote,
    deleteNote,
    addMemory,
    updateMemory,
    deleteMemory,
    updateAutomationPolicy,
    revertAuditLog,
    getAuthHeaders,
    buildAiContextPayload,
    executeProposedAiAction,
    exportAllDataJson,
  };

  return <DailyMateContext.Provider value={value}>{children}</DailyMateContext.Provider>;
}

export function useDailyMate(): DailyMateContextValue {
  const ctx = useContext(DailyMateContext);
  if (!ctx) {
    throw new Error('useDailyMate harus digunakan di dalam DailyMateProvider');
  }
  return ctx;
}
