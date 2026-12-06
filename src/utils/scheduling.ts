import { AgendaItem, AutomationPolicy, AutomationRuleItem, TaskItem } from '../types/dailymate';

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime(totalMin: number): string {
  const clamped = ((totalMin % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export interface ConflictCheckResult {
  hasConflict: boolean;
  conflictingAgendas: AgendaItem[];
}

/** Detects overlapping active agendas on the same date. */
export function detectAgendaConflicts(
  candidate: Pick<AgendaItem, 'id' | 'startDate' | 'startTime' | 'endTime'>,
  existingAgendas: AgendaItem[]
): ConflictCheckResult {
  const cStart = timeToMinutes(candidate.startTime);
  const cEnd = timeToMinutes(candidate.endTime);

  const conflicts = existingAgendas.filter((item) => {
    if (item.id === candidate.id) return false;
    if (item.status === 'Cancelled') return false;
    if (item.startDate !== candidate.startDate) return false;
    const iStart = timeToMinutes(item.startTime);
    const iEnd = timeToMinutes(item.endTime);
    return cStart < iEnd && cEnd > iStart;
  });

  return {
    hasConflict: conflicts.length > 0,
    conflictingAgendas: conflicts,
  };
}

export interface SmartScheduleProposal {
  taskId: string;
  taskTitle: string;
  suggestedDate: string;
  startTime: string;
  endTime: string;
  reason: string;
  policyLevel: AutomationPolicy;
}

/**
 * Finds conflict-free productive time slots for unscheduled tasks while
 * respecting protected rest hours and existing confirmed agendas.
 */
export function generateSmartScheduleProposals(
  tasks: TaskItem[],
  agendas: AgendaItem[],
  targetDate: string,
  rules: AutomationRuleItem[],
  workStart = '08:00',
  workEnd = '18:00'
): SmartScheduleProposal[] {
  const priorityOrder: Record<TaskItem['priority'], number> = {
    Urgent: 0,
    High: 1,
    Medium: 2,
    Low: 3,
  };

  const pendingTasks = tasks
    .filter((t) => t.status === 'To Do' || t.status === 'In Progress')
    .sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

  const scheduleRule = rules.find((r) => r.actionType === 'smart_schedule_task');
  const policyLevel: AutomationPolicy = scheduleRule?.policyLevel ?? 'confirm';
  const restStart = timeToMinutes(scheduleRule?.protectedRestStart ?? '12:00');
  const restEnd = timeToMinutes(scheduleRule?.protectedRestEnd ?? '13:00');

  const occupied: Array<{ start: number; end: number }> = agendas
    .filter((a) => a.startDate === targetDate && a.status !== 'Cancelled')
    .map((a) => ({
      start: timeToMinutes(a.startTime),
      end: timeToMinutes(a.endTime),
    }));

  // Protect rest window
  occupied.push({ start: restStart, end: restEnd });

  const proposals: SmartScheduleProposal[] = [];
  let cursor = timeToMinutes(workStart);
  const dayLimit = timeToMinutes(workEnd);
  const slotDuration = 60; // 60-minute focus block

  for (const task of pendingTasks) {
    if (proposals.length >= 4) break;
    while (cursor + slotDuration <= dayLimit) {
      const slotEnd = cursor + slotDuration;
      const overlaps = occupied.some((o) => cursor < o.end && slotEnd > o.start);
      if (!overlaps) {
        occupied.push({ start: cursor, end: slotEnd });
        proposals.push({
          taskId: task.id,
          taskTitle: task.title,
          suggestedDate: targetDate,
          startTime: minutesToTime(cursor),
          endTime: minutesToTime(slotEnd),
          reason: `Slot kosong 60 menit di luar jam istirahat terlindungi, prioritas ${task.priority}.`,
          policyLevel,
        });
        cursor = slotEnd + 15; // 15-min buffer between blocks
        break;
      }
      cursor += 30;
    }
  }

  return proposals;
}

/**
 * Recommends departure time from event start time, estimated travel minutes, and safety buffer.
 */
export function calculateDepartureTime(
  eventStartTime: string,
  travelMinutes: number,
  bufferMinutes = 15
): string {
  const startMin = timeToMinutes(eventStartTime);
  const departMin = startMin - Math.max(0, travelMinutes) - Math.max(0, bufferMinutes);
  return minutesToTime(departMin);
}
