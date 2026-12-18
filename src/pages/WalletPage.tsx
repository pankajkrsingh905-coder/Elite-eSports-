import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  History,
  ImagePlus,
  QrCode,
  RefreshCw,
  Wallet,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAuth } from '../hooks/useAuth';
import {
  describeQrImageSource,
  normalizeQrImageSrc,
  subscribePaymentSettings,
} from '../services/adminService';
import {
  submitAddMoneyRequest,
  submitWithdrawRequest,
  subscribeUserAddMoneyRequests,
  subscribeUserTransactions,
  subscribeUserWithdrawRequests,
} from '../services/walletService';
import type {
  AddMoneyRequest,
  PaymentSettings,
  WalletTransaction,
  WithdrawRequest,
} from '../types';
import { formatCoins, formatDateTime } from '../utils/device';
import { extractFriendlyError } from '../utils/firestoreError';

export function WalletPage() {
  const { userProfile, settings } = useAuth();
  const [tab, setTab] = useState<'add' | 'withdraw' | 'history'>('add');
  const [historyTab, setHistoryTab] = useState<'transactions' | 'requests'>('transactions');

  const [addAmount, setAddAmount] = useState('');
  const [utr, setUtr] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [addLoading, setAddLoading] = useState(false);

  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawUpi, setWithdrawUpi] = useState('');
  const [withdrawLoading, setWithdrawLoading] = useState(false);

  const [copiedUpi, setCopiedUpi] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const [addReqs, setAddReqs] = useState<AddMoneyRequest[]>([]);
  const [withdrawReqs, setWithdrawReqs] = useState<WithdrawRequest[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [paymentDoc, setPaymentDoc] = useState<{ exists: boolean; data: PaymentSettings } | null>(
    null
  );
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentRetryKey, setPaymentRetryKey] = useState(0);
  const [qrImgError, setQrImgError] = useState<string | null>(null);

  const uid = userProfile?.uid || '';

  useEffect(() => {
    setPaymentError(null);
    const unsub = subscribePaymentSettings(
      (res) => {
        setPaymentDoc(res);
        setPaymentError(null);
      },
      (errMsg) => {
        setPaymentError(errMsg);
      }
    );
    return unsub;
  }, [paymentRetryKey]);

  useEffect(() => {
    if (!uid) return;
    setHistoryLoading(true);
    setHistoryError(null);

    const reportHistoryError = (label: string) => (errMsg: string) => {
      setHistoryLoading(false);
      setHistoryError(`${label}: ${errMsg}`);
    };

    const u1 = subscribeUserAddMoneyRequests(
      uid,
      setAddReqs,
      reportHistoryError('Add-money requests')
    );
    const u2 = subscribeUserWithdrawRequests(
      uid,
      setWithdrawReqs,
      reportHistoryError('Withdraw requests')
    );
    const u3 = subscribeUserTransactions(
      uid,
      (txs) => {
        setTransactions(txs);
        setHistoryLoading(false);
      },
      reportHistoryError('Transactions')
    );
    return () => {
      u1();
      u2();
      u3();
    };
  }, [uid]);

  const rawDisplayQr = (paymentDoc?.data.qrImage || '').trim();
  const displayQr = normalizeQrImageSrc(rawDisplayQr);
  const displayUpi = (paymentDoc?.data.upiId || settings.upiId || '').trim();

  useEffect(() => {
    setQrImgError(null);
  }, [rawDisplayQr]);

  if (!userProfile) return null;

  const handleCopyUpi = async () => {
    if (!displayUpi) return;
    try {
      await navigator.clipboard.writeText(displayUpi);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 1500);
    } catch {
      // ignore
    }
  };

  const handleAddMoneySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setAddLoading(true);
    try {
      await submitAddMoneyRequest({
        user: userProfile,
        amount: Number(addAmount),
        utrRaw: utr,
        screenshotFile,
        minAmount: settings.minAddMoney,
        maxAmount: settings.maxAddMoney,
      });
      setAddAmount('');
      setUtr('');
      setScreenshotFile(null);
      setFeedback({
        type: 'ok',
        msg: 'Add-money request submitted! Coins will be added to your Deposit Wallet after admin verification.',
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    } finally {
      setAddLoading(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setWithdrawLoading(true);
    try {
      await submitWithdrawRequest({
        user: userProfile,
        amount: Number(withdrawAmount),
        upiId: withdrawUpi,
        minAmount: settings.minWithdraw,
        maxAmount: settings.maxWithdraw,
      });
      setWithdrawAmount('');
      setFeedback({
        type: 'ok',
        msg: 'Withdraw request placed! Amount is held from Winning Wallet until admin pays your UPI.',
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    } finally {
      setWithdrawLoading(false);
    }
  };

  const mergedRequests = [
    ...addReqs.map((r) => ({ ...r, kind: 'Add Money' as const })),
    ...withdrawReqs.map((r) => ({ ...r, kind: 'Withdraw' as const })),
  ].sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));

  return (
    <div className="space-y-6 pb-6">
      <div>
        <h1 className="text-3xl font-display font-extrabold text-white">Wallet</h1>
        <p className="text-xs text-zinc-400">
          Deposit Wallet is used for matches first. Only Winning Wallet can be withdrawn.
        </p>
      </div>

      {/* Dual Wallets Header */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-[#111318] border border-zinc-800 rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-400" />
            <span>Deposit Wallet</span>
          </div>
          <p className="text-2xl font-mono font-bold text-white tabular-nums">
            {formatCoins(userProfile.depositBalance)}
          </p>
          <p className="text-[11px] text-zinc-500">Match entry use</p>
        </div>

        <div className="bg-[#111318] border border-red-500/30 rounded-2xl p-4 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <ArrowUpRight className="w-3.5 h-3.5 text-amber-400" />
            <span>Winning Wallet</span>
          </div>
          <p className="text-2xl font-mono font-bold text-amber-400 tabular-nums">
            {formatCoins(userProfile.winningBalance)}
          </p>
          <p className="text-[11px] text-zinc-500">Withdrawable cash</p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#111318] border border-zinc-800">
        {(
          [
            { key: 'add', label: 'Add Money' },
            { key: 'withdraw', label: 'Withdraw' },
            { key: 'history', label: 'History' },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => {
              setTab(item.key);
              setFeedback(null);
            }}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
              tab === item.key ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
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

      {/* TAB 1: ADD MONEY */}
      {tab === 'add' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Payment UPI & QR */}
          <div className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-red-500" />
              <h2 className="text-xl font-display font-bold text-white">
                {displayQr ? 'Pay via UPI or QR' : 'Pay via UPI'}
              </h2>
            </div>

            {paymentError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-start justify-between gap-2"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span className="break-words">
                    Failed to load payment QR/UPI: {paymentError}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentRetryKey((k) => k + 1)}
                  className="px-2.5 py-1 rounded-lg bg-red-900/60 border border-red-500/40 text-red-100 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  Retry
                </button>
              </div>
            )}

            {rawDisplayQr ? (
              !displayQr || qrImgError ? (
                <div
                  role="alert"
                  className="p-5 rounded-2xl bg-red-950/40 border border-red-500/40 text-center text-xs text-red-200 space-y-1.5"
                >
                  <p>
                    {qrImgError ||
                      `QR image format is invalid (${describeQrImageSource(rawDisplayQr)}).`}
                  </p>
                  <p className="text-red-300/80">
                    Please pay using the UPI ID below or ask the admin to re-upload the QR code.
                  </p>
                </div>
              ) : (
                <div className="bg-white rounded-2xl p-3 w-48 h-48 mx-auto flex items-center justify-center overflow-hidden">
                  <img
                    src={displayQr}
                    alt="Admin Payment QR Code"
                    onError={() => {
                      const detail = describeQrImageSource(displayQr);
                      console.log('Add Money QR image failed to render:', detail);
                      setQrImgError(`QR image failed to display (${detail}).`);
                    }}
                    className="w-full h-full object-contain"
                  />
                </div>
              )
            ) : null}

            <div className="p-3.5 rounded-2xl bg-[#090B0F] border border-zinc-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] text-zinc-500">Official UPI ID</p>
                <p className="text-sm font-mono font-bold text-white truncate">
                  {displayUpi || 'Not configured yet'}
                </p>
              </div>
              {displayUpi && (
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="min-h-[38px] px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 shrink-0"
                >
                  {copiedUpi ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
              )}
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed">
              Pay between {formatCoins(settings.minAddMoney)} and {formatCoins(settings.maxAddMoney)}
              , then submit your unique UTR / Transaction ID below.
            </p>
          </div>

          {/* Add Money Form */}
          <form
            onSubmit={handleAddMoneySubmit}
            className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-4"
          >
            <h2 className="text-xl font-display font-bold text-white">Submit Deposit Details</h2>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                Amount Paid (Min {formatCoins(settings.minAddMoney)} · Max{' '}
                {formatCoins(settings.maxAddMoney)})
              </label>
              <input
                type="number"
                required
                min={settings.minAddMoney}
                max={settings.maxAddMoney}
                step="1"
                value={addAmount}
                onChange={(e) => setAddAmount(e.target.value)}
                placeholder="Enter amount"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-sm font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                UTR / Transaction ID <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                minLength={6}
                maxLength={48}
                value={utr}
                onChange={(e) => setUtr(e.target.value.toUpperCase())}
                placeholder="e.g. 429812345678"
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-sm font-mono uppercase text-white placeholder:text-zinc-600 focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-zinc-300">
                Payment Screenshot <span className="text-zinc-500">(Optional)</span>
              </label>
              <label className="min-h-[48px] px-3.5 py-2.5 rounded-xl bg-[#090B0F] border border-dashed border-zinc-700 hover:border-red-500/60 flex items-center gap-2.5 cursor-pointer text-xs text-zinc-300">
                <ImagePlus className="w-4 h-4 text-red-400 shrink-0" />
                <span className="truncate">
                  {screenshotFile ? screenshotFile.name : 'Upload payment screenshot (max 5 MB)'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setScreenshotFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={addLoading}
              className="w-full min-h-[48px] rounded-2xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {addLoading ? 'Submitting Request...' : 'Submit Add Money Request'}
            </button>
          </form>
        </div>
      )}

      {/* TAB 2: WITHDRAW */}
      {tab === 'withdraw' && (
        <form
          onSubmit={handleWithdrawSubmit}
          className="max-w-lg bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-4"
        >
          <div>
            <h2 className="text-xl font-display font-bold text-white">Withdraw Winnings</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Available Winning Wallet:{' '}
              <span className="font-mono font-bold text-amber-400 tabular-nums">
                {formatCoins(userProfile.winningBalance)}
              </span>
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              Amount (Min {formatCoins(settings.minWithdraw)} · Max{' '}
              {formatCoins(settings.maxWithdraw)})
            </label>
            <input
              type="number"
              required
              min={settings.minWithdraw}
              max={settings.maxWithdraw}
              step="1"
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              placeholder="Enter amount"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-sm font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-red-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              Your UPI ID <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={withdrawUpi}
              onChange={(e) => setWithdrawUpi(e.target.value)}
              placeholder="e.g. player@okaxis"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-sm font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-red-500"
            />
          </div>

          <p className="text-xs text-zinc-400 leading-relaxed">
            The requested amount is immediately held from your Winning Wallet. If rejected by the
            admin, it automatically returns to your Winning Wallet.
          </p>

          <button
            type="submit"
            disabled={withdrawLoading}
            className="w-full min-h-[48px] rounded-2xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
          >
            {withdrawLoading ? 'Submitting...' : 'Request Withdrawal'}
          </button>
        </form>
      )}

      {/* TAB 3: HISTORY */}
      {tab === 'history' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setHistoryTab('transactions')}
              className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold border transition-colors ${
                historyTab === 'transactions'
                  ? 'bg-red-600/20 border-red-500/50 text-red-300'
                  : 'bg-[#111318] border-zinc-800 text-zinc-400'
              }`}
            >
              All Transactions ({transactions.length})
            </button>
            <button
              type="button"
              onClick={() => setHistoryTab('requests')}
              className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold border transition-colors ${
                historyTab === 'requests'
                  ? 'bg-red-600/20 border-red-500/50 text-red-300'
                  : 'bg-[#111318] border-zinc-800 text-zinc-400'
              }`}
            >
              Add / Withdraw Requests ({mergedRequests.length})
            </button>
          </div>

          {historyError && (
            <div
              role="alert"
              className="p-3.5 rounded-2xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span className="break-words">{historyError}</span>
            </div>
          )}

          {historyLoading ? (
            <LoadingSpinner label="Loading wallet history..." />
          ) : historyTab === 'transactions' ? (
            transactions.length === 0 ? (
              <EmptyState
                icon={<History className="w-5 h-5" />}
                title="No transactions yet"
                description="Your deposits, match entries, refunds, and winnings will appear here."
              />
            ) : (
              <div className="bg-[#111318] border border-zinc-800 rounded-2xl divide-y divide-zinc-800/80">
                {transactions.map((tx) => {
                  const isDebit =
                    tx.type === 'entry fee' ||
                    tx.type === 'withdraw' ||
                    tx.type === 'manual deduct';
                  return (
                    <div key={tx.id} className="p-4 flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold text-white capitalize">{tx.type}</p>
                        <p className="text-xs text-zinc-400">{tx.note}</p>
                        <div className="flex items-center gap-2 text-[11px] text-zinc-500 tabular-nums">
                          <span>{formatDateTime(tx.createdAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{tx.wallet} wallet</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <p
                          className={`text-sm font-mono font-bold tabular-nums ${
                            isDebit ? 'text-red-400' : 'text-emerald-400'
                          }`}
                        >
                          {isDebit ? '-' : '+'}
                          {formatCoins(tx.amount)}
                        </p>
                        <p className="text-[11px] font-mono text-zinc-500 tabular-nums">
                          Bal: {formatCoins(tx.balanceAfter)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : mergedRequests.length === 0 ? (
            <EmptyState
              icon={<Wallet className="w-5 h-5" />}
              title="No requests yet"
              description="Submitted Add Money and Withdraw requests appear here with live approval status."
            />
          ) : (
            <div className="bg-[#111318] border border-zinc-800 rounded-2xl divide-y divide-zinc-800/80">
              {mergedRequests.map((req) => (
                <div key={req.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-white">{req.kind}</span>
                      <span aria-hidden="true" className="text-zinc-600">
                        ·
                      </span>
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
                    <p className="text-xs font-mono text-zinc-400 truncate">
                      {'utr' in req ? `UTR: ${req.utr}` : `UPI: ${req.upiId}`}
                    </p>
                    {req.adminNote && (
                      <p className="text-xs text-zinc-400">Note: {req.adminNote}</p>
                    )}
                    <p className="text-[11px] text-zinc-500 tabular-nums">
                      {formatDateTime(req.createdAt)}
                    </p>
                  </div>
                  <p className="text-sm font-mono font-bold text-white tabular-nums shrink-0">
                    {formatCoins(req.amount)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
