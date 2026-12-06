import { BookOpen, Paperclip, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useDailyMate } from '../context/DailyMateContext';
import { uploadAttachmentToGoogleDrive } from '../services/googleCalendarService';
import type { KnowledgeNoteItem } from '../types/dailymate';
import { formatTanggalID } from '../utils/formatters';

export function KnowledgePage() {
  const {
    notes,
    addNote,
    deleteNote,
    googleAccessToken,
    requestConfirmation,
    getAuthHeaders,
    buildAiContextPayload,
    notify,
  } = useDailyMate();

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<KnowledgeNoteItem['category']>('quick_note');
  const [aiSearchResult, setAiSearchResult] = useState<string | null>(null);
  const [driveResult, setDriveResult] = useState<string | null>(null);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (catFilter !== 'all' && n.category !== catFilter) return false;
      if (!q) return true;
      return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
    });
  }, [notes, search, catFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    await addNote({
      title: title.trim(),
      content: content.trim(),
      category,
      visibility: 'private',
    });
    setTitle('');
    setContent('');
    notify('Catatan disimpan ke Personal Knowledge.', 'success');
  };

  const handleAiSearch = async () => {
    if (!search.trim()) return;
    try {
      const headers = await getAuthHeaders();
      const notesDump = notes.map((n) => `[${n.category}] ${n.title}: ${n.content}`).join(' | ');
      const res = await fetch('/api/v1/assistant/message', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: `Cari jawaban dari arsip catatan berikut untuk kueri "${search}": ${notesDump}`,
          context: buildAiContextPayload(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setAiSearchResult(data.reply);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mencari dengan AI.', 'error');
    }
  };

  const handleDriveUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!googleAccessToken) {
      notify('Masuk dengan Google (Sign in with Google) terlebih dahulu untuk mengunggah lampiran ke Google Drive.', 'info');
      return;
    }
    requestConfirmation({
      title: 'Unggah Lampiran ke Google Drive?',
      description: `File "${file.name}" (${Math.round(file.size / 1024)} KB) akan diunggah ke akun Google Drive Anda.`,
      confirmLabel: 'Unggah ke Drive',
      onConfirm: async () => {
        const uploaded = await uploadAttachmentToGoogleDrive(googleAccessToken, file);
        setDriveResult(`Tersimpan di Google Drive: ${uploaded.name}`);
        await addNote({
          title: `Lampiran Drive: ${uploaded.name}`,
          content: uploaded.webViewLink || `ID File Drive: ${uploaded.id}`,
          category: 'important',
          visibility: 'private',
        });
        notify(`File "${uploaded.name}" diunggah ke Google Drive.`, 'success');
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex-1 min-w-[220px] flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari catatan, keputusan, atau ide..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleAiSearch()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 text-white text-xs font-medium shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Cari AI
          </button>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
          >
            <option value="all">Semua Kategori</option>
            <option value="quick_note">Quick Notes</option>
            <option value="idea">Ideas</option>
            <option value="important">Important Info</option>
            <option value="decision">Decision Archive</option>
            <option value="activity">Activity History</option>
          </select>

          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
            <Paperclip className="w-3.5 h-3.5" />
            Lampiran Drive
            <input type="file" onChange={handleDriveUpload} className="hidden" />
          </label>
        </div>
      </div>

      {driveResult && (
        <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl px-4 py-2">
          {driveResult}
        </p>
      )}

      {aiSearchResult && (
        <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-2xl p-4 text-sm whitespace-pre-wrap">
          {aiSearchResult}
        </div>
      )}

      <form
        onSubmit={(e) => void handleCreate(e)}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Judul catatan atau keputusan"
            className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as KnowledgeNoteItem['category'])}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="quick_note">Quick Note</option>
            <option value="idea">Idea</option>
            <option value="important">Important Info</option>
            <option value="decision">Decision Archive</option>
            <option value="activity">Activity History</option>
          </select>
        </div>
        <textarea
          rows={2}
          required
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Isi catatan..."
          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
        />
        <div className="flex justify-end">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            Simpan Catatan
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredNotes.map((note) => (
          <div
            key={note.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-sm font-semibold flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                  {note.title}
                </h4>
                <p className="text-[11px] text-slate-500 font-mono">
                  {note.category} · {formatTanggalID(note.createdAt.slice(0, 10))}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void deleteNote(note.id)}
                className="p-1 text-slate-400 hover:text-red-600"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
              {note.content}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
