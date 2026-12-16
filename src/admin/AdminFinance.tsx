import { useMemo, useState } from 'react';
import { AlertCircle, Check, ExternalLink, History, Wallet, X } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { processAddMoneyRequest, processWithdrawRequest } from '../services/adminService';
import type { TransactionType } from '../types';
import { formatCoins, formatDateTime } from '../utils/device';
import { extractFriendlyError } from '../utils/firestoreError';
import { useAdminData } from './AdminContext';

const TX_TYPES: TransactionType[] = [
  'add money',
  'withdraw',
  'entry fee',
  'prize',
  'refund',
  'referral bonus',
  'reel reward',
  'manual add',
  'manual deduct',
];

export function AdminFinance() {
  const { addMoneyRequests, withdrawRequests, transactions } = useAdminData();
  const [tab, setTab] = useState<'add' | 'withdraw' | 'transactions'>('add');
  const [txTypeFilter, setTxTypeFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const handleAddDecision = async (requestId: string, approve: boolean) => {
    setFeedback(null);
    setBusyId(requestId);
    try {
      await processAddMoneyRequest({
        requestId,
        approve,
        adminNote: approve ? 'Verified by admin' : 'UTR / payment not found',
      });
      setFeedback({
        type: 'ok',
        msg: approve ? 'Deposit approved & credited to Deposit Wallet.' : 'Add-money request rejected.',
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    } finally {
      setBusyId(null);
    }
  };

  const handleWithdrawDecision = async (requestId: string, approve: boolean) => {
    setFeedback(null);
    setBusyId(requestId);
    try {
      await processWithdrawRequest({
        requestId,
        approve,
        adminNote: approve ? 'Paid via UPI' : 'Invalid UPI / declined',
      });
      setFeedback({
        type: 'ok',
        msg: approve
          ? 'Withdrawal marked as paid.'
          : 'Withdrawal rejected & amount returned to Winning Wallet.',
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    } finally {
      setBusyId(null);
    }
  };

  const filteredTx = useMemo(() => {
    return transactions.filter((tx) => {
      if (txTypeFilter !== 'all' && tx.type !== txTypeFilter) return false;
      const ms = tx.createdAt?.toMillis?.() ?? 0;
      if (dateFrom) {
        const fromMs = new Date(`${dateFrom}T00:00:00`).getTime();
        if (ms < fromMs) return false;
      }
      if (dateTo) {
        const toMs = new Date(`${dateTo}T23:59:59`).getTime();
        if (ms > toMs) return false;
      }
      return true;
    });
  }, [transactions, txTypeFilter, dateFrom, dateTo]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-display font-extrabold text-white">Finance & Ledger</h2>
        <p className="text-xs text-zinc-400">
          Approve deposits, settle withdrawals, and audit all platform transactions
        </p>
      </div>

      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#111318] border border-zinc-800 max-w-xl">
        <button
          type="button"
          onClick={() => setTab('add')}
          className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
            tab === 'add' ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Add Money ({addMoneyRequests.filter((r) => r.status === 'pending').length})
        </button>
        <button
          type="button"
          onClick={() => setTab('withdraw')}
          className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
            tab === 'withdraw' ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Withdraw ({withdrawRequests.filter((r) => r.status === 'pending').length})
        </button>
        <button
          type="button"
          onClick={() => setTab('transactions')}
          className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
            tab === 'transactions' ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'
          }`}
        >
          Transactions
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
              : 'bg-red-950/50 border-red-500/40 text-red-200'
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* ADD MONEY REQUESTS */}
      {tab === 'add' &&
        (addMoneyRequests.length === 0 ? (
          <EmptyState
            icon={<Wallet className="w-5 h-5" />}
            title="No add-money requests"
            description="User deposit requests with UTR IDs will appear here."
          />
        ) : (
          <div className="space-y-3">
            {addMoneyRequests.map((req) => (
              <div
                key={req.id}
                className="bg-[#111318] border border-zinc-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white text-sm">{req.gameName}</span>
                    <span
                      className={`font-semibold capitalize ${
                        req.status === 'approved'
                          ? 'text-emerald-400'
                          : req.status === 'rejected'
                            ? 'text-red-400'
                            : 'text-amber-400'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                  <p className="font-mono text-zinc-300">
                    Amount: <span className="text-white font-bold">{formatCoins(req.amount)}</span>{' '}
                    · UTR: <span className="text-amber-300">{req.utr}</span>
                  </p>
                  <p className="text-zinc-500 tabular-nums">{formatDateTime(req.createdAt)}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {req.screenshotUrl && (
                    <button
                      type="button"
                      onClick={() => setPreviewImg(req.screenshotUrl)}
                      className="min-h-[38px] px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Screenshot
                    </button>
                  )}

                  {req.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleAddDecision(req.id, true)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleAddDecision(req.id, false)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-red-950/60 border border-red-800 text-red-300 font-semibold inline-flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        ))}

      {/* WITHDRAW REQUESTS */}
      {tab === 'withdraw' &&
        (withdrawRequests.length === 0 ? (
          <EmptyState
            icon={<Wallet className="w-5 h-5" />}
            title="No withdraw requests"
            description="Winning Wallet payout requests from players will appear here."
          />
        ) : (
          <div className="space-y-3">
            {withdrawRequests.map((req) => (
              <div
                key={req.id}
                className="bg-[#111318] border border-zinc-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white text-sm">{req.gameName}</span>
                    <span
                      className={`font-semibold capitalize ${
                        req.status === 'approved'
                          ? 'text-emerald-400'
                          : req.status === 'rejected'
                            ? 'text-red-400'
                            : 'text-amber-400'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                  <p className="font-mono text-zinc-300">
                    Amount: <span className="text-amber-400 font-bold">{formatCoins(req.amount)}</span>{' '}
                    · UPI: <span className="text-white">{req.upiId}</span>
                  </p>
                  <p className="text-zinc-500 tabular-nums">{formatDateTime(req.createdAt)}</p>
                </div>

                {req.status === 'pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => handleWithdrawDecision(req.id, true)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Mark Paid
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => handleWithdrawDecision(req.id, false)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-red-950/60 border border-red-800 text-red-300 font-semibold inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      Reject & Refund
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}

      {/* GLOBAL TRANSACTION HISTORY */}
      {tab === 'transactions' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#111318] border border-zinc-800 rounded-2xl p-4 text-xs">
            <div>
              <label className="block text-zinc-400 mb-1">Filter by Type</label>
              <select
                value={txTypeFilter}
                onChange={(e) => setTxTypeFilter(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white capitalize"
              >
                <option value="all">All Types</option>
                {TX_TYPES.map((t) => (
                  <option key={t} value={t} className="capitalize">
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-zinc-400 mb-1">From Date</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white"
              />
            </div>
            <div>
              <label className="block text-zinc-400 mb-1">To Date</label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white"
              />
            </div>
          </div>

          {filteredTx.length === 0 ? (
            <EmptyState
              icon={<History className="w-5 h-5" />}
              title="No matching transactions"
              description="Adjust filters or wait for player wallet activity."
            />
          ) : (
            <div className="bg-[#111318] border border-zinc-800 rounded-2xl divide-y divide-zinc-800/80">
              {filteredTx.map((tx) => (
                <div key={tx.id} className="p-4 flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">{tx.gameName || tx.uid}</span>
                      <span aria-hidden="true" className="text-zinc-600">
                        ·
                      </span>
                      <span className="text-red-400 font-semibold capitalize">{tx.type}</span>
                      <span aria-hidden="true" className="text-zinc-600">
                        ·
                      </span>
                      <span className="text-zinc-400 capitalize">{tx.wallet}</span>
                    </div>
                    <p className="text-zinc-400">{tx.note}</p>
                    <p className="text-[11px] text-zinc-500 tabular-nums">
                      {formatDateTime(tx.createdAt)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono font-bold text-white tabular-nums">
                      {formatCoins(tx.amount)}
                    </p>
                    <p className="text-[11px] font-mono text-zinc-500 tabular-nums">
                      Bal: {formatCoins(tx.balanceAfter)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Screenshot Preview Modal */}
      {previewImg && (
        <div
          onClick={() => setPreviewImg(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="max-w-lg w-full bg-[#111318] border border-zinc-800 rounded-3xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-white">Payment Screenshot</p>
              <button
                type="button"
                onClick={() => setPreviewImg(null)}
                className="min-w-[36px] min-h-[36px] rounded-xl bg-zinc-900 text-zinc-300 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewImg}
              alt="Payment proof"
              referrerPolicy="no-referrer"
              className="w-full max-h-[70vh] object-contain rounded-2xl bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}
