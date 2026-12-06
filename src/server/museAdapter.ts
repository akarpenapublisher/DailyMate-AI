import crypto from 'crypto';
import type { FamilyMemberItem } from '../types/dailymate';
import { isAuthorizedWhatsAppSender } from '../utils/permissions';

// Idempotency deduplication store (prevents duplicate webhook execution)
const processedWebhookKeys = new Map<string, { timestamp: number; result: unknown }>();
const DEDUP_TTL_MS = 24 * 60 * 60 * 1000;

export function verifyMuseWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secretHeader: string | undefined
): { valid: boolean; reason?: string } {
  const configuredSecret = process.env.MUSE_AI_WEBHOOK_SECRET;
  if (!configuredSecret) {
    return { valid: false, reason: 'MUSE_AI_WEBHOOK_SECRET belum dikonfigurasi pada server.' };
  }

  if (secretHeader) {
    const a = Buffer.from(secretHeader);
    const b = Buffer.from(configuredSecret);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { valid: true };
    }
  }

  if (signatureHeader) {
    const expectedHmac = crypto
      .createHmac('sha256', configuredSecret)
      .update(rawBody)
      .digest('hex');
    const cleanSig = signatureHeader.replace(/^sha256=/, '');
    const a = Buffer.from(cleanSig);
    const b = Buffer.from(expectedHmac);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { valid: true };
    }
  }

  return { valid: false, reason: 'Tanda tangan atau secret webhook Muse AI tidak valid.' };
}

export function checkAndCacheIdempotency(key: string): { duplicate: boolean; cachedResult?: unknown } {
  const now = Date.now();
  for (const [k, v] of processedWebhookKeys.entries()) {
    if (now - v.timestamp > DEDUP_TTL_MS) {
      processedWebhookKeys.delete(k);
    }
  }
  const existing = processedWebhookKeys.get(key);
  if (existing) {
    return { duplicate: true, cachedResult: existing.result };
  }
  return { duplicate: false };
}

export function storeIdempotencyResult(key: string, result: unknown): void {
  processedWebhookKeys.set(key, { timestamp: Date.now(), result });
}

export function resolveMuseWhatsAppMember(
  senderPhone: string,
  registeredMembers: FamilyMemberItem[]
): { authorized: boolean; member?: FamilyMemberItem; reason?: string } {
  const member = isAuthorizedWhatsAppSender(senderPhone, registeredMembers);
  if (!member) {
    return {
      authorized: false,
      reason: 'Nomor WhatsApp belum terverifikasi atau tidak terdaftar dalam keluarga yang berwenang.',
    };
  }
  return { authorized: true, member };
}

export async function dispatchMuseWhatsAppReply(
  recipientPhone: string,
  messageText: string
): Promise<{ sent: boolean; status: 'delivered' | 'configuration_required' | 'error'; detail: string }> {
  const apiUrl = process.env.MUSE_AI_API_URL;
  const apiKey = process.env.MUSE_AI_API_KEY;

  if (!apiUrl || !apiKey) {
    return {
      sent: false,
      status: 'configuration_required',
      detail: 'MUSE_AI_API_URL atau MUSE_AI_API_KEY belum dikonfigurasi; balasan tidak dikirim ke WhatsApp nyata.',
    };
  }

  try {
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        to: recipientPhone,
        text: messageText,
        source: 'dailymate-ai',
      }),
    });
    if (!res.ok) {
      return {
        sent: false,
        status: 'error',
        detail: `Muse AI API merespons HTTP ${res.status}`,
      };
    }
    return {
      sent: true,
      status: 'delivered',
      detail: 'Balasan berhasil diteruskan ke Muse AI untuk pengiriman WhatsApp.',
    };
  } catch (err) {
    return {
      sent: false,
      status: 'error',
      detail: err instanceof Error ? err.message : 'Gagal menghubungi Muse AI API.',
    };
  }
}
