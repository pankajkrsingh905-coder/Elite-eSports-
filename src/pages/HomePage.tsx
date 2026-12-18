import { useMemo, useState } from 'react';
import { ChevronRight, Flame, Megaphone, Shield, Swords, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { JoinMatchModal } from '../components/JoinMatchModal';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { MatchCard } from '../components/MatchCard';
import { useAuth } from '../hooks/useAuth';
import type { TournamentMatch } from '../types';

type HomeCategory = 'br' | 'tdm' | '1v1';

export function HomePage() {
  const { userProfile, matches, matchesLoading, matchesError, notices } = useAuth();
  const [category, setCategory] = useState<HomeCategory>('br');
  const [brMode, setBrMode] = useState<'solo' | 'duo' | 'squad'>('solo');
  const [joiningMatch, setJoiningMatch] = useState<TournamentMatch | null>(null);
  const [joinedSuccess, setJoinedSuccess] = useState<string | null>(null);

  const displayedMatches = useMemo(() => {
    return matches.filter((m) => {
      const mapVal = (m.map || '').trim().toLowerCase();
      const modeVal = (m.mode || '').trim().toLowerCase();

      if (category === 'br') {
        const isBrMap = mapVal === 'battle ground' || mapVal === 'br' || mapVal === '';
        return isBrMap && modeVal === brMode;
      }
      if (category === 'tdm') {
        return mapVal === 'tdm' && modeVal !== '1v1' && modeVal !== '1 vs 1';
      }
      return modeVal === '1v1' || modeVal === '1 vs 1';
    });
  }, [matches, category, brMode]);

  const latestNotice = notices[0];
  const uid = userProfile?.uid || '';

  return (
    <div className="space-y-5 pb-6">
      {/* 1. Notices & Offers Banner at the very top */}
      <section>
        <Link
          to="/notices"
          className="block rounded-2xl bg-[#111318] border border-red-500/35 hover:border-red-500/70 p-4 transition-colors"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-red-600/15 border border-red-500/30 text-red-400 flex items-center justify-center shrink-0">
                <Megaphone className="w-5 h-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-red-400">
                    {latestNotice?.isOffer ? 'Offer' : 'Notice'}
                  </span>
                  {latestNotice?.badgeText && (
                    <>
                      <span aria-hidden="true" className="text-zinc-600">
                        ·
                      </span>
                      <span className="text-amber-400 font-medium truncate">
                        {latestNotice.badgeText}
                      </span>
                    </>
                  )}
                </div>
                <p className="text-sm font-semibold text-white truncate">
                  {latestNotice ? latestNotice.title : 'Notices & Coin Offers'}
                </p>
                <p className="text-xs text-zinc-400 line-clamp-2">
                  {latestNotice
                    ? latestNotice.message
                    : 'Tap here to view tournament announcements, deposit offers, and schedule updates.'}
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0 mt-1" />
          </div>
        </Link>
      </section>

      {/* 2. Match Category Tabs: Battle Ground (BR), TDM, 1 vs 1 */}
      <section className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setCategory('br')}
            className={`min-h-[60px] px-2 py-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-colors ${
              category === 'br'
                ? 'bg-red-600 border-red-500 text-white shadow-lg shadow-red-950/40'
                : 'bg-[#111318] border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white'
            }`}
          >
            <Flame className="w-4 h-4 shrink-0" />
            <span className="text-xs sm:text-sm font-bold leading-tight text-center">
              Battle Ground (BR)
            </span>
          </button>

          <button
            type="button"
            onClick={() => setCategory('tdm')}
            className={`min-h-[60px] px-2 py-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-colors ${
              category === 'tdm'
                ? 'bg-red-600 border-red-500 text-white shadow-lg shadow-red-950/40'
                : 'bg-[#111318] border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white'
            }`}
          >
            <Swords className="w-4 h-4 shrink-0" />
            <span className="text-xs sm:text-sm font-bold leading-tight text-center">
              TDM
            </span>
          </button>

          <button
            type="button"
            onClick={() => setCategory('1v1')}
            className={`min-h-[60px] px-2 py-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-colors ${
              category === '1v1'
                ? 'bg-red-600 border-red-500 text-white shadow-lg shadow-red-950/40'
                : 'bg-[#111318] border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white'
            }`}
          >
            <Target className="w-4 h-4 shrink-0" />
            <span className="text-xs sm:text-sm font-bold leading-tight text-center">
              1 vs 1
            </span>
          </button>
        </div>

        {/* Inside Battle Ground (BR): Solo, Duo, Squad sub-tabs */}
        {category === 'br' && (
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#111318] border border-zinc-800">
            {(['solo', 'duo', 'squad'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setBrMode(mode)}
                className={`min-h-[44px] rounded-lg text-xs sm:text-sm font-semibold uppercase tracking-wide transition-colors ${
                  brMode === mode ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        )}
      </section>

      {joinedSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-200 flex items-center justify-between gap-3">
          <span>{joinedSuccess}</span>
          <button
            type="button"
            onClick={() => setJoinedSuccess(null)}
            className="text-emerald-400 font-semibold"
          >
            Dismiss
          </button>
        </div>
      )}

      {matchesError && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 break-words"
        >
          Failed to load matches: {matchesError}
        </div>
      )}

      {/* 3. Match Cards for the Selected Tab */}
      <section className="space-y-4">
        {matchesLoading ? (
          <LoadingSpinner label="Loading Scarfall tournaments..." />
        ) : displayedMatches.length === 0 ? (
          <EmptyState
            icon={
              category === 'br' ? (
                <Flame className="w-5 h-5" />
              ) : category === 'tdm' ? (
                <Swords className="w-5 h-5" />
              ) : (
                <Shield className="w-5 h-5" />
              )
            }
            title={
              category === 'br'
                ? `No ${brMode.toUpperCase()} Battle Ground matches yet`
                : category === 'tdm'
                  ? 'No TDM matches scheduled'
                  : 'No 1 vs 1 duels open'
            }
            description="Check the other categories or view finished matches in the Matches tab."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayedMatches.map((m) => (
              <MatchCard
                key={m.id}
                match={m}
                currentUid={uid}
                onJoinClick={setJoiningMatch}
              />
            ))}
          </div>
        )}
      </section>

      {joiningMatch && (
        <JoinMatchModal
          match={joiningMatch}
          onClose={() => setJoiningMatch(null)}
          onSuccess={(slotNumber) => {
            setJoinedSuccess(
              `Joined ${joiningMatch.title} in Slot #${slotNumber}. Open Match Details to view Room ID & Password.`
            );
            setJoiningMatch(null);
          }}
        />
      )}
    </div>
  );
}
