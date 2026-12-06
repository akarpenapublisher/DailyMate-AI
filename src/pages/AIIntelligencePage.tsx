import {
  Brain,
  Check,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import React, { useRef, useState } from 'react';
import { useDailyMate } from '../context/DailyMateContext';
import type { AIMemoryItem, AssistantActionResult } from '../types/dailymate';
import { formatTanggalID } from '../utils/formatters';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actionResult?: AssistantActionResult;
  executed?: boolean;
}

export function AIIntelligencePage() {
  const {
    memories,
    auditLogs,
    automationRules,
    addMemory,
    deleteMemory,
    updateAutomationPolicy,
    revertAuditLog,
    getAuthHeaders,
    buildAiContextPayload,
    executeProposedAiAction,
    notify,
  } = useDailyMate();

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Halo, saya DailyMate AI. Sampaikan perintah atau pertanyaan Anda dalam Bahasa Indonesia — misalnya menjadwalkan agenda, memecah tugas, mencatat transaksi, atau menanyakan jadwal hari ini.',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  // Voice Assistant
  const [recording, setRecording] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [lastTranscript, setLastTranscript] = useState<string | null>(null);
  const [ttsPlaying, setTtsPlaying] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Memory form
  const [memType, setMemType] = useState<AIMemoryItem['memoryType']>('preference');
  const [memFactType, setMemFactType] = useState<AIMemoryItem['factType']>('preference');
  const [memContent, setMemContent] = useState('');

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput('');
    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/v1/assistant/message', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: text,
          context: buildAiContextPayload(),
        }),
      });
      const data = (await res.json()) as AssistantActionResult & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Gagal menghubungi AI Orchestrator.');

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          actionResult: data,
          executed: false,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Terjadi kesalahan saat menghubungi Gemini.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const approveAction = async (msgId: string, result: AssistantActionResult) => {
    try {
      const outcome = await executeProposedAiAction(result, true);
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, executed: true, text: `${m.text}\n\n[Dijalankan] ${outcome}` } : m))
      );
      notify(outcome, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menjalankan tindakan.', 'error');
    }
  };

  const playTTS = async (text: string) => {
    setTtsPlaying(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/v1/assistant/tts', {
        method: 'POST',
        headers,
        body: JSON.stringify({ text: text.slice(0, 750) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'TTS gagal.');
      const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
      await audio.play();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memutar suara TTS.', 'error');
    } finally {
      setTtsPlaying(false);
    }
  };

  const startVoiceRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setVoiceBusy(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const res = String(reader.result || '');
              resolve(res.split(',')[1] || '');
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          const headers = await getAuthHeaders();
          const res = await fetch('/api/v1/assistant/voice', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: blob.type || 'audio/webm',
              context: buildAiContextPayload(),
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Gagal mentranskripsi suara.');
          setLastTranscript(data.transcript);
          setMessages((prev) => [
            ...prev,
            { id: `vu-${Date.now()}`, role: 'user', text: `[Suara] ${data.transcript}` },
            {
              id: `va-${Date.now()}`,
              role: 'assistant',
              text: data.actionResult?.reply || 'Perintah suara dipahami.',
              actionResult: data.actionResult,
              executed: false,
            },
          ]);
        } catch (err) {
          notify(err instanceof Error ? err.message : 'Gagal memproses suara.', 'error');
        } finally {
          setVoiceBusy(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      notify('Izin mikrofon ditolak atau tidak tersedia pada perangkat ini.', 'error');
    }
  };

  const stopVoiceRecording = () => {
    mediaRecorderRef.current?.stop();
    setRecording(false);
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memContent.trim()) return;
    await addMemory({
      memoryType: memType,
      factType: memFactType,
      content: memContent.trim(),
      source: 'Input Manual Pengguna',
      retentionDays: 365,
    });
    setMemContent('');
    notify('Memori AI disimpan.', 'success');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* Left 2 Cols: AI Secretary Chat & Voice */}
      <div className="lg:col-span-2 space-y-5">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col h-[520px]">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-semibold">AI Orchestrator & Asisten Suara (Indonesia)</h2>
            </div>
            <div className="flex items-center gap-2">
              {!recording ? (
                <button
                  type="button"
                  disabled={voiceBusy}
                  onClick={() => void startVoiceRecording()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Mic className="w-3.5 h-3.5 text-blue-600" />
                  {voiceBusy ? 'Mentranskripsi...' : 'Rekam Suara'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopVoiceRecording}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 text-white text-xs font-medium"
                >
                  <Square className="w-3.5 h-3.5" />
                  Hentikan Rekam
                </button>
              )}
            </div>
          </div>

          {lastTranscript && (
            <div className="px-5 py-2 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
              Transkrip terakhir: "{lastTranscript}"
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {msg.text}
                </div>

                {msg.role === 'assistant' && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={ttsPlaying}
                      onClick={() => void playTTS(msg.text)}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-blue-600"
                    >
                      <Volume2 className="w-3 h-3" />
                      Bacakan (TTS)
                    </button>

                    {msg.actionResult?.proposedAction && !msg.executed && (
                      <button
                        type="button"
                        onClick={() => void approveAction(msg.id, msg.actionResult!)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-medium"
                      >
                        <Check className="w-3 h-3" />
                        Konfirmasi & Jalankan ({msg.actionResult.proposedAction.type})
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => void sendMessage(e)}
            className="p-3 border-t border-slate-200 dark:border-slate-800 flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Tulis perintah atau pertanyaan ke DailyMate AI..."
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={sending}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              {sending ? 'Mengirim...' : 'Kirim'}
            </button>
          </form>
        </section>

        {/* Audit Logs & Undo */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold">Audit Log Tindakan AI & Pemulihan (Undo)</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                    {log.action}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {log.actor} · Kebijakan: {log.policyLevel} · {formatTanggalID(log.createdAt.slice(0, 10))}
                  </p>
                </div>
                {log.reversible && (
                  <button
                    type="button"
                    onClick={() => void revertAuditLog(log.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Undo
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Right Col: Long-Term AI Memory & Automation Policies */}
      <div className="space-y-5">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Brain className="w-4 h-4 text-blue-600" />
            Long-Term AI Memory (Privat)
          </h3>

          <form onSubmit={(e) => void handleAddMemory(e)} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={memType}
                onChange={(e) => setMemType(e.target.value as AIMemoryItem['memoryType'])}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              >
                <option value="preference">Preferensi</option>
                <option value="routine">Rutinitas</option>
                <option value="profile">Profil</option>
                <option value="family">Keluarga</option>
                <option value="project">Proyek</option>
              </select>
              <select
                value={memFactType}
                onChange={(e) => setMemFactType(e.target.value as AIMemoryItem['factType'])}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              >
                <option value="preference">Preferensi</option>
                <option value="fact">Fakta Nyata</option>
                <option value="inference">Inferensi</option>
              </select>
            </div>
            <textarea
              rows={2}
              required
              value={memContent}
              onChange={(e) => setMemContent(e.target.value)}
              placeholder="Contoh: Selalu sisakan jeda 15 menit antar rapat daring."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-blue-600 text-white text-xs font-medium"
            >
              Simpan Memori
            </button>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
            {memories.map((mem) => (
              <div key={mem.id} className="py-2.5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-mono text-blue-600 dark:text-blue-400">
                    {mem.memoryType} · {mem.factType}
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">{mem.content}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void deleteMemory(mem.id)}
                  className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold">Kebijakan Otomatisasi AI</h3>
          {automationRules.map((rule) => (
            <div key={rule.id} className="space-y-1 pb-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0 last:pb-0">
              <p className="text-xs font-medium text-slate-800 dark:text-slate-200">{rule.label}</p>
              <select
                value={rule.policyLevel}
                onChange={(e) =>
                  void updateAutomationPolicy(
                    rule.id,
                    e.target.value as 'auto' | 'confirm' | 'restricted'
                  )
                }
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              >
                <option value="auto">Level 1 — Auto Execute</option>
                <option value="confirm">Level 2 — Require Confirmation</option>
                <option value="restricted">Level 3 — Restricted (Blokir Otomatis)</option>
              </select>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
