import { FunctionDeclaration, GoogleGenAI, Type } from '@google/genai';
import type { AssistantActionResult } from '../types/dailymate';

let sharedAi: GoogleGenAI | null = null;
let sharedTtsAi: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi di server.');
  }
  if (!sharedAi) {
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return sharedAi;
}

function getTtsAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi di server.');
  }
  if (!sharedTtsAi) {
    sharedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return sharedTtsAi;
}

const createAgendaDecl: FunctionDeclaration = {
  name: 'create_agenda',
  description: 'Membuat agenda/jadwal baru pada kalender pengguna.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING, description: 'Judul kegiatan' },
      category: {
        type: Type.STRING,
        description: 'Salah satu dari: Personal, Office, Business, Projects, Organization, Family',
      },
      startDate: { type: Type.STRING, description: 'Tanggal YYYY-MM-DD' },
      startTime: { type: Type.STRING, description: 'Jam mulai HH:mm (24 jam)' },
      endTime: { type: Type.STRING, description: 'Jam selesai HH:mm (24 jam)' },
      location: { type: Type.STRING, description: 'Lokasi opsional' },
      priority: { type: Type.STRING, description: 'Urgent, High, Medium, atau Low' },
      visibility: { type: Type.STRING, description: 'private, shared, atau restricted' },
    },
    required: ['title', 'category', 'startDate', 'startTime', 'endTime'],
  },
};

const createTaskDecl: FunctionDeclaration = {
  name: 'create_task',
  description: 'Membuat tugas baru dalam Task Manager atau memecah tugas menjadi subtugas.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING, description: 'Judul tugas' },
      priority: { type: Type.STRING, description: 'Urgent, High, Medium, atau Low' },
      deadline: { type: Type.STRING, description: 'Tanggal deadline YYYY-MM-DD opsional' },
      subtasks: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Daftar langkah subtugas opsional',
      },
    },
    required: ['title', 'priority'],
  },
};

const createBillDecl: FunctionDeclaration = {
  name: 'create_bill_reminder',
  description: 'Mencatat tagihan dan pengingat jatuh tempo pembayaran.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING, description: 'Nama tagihan, misal Tagihan Listrik PLN' },
      amount: { type: Type.NUMBER, description: 'Nominal dalam Rupiah (IDR), isi 0 jika belum disebut' },
      dueDate: { type: Type.STRING, description: 'Tanggal jatuh tempo YYYY-MM-DD' },
    },
    required: ['title', 'dueDate'],
  },
};

const recordTransactionDecl: FunctionDeclaration = {
  name: 'record_transaction',
  description: 'Mencatat pemasukan atau pengeluaran keuangan dalam IDR.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      type: { type: Type.STRING, description: 'income atau expense' },
      amount: { type: Type.NUMBER, description: 'Nominal IDR' },
      category: { type: Type.STRING, description: 'Kategori transaksi' },
      description: { type: Type.STRING, description: 'Deskripsi singkat' },
      date: { type: Type.STRING, description: 'Tanggal YYYY-MM-DD' },
    },
    required: ['type', 'amount', 'category', 'description'],
  },
};

const saveNoteDecl: FunctionDeclaration = {
  name: 'save_knowledge_note',
  description: 'Menyimpan ide, catatan cepat, atau arsip keputusan ke Personal Knowledge.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING, description: 'Judul catatan' },
      content: { type: Type.STRING, description: 'Isi catatan' },
      category: { type: Type.STRING, description: 'quick_note, idea, important, decision, atau activity' },
    },
    required: ['title', 'content', 'category'],
  },
};

const addMemoryDecl: FunctionDeclaration = {
  name: 'add_memory',
  description: 'Menyimpan preferensi atau rutinitas pengguna ke Long-Term AI Memory.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      memoryType: { type: Type.STRING, description: 'profile, routine, preference, activity, decision, project, family, atau finance' },
      factType: { type: Type.STRING, description: 'fact atau preference' },
      content: { type: Type.STRING, description: 'Ringkasan fakta atau preferensi' },
    },
    required: ['memoryType', 'factType', 'content'],
  },
};

export interface OrchestratorContext {
  todayIso: string;
  userName: string;
  agendasSummary: string;
  tasksSummary: string;
  financeSummary: string;
  memoriesSummary: string;
  policiesSummary: string;
}

export async function runSecretaryOrchestrator(
  userMessage: string,
  context: OrchestratorContext
): Promise<AssistantActionResult> {
  const ai = getAiClient();

  const systemInstruction = `Anda adalah DailyMate AI, asisten sekretaris pribadi dan keluarga berbahasa Indonesia yang cerdas, ringkas, akurat, dan taat privasi.
Tanggal hari ini (WIB / Asia/Jakarta): ${context.todayIso}.
Pengguna: ${context.userName}.

Data nyata pengguna saat ini (JANGAN mengarang data di luar ini):
[AGENDA]: ${context.agendasSummary}
[TUGAS]: ${context.tasksSummary}
[KEUANGAN]: ${context.financeSummary}
[MEMORI]: ${context.memoriesSummary}
[KEBIJAKAN OTOMATISASI]: ${context.policiesSummary}

Aturan ketat:
1. Pahami bahasa Indonesia sehari-hari, singkatan, maupun kalimat tidak formal.
2. Jika pengguna meminta membuat agenda, tugas, tagihan, transaksi, catatan, atau menyimpan preferensi, panggil function declaration yang sesuai dengan parameter tanggal YYYY-MM-DD dan waktu 24 jam.
3. Jangan pernah mengarang agenda, saldo, atau tagihan yang tidak ada di data nyata di atas.
4. Bedakan dengan jelas antara fakta data nyata dan rekomendasi AI.
5. Jangan menghapus agenda terkonfirmasi atau melakukan tindakan finansial eksternal tanpa konfirmasi eksplisit pengguna.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: userMessage,
    config: {
      systemInstruction,
      tools: [
        {
          functionDeclarations: [
            createAgendaDecl,
            createTaskDecl,
            createBillDecl,
            recordTransactionDecl,
            saveNoteDecl,
            addMemoryDecl,
          ],
        },
      ],
    },
  });

  const functionCalls = response.functionCalls;
  if (functionCalls && functionCalls.length > 0) {
    const firstCall = functionCalls[0];
    const args = (firstCall.args ?? {}) as Record<string, unknown>;
    const actionName = firstCall.name ?? 'unknown_action';

    return {
      reply:
        response.text?.trim() ||
        `Saya memahami permintaan Anda untuk menjalankan ${actionName}. Silakan tinjau detail tindakan di bawah ini.`,
      intent: actionName,
      requiresConfirmation: actionName === 'record_transaction',
      proposedAction: {
        type: actionName,
        payload: args,
        summary: `${actionName}: ${JSON.stringify(args)}`,
      },
    };
  }

  return {
    reply: response.text?.trim() || 'Permintaan diproses.',
    intent: 'qa_or_briefing',
  };
}

export async function generateDailyBriefingWithGemini(context: OrchestratorContext): Promise<string> {
  const ai = getAiClient();
  const prompt = `Buat Daily Briefing singkat dan terstruktur dalam Bahasa Indonesia (maksimal 180 kata) untuk ${context.userName} pada tanggal ${context.todayIso} WIB berdasarkan data nyata berikut:
- Agenda: ${context.agendasSummary}
- Tugas: ${context.tasksSummary}
- Keuangan: ${context.financeSummary}
- Preferensi Memori: ${context.memoriesSummary}

Pisahkan dengan jelas: (1) Fokus Utama Hari Ini, (2) Perhatian Tagihan/Tugas Terlambat, (3) Rekomendasi Proaktif. Jangan mengarang fakta di luar data di atas.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
  });

  return response.text?.trim() || 'Ringkasan harian belum tersedia.';
}

export async function transcribeVoiceWithGemini(base64Audio: string, mimeType: string): Promise<string> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Audio,
          },
        },
        {
          text: 'Transkripsikan rekaman suara berbahasa Indonesia ini secara akurat tanpa menambah kata.',
        },
      ],
    },
  });
  return response.text?.trim() || '';
}

export async function synthesizeIndonesianSpeech(text: string): Promise<string> {
  const ttsAi = getTtsAiClient();
  const clean = text.slice(0, 800);
  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: clean,
            speechMetadata: {
              style: 'Sekretaris pribadi yang ramah, jelas, dan profesional dalam Bahasa Indonesia',
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('Model TTS tidak menghasilkan data audio.');
  }
  return base64Audio;
}
