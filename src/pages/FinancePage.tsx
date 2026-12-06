import { AlertCircle, CheckCircle2, Lock, Plus, Sparkles, Wallet } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { useDailyMate } from '../context/DailyMateContext';
import { formatIDR, formatTanggalID, getHariTanggalWIB } from '../utils/formatters';

type FinanceTab = 'cashflow' | 'transactions' | 'budgets' | 'bills' | 'assistant';

export function FinancePage() {
  const {
    financeAccounts,
    transactions,
    budgets,
    bills,
    addTransaction,
    addBill,
    markBillPaid,
    addBudget,
    getAuthHeaders,
    buildAiContextPayload,
    notify,
  } = useDailyMate();

  const wib = getHariTanggalWIB();
  const [tab, setTab] = useState<FinanceTab>('cashflow');

  // Transaction form
  const [txType, setTxType] = useState<'expense' | 'income'>('expense');
  const [txAmount, setTxAmount] = useState('');
  const [txCategory, setTxCategory] = useState('Belanja Keluarga');
  const [txDesc, setTxDesc] = useState('');
  const [txDate, setTxDate] = useState(wib.isoDate);

  // Bill form
  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDue, setBillDue] = useState(wib.isoDate);

  // Budget form
  const [bdgCategory, setBdgCategory] = useState('Kuliner & Rumah Tangga');
  const [bdgLimit, setBdgLimit] = useState('');

  // AI Finance Q&A
  const [qaPrompt, setQaPrompt] = useState('');
  const [qaAnswer, setQaAnswer] = useState<string | null>(null);
  const [qaLoading, setQaLoading] = useState(false);

  const summary = useMemo(() => {
    const totalBalance = financeAccounts.reduce((s, a) => s + a.balance, 0);
    const totalIncome = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const totalExpense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    return {
      totalBalance,
      totalIncome,
      totalExpense,
      netCashflow: totalIncome - totalExpense,
    };
  }, [financeAccounts, transactions]);

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(txAmount);
    if (!amt || amt <= 0 || !txDesc.trim()) return;
    await addTransaction({
      type: txType,
      amount: amt,
      category: txCategory,
      description: txDesc.trim(),
      date: txDate,
      visibility: 'private',
    });
    setTxAmount('');
    setTxDesc('');
    notify('Transaksi dicatat secara privat.', 'success');
  };

  const handleAddBill = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(billAmount);
    if (!amt || amt <= 0 || !billTitle.trim()) return;
    await addBill({
      title: billTitle.trim(),
      amount: amt,
      dueDate: billDue,
      recurring: 'Bulanan',
      status: 'unpaid',
      visibility: 'private',
    });
    setBillTitle('');
    setBillAmount('');
    notify('Tagihan baru ditambahkan.', 'success');
  };

  const handleAddBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const limit = Number(bdgLimit);
    if (!limit || limit < 0 || !bdgCategory.trim()) return;
    await addBudget({
      category: bdgCategory.trim(),
      monthlyLimit: limit,
      month: wib.isoDate.slice(0, 7),
      visibility: 'private',
    });
    setBdgLimit('');
    notify('Anggaran kategori disimpan.', 'success');
  };

  const askFinanceAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qaPrompt.trim()) return;
    setQaLoading(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/v1/assistant/message', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: `Pertanyaan keuangan (jawab hanya berdasarkan data tercatat dalam IDR, jangan mengarang saldo bank): ${qaPrompt}`,
          context: buildAiContextPayload(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setQaAnswer(data.reply);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal bertanya ke AI Finance.', 'error');
    } finally {
      setQaLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Privacy Disclaimer */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Keuangan Pribadi & Keluarga (Privat Secara Default)
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pencatatan manual terenkripsi aturan pemilik. DailyMate AI tidak terhubung langsung ke rekening bank dan tidak pernah melakukan transfer dana otomatis.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'cashflow', label: 'Cashflow' },
              { id: 'transactions', label: 'Transaksi' },
              { id: 'budgets', label: 'Anggaran' },
              { id: 'bills', label: 'Tagihan' },
              { id: 'assistant', label: 'AI Finance' },
            ] as Array<{ id: FinanceTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium ${
                tab === t.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Top Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Total Saldo Akun Tercatat</p>
          <p className="mt-1 text-xl font-display font-bold font-mono">{formatIDR(summary.totalBalance)}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Pemasukan</p>
          <p className="mt-1 text-xl font-display font-bold font-mono text-emerald-600 dark:text-emerald-400">
            {formatIDR(summary.totalIncome)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Pengeluaran</p>
          <p className="mt-1 text-xl font-display font-bold font-mono text-red-600 dark:text-red-400">
            {formatIDR(summary.totalExpense)}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-500">Arus Kas Bersih</p>
          <p className="mt-1 text-xl font-display font-bold font-mono text-blue-600 dark:text-blue-400">
            {formatIDR(summary.netCashflow)}
          </p>
        </div>
      </div>

      {tab === 'cashflow' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Wallet className="w-4 h-4 text-blue-600" />
              Rekening & Dompet Tercatat
            </h3>
            {financeAccounts.map((acc) => (
              <div
                key={acc.id}
                className="flex items-center justify-between py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
              >
                <div>
                  <p className="text-sm font-medium">{acc.name}</p>
                  <p className="text-xs text-slate-500">
                    {acc.type} · {acc.visibility}
                  </p>
                </div>
                <span className="text-sm font-mono font-semibold">{formatIDR(acc.balance)}</span>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-semibold">Transaksi Terbaru</h3>
            {transactions.slice(0, 5).map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{tx.description}</p>
                  <p className="text-xs text-slate-500 font-mono">
                    {formatTanggalID(tx.date)} · {tx.category}
                  </p>
                </div>
                <span
                  className={`text-sm font-mono font-semibold shrink-0 ${
                    tx.type === 'income' ? 'text-emerald-600' : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {tx.type === 'income' ? '+' : '-'}
                  {formatIDR(tx.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'transactions' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleAddTx(e)}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-5 gap-3"
          >
            <select
              value={txType}
              onChange={(e) => setTxType(e.target.value as 'expense' | 'income')}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="expense">Pengeluaran</option>
              <option value="income">Pemasukan</option>
            </select>
            <input
              type="number"
              required
              min={1}
              value={txAmount}
              onChange={(e) => setTxAmount(e.target.value)}
              placeholder="Nominal (IDR)"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
            />
            <input
              type="text"
              value={txCategory}
              onChange={(e) => setTxCategory(e.target.value)}
              placeholder="Kategori"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              value={txDesc}
              onChange={(e) => setTxDesc(e.target.value)}
              placeholder="Keterangan"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <input
                type="date"
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-2 text-xs font-mono"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-medium shrink-0"
              >
                Catat
              </button>
            </div>
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
            {transactions.map((tx) => (
              <div key={tx.id} className="p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">{tx.description}</p>
                  <p className="text-xs text-slate-500 font-mono">
                    {formatTanggalID(tx.date)} · {tx.category} · {tx.paymentMethod || 'Manual'}
                  </p>
                </div>
                <span
                  className={`text-sm font-mono font-semibold ${
                    tx.type === 'income' ? 'text-emerald-600' : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {tx.type === 'income' ? '+' : '-'}
                  {formatIDR(tx.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'budgets' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleAddBudget(e)}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-3 gap-3"
          >
            <input
              type="text"
              required
              value={bdgCategory}
              onChange={(e) => setBdgCategory(e.target.value)}
              placeholder="Kategori anggaran"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
            />
            <input
              type="number"
              required
              min={0}
              value={bdgLimit}
              onChange={(e) => setBdgLimit(e.target.value)}
              placeholder="Batas bulanan (IDR)"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm font-mono"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Anggaran
            </button>
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            {budgets.map((bdg) => {
              const spent = transactions
                .filter((t) => t.type === 'expense' && t.category === bdg.category)
                .reduce((s, t) => s + t.amount, 0);
              const pct = bdg.monthlyLimit > 0 ? Math.min(100, Math.round((spent / bdg.monthlyLimit) * 100)) : 0;
              return (
                <div key={bdg.id}>
                  <div className="flex items-center justify-between text-sm mb-1.5">
                    <span className="font-medium">{bdg.category}</span>
                    <span className="text-xs font-mono">
                      {formatIDR(spent)} / {formatIDR(bdg.monthlyLimit)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${pct >= 90 ? 'bg-red-500' : 'bg-blue-600'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'bills' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => void handleAddBill(e)}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-4 gap-3"
          >
            <input
              type="text"
              required
              value={billTitle}
              onChange={(e) => setBillTitle(e.target.value)}
              placeholder="Nama tagihan (mis. Listrik PLN)"
              className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
            />
            <input
              type="number"
              required
              min={1}
              value={billAmount}
              onChange={(e) => setBillAmount(e.target.value)}
              placeholder="Nominal (IDR)"
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm font-mono"
            />
            <div className="flex gap-2">
              <input
                type="date"
                value={billDue}
                onChange={(e) => setBillDue(e.target.value)}
                className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs font-mono"
              />
              <button type="submit" className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-medium">
                Simpan
              </button>
            </div>
          </form>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
            {bills.map((bill) => (
              <div key={bill.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {bill.status === 'paid' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                  )}
                  <div>
                    <p className="text-sm font-semibold">{bill.title}</p>
                    <p className="text-xs text-slate-500 font-mono">
                      Jatuh tempo {formatTanggalID(bill.dueDate)} · {bill.recurring || 'Sekali'} · {bill.status}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-mono font-semibold">{formatIDR(bill.amount)}</span>
                  <button
                    type="button"
                    onClick={() => void markBillPaid(bill.id)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {bill.status === 'paid' ? 'Tandai Belum' : 'Tandai Lunas'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'assistant' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600" />
            AI Finance Assistant
          </h3>
          <form onSubmit={(e) => void askFinanceAi(e)} className="flex gap-2">
            <input
              type="text"
              value={qaPrompt}
              onChange={(e) => setQaPrompt(e.target.value)}
              placeholder="Contoh: Berapa pengeluaran terbesar bulan ini dan tagihan apa yang segera jatuh tempo?"
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={qaLoading}
              className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-medium disabled:opacity-60"
            >
              {qaLoading ? 'Menganalisis...' : 'Tanya AI'}
            </button>
          </form>
          {qaAnswer && (
            <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 p-4 text-sm whitespace-pre-wrap">
              {qaAnswer}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
