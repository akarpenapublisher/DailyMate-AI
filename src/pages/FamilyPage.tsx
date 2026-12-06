import { Eye, Plus, ShieldCheck } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useDailyMate } from '../context/DailyMateContext';
import type { FamilyRole } from '../types/dailymate';
import { canAccessAgenda, canAccessFinanceRecord } from '../utils/permissions';

export function FamilyPage() {
  const {
    familyMembers,
    agendas,
    transactions,
    activeRolePreview,
    setActiveRolePreview,
    addFamilyMember,
    updateFamilyMember,
    notify,
  } = useDailyMate();

  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<FamilyRole>('adult');
  const [whatsappPhone, setWhatsappPhone] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    await addFamilyMember({
      displayName: displayName.trim(),
      role,
      whatsappPhone: whatsappPhone.trim() || undefined,
      whatsappVerified: Boolean(whatsappPhone.trim()),
      canViewSharedCalendar: true,
      canViewFinance: role === 'owner' || role === 'adult',
      childSafeMode: role === 'child',
    });
    setDisplayName('');
    setWhatsappPhone('');
    notify('Anggota keluarga berhasil ditambahkan.', 'success');
  };

  // Access isolation preview proving Child/Guest cannot access Private/Business/Finance
  const simulatedAccess = useMemo(() => {
    const sampleMember =
      familyMembers.find((m) => m.role === activeRolePreview) || familyMembers[0];
    const viewerCtx = {
      userId: activeRolePreview === 'owner' ? agendas[0]?.ownerId || 'demo-user-irfan' : `sim-${activeRolePreview}`,
      familyId: sampleMember?.familyId || agendas[0]?.familyId,
      role: activeRolePreview,
      canViewFinance: activeRolePreview === 'owner' || Boolean(sampleMember?.canViewFinance),
      canViewSharedCalendar: activeRolePreview === 'owner' || Boolean(sampleMember?.canViewSharedCalendar),
      childSafeMode: activeRolePreview === 'child',
    };
    return {
      visibleAgendas: agendas.filter((a) => canAccessAgenda(a, viewerCtx)),
      visibleFinance: transactions.filter((t) => canAccessFinanceRecord(t, viewerCtx)),
    };
  }, [activeRolePreview, agendas, familyMembers, transactions]);

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            Manajemen Keluarga, Peran & Isolasi Privasi
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Agenda pribadi dan data keuangan selalu terisolasi. Nomor WhatsApp terverifikasi digunakan oleh Muse AI untuk otorisasi perintah.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-slate-400" />
          <select
            value={activeRolePreview}
            onChange={(e) => setActiveRolePreview(e.target.value as FamilyRole)}
            className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-medium"
          >
            <option value="owner">Simulasi Tampilan: Owner</option>
            <option value="adult">Simulasi Tampilan: Adult</option>
            <option value="child">Simulasi Tampilan: Child (Anak)</option>
            <option value="guest">Simulasi Tampilan: Guest</option>
          </select>
        </div>
      </div>

      {/* Role Isolation Simulator */}
      <div className="bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Agenda Terlihat untuk Peran "{activeRolePreview}" ({simulatedAccess.visibleAgendas.length}/{agendas.length})
          </p>
          <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-400">
            {simulatedAccess.visibleAgendas.map((a) => (
              <li key={a.id}>
                • {a.title} ({a.category}, {a.visibility})
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Rekaman Keuangan Terlihat ({simulatedAccess.visibleFinance.length}/{transactions.length})
          </p>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
            {simulatedAccess.visibleFinance.length === 0
              ? 'Diblokir oleh kebijakan isolasi privasi (peran anak/tamu atau data privat tidak dapat melihat transaksi).'
              : `${simulatedAccess.visibleFinance.length} transaksi terlihat sesuai izin.`}
          </p>
        </div>
      </div>

      {/* Add Family Member */}
      <form
        onSubmit={(e) => void handleAdd(e)}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3"
      >
        <input
          type="text"
          required
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Nama anggota keluarga"
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
        />
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as FamilyRole)}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
        >
          <option value="adult">Adult (Dewasa)</option>
          <option value="child">Child (Anak - Safe Mode)</option>
          <option value="guest">Guest (Tamu)</option>
        </select>
        <input
          type="text"
          value={whatsappPhone}
          onChange={(e) => setWhatsappPhone(e.target.value)}
          placeholder="No. WhatsApp E.164 (mis. +62812...)"
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm font-mono"
        />
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          Tambah Anggota
        </button>
      </form>

      {/* Member Directory */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
        {familyMembers.map((m) => (
          <div key={m.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{m.displayName}</p>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                Peran: {m.role} · WhatsApp: {m.whatsappPhone || 'Belum ditautkan'} (
                {m.whatsappVerified ? 'Terverifikasi' : 'Belum terverifikasi'})
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={m.canViewSharedCalendar}
                  disabled={m.role === 'owner'}
                  onChange={(e) =>
                    void updateFamilyMember(m.id, { canViewSharedCalendar: e.target.checked })
                  }
                />
                Kalender Bersama
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={m.canViewFinance}
                  disabled={m.role === 'owner' || m.role === 'child'}
                  onChange={(e) => void updateFamilyMember(m.id, { canViewFinance: e.target.checked })}
                />
                Akses Keuangan
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={m.childSafeMode}
                  disabled={m.role === 'owner'}
                  onChange={(e) => void updateFamilyMember(m.id, { childSafeMode: e.target.checked })}
                />
                Mode Aman Anak
              </label>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
