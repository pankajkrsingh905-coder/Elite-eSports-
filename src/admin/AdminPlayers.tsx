import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Check,
  Coins,
  Eye,
  Search,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { useAuth } from '../hooks/useAuth';
import {
  manualAdjustPlayerWallet,
  reviewProfileChangeRequest,
  togglePlayerBan,
} from '../services/adminService';
import type { UserProfile } from '../types';
import { formatCoins, formatDateTime } from '../utils/device';
import { extractFriendlyError } from '../utils/firestoreError';
import { useAdminData } from './AdminContext';

export function AdminPlayers() {
  const { matches } = useAuth();
  const { users, transactions, profileChangeRequests } = useAdminData();

  const [search, setSearch] = useState('');
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [coinUser, setCoinUser] = useState<UserProfile | null>(null);
  const [wallet, setWallet] = useState<'deposit' | 'winning'>('deposit');
  const [action, setAction] = useState<'add' | 'deduct'>('add');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.gameName.toLowerCase().includes(q) ||
        u.gameUID.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
    );
  }, [users, search]);

  const pendingProfileRequests = useMemo(
    () => profileChangeRequests.filter((r) => r.status === 'pending'),
    [profileChangeRequests]
  );

  const handleToggleBan = async (u: UserProfile) => {
    setFeedback(null);
    try {
      await togglePlayerBan(u.uid, !u.banned);
      setFeedback({
        type: 'ok',
        msg: u.banned ? `${u.gameName || u.name} has been unbanned.` : `${u.gameName || u.name} has been banned.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    }
  };

  const handleManualCoins = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coinUser) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      await manualAdjustPlayerWallet({
        uid: coinUser.uid,
        wallet,
        action,
        amount: Number(amount),
        note,
      });
      setCoinUser(null);
      setAmount('');
      setNote('');
      setFeedback({ type: 'ok', msg: 'Manual wallet adjustment saved with transaction record.' });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const handleProfileReq = async (reqId: string, approve: boolean) => {
    setFeedback(null);
    try {
      await reviewProfileChangeRequest(reqId, approve);
      setFeedback({
        type: 'ok',
        msg: approve ? 'Game Name & UID updated.' : 'Profile change request rejected.',
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    }
  };

  const inspectedTransactions = useMemo(() => {
    if (!selectedUser) return [];
    return transactions.filter((t) => t.uid === selectedUser.uid).slice(0, 30);
  }, [selectedUser, transactions]);

  const inspectedMatches = useMemo(() => {
    if (!selectedUser) return [];
    return matches.filter((m) => m.joinedUids?.includes(selectedUser.uid));
  }, [selectedUser, matches]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-3xl font-display font-extrabold text-white">Players</h2>
          <p className="text-xs text-zinc-400">
            Search players, inspect history, adjust coins, or ban hackers
          </p>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, or Game UID"
            className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-[#111318] border border-zinc-800 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-red-500"
          />
        </div>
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

      {/* Pending Game ID Change Requests */}
      {pendingProfileRequests.length > 0 && (
        <div className="bg-[#111318] border border-amber-500/40 rounded-2xl p-4 space-y-3">
          <h3 className="text-lg font-display font-bold text-amber-300">
            Pending Game ID Change Requests ({pendingProfileRequests.length})
          </h3>
          <div className="divide-y divide-zinc-800/80">
            {pendingProfileRequests.map((req) => (
              <div
                key={req.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="text-white font-semibold">
                    {req.currentGameName} ({req.currentGameUID}) →{' '}
                    <span className="text-amber-300">
                      {req.requestedGameName} ({req.requestedGameUID})
                    </span>
                  </p>
                  {req.reason && <p className="text-zinc-400">Reason: {req.reason}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleProfileReq(req.id, true)}
                    className="min-h-[36px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleProfileReq(req.id, false)}
                    className="min-h-[36px] px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {filteredUsers.length === 0 ? (
        <EmptyState
          icon={<Search className="w-5 h-5" />}
          title="No matching players"
          description="Try searching by Google name, email, Scarfall Game Name, or Game UID."
        />
      ) : (
        <div className="space-y-3">
          {filteredUsers.map((u) => (
            <div
              key={u.uid}
              className={`bg-[#111318] border rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                u.banned ? 'border-red-500/60 bg-red-950/10' : 'border-zinc-800'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-white truncate">
                    {u.gameName || u.name}
                  </p>
                  {u.banned && (
                    <span className="text-[11px] font-bold text-red-400">BANNED</span>
                  )}
                </div>
                <p className="text-xs text-zinc-400 truncate">
                  {u.email} · UID: <span className="font-mono text-zinc-200">{u.gameUID || '—'}</span>
                </p>
                <p className="text-xs font-mono text-zinc-400 tabular-nums">
                  Deposit: <span className="text-white">{formatCoins(u.depositBalance)}</span> ·
                  Winning: <span className="text-amber-400">{formatCoins(u.winningBalance)}</span> ·
                  {u.totalMatches} matches · {u.totalKills} kills
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setSelectedUser(u)}
                  className="min-h-[38px] px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Inspect
                </button>
                <button
                  type="button"
                  onClick={() => setCoinUser(u)}
                  className="min-h-[38px] px-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-xs font-semibold text-amber-300 inline-flex items-center gap-1.5"
                >
                  <Coins className="w-3.5 h-3.5" />
                  Manual Coins
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleBan(u)}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 ${
                    u.banned
                      ? 'bg-emerald-600/20 border border-emerald-500/40 text-emerald-300'
                      : 'bg-red-950/50 border border-red-800/60 text-red-300'
                  }`}
                >
                  {u.banned ? (
                    <>
                      <UserCheck className="w-3.5 h-3.5" />
                      Unban
                    </>
                  ) : (
                    <>
                      <Ban className="w-3.5 h-3.5" />
                      Ban
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Manual Coins Modal */}
      {coinUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <form
            onSubmit={handleManualCoins}
            className="max-w-md w-full bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-display font-bold text-white">Manual Coin Adjustment</h3>
              <button
                type="button"
                onClick={() => setCoinUser(null)}
                className="min-w-[36px] min-h-[36px] rounded-xl bg-zinc-900 text-zinc-400 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400">
              Player: <span className="text-white font-semibold">{coinUser.gameName || coinUser.name}</span>{' '}
              (Deposit: {formatCoins(coinUser.depositBalance)} · Winning:{' '}
              {formatCoins(coinUser.winningBalance)})
            </p>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={action}
                onChange={(e) => setAction(e.target.value as 'add' | 'deduct')}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-xs text-white"
              >
                <option value="add">Add Coins (+)</option>
                <option value="deduct">Deduct Coins (-)</option>
              </select>
              <select
                value={wallet}
                onChange={(e) => setWallet(e.target.value as 'deposit' | 'winning')}
                className="min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-xs text-white"
              >
                <option value="deposit">Deposit Wallet</option>
                <option value="winning">Winning Wallet</option>
              </select>
            </div>

            <input
              type="number"
              required
              min={1}
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Coin amount (₹)"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-sm font-mono text-white"
            />
            <input
              type="text"
              required
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Required note (reason for adjustment)"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-sm text-white"
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold"
            >
              {submitting ? 'Applying...' : 'Confirm Adjustment'}
            </button>
          </form>
        </div>
      )}

      {/* Inspect Player History Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="max-w-2xl w-full bg-[#111318] border border-zinc-800 rounded-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-display font-bold text-white">
                  {selectedUser.gameName || selectedUser.name}
                </h3>
                <p className="text-xs text-zinc-400">
                  {selectedUser.email} · Device: {selectedUser.deviceId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="min-w-[36px] min-h-[36px] rounded-xl bg-zinc-900 text-zinc-400 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-[#090B0F] border border-zinc-800">
                  <p className="text-zinc-500">Deposit</p>
                  <p className="font-mono font-bold text-white">
                    {formatCoins(selectedUser.depositBalance)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#090B0F] border border-zinc-800">
                  <p className="text-zinc-500">Winning</p>
                  <p className="font-mono font-bold text-amber-400">
                    {formatCoins(selectedUser.winningBalance)}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#090B0F] border border-zinc-800">
                  <p className="text-zinc-500">Matches / Kills</p>
                  <p className="font-mono font-bold text-white">
                    {selectedUser.totalMatches} / {selectedUser.totalKills}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#090B0F] border border-zinc-800">
                  <p className="text-zinc-500">Referrals</p>
                  <p className="font-mono font-bold text-emerald-400">
                    {selectedUser.referralCount} ({formatCoins(selectedUser.referralEarnings)})
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-white">Joined Matches ({inspectedMatches.length})</h4>
                {inspectedMatches.length === 0 ? (
                  <p className="text-zinc-500">No matches joined yet.</p>
                ) : (
                  <div className="divide-y divide-zinc-800 bg-[#090B0F] border border-zinc-800 rounded-xl px-3">
                    {inspectedMatches.map((m) => (
                      <div key={m.id} className="py-2.5 flex justify-between">
                        <span className="text-zinc-200">{m.title}</span>
                        <span className="text-zinc-500 uppercase">{m.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-white">
                  Recent Transactions ({inspectedTransactions.length})
                </h4>
                {inspectedTransactions.length === 0 ? (
                  <p className="text-zinc-500">No transactions yet.</p>
                ) : (
                  <div className="divide-y divide-zinc-800 bg-[#090B0F] border border-zinc-800 rounded-xl px-3">
                    {inspectedTransactions.map((tx) => (
                      <div key={tx.id} className="py-2.5 flex justify-between gap-3">
                        <div>
                          <p className="text-zinc-200 capitalize font-medium">{tx.type}</p>
                          <p className="text-zinc-500">{tx.note}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono font-bold text-white">{formatCoins(tx.amount)}</p>
                          <p className="text-[10px] text-zinc-500">{formatDateTime(tx.createdAt)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
