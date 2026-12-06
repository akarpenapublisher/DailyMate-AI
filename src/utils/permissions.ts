import { AgendaItem, FamilyMemberItem, FinanceAccountItem, TransactionItem } from '../types/dailymate';

export interface AccessContext {
  userId: string;
  familyId?: string;
  role: FamilyMemberItem['role'];
  canViewFinance?: boolean;
  canViewSharedCalendar?: boolean;
  childSafeMode?: boolean;
}

export function canAccessAgenda(agenda: AgendaItem, viewer: AccessContext): boolean {
  if (agenda.ownerId === viewer.userId) return true;
  if (agenda.visibility === 'private') return false;
  if (agenda.visibility === 'restricted') {
    return Array.isArray(agenda.participants) && agenda.participants.includes(viewer.userId);
  }
  // Shared agenda requires matching family and explicit shared calendar permission
  if (agenda.visibility === 'shared') {
    if (!viewer.familyId || agenda.familyId !== viewer.familyId) return false;
    if (viewer.role === 'child' && viewer.childSafeMode && agenda.category === 'Business') {
      return false;
    }
    return viewer.canViewSharedCalendar !== false;
  }
  return false;
}

export function canAccessFinanceRecord(
  record: Pick<FinanceAccountItem | TransactionItem, 'ownerId' | 'visibility'>,
  viewer: AccessContext
): boolean {
  if (record.ownerId === viewer.userId) return true;
  if (viewer.role === 'child' || viewer.role === 'guest') return false;
  if (record.visibility === 'private') return false;
  return Boolean(viewer.canViewFinance);
}

export function canModifyAgenda(
  agenda: AgendaItem,
  actorUserId: string,
  isAIAutomation: boolean,
  userConfirmed: boolean
): { allowed: boolean; reason?: string } {
  if (agenda.ownerId !== actorUserId) {
    return { allowed: false, reason: 'Tidak memiliki izin mengubah agenda milik anggota lain.' };
  }
  if (isAIAutomation && agenda.status === 'Confirmed' && !userConfirmed) {
    return {
      allowed: false,
      reason: 'Kebijakan keamanan melarang AI mengubah atau menghapus agenda penting yang sudah dikonfirmasi tanpa persetujuan.',
    };
  }
  return { allowed: true };
}

export function isAuthorizedWhatsAppSender(
  phoneE164: string,
  members: FamilyMemberItem[]
): FamilyMemberItem | null {
  const normalized = phoneE164.replace(/\s+/g, '').trim();
  if (!normalized) return null;
  const found = members.find(
    (m) => m.whatsappVerified && m.whatsappPhone && m.whatsappPhone.replace(/\s+/g, '') === normalized
  );
  return found ?? null;
}
