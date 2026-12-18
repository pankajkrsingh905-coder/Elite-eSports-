import { useEffect, useState } from 'react';
import { AlertCircle, Check, Copy, Gift, Share2, Video } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { useAuth } from '../hooks/useAuth';
import { submitReelLink, subscribeUserReelSubmissions } from '../services/communityService';
import type { ReelSubmission } from '../types';
import { formatCoins, formatDateTime } from '../utils/device';
import { extractFriendlyError } from '../utils/firestoreError';

export function ReferEarnPage() {
  const { userProfile, settings } = useAuth();
  const [copied, setCopied] = useState(false);
  const [platform, setPlatform] = useState<'YouTube' | 'Instagram'>('YouTube');
  const [reelUrl, setReelUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [submissions, setSubmissions] = useState<ReelSubmission[]>([]);
  const [listError, setListError] = useState<string | null>(null);

  const uid = userProfile?.uid || '';

  useEffect(() => {
    if (!uid) return;
    setListError(null);
    const unsub = subscribeUserReelSubmissions(
      uid,
      (items) => {
        setSubmissions(items);
        setListError(null);
      },
      (errMsg) => {
        setListError(errMsg);
      }
    );
    return unsub;
  }, [uid]);

  if (!userProfile) return null;

  const shareMessage = `Join me on Elite E-Sports for paid Scarfall tournaments! Use my referral code ${userProfile.referralCode} when signing up.`;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(userProfile.referralCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Elite E-Sports Referral',
          text: shareMessage,
          url: window.location.origin,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareMessage} ${window.location.origin}`);
      setFeedback({ type: 'ok', msg: 'Referral invite message copied to clipboard!' });
    } catch {
      // ignore
    }
  };

  const handleReelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      await submitReelLink({ user: userProfile, platform, reelUrl });
      setReelUrl('');
      setFeedback({
        type: 'ok',
        msg: 'Reel submitted! Admin will review your video and credit your reward coins.',
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-6">
      <div>
        <h1 className="text-3xl font-display font-extrabold text-white">Refer & Earn</h1>
        <p className="text-xs text-zinc-400">
          Invite Scarfall players and earn rewards from referrals or promotional reels
        </p>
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

      {/* Referral Card */}
      <section className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-600/15 border border-red-500/30 text-red-400 flex items-center justify-center shrink-0">
            <Gift className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-display font-bold text-white">
              Earn {formatCoins(settings.referralBonus)} per Referral
            </h2>
            <p className="text-xs text-zinc-400 leading-relaxed">
              When a friend signs up with your code and completes their first match or first deposit,
              you receive {formatCoins(settings.referralBonus)} in your Deposit Wallet.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#090B0F] border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[11px] text-zinc-500">Your Referral Code</p>
            <p className="text-2xl font-mono font-bold tracking-wider text-white">
              {userProfile.referralCode}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyCode}
              className="min-h-[42px] px-4 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  Copy
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="min-h-[42px] px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Share2 className="w-4 h-4" />
              Share
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="p-3.5 rounded-2xl bg-[#090B0F] border border-zinc-800/80">
            <p className="text-[11px] text-zinc-500">Total Referrals</p>
            <p className="text-xl font-mono font-bold text-white tabular-nums">
              {userProfile.referralCount || 0}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#090B0F] border border-zinc-800/80">
            <p className="text-[11px] text-zinc-500">Coins Earned</p>
            <p className="text-xl font-mono font-bold text-emerald-400 tabular-nums">
              {formatCoins(userProfile.referralEarnings)}
            </p>
          </div>
        </div>
      </section>

      {/* Reel Reward Section */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={handleReelSubmit}
          className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Video className="w-4 h-4 text-red-500" />
            <h2 className="text-xl font-display font-bold text-white">Reel Reward</h2>
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Create a YouTube Short or Instagram Reel showcasing Elite E-Sports and submit the link.
            Admin reviews submissions and credits reward coins directly.
          </p>

          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#090B0F] border border-zinc-800">
            {(['YouTube', 'Instagram'] as const).map((plat) => (
              <button
                key={plat}
                type="button"
                onClick={() => setPlatform(plat)}
                className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                  platform === plat ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {plat}
              </button>
            ))}
          </div>

          <input
            type="url"
            required
            value={reelUrl}
            onChange={(e) => setReelUrl(e.target.value)}
            placeholder={
              platform === 'YouTube'
                ? 'https://youtube.com/shorts/...'
                : 'https://instagram.com/reel/...'
            }
            className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-red-500"
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[46px] rounded-2xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
          >
            {submitting ? 'Submitting...' : 'Submit Reel Link'}
          </button>
        </form>

        <div className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-4">
          <h2 className="text-xl font-display font-bold text-white">Your Reel Submissions</h2>
          {listError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span className="break-words">Failed to load submissions: {listError}</span>
            </div>
          )}
          {submissions.length === 0 ? (
            <EmptyState
              icon={<Video className="w-5 h-5" />}
              title="No reels submitted yet"
              description="Submit a YouTube or Instagram reel link to earn bonus coins."
            />
          ) : (
            <div className="divide-y divide-zinc-800/80">
              {submissions.map((sub) => (
                <div key={sub.id} className="py-3 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-white">{sub.platform}</span>
                    <span
                      className={`font-semibold capitalize ${
                        sub.status === 'approved'
                          ? 'text-emerald-400'
                          : sub.status === 'rejected'
                            ? 'text-red-400'
                            : 'text-amber-400'
                      }`}
                    >
                      {sub.status}
                      {sub.status === 'approved' && sub.rewardCoins > 0
                        ? ` · +${formatCoins(sub.rewardCoins)}`
                        : ''}
                    </span>
                  </div>
                  <a
                    href={sub.reelUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block text-xs text-red-400 hover:underline truncate"
                  >
                    {sub.reelUrl}
                  </a>
                  {sub.adminNote && <p className="text-[11px] text-zinc-400">{sub.adminNote}</p>}
                  <p className="text-[11px] text-zinc-500 tabular-nums">
                    {formatDateTime(sub.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
