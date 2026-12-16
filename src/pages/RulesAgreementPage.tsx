import { useState } from 'react';
import { CheckCircle2, FileText } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { acceptRulesAndTerms } from '../services/authService';
import { extractFriendlyError } from '../utils/firestoreError';

export function RulesAgreementPage() {
  const { userProfile, settings } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!userProfile) return null;

  const handleAgree = async () => {
    setError('');
    setLoading(true);
    try {
      await acceptRulesAndTerms(userProfile.uid);
    } catch (err) {
      setError(extractFriendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#08090C] flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-xl w-full bg-[#111318] border border-zinc-800 rounded-3xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-6 py-5 border-b border-zinc-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-600/15 border border-red-500/30 text-red-400 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-display font-bold text-white">Rules & Terms</h1>
            <p className="text-xs text-zinc-400">
              Review our tournament fair-play, refund, and payout policies before entering.
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-sm text-zinc-300 leading-relaxed whitespace-pre-wrap">
          {settings.rulesText}
        </div>

        <div className="p-5 border-t border-zinc-800 bg-[#0D0F14] space-y-3">
          {error && <p className="text-xs text-red-400">{error}</p>}
          <button
            type="button"
            disabled={loading}
            onClick={handleAgree}
            className="w-full min-h-[48px] rounded-2xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{loading ? 'Saving...' : 'I Agree & Enter Arena'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
