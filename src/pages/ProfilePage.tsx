import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronRight,
  Edit3,
  FileText,
  Gift,
  History,
  LogOut,
  MessageCircle,
  Phone,
  ShieldCheck,
  Swords,
  Youtube,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { logoutUser } from '../services/authService';
import {
  submitProfileChangeRequest,
  subscribeUserProfileChangeRequests,
} from '../services/communityService';
import type { ProfileChangeRequest } from '../types';
import { formatCoins } from '../utils/device';
import { extractFriendlyError } from '../utils/firestoreError';

export function ProfilePage() {
  const { userProfile, isAdmin, settings } = useAuth();
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [reqName, setReqName] = useState('');
  const [reqUid, setReqUid] = useState('');
  const [reqReason, setReqReason] = useState('');
  const [reqLoading, setReqLoading] = useState(false);
  const [reqFeedback, setReqFeedback] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [changeRequests, setChangeRequests] = useState<ProfileChangeRequest[]>([]);

  const uid = userProfile?.uid || '';

  useEffect(() => {
    if (!uid) return;
    setPageError(null);
    const unsub = subscribeUserProfileChangeRequests(
      uid,
      (items) => {
        setChangeRequests(items);
        setPageError(null);
      },
      (errMsg) => {
        setPageError(`Failed to load profile requests: ${errMsg}`);
      }
    );
    return unsub;
  }, [uid]);

  if (!userProfile) return null;

  const cleanPhone = settings.helplineNumber.replace(/[^0-9+]/g, '');
  const whatsappUrl = cleanPhone ? `https://wa.me/${cleanPhone.replace(/^\+/, '')}` : '';

  const handleOpenEdit = () => {
    setReqName(userProfile.gameName);
    setReqUid(userProfile.gameUID);
    setReqReason('');
    setReqFeedback(null);
    setEditModalOpen(true);
  };

  const handleSubmitProfileRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqFeedback(null);
    setReqLoading(true);
    try {
      await submitProfileChangeRequest({
        user: userProfile,
        requestedGameName: reqName,
        requestedGameUID: reqUid,
        reason: reqReason,
      });
      setEditModalOpen(false);
    } catch (err) {
      setReqFeedback(extractFriendlyError(err));
    } finally {
      setReqLoading(false);
    }
  };

  const latestChangeReq = changeRequests[0];

  const handleLogout = async () => {
    setPageError(null);
    try {
      await logoutUser();
    } catch (err) {
      const msg = extractFriendlyError(err);
      console.log('Logout failed:', err);
      setPageError(msg);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {pageError && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span className="break-words">{pageError}</span>
        </div>
      )}
      {/* Identity Header */}
      <section className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {userProfile.photo ? (
              <img
                src={userProfile.photo}
                alt={userProfile.gameName || userProfile.name}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-2xl object-cover border border-red-500/40 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-red-600/20 border border-red-500/40 flex items-center justify-center text-lg font-bold text-red-300 shrink-0">
                {(userProfile.gameName || userProfile.name).slice(0, 2).toUpperCase()}
              </div>
            )}

            <div className="min-w-0 space-y-0.5">
              <h1 className="text-2xl font-display font-extrabold text-white truncate">
                {userProfile.gameName || userProfile.name}
              </h1>
              <p className="text-xs font-mono text-zinc-400">
                Game UID: <span className="text-zinc-200">{userProfile.gameUID || '—'}</span>
              </p>
              <p className="text-xs text-zinc-500 truncate">{userProfile.email}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleOpenEdit}
            className="min-h-[38px] px-3 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 shrink-0"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit ID</span>
          </button>
        </div>

        {latestChangeReq && latestChangeReq.status === 'pending' && (
          <div className="p-3 rounded-xl bg-amber-950/30 border border-amber-500/30 text-xs text-amber-200">
            Pending ID change request: {latestChangeReq.requestedGameName} (
            {latestChangeReq.requestedGameUID})
          </div>
        )}

        {/* Stats Grid */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="p-3 rounded-2xl bg-[#090B0F] border border-zinc-800/80 text-center">
            <p className="text-[11px] text-zinc-500">Matches</p>
            <p className="text-lg font-mono font-bold text-white tabular-nums">
              {userProfile.totalMatches}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-[#090B0F] border border-zinc-800/80 text-center">
            <p className="text-[11px] text-zinc-500">Kills</p>
            <p className="text-lg font-mono font-bold text-red-400 tabular-nums">
              {userProfile.totalKills}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-[#090B0F] border border-zinc-800/80 text-center">
            <p className="text-[11px] text-zinc-500">Wins</p>
            <p className="text-lg font-mono font-bold text-amber-400 tabular-nums">
              {userProfile.totalWins}
            </p>
          </div>
        </div>

        {/* Both Wallets */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <div className="p-3.5 rounded-2xl bg-[#090B0F] border border-zinc-800/80">
            <p className="text-[11px] text-zinc-500">Deposit Wallet</p>
            <p className="text-lg font-mono font-bold text-white tabular-nums">
              {formatCoins(userProfile.depositBalance)}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#090B0F] border border-zinc-800/80">
            <p className="text-[11px] text-zinc-500">Winning Wallet</p>
            <p className="text-lg font-mono font-bold text-amber-400 tabular-nums">
              {formatCoins(userProfile.winningBalance)}
            </p>
          </div>
        </div>
      </section>

      {/* Navigation Shortcuts */}
      <section className="bg-[#111318] border border-zinc-800 rounded-3xl divide-y divide-zinc-800/80 overflow-hidden">
        {isAdmin && (
          <Link
            to="/admin"
            className="px-5 py-4 flex items-center justify-between hover:bg-red-950/20 transition-colors"
          >
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-red-500" />
              <div>
                <p className="text-sm font-semibold text-white">Owner Admin Panel</p>
                <p className="text-xs text-zinc-400">
                  Manage matches, wallets, users, and app settings
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-zinc-500" />
          </Link>
        )}

        <Link
          to="/refer"
          className="px-5 py-4 flex items-center justify-between hover:bg-zinc-900/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Gift className="w-5 h-5 text-amber-400" />
            <div>
              <p className="text-sm font-semibold text-white">Refer & Earn + Reel Reward</p>
              <p className="text-xs text-zinc-400">
                Code: <span className="font-mono text-zinc-200">{userProfile.referralCode}</span>
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-zinc-500" />
        </Link>

        <Link
          to="/matches"
          className="px-5 py-4 flex items-center justify-between hover:bg-zinc-900/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Swords className="w-5 h-5 text-red-400" />
            <div>
              <p className="text-sm font-semibold text-white">Matches Played</p>
              <p className="text-xs text-zinc-400">Filter by My Matches & view results</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-zinc-500" />
        </Link>

        <Link
          to="/wallet"
          className="px-5 py-4 flex items-center justify-between hover:bg-zinc-900/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <History className="w-5 h-5 text-emerald-400" />
            <div>
              <p className="text-sm font-semibold text-white">Transactions & Requests History</p>
              <p className="text-xs text-zinc-400">Deposits, withdrawals, fees, and prizes</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-zinc-500" />
        </Link>

        <Link
          to="/rules"
          className="px-5 py-4 flex items-center justify-between hover:bg-zinc-900/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <FileText className="w-5 h-5 text-zinc-300" />
            <div>
              <p className="text-sm font-semibold text-white">Rules & Terms</p>
              <p className="text-xs text-zinc-400">Fair-play, refunds, and payout policies</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-zinc-500" />
        </Link>
      </section>

      {/* Help & Support */}
      <section className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-3">
        <h2 className="text-xl font-display font-bold text-white">Help & Tutorials</h2>

        {settings.helplineNumber ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={`tel:${cleanPhone}`}
              className="min-h-[44px] px-4 rounded-xl bg-[#090B0F] border border-zinc-800 hover:border-zinc-700 text-xs font-semibold text-white inline-flex items-center justify-center gap-2"
            >
              <Phone className="w-4 h-4 text-red-400" />
              <span>Call Helpline ({settings.helplineNumber})</span>
            </a>
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] px-4 rounded-xl bg-emerald-600/15 border border-emerald-500/40 hover:bg-emerald-600/25 text-xs font-semibold text-emerald-300 inline-flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp Support</span>
              </a>
            )}
          </div>
        ) : (
          <p className="text-xs text-zinc-500">Helpline number not configured yet by admin.</p>
        )}

        {settings.youtubeUrl && (
          <a
            href={settings.youtubeUrl}
            target="_blank"
            rel="noreferrer"
            className="w-full min-h-[44px] px-4 rounded-xl bg-red-600/15 border border-red-500/40 hover:bg-red-600/25 text-xs font-semibold text-red-300 inline-flex items-center justify-center gap-2"
          >
            <Youtube className="w-4 h-4" />
            <span>Watch How to Add Money & Join on YouTube</span>
          </a>
        )}
      </section>

      <button
        type="button"
        onClick={handleLogout}
        className="w-full min-h-[48px] rounded-2xl bg-[#111318] border border-zinc-800 hover:border-red-500/50 text-red-400 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
      >
        <LogOut className="w-4 h-4" />
        <span>Logout</span>
      </button>

      {/* Edit Game Name / UID Request Modal */}
      {editModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSubmitProfileRequest}
            className="max-w-md w-full bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-display font-bold text-white">
                Request Game ID Update
              </h3>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="min-w-[36px] min-h-[36px] rounded-xl bg-zinc-900 text-zinc-400 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400">
              Identity changes require admin approval to prevent mid-tournament spoofing.
            </p>
            {reqFeedback && <p className="text-xs text-red-400">{reqFeedback}</p>}
            <input
              type="text"
              required
              minLength={2}
              maxLength={40}
              value={reqName}
              onChange={(e) => setReqName(e.target.value)}
              placeholder="New Scarfall Game Name"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-sm text-white"
            />
            <input
              type="text"
              required
              minLength={2}
              maxLength={40}
              value={reqUid}
              onChange={(e) => setReqUid(e.target.value)}
              placeholder="New Scarfall Game UID"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-sm font-mono text-white"
            />
            <input
              type="text"
              maxLength={300}
              value={reqReason}
              onChange={(e) => setReqReason(e.target.value)}
              placeholder="Reason (optional)"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-sm text-white"
            />
            <button
              type="submit"
              disabled={reqLoading}
              className="w-full min-h-[46px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold"
            >
              {reqLoading ? 'Sending Request...' : 'Submit for Admin Approval'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
