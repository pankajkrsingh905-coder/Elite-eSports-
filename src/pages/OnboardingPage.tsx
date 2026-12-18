import { useState } from 'react';
import { AlertCircle, ArrowRight, Gamepad2, LogOut } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { completeUserOnboarding, logoutUser } from '../services/authService';
import { extractFriendlyError } from '../utils/firestoreError';

export function OnboardingPage() {
  const { userProfile } = useAuth();
  const [gameName, setGameName] = useState(userProfile?.gameName || '');
  const [gameUID, setGameUID] = useState(userProfile?.gameUID || '');
  const [referralCode, setReferralCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!userProfile) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await completeUserOnboarding({
        uid: userProfile.uid,
        photo: userProfile.photo,
        gameName,
        gameUID,
        referralCode,
      });
    } catch (err) {
      setError(extractFriendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#08090C] flex items-center justify-center p-5">
      <div className="max-w-md w-full bg-[#111318] border border-zinc-800 rounded-3xl p-6 space-y-6">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="w-10 h-10 rounded-xl bg-red-600/15 border border-red-500/30 text-red-400 flex items-center justify-center mb-2">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-display font-bold text-white">
              Complete Scarfall Profile
            </h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Enter your exact in-game Scarfall name and UID. Your identity is verified before prize
              payouts.
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              try {
                await logoutUser();
              } catch (err) {
                console.log('Logout failed:', err);
                setError(extractFriendlyError(err));
              }
            }}
            title="Sign out"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              Scarfall Game Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={40}
              value={gameName}
              onChange={(e) => setGameName(e.target.value)}
              placeholder="e.g. GhostRiderYT"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-red-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              Scarfall Game UID <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={40}
              value={gameUID}
              onChange={(e) => setGameUID(e.target.value)}
              placeholder="e.g. 582910472"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-sm font-mono text-white placeholder:text-zinc-600 focus:outline-none focus:border-red-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-zinc-300">
              Referral Code <span className="text-zinc-500">(Optional)</span>
            </label>
            <input
              type="text"
              maxLength={24}
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
              placeholder="e.g. EE8F2A9C"
              className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-sm font-mono uppercase text-white placeholder:text-zinc-600 focus:outline-none focus:border-red-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-2xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>{loading ? 'Saving Profile...' : 'Save & Continue'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
