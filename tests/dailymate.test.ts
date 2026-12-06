import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { describe, expect, it, vi } from 'vitest';
import { apiRouter } from '../src/server/apiRouter';
import {
  checkAndCacheIdempotency,
  resolveMuseWhatsAppMember,
  storeIdempotencyResult,
  verifyMuseWebhookSignature,
} from '../src/server/museAdapter';
import type {
  AgendaItem,
  AutomationRuleItem,
  FamilyMemberItem,
  TaskItem,
  TransactionItem,
} from '../src/types/dailymate';
import { formatIDR, formatTanggalID, getHariTanggalWIB, sanitizeText } from '../src/utils/formatters';
import {
  canAccessAgenda,
  canAccessFinanceRecord,
  canModifyAgenda,
  isAuthorizedWhatsAppSender,
} from '../src/utils/permissions';
import {
  calculateDepartureTime,
  detectAgendaConflicts,
  generateSmartScheduleProposals,
} from '../src/utils/scheduling';

/**
 * Fixture lokal untuk test — BUKAN data demo aplikasi.
 * Sejak Des 2026 DailyMate tidak lagi memakai data contoh; test memakai
 * data buatan sendiri yang hanya hidup di dalam file test ini.
 */
function makeFixtures() {
  const today = getHariTanggalWIB().isoDate;
  const ownerId = 'user-1';
  const familyId = 'fam-1';

  const agendas: AgendaItem[] = [
    {
      id: 'ag-owner',
      ownerId,
      familyId,
      title: 'Rapat Pribadi',
      category: 'Personal',
      startDate: today,
      startTime: '09:00',
      endDate: today,
      endTime: '10:30',
      timezone: 'Asia/Jakarta',
      priority: 'High',
      status: 'Confirmed',
      visibility: 'private',
    },
    {
      id: 'ag-business',
      ownerId,
      familyId,
      title: 'Diskusi Vendor',
      category: 'Business',
      startDate: today,
      startTime: '15:00',
      endDate: today,
      endTime: '16:00',
      timezone: 'Asia/Jakarta',
      priority: 'Medium',
      status: 'Planned',
      visibility: 'private',
    },
    {
      id: 'ag-family',
      ownerId,
      familyId,
      title: 'Makan Malam Keluarga',
      category: 'Family',
      startDate: today,
      startTime: '17:00',
      endDate: today,
      endTime: '18:00',
      timezone: 'Asia/Jakarta',
      priority: 'Low',
      status: 'Planned',
      visibility: 'shared',
    },
  ];

  const tasks: TaskItem[] = [
    {
      id: 'task-1',
      ownerId,
      familyId,
      title: 'Susun Laporan Mingguan',
      status: 'To Do',
      priority: 'High',
      progress: 0,
      visibility: 'private',
    },
    {
      id: 'task-2',
      ownerId,
      familyId,
      title: 'Siapkan Berkas Administrasi',
      status: 'To Do',
      priority: 'Medium',
      progress: 0,
      visibility: 'private',
    },
  ];

  const transactions: TransactionItem[] = [
    {
      id: 'tx-1',
      ownerId,
      type: 'expense',
      amount: 75000,
      category: 'Makan',
      description: 'Makan siang keluarga',
      date: today,
      visibility: 'private',
    },
  ];

  const familyMembers: FamilyMemberItem[] = [
    {
      id: 'fam-owner',
      ownerId,
      familyId,
      displayName: 'Pemilik',
      role: 'owner',
      whatsappPhone: '+6281200000001',
      whatsappVerified: true,
      canViewSharedCalendar: true,
      canViewFinance: true,
      childSafeMode: false,
    },
    {
      id: 'fam-child',
      ownerId,
      familyId,
      displayName: 'Anak',
      role: 'child',
      whatsappPhone: '+6281200000002',
      whatsappVerified: true,
      canViewSharedCalendar: true,
      canViewFinance: false,
      childSafeMode: true,
    },
  ];

  const automationRules: AutomationRuleItem[] = [
    {
      id: 'rule-smart-task',
      ownerId,
      actionType: 'smart_schedule_task',
      label: 'Penjadwalan Otomatis Tugas Fleksibel',
      policyLevel: 'confirm',
      protectedRestStart: '12:00',
      protectedRestEnd: '13:00',
    },
  ];

  return { today, ownerId, familyId, agendas, tasks, transactions, familyMembers, automationRules };
}

async function invokeExpress(
  method: string,
  url: string,
  headers: Record<string, string> = {},
  body?: unknown
): Promise<{ status: number; json: Record<string, unknown> }> {
  const app = express();
  app.use(express.json());
  app.use('/api/v1', apiRouter);

  const server = app.listen(0);
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/v1${url}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = (await res.json()) as Record<string, unknown>;
    return { status: res.status, json: data };
  } finally {
    server.close();
  }
}

describe('DailyMate AI — Formatters & Localization (WIB / IDR / DD MMMM YYYY)', () => {
  it('formats dates as DD MMMM YYYY in Indonesian and IDR currency', () => {
    expect(formatTanggalID('2026-12-06')).toBe('06 Desember 2026');
    expect(formatIDR(24500000)).toContain('24.500.000');
    const wib = getHariTanggalWIB(new Date('2026-12-06T02:30:00Z')); // 09:30 WIB
    expect(wib.jam24).toBe('09:30');
    expect(wib.salam).toBe('Selamat Pagi');
  });

  it('sanitizes control characters and enforces max length', () => {
    expect(sanitizeText('  Halo\x00 Dunia\x1F ', 10)).toBe('Halo Dunia');
  });
});

describe('DailyMate AI — Family Isolation, Permissions & AI Safety', () => {
  const { agendas, transactions, familyId } = makeFixtures();
  const ownerAgenda = agendas.find((a) => a.visibility === 'private')!;
  const businessAgenda = agendas.find((a) => a.category === 'Business')!;
  const sharedFamilyAgenda = agendas.find((a) => a.category === 'Family' && a.visibility === 'shared')!;
  const privateTx = transactions[0];

  it('blocks cross-user access to private agenda and private finance records', () => {
    const outsider = {
      userId: 'other-user-999',
      familyId: 'other-family',
      role: 'owner' as const,
      canViewFinance: true,
      canViewSharedCalendar: true,
    };
    expect(canAccessAgenda(ownerAgenda, outsider)).toBe(false);
    expect(canAccessFinanceRecord(privateTx, outsider)).toBe(false);
  });

  it('isolates child family member from parent finance and business schedules', () => {
    const childViewer = {
      userId: 'child-1',
      familyId,
      role: 'child' as const,
      canViewFinance: false,
      canViewSharedCalendar: true,
      childSafeMode: true,
    };
    expect(canAccessAgenda(ownerAgenda, childViewer)).toBe(false);
    expect(canAccessAgenda(businessAgenda, childViewer)).toBe(false);
    expect(canAccessAgenda(sharedFamilyAgenda, childViewer)).toBe(true);
    expect(canAccessFinanceRecord(privateTx, childViewer)).toBe(false);
  });

  it('prevents AI automation from modifying or deleting confirmed agendas without explicit confirmation', () => {
    const confirmedAgenda = agendas.find((a) => a.status === 'Confirmed')!;
    const blocked = canModifyAgenda(confirmedAgenda, confirmedAgenda.ownerId, true, false);
    expect(blocked.allowed).toBe(false);

    const allowedWithApproval = canModifyAgenda(confirmedAgenda, confirmedAgenda.ownerId, true, true);
    expect(allowedWithApproval.allowed).toBe(true);

    const foreignAttempt = canModifyAgenda(confirmedAgenda, 'attacker-uid', false, true);
    expect(foreignAttempt.allowed).toBe(false);
  });
});

describe('DailyMate AI — Agenda Conflict Detection, Smart Scheduling & Travel Buffer', () => {
  const { today, agendas, tasks, automationRules } = makeFixtures();

  it('detects overlapping agenda slots on the same date', () => {
    const conflict = detectAgendaConflicts(
      { id: 'new-ag', startDate: today, startTime: '09:30', endTime: '11:00' },
      agendas
    );
    expect(conflict.hasConflict).toBe(true);
    expect(conflict.conflictingAgendas.length).toBeGreaterThan(0);

    const clear = detectAgendaConflicts(
      { id: 'new-ag-2', startDate: today, startTime: '13:30', endTime: '14:30' },
      agendas
    );
    expect(clear.hasConflict).toBe(false);
  });

  it('schedules flexible tasks without colliding with confirmed agendas or protected rest hours (12:00-13:00)', () => {
    const proposals = generateSmartScheduleProposals(tasks, agendas, today, automationRules);
    expect(proposals.length).toBeGreaterThan(0);
    for (const p of proposals) {
      // Never overlaps 12:00-13:00 rest window
      const overlapsRest = p.startTime < '13:00' && p.endTime > '12:00';
      expect(overlapsRest).toBe(false);

      // Never overlaps existing confirmed agendas on today
      const conflict = detectAgendaConflicts(
        { id: 'proposal', startDate: p.suggestedDate, startTime: p.startTime, endTime: p.endTime },
        agendas
      );
      expect(conflict.hasConflict).toBe(false);
    }
  });

  it('computes departure time accurately including safety buffer', () => {
    expect(calculateDepartureTime('09:00', 35, 15)).toBe('08:10');
    expect(calculateDepartureTime('16:00', 45, 15)).toBe('15:00');
  });
});

describe('DailyMate AI — Muse AI Webhook Security, WhatsApp Authorization & Deduplication', () => {
  const { familyMembers } = makeFixtures();

  it('authorizes verified family WhatsApp numbers and rejects unknown numbers', () => {
    expect(isAuthorizedWhatsAppSender('+6281200000001', familyMembers)?.role).toBe('owner');
    expect(resolveMuseWhatsAppMember('+6289999999999', familyMembers).authorized).toBe(false);
  });

  it('verifies HMAC-SHA256 webhook signature and rejects tampered payloads', () => {
    vi.stubEnv('MUSE_AI_WEBHOOK_SECRET', 'test-super-secret-muse-key');
    const body = JSON.stringify({ senderPhone: '+6281200000001', message: 'Cek jadwal hari ini' });
    const sig = crypto.createHmac('sha256', 'test-super-secret-muse-key').update(body).digest('hex');

    expect(verifyMuseWebhookSignature(body, `sha256=${sig}`, undefined).valid).toBe(true);
    expect(verifyMuseWebhookSignature(body, 'sha256=deadbeef', undefined).valid).toBe(false);
    vi.unstubAllEnvs();
  });

  it('prevents duplicate execution via idempotency cache', () => {
    const key = `test-dedup-${Date.now()}`;
    expect(checkAndCacheIdempotency(key).duplicate).toBe(false);
    storeIdempotencyResult(key, { created: true });
    const second = checkAndCacheIdempotency(key);
    expect(second.duplicate).toBe(true);
    expect(second.cachedResult).toEqual({ created: true });
  });
});

describe('DailyMate AI — Express API Auth Boundary & Endpoints', () => {
  it('rejects unauthenticated requests without Bearer token or Demo header', async () => {
    const res = await invokeExpress('GET', '/agenda');
    expect(res.status).toBe(401);
  });

  it('rejects forged Bearer tokens on live routes', async () => {
    const res = await invokeExpress('GET', '/agenda', {
      Authorization: 'Bearer forged.invalid.jwt.token',
    });
    expect(res.status).toBe(401);
  });

  it('returns truthful health status and demo isolation for Demo Mode requests', async () => {
    const health = await invokeExpress('GET', '/health');
    expect(health.status).toBe(200);
    expect(health.json.timezone).toBe('Asia/Jakarta');

    const demoAgendas = await invokeExpress('GET', '/agenda', { 'X-DailyMate-Mode': 'demo' });
    expect(demoAgendas.status).toBe(200);
    expect(demoAgendas.json.mode).toBe('demo');
    expect(Array.isArray(demoAgendas.json.items)).toBe(true);

    const dedupHeaders = {
      'X-DailyMate-Mode': 'demo',
      'X-Idempotency-Key': `tx-test-${Date.now()}`,
    };
    const tx1 = await invokeExpress('POST', '/finance/transactions', dedupHeaders, {
      type: 'expense',
      amount: 75000,
      category: 'Makan',
      description: 'Makan siang keluarga',
    });
    expect(tx1.status).toBe(201);

    const tx2 = await invokeExpress('POST', '/finance/transactions', dedupHeaders, {
      type: 'expense',
      amount: 75000,
      category: 'Makan',
      description: 'Makan siang keluarga',
    });
    expect(tx2.status).toBe(200);
    expect(tx2.json.deduplicated).toBe(true);
  });

  it('rejects Google Calendar proxy calls without an access token', async () => {
    const noToken = await invokeExpress('GET', '/calendar/events');
    expect(noToken.status).toBe(401);

    const noTokenPost = await invokeExpress('POST', '/calendar/events', undefined, {
      summary: 'Agenda Test',
      start: { dateTime: '2026-12-07T09:00:00+07:00', timeZone: 'Asia/Jakarta' },
      end: { dateTime: '2026-12-07T10:00:00+07:00', timeZone: 'Asia/Jakarta' },
    });
    expect(noTokenPost.status).toBe(401);
  });

  it('rejects unauthorized Muse AI webhook number with HTTP 403 when secret is valid', async () => {
    vi.stubEnv('MUSE_AI_WEBHOOK_SECRET', 'muse-secret-123');
    const payload = { senderPhone: '+6281111111111', message: 'Hapus semua agenda' };
    const sig = crypto
      .createHmac('sha256', 'muse-secret-123')
      .update(JSON.stringify(payload))
      .digest('hex');

    const res = await invokeExpress(
      'POST',
      '/muse/webhook',
      { 'X-Muse-Signature': `sha256=${sig}` },
      payload
    );
    expect(res.status).toBe(403);
    vi.unstubAllEnvs();
  });
});

describe('DailyMate AI — Firestore Rules Security Invariants (Dirty Dozen Verification)', () => {
  it('enforces default deny, verified email, owner isolation, and field allowlists in firestore.rules', () => {
    const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
    expect(rules).toContain('match /{document=**} {\n      allow read, write: if false;');
    expect(rules).toContain('request.auth.token.email_verified == true');
    expect(rules).toContain('incoming().createdAt == request.time');
    expect(rules).toContain('incoming().updatedAt == request.time');
    expect(rules).toContain('incoming().ownerId == existing().ownerId');
    expect(rules).toContain('match /auditLogs/{logId}');
    expect(rules).toContain('allow update, delete: if false;');
    expect(rules).toContain('match /memories/{memoryId}');
    expect(rules).toContain('match /private/{docId}');
  });
});
