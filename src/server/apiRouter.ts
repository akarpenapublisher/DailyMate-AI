import crypto from 'crypto';
import express, { type Request, type Response } from 'express';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import { INITIAL_DEMO_DATA } from '../data/demoData';
import type { IntegrationStateInfo } from '../types/dailymate';
import { getHariTanggalWIB, sanitizeText } from '../utils/formatters';
import { generateSmartScheduleProposals } from '../utils/scheduling';
import {
  generateDailyBriefingWithGemini,
  runSecretaryOrchestrator,
  synthesizeIndonesianSpeech,
  transcribeVoiceWithGemini,
} from './aiService';
import { AuthenticatedRequest, rateLimit, requireAuth } from './authMiddleware';
import {
  commitCreateWithServerTime,
  deleteFirestoreDoc,
  patchFirestoreDoc,
  runOwnerQuery,
} from './firestoreRest';
import {
  checkAndCacheIdempotency,
  dispatchMuseWhatsAppReply,
  resolveMuseWhatsAppMember,
  storeIdempotencyResult,
  verifyMuseWebhookSignature,
} from './museAdapter';

export const apiRouter = express.Router();

// Store non-secret server webhook log entries in memory (no credentials stored)
const museConnectionLogs: Array<{
  id: string;
  timestamp: string;
  event: string;
  status: string;
  detail: string;
}> = [];

function addMuseLog(event: string, status: string, detail: string) {
  museConnectionLogs.unshift({
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    event,
    status,
    detail,
  });
  if (museConnectionLogs.length > 30) museConnectionLogs.pop();
}

apiRouter.use(rateLimit(90, 60_000));

apiRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'DailyMate AI API',
    timezone: 'Asia/Jakarta',
    capabilities: {
      gemini: Boolean(process.env.GEMINI_API_KEY),
      firebase: Boolean(firebaseConfig.projectId && firebaseConfig.projectId !== 'remixed-project-id'),
      googleMaps: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY),
      museWebhookSecret: Boolean(process.env.MUSE_AI_WEBHOOK_SECRET),
      museOutboundApi: Boolean(process.env.MUSE_AI_API_URL && process.env.MUSE_AI_API_KEY),
      emailProvider: Boolean(process.env.EMAIL_PROVIDER_API_KEY),
    },
  });
});

apiRouter.get('/integrations/status', requireAuth, (req: AuthenticatedRequest, res) => {
  const appUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const hasFirebase = Boolean(firebaseConfig.projectId && firebaseConfig.projectId !== 'remixed-project-id');
  const hasMaps = Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY);
  const hasMuseSecret = Boolean(process.env.MUSE_AI_WEBHOOK_SECRET);
  const hasMuseOutbound = Boolean(process.env.MUSE_AI_API_URL && process.env.MUSE_AI_API_KEY);
  const hasEmail = Boolean(process.env.EMAIL_PROVIDER_API_KEY);

  const integrations: IntegrationStateInfo[] = [
    {
      provider: 'firebase',
      name: 'Firebase Auth & Cloud Firestore',
      status: hasFirebase ? 'Connected' : 'Configuration Required',
      details: hasFirebase
        ? `Proyek aktif: ${firebaseConfig.projectId}`
        : 'Firebase belum diprovisioning.',
      setupGuide: ['Pastikan firebase-applet-config.json terisi dan aturan Firestore telah dideploy.'],
    },
    {
      provider: 'gemini',
      name: 'Gemini API Orchestrator & Voice',
      status: hasGemini ? 'Connected' : 'Configuration Required',
      details: hasGemini
        ? 'Server-side Gemini 4 Hydrogen, Transcribe 3.5, & Flash Lite TTS siap digunakan.'
        : 'Variabel GEMINI_API_KEY belum tersedia di panel Secrets.',
      setupGuide: ['Atur GEMINI_API_KEY di AI Studio Settings > Secrets.'],
    },
    {
      provider: 'google_maps',
      name: 'Google Maps Platform (Routes & Places)',
      status: hasMaps ? 'Connected' : 'Configuration Required',
      details: hasMaps
        ? 'Kunci Maps aktif untuk estimasi perjalanan dan pencarian lokasi.'
        : 'VITE_GOOGLE_MAPS_API_KEY belum tersedia.',
      setupGuide: ['Aktifkan Google Maps Platform pada AI Studio atau tambahkan VITE_GOOGLE_MAPS_API_KEY.'],
    },
    {
      provider: 'google_calendar',
      name: 'Google Calendar & Drive OAuth 2.0',
      status: firebaseConfig.oAuthClientId ? 'Not Connected' : 'Configuration Required',
      details: 'Memerlukan izin Sign-In Google dari sisi klien untuk menyinkronkan acara Calendar & file Drive.',
      setupGuide: [
        'Masuk menggunakan tombol Sign in with Google untuk memberikan akses Calendar & Drive.',
        'Di Google Cloud Console: aktifkan Google Calendar API untuk proyek Firebase ini.',
        'Di Firebase Console > Authentication > Settings: tambahkan dailymate-ai.vercel.app sebagai Authorized domain.',
        'Redirect URI OAuth: https://dailymate-ai.vercel.app/__/auth/handler',
        'Detail langkah ada di GOOGLE_CALENDAR_SETUP.md di repositori.',
      ],
    },
    {
      provider: 'muse_ai',
      name: 'Muse AI WhatsApp Command Center',
      status: hasMuseSecret && hasMuseOutbound ? 'Connected' : hasMuseSecret ? 'Configuration Required' : 'Not Connected',
      details:
        hasMuseSecret && hasMuseOutbound
          ? 'Webhook masuk dan API balasan keluar Muse AI telah terkonfigurasi.'
          : 'Webhook endpoint siap; atur MUSE_AI_WEBHOOK_SECRET, MUSE_AI_API_URL, dan MUSE_AI_API_KEY di Secrets.',
      setupGuide: [
        `Arahkan webhook Muse AI ke: ${appUrl}/api/v1/muse/webhook`,
        'Tambahkan MUSE_AI_WEBHOOK_SECRET, MUSE_AI_API_URL, dan MUSE_AI_API_KEY di Settings > Secrets.',
        'Daftarkan nomor WhatsApp terverifikasi di menu Family Manager.',
      ],
    },
    {
      provider: 'voice_services',
      name: 'Voice Services (STT & TTS Indonesia)',
      status: hasGemini ? 'Connected' : 'Configuration Required',
      details: hasGemini
        ? 'Transkripsi & audio balasan tersedia di dashboard Web; audio WhatsApp mengikuti konektor Muse AI.'
        : 'Memerlukan GEMINI_API_KEY untuk transkripsi dan suara.',
      setupGuide: ['Izinkan akses mikrofon pada browser untuk merekam perintah suara langsung.'],
    },
    {
      provider: 'email_services',
      name: 'Email Notification Provider',
      status: hasEmail ? 'Connected' : 'Configuration Required',
      details: hasEmail
        ? 'Provider email server-side siap.'
        : 'EMAIL_PROVIDER_API_KEY belum diatur; pengingat email belum aktif.',
      setupGuide: ['Tambahkan EMAIL_PROVIDER_API_KEY di environment server untuk mengaktifkan pengiriman email.'],
    },
  ];

  res.json({
    integrations,
    webhookUrl: `${appUrl}/api/v1/muse/webhook`,
    museLogs: museConnectionLogs,
  });
});

// --- Google Calendar Proxy (server-side) ---
// Dipakai saat server Express berjalan (pengembangan lokal / AI Studio).
// Token akses Google milik pengguna dikirim lewat header X-Google-Access-Token
// (token ini diperoleh dari Sign in with Google di klien, scope calendar.events).
// CATATAN: di deployment Vercel saat ini server Express tidak berjalan sebagai
// layanan yang selalu aktif, sehingga klien memakai pemanggilan langsung ke
// Google Calendar API (src/services/googleCalendarService.ts). Endpoint proxy
// ini tetap tersedia untuk deployment yang menjalankan server Node.
// Token Google TIDAK pernah disimpan di server.
const GOOGLE_CALENDAR_API = 'https://www.googleapis.com/calendar/v3';

function getGoogleAccessToken(req: Request): string | null {
  const header = req.header('X-Google-Access-Token');
  return header && header.trim() ? header.trim() : null;
}

async function proxyGoogleCalendar(
  req: Request,
  res: Response,
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  body?: Record<string, unknown>
): Promise<void> {
  const token = getGoogleAccessToken(req);
  if (!token) {
    res.status(401).json({ error: 'Header X-Google-Access-Token wajib diisi.' });
    return;
  }
  try {
    const upstream = await fetch(`${GOOGLE_CALENDAR_API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await upstream.text();
    let data: unknown = null;
    try {
      data = text ? (JSON.parse(text) as unknown) : null;
    } catch {
      data = { raw: text };
    }
    res.status(upstream.status).json(data);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Gagal menghubungi Google Calendar API.',
    });
  }
}

// GET /api/v1/calendar/events?timeMin=&timeMax=&maxResults= — baca event kalender utama.
apiRouter.get('/calendar/events', async (req, res) => {
  const qs = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: typeof req.query.maxResults === 'string' ? req.query.maxResults : '50',
  });
  if (typeof req.query.timeMin === 'string') qs.set('timeMin', req.query.timeMin);
  if (typeof req.query.timeMax === 'string') qs.set('timeMax', req.query.timeMax);
  await proxyGoogleCalendar(req, res, `/calendars/primary/events?${qs.toString()}`, 'GET');
});

// POST /api/v1/calendar/events — buat event. Body: { summary, start, end, description?, location?, extendedProperties? }
apiRouter.post('/calendar/events', async (req, res) => {
  const summary = sanitizeText(req.body?.summary, 160);
  const start = req.body?.start as Record<string, unknown> | undefined;
  const end = req.body?.end as Record<string, unknown> | undefined;
  if (!summary || !start || !end) {
    res.status(400).json({ error: 'summary, start, dan end wajib diisi.' });
    return;
  }
  const body: Record<string, unknown> = {
    summary,
    start,
    end,
    description: sanitizeText(req.body?.description, 2000) || undefined,
    location: sanitizeText(req.body?.location, 300) || undefined,
  };
  if (req.body?.extendedProperties && typeof req.body.extendedProperties === 'object') {
    body.extendedProperties = req.body.extendedProperties;
  }
  await proxyGoogleCalendar(req, res, '/calendars/primary/events', 'POST', body);
});

// PATCH /api/v1/calendar/events/:id — ubah event. Body: sebagian field event.
apiRouter.patch('/calendar/events/:id', async (req, res) => {
  const eventId = sanitizeText(req.params.id, 200);
  if (!eventId) {
    res.status(400).json({ error: 'ID event wajib diisi.' });
    return;
  }
  const allowed = ['summary', 'description', 'location', 'start', 'end', 'status', 'extendedProperties'];
  const body: Record<string, unknown> = {};
  for (const key of allowed) {
    if (req.body?.[key] !== undefined) body[key] = req.body[key];
  }
  if (typeof body.summary === 'string') body.summary = sanitizeText(body.summary, 160);
  if (typeof body.description === 'string') body.description = sanitizeText(body.description, 2000);
  if (typeof body.location === 'string') body.location = sanitizeText(body.location, 300);
  await proxyGoogleCalendar(req, res, `/calendars/primary/events/${encodeURIComponent(eventId)}`, 'PATCH', body);
});

// DELETE /api/v1/calendar/events/:id — hapus event.
apiRouter.delete('/calendar/events/:id', async (req, res) => {
  const eventId = sanitizeText(req.params.id, 200);
  if (!eventId) {
    res.status(400).json({ error: 'ID event wajib diisi.' });
    return;
  }
  await proxyGoogleCalendar(req, res, `/calendars/primary/events/${encodeURIComponent(eventId)}`, 'DELETE');
});

// Muse AI WhatsApp Webhook (Authenticated via HMAC signature / shared secret, NOT browser auth)
apiRouter.post('/muse/webhook', async (req, res) => {
  const rawBody = JSON.stringify(req.body ?? {});
  const sigHeader = req.header('X-Muse-Signature');
  const secretHeader = req.header('X-Muse-Secret');

  const sigCheck = verifyMuseWebhookSignature(rawBody, sigHeader, secretHeader);
  if (!sigCheck.valid) {
    addMuseLog('webhook_rejected', '401', sigCheck.reason ?? 'Unauthorized');
    res.status(401).json({ error: sigCheck.reason });
    return;
  }

  const senderPhone = sanitizeText(req.body?.senderPhone ?? req.body?.from, 32);
  const messageText = sanitizeText(req.body?.message ?? req.body?.text, 2000);
  const idempotencyKey =
    sanitizeText(req.header('X-Idempotency-Key') ?? req.body?.messageId, 128) ||
    crypto.createHash('sha256').update(`${senderPhone}:${messageText}`).digest('hex');

  if (!senderPhone || !messageText) {
    res.status(400).json({ error: 'senderPhone dan message wajib diisi.' });
    return;
  }

  const dedup = checkAndCacheIdempotency(idempotencyKey);
  if (dedup.duplicate) {
    addMuseLog('webhook_dedup', '200', `Permintaan duplikat diabaikan (${idempotencyKey.slice(0, 10)})`);
    res.json({ deduplicated: true, result: dedup.cachedResult });
    return;
  }

  // Validate sender against authorized family registry passed by the caller.
  // Tanpa daftar anggota yang sah, tidak ada pengirim yang diizinkan
  // (data contoh sudah dihapus — jangan pernah memakai daftar dummy).
  const allowedMembers = Array.isArray(req.body?.authorizedMembers)
    ? req.body.authorizedMembers
    : [];

  const senderAuth = resolveMuseWhatsAppMember(senderPhone, allowedMembers);
  if (!senderAuth.authorized) {
    addMuseLog('unauthorized_number', '403', `Ditolak nomor tidak berwenang: ${senderPhone}`);
    res.status(403).json({
      error: senderAuth.reason,
      senderPhone,
    });
    return;
  }

  try {
    const wib = getHariTanggalWIB();
    const aiResult = await runSecretaryOrchestrator(messageText, {
      todayIso: wib.isoDate,
      userName: senderAuth.member?.displayName ?? 'Pengguna',
      agendasSummary: 'Data terikat ke profil terverifikasi WhatsApp.',
      tasksSummary: 'Menunggu sinkronisasi tugas aktif.',
      financeSummary: 'Data keuangan bersifat privat.',
      memoriesSummary: 'Zona waktu Asia/Jakarta.',
      policiesSummary: 'Delete agenda confirmed = restricted; create routine = auto.',
    });

    const outbound = await dispatchMuseWhatsAppReply(senderPhone, aiResult.reply);
    const payload = {
      ok: true,
      idempotencyKey,
      sender: senderAuth.member?.displayName,
      role: senderAuth.member?.role,
      aiResult,
      outbound,
    };
    storeIdempotencyResult(idempotencyKey, payload);
    addMuseLog('webhook_processed', outbound.sent ? '200' : '202', `Diproses untuk ${senderPhone}`);
    res.json(payload);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal memproses pesan Muse AI.';
    addMuseLog('webhook_error', '500', msg);
    res.status(502).json({ error: msg });
  }
});

// AI Assistant Message
apiRouter.post('/assistant/message', requireAuth, async (req: AuthenticatedRequest, res) => {
  const message = sanitizeText(req.body?.message, 2000);
  if (!message) {
    res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
    return;
  }

  try {
    const wib = getHariTanggalWIB();
    const ctx = req.body?.context ?? {};
    const result = await runSecretaryOrchestrator(message, {
      todayIso: wib.isoDate,
      userName: sanitizeText(ctx.userName ?? req.authUser?.email ?? 'Pengguna', 100),
      agendasSummary: sanitizeText(ctx.agendasSummary ?? 'Belum ada agenda.', 2000),
      tasksSummary: sanitizeText(ctx.tasksSummary ?? 'Belum ada tugas.', 2000),
      financeSummary: sanitizeText(ctx.financeSummary ?? 'Data keuangan privat.', 1200),
      memoriesSummary: sanitizeText(ctx.memoriesSummary ?? 'Belum ada memori tersimpan.', 1200),
      policiesSummary: sanitizeText(ctx.policiesSummary ?? 'Confirm untuk aksi berisiko.', 800),
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Gagal menghubungi Gemini AI Orchestrator.',
    });
  }
});

// Voice Assistant (Transcribe + Understand)
apiRouter.post('/assistant/voice', requireAuth, async (req: AuthenticatedRequest, res) => {
  const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64 : '';
  const mimeType = sanitizeText(req.body?.mimeType ?? 'audio/webm', 64);

  if (!audioBase64 || audioBase64.length > 8_000_000) {
    res.status(400).json({ error: 'Data audio tidak valid atau terlalu besar (maks 6MB).' });
    return;
  }

  try {
    const transcript = await transcribeVoiceWithGemini(audioBase64, mimeType);
    if (!transcript) {
      res.status(422).json({ error: 'Tidak dapat mengenali suara. Coba ucapkan lebih jelas.' });
      return;
    }

    const wib = getHariTanggalWIB();
    const ctx = req.body?.context ?? {};
    const actionResult = await runSecretaryOrchestrator(transcript, {
      todayIso: wib.isoDate,
      userName: sanitizeText(ctx.userName ?? 'Pengguna', 100),
      agendasSummary: sanitizeText(ctx.agendasSummary ?? '', 1500),
      tasksSummary: sanitizeText(ctx.tasksSummary ?? '', 1500),
      financeSummary: sanitizeText(ctx.financeSummary ?? '', 1000),
      memoriesSummary: sanitizeText(ctx.memoriesSummary ?? '', 1000),
      policiesSummary: sanitizeText(ctx.policiesSummary ?? '', 600),
    });

    res.json({
      transcript,
      actionResult,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Gagal memproses audio dengan Gemini.',
    });
  }
});

// Indonesian Text-to-Speech
apiRouter.post('/assistant/tts', requireAuth, async (req, res) => {
  const text = sanitizeText(req.body?.text, 800);
  if (!text) {
    res.status(400).json({ error: 'Teks untuk TTS tidak boleh kosong.' });
    return;
  }
  try {
    const audioBase64 = await synthesizeIndonesianSpeech(text);
    res.json({ audioBase64, mimeType: 'audio/wav' });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Gagal menghasilkan audio TTS.',
    });
  }
});

// AI Daily Briefing
apiRouter.post('/ai/briefing', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const wib = getHariTanggalWIB();
    const ctx = req.body?.context ?? {};
    const briefing = await generateDailyBriefingWithGemini({
      todayIso: wib.isoDate,
      userName: sanitizeText(ctx.userName ?? 'Pengguna', 100),
      agendasSummary: sanitizeText(ctx.agendasSummary ?? 'Belum ada agenda.', 2000),
      tasksSummary: sanitizeText(ctx.tasksSummary ?? 'Belum ada tugas.', 2000),
      financeSummary: sanitizeText(ctx.financeSummary ?? 'Privat.', 1000),
      memoriesSummary: sanitizeText(ctx.memoriesSummary ?? '', 1000),
      policiesSummary: '',
    });
    res.json({ briefing, generatedAt: new Date().toISOString() });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Gagal membuat Daily Briefing.',
    });
  }
});

// Smart Scheduling Endpoint
apiRouter.post('/ai/schedule', requireAuth, (req: AuthenticatedRequest, res) => {
  const tasks = Array.isArray(req.body?.tasks) ? req.body.tasks : [];
  const agendas = Array.isArray(req.body?.agendas) ? req.body.agendas : [];
  const rules = Array.isArray(req.body?.rules) ? req.body.rules : [];
  const targetDate = sanitizeText(req.body?.targetDate ?? getHariTanggalWIB().isoDate, 20);

  const proposals = generateSmartScheduleProposals(tasks, agendas, targetDate, rules);
  res.json({ targetDate, proposals });
});

// REST CRUD Endpoints for Agenda, Tasks, Projects, Finance, Reminders
apiRouter.get('/agenda', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (req.authUser?.mode === 'demo') {
    res.json({ mode: 'demo', items: INITIAL_DEMO_DATA().agendas });
    return;
  }
  try {
    const items = await runOwnerQuery('agendas', req.authUser!.uid, req.authUser!.idToken!);
    res.json({ mode: 'live', items });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Gagal membaca agenda.' });
  }
});

apiRouter.post('/agenda', requireAuth, async (req: AuthenticatedRequest, res) => {
  const body = req.body ?? {};
  const title = sanitizeText(body.title, 160);
  if (!title) {
    res.status(400).json({ error: 'Judul agenda wajib diisi.' });
    return;
  }
  const idempotencyKey = sanitizeText(req.header('X-Idempotency-Key') ?? body.idempotencyKey, 128);
  if (idempotencyKey) {
    const dedup = checkAndCacheIdempotency(`agenda:${req.authUser!.uid}:${idempotencyKey}`);
    if (dedup.duplicate) {
      res.json({ deduplicated: true, item: dedup.cachedResult });
      return;
    }
  }

  const docId = sanitizeText(body.id, 64) || `ag_${crypto.randomUUID().slice(0, 12)}`;
  const record = {
    ownerId: req.authUser!.uid,
    title,
    description: sanitizeText(body.description ?? '', 2000),
    category: body.category || 'Personal',
    startDate: sanitizeText(body.startDate ?? getHariTanggalWIB().isoDate, 20),
    startTime: sanitizeText(body.startTime ?? '09:00', 10),
    endDate: sanitizeText(body.endDate ?? body.startDate ?? getHariTanggalWIB().isoDate, 20),
    endTime: sanitizeText(body.endTime ?? '10:00', 10),
    timezone: 'Asia/Jakarta',
    location: sanitizeText(body.location ?? '', 300),
    priority: body.priority || 'Medium',
    status: body.status || 'Planned',
    visibility: body.visibility || 'private',
    idempotencyKey: idempotencyKey || undefined,
  };

  if (req.authUser?.mode === 'demo') {
    const created = { id: docId, ...record, isDemo: true };
    if (idempotencyKey) storeIdempotencyResult(`agenda:${req.authUser!.uid}:${idempotencyKey}`, created);
    res.status(201).json({ mode: 'demo', item: created });
    return;
  }

  try {
    const created = await commitCreateWithServerTime('agendas', docId, record, req.authUser!.idToken!);
    if (idempotencyKey) storeIdempotencyResult(`agenda:${req.authUser!.uid}:${idempotencyKey}`, created);
    res.status(201).json({ mode: 'live', item: created });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal membuat agenda.' });
  }
});

apiRouter.patch('/agenda/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const id = sanitizeText(req.params.id, 128);
  if (req.authUser?.mode === 'demo') {
    res.json({ mode: 'demo', updated: { id, ...req.body } });
    return;
  }
  try {
    const updated = await patchFirestoreDoc('agendas', id, req.body ?? {}, req.authUser!.idToken!);
    res.json({ mode: 'live', item: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengubah agenda.' });
  }
});

apiRouter.delete('/agenda/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const id = sanitizeText(req.params.id, 128);
  if (req.authUser?.mode === 'demo') {
    res.json({ mode: 'demo', deleted: true, id });
    return;
  }
  try {
    const result = await deleteFirestoreDoc('agendas', id, req.authUser!.idToken!);
    res.json({ mode: 'live', ...result });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menghapus agenda.' });
  }
});

apiRouter.get('/tasks', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (req.authUser?.mode === 'demo') {
    res.json({ mode: 'demo', items: INITIAL_DEMO_DATA().tasks });
    return;
  }
  try {
    const items = await runOwnerQuery('tasks', req.authUser!.uid, req.authUser!.idToken!);
    res.json({ mode: 'live', items });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Gagal membaca tugas.' });
  }
});

apiRouter.post('/tasks', requireAuth, async (req: AuthenticatedRequest, res) => {
  const body = req.body ?? {};
  const title = sanitizeText(body.title, 160);
  if (!title) {
    res.status(400).json({ error: 'Judul tugas wajib diisi.' });
    return;
  }
  const docId = `task_${crypto.randomUUID().slice(0, 12)}`;
  const record = {
    ownerId: req.authUser!.uid,
    title,
    description: sanitizeText(body.description ?? '', 2000),
    status: body.status || 'To Do',
    priority: body.priority || 'Medium',
    deadline: body.deadline ? sanitizeText(body.deadline, 32) : undefined,
    progress: typeof body.progress === 'number' ? body.progress : 0,
    visibility: body.visibility || 'private',
  };

  if (req.authUser?.mode === 'demo') {
    res.status(201).json({ mode: 'demo', item: { id: docId, ...record, isDemo: true } });
    return;
  }
  try {
    const created = await commitCreateWithServerTime('tasks', docId, record, req.authUser!.idToken!);
    res.status(201).json({ mode: 'live', item: created });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal membuat tugas.' });
  }
});

apiRouter.get('/projects', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (req.authUser?.mode === 'demo') {
    res.json({ mode: 'demo', items: INITIAL_DEMO_DATA().projects });
    return;
  }
  try {
    const items = await runOwnerQuery('projects', req.authUser!.uid, req.authUser!.idToken!);
    res.json({ mode: 'live', items });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Gagal membaca proyek.' });
  }
});

apiRouter.post('/projects', requireAuth, async (req: AuthenticatedRequest, res) => {
  const body = req.body ?? {};
  const title = sanitizeText(body.title, 160);
  if (!title) {
    res.status(400).json({ error: 'Nama proyek wajib diisi.' });
    return;
  }
  const docId = `proj_${crypto.randomUUID().slice(0, 12)}`;
  const today = getHariTanggalWIB().isoDate;
  const record = {
    ownerId: req.authUser!.uid,
    title,
    description: sanitizeText(body.description ?? '', 2000),
    category: sanitizeText(body.category ?? 'Business', 64),
    startDate: sanitizeText(body.startDate ?? today, 20),
    targetCompletion: sanitizeText(body.targetCompletion ?? today, 20),
    status: body.status || 'Active',
    progress: typeof body.progress === 'number' ? body.progress : 0,
    visibility: body.visibility || 'private',
  };

  if (req.authUser?.mode === 'demo') {
    res.status(201).json({ mode: 'demo', item: { id: docId, ...record, isDemo: true } });
    return;
  }
  try {
    const created = await commitCreateWithServerTime('projects', docId, record, req.authUser!.idToken!);
    res.status(201).json({ mode: 'live', item: created });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal membuat proyek.' });
  }
});

apiRouter.get('/finance/summary', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (req.authUser?.mode === 'demo') {
    const demo = INITIAL_DEMO_DATA();
    const income = demo.transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = demo.transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    res.json({
      mode: 'demo',
      currency: 'IDR',
      totalIncome: income,
      totalExpense: expense,
      netCashflow: income - expense,
      upcomingBills: demo.bills.filter((b) => b.status !== 'paid'),
    });
    return;
  }
  try {
    const [txs, bills] = await Promise.all([
      runOwnerQuery('transactions', req.authUser!.uid, req.authUser!.idToken!),
      runOwnerQuery('bills', req.authUser!.uid, req.authUser!.idToken!),
    ]);
    const income = txs.filter((t) => t.type === 'income').reduce((s, t) => s + Number(t.amount || 0), 0);
    const expense = txs.filter((t) => t.type === 'expense').reduce((s, t) => s + Number(t.amount || 0), 0);
    res.json({
      mode: 'live',
      currency: 'IDR',
      totalIncome: income,
      totalExpense: expense,
      netCashflow: income - expense,
      upcomingBills: bills.filter((b) => b.status !== 'paid'),
    });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Gagal mengambil ringkasan keuangan.' });
  }
});

apiRouter.post('/finance/transactions', requireAuth, async (req: AuthenticatedRequest, res) => {
  const body = req.body ?? {};
  const amount = Number(body.amount);
  const description = sanitizeText(body.description, 300);
  if (!Number.isFinite(amount) || amount <= 0 || !description) {
    res.status(400).json({ error: 'Nominal (>0) dan deskripsi transaksi wajib diisi.' });
    return;
  }

  const idempotencyKey = sanitizeText(req.header('X-Idempotency-Key') ?? body.idempotencyKey, 128);
  if (idempotencyKey) {
    const dedup = checkAndCacheIdempotency(`tx:${req.authUser!.uid}:${idempotencyKey}`);
    if (dedup.duplicate) {
      res.json({ deduplicated: true, item: dedup.cachedResult });
      return;
    }
  }

  const docId = `tx_${crypto.randomUUID().slice(0, 12)}`;
  const record = {
    ownerId: req.authUser!.uid,
    type: body.type === 'income' ? 'income' : 'expense',
    amount,
    category: sanitizeText(body.category ?? 'Umum', 64),
    description,
    paymentMethod: sanitizeText(body.paymentMethod ?? 'Transfer Bank', 64),
    date: sanitizeText(body.date ?? getHariTanggalWIB().isoDate, 20),
    visibility: 'private',
    idempotencyKey: idempotencyKey || undefined,
  };

  if (req.authUser?.mode === 'demo') {
    const created = { id: docId, ...record, isDemo: true };
    if (idempotencyKey) storeIdempotencyResult(`tx:${req.authUser!.uid}:${idempotencyKey}`, created);
    res.status(201).json({ mode: 'demo', item: created });
    return;
  }

  try {
    const created = await commitCreateWithServerTime('transactions', docId, record, req.authUser!.idToken!);
    if (idempotencyKey) storeIdempotencyResult(`tx:${req.authUser!.uid}:${idempotencyKey}`, created);
    res.status(201).json({ mode: 'live', item: created });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan transaksi.' });
  }
});

apiRouter.get('/reminders', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (req.authUser?.mode === 'demo') {
    res.json({ mode: 'demo', items: INITIAL_DEMO_DATA().reminders });
    return;
  }
  try {
    const items = await runOwnerQuery('reminders', req.authUser!.uid, req.authUser!.idToken!);
    res.json({ mode: 'live', items });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Gagal membaca pengingat.' });
  }
});

apiRouter.post('/reminders', requireAuth, async (req: AuthenticatedRequest, res) => {
  const body = req.body ?? {};
  const title = sanitizeText(body.title, 160);
  if (!title) {
    res.status(400).json({ error: 'Judul pengingat wajib diisi.' });
    return;
  }
  const docId = `rem_${crypto.randomUUID().slice(0, 12)}`;
  const record = {
    ownerId: req.authUser!.uid,
    title,
    type: body.type || 'agenda',
    channel: body.channel || 'fcm',
    recipient: body.recipient ? sanitizeText(body.recipient, 120) : undefined,
    scheduledAt: sanitizeText(body.scheduledAt ?? `${getHariTanggalWIB().isoDate} 09:00`, 40),
    priority: body.priority || 'Medium',
    status: 'Scheduled',
    visibility: 'private',
  };

  if (req.authUser?.mode === 'demo') {
    res.status(201).json({ mode: 'demo', item: { id: docId, ...record, isDemo: true } });
    return;
  }
  try {
    const created = await commitCreateWithServerTime('reminders', docId, record, req.authUser!.idToken!);
    res.status(201).json({ mode: 'live', item: created });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal membuat pengingat.' });
  }
});
