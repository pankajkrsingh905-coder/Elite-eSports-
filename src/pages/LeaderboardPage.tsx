import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Award, Crosshair, Trophy } from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAuth } from '../hooks/useAuth';
import { subscribeLeaderboard } from '../services/communityService';
import type { LeaderboardEntry } from '../types';
import { formatCoins, getCurrentWeekKey } from '../utils/device';

export function LeaderboardPage() {
  const { userProfile } = useAuth();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [timeframe, setTimeframe] = useState<'all' | 'week'>('all');

  useEffect(() => {
    setLoading(true);
    setError(null);
    const unsub = subscribeLeaderboard(
      (data) => {
        setEntries(data);
        setError(null);
        setLoading(false);
      },
      (errMsg) => {
        setError(errMsg);
        setLoading(false);
      }
    );
    return unsub;
  }, []);

  const currentWeek = getCurrentWeekKey();
  const uid = userProfile?.uid || '';

  const rankedList = useMemo(() => {
    return entries
      .map((e) => {
        const sameWeek = e.weekKey === currentWeek;
        const kills = timeframe === 'all' ? e.totalKills : sameWeek ? e.weeklyKills : 0;
        const wins = timeframe === 'all' ? e.totalWins : sameWeek ? e.weeklyWins : 0;
        const matches = timeframe === 'all' ? e.totalMatches : sameWeek ? e.weeklyMatches : 0;
        const prize =
          timeframe === 'all' ? e.totalPrizeEarned : sameWeek ? e.weeklyPrizeEarned : 0;
        return {
          ...e,
          kills,
          wins,
          matches,
          prize,
        };
      })
      .sort((a, b) => {
        if (b.kills !== a.kills) return b.kills - a.kills;
        if (b.wins !== a.wins) return b.wins - a.wins;
        return b.prize - a.prize;
      });
  }, [entries, timeframe, currentWeek]);

  const myIndex = rankedList.findIndex((r) => r.uid === uid);
  const myEntry = myIndex >= 0 ? rankedList[myIndex] : null;
  const topThree = rankedList.slice(0, 3);

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-3xl font-display font-extrabold text-white">Leaderboard</h1>
          <p className="text-xs text-zinc-400">Ranked by Scarfall tournament kills</p>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#111318] border border-zinc-800 w-full sm:w-56">
          <button
            type="button"
            onClick={() => setTimeframe('all')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
              timeframe === 'all' ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            All time
          </button>
          <button
            type="button"
            onClick={() => setTimeframe('week')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
              timeframe === 'week' ? 'bg-red-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            This week
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span className="break-words">Failed to load leaderboard: {error}</span>
        </div>
      )}

      {loading ? (
        <LoadingSpinner label="Loading rankings..." />
      ) : rankedList.length === 0 ? (
        <EmptyState
          icon={<Trophy className="w-5 h-5" />}
          title="No rankings yet"
          description="Player kills, wins, and earnings update automatically when match results are posted."
        />
      ) : (
        <>
          {/* Top 3 Highlight Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {topThree.map((player, idx) => {
              const rank = idx + 1;
              const borderStyle =
                rank === 1
                  ? 'border-amber-500/60 bg-gradient-to-b from-amber-500/10 to-[#111318]'
                  : rank === 2
                    ? 'border-zinc-400/40 bg-[#111318]'
                    : 'border-orange-500/40 bg-[#111318]';
              return (
                <div
                  key={player.uid}
                  className={`rounded-2xl border p-4 space-y-3 ${borderStyle}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-2xl font-extrabold text-white">
                      #{rank}
                    </span>
                    <Award
                      className={`w-5 h-5 ${
                        rank === 1
                          ? 'text-amber-400'
                          : rank === 2
                            ? 'text-zinc-300'
                            : 'text-orange-400'
                      }`}
                    />
                  </div>
                  <div className="flex items-center gap-3 min-w-0">
                    {player.photo ? (
                      <img
                        src={player.photo}
                        alt={player.gameName}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover border border-zinc-700 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-zinc-800 flex items-center justify-center text-xs font-bold text-zinc-300 shrink-0">
                        {player.gameName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{player.gameName}</p>
                      <p className="text-[11px] text-zinc-400 tabular-nums">
                        {player.wins} wins · {player.matches} matches
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80 text-xs">
                    <span className="inline-flex items-center gap-1 font-mono font-bold text-red-400 tabular-nums">
                      <Crosshair className="w-3.5 h-3.5" />
                      {player.kills} kills
                    </span>
                    <span className="font-mono font-semibold text-amber-400 tabular-nums">
                      {formatCoins(player.prize)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Full Rankings Table */}
          <div className="bg-[#111318] border border-zinc-800 rounded-2xl divide-y divide-zinc-800/80">
            {rankedList.map((player, idx) => (
              <div
                key={player.uid}
                className={`px-4 py-3 flex items-center justify-between gap-3 text-xs ${
                  player.uid === uid ? 'bg-red-950/20' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-7 text-center font-mono font-bold text-zinc-400 tabular-nums shrink-0">
                    #{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">
                      {player.gameName}
                      {player.uid === uid && (
                        <span className="text-red-400 ml-1.5">(You)</span>
                      )}
                    </p>
                    <p className="text-[11px] text-zinc-500 tabular-nums">
                      {player.wins} wins · {player.matches} matches
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono font-bold text-white tabular-nums">
                    {player.kills} kills
                  </p>
                  <p className="text-[11px] font-mono text-amber-400 tabular-nums">
                    {formatCoins(player.prize)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Sticky Player's Own Rank Footer */}
          {myEntry && (
            <div className="fixed bottom-16 md:bottom-4 left-0 right-0 z-20 px-4 pointer-events-none">
              <div className="max-w-3xl mx-auto pointer-events-auto bg-[#161922] border border-red-500/50 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 shadow-2xl">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-mono font-bold tabular-nums">
                    #{myIndex + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      Your Rank · {myEntry.gameName}
                    </p>
                    <p className="text-[11px] text-zinc-400 tabular-nums">
                      {myEntry.wins} wins · {myEntry.matches} matches
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-mono font-bold text-red-400 tabular-nums">
                    {myEntry.kills} kills
                  </p>
                  <p className="text-[11px] font-mono text-amber-400 tabular-nums">
                    {formatCoins(myEntry.prize)}
                  </p>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
