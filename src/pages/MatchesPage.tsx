import { useMemo, useState } from 'react';
import { Filter, Swords } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { JoinMatchModal } from '../components/JoinMatchModal';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { MatchCard } from '../components/MatchCard';
import { useAuth } from '../hooks/useAuth';
import type { MatchStatus, TournamentMatch } from '../types';

export function MatchesPage() {
  const { userProfile, matches, matchesLoading, matchesError } = useAuth();
  const [tab, setTab] = useState<'upcoming' | 'live' | 'completed'>('upcoming');
  const [myMatchesOnly, setMyMatchesOnly] = useState(false);
  const [joiningMatch, setJoiningMatch] = useState<TournamentMatch | null>(null);

  const uid = userProfile?.uid || '';

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      const statusMatch = m.status === (tab as MatchStatus);
      if (!statusMatch) return false;
      if (myMatchesOnly) {
        return m.joinedUids?.includes(uid);
      }
      return true;
    });
  }, [matches, tab, myMatchesOnly, uid]);

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-display font-extrabold text-white">Matches</h1>
          <p className="text-xs text-zinc-400">Live tournament schedule and match results</p>
        </div>

        <button
          type="button"
          onClick={() => setMyMatchesOnly(!myMatchesOnly)}
          className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
            myMatchesOnly
              ? 'bg-red-600/20 border-red-500/50 text-red-300'
              : 'bg-[#111318] border-zinc-800 text-zinc-400 hover:text-white'
          }`}
        >
          <Filter className="w-3.5 h-3.5" />
          <span>My Matches</span>
        </button>
      </div>

      {/* Upcoming / Live / Completed Sub-tabs */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#111318] border border-zinc-800">
        {(
          [
            { key: 'upcoming', label: 'Upcoming' },
            { key: 'live', label: 'Live' },
            { key: 'completed', label: 'Completed' },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
              tab === item.key ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {matchesError && (
        <div className="p-4 rounded-2xl bg-red-950/50 border border-red-500/40 text-xs text-red-200">
          Failed to load matches: {matchesError}
        </div>
      )}

      {matchesLoading ? (
        <LoadingSpinner label="Syncing live matches..." />
      ) : filteredMatches.length === 0 ? (
        <EmptyState
          icon={<Swords className="w-5 h-5" />}
          title={myMatchesOnly ? `No ${tab} joined matches` : `No ${tab} matches`}
          description={
            myMatchesOnly
              ? 'Matches you register for will appear here automatically.'
              : tab === 'completed'
                ? 'Finished matches and their winners lists will appear here.'
                : 'Check back soon for new Scarfall tournaments.'
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredMatches.map((m) => (
            <MatchCard
              key={m.id}
              match={m}
              currentUid={uid}
              onJoinClick={setJoiningMatch}
            />
          ))}
        </div>
      )}

      {joiningMatch && (
        <JoinMatchModal
          match={joiningMatch}
          onClose={() => setJoiningMatch(null)}
          onSuccess={() => setJoiningMatch(null)}
        />
      )}
    </div>
  );
}
