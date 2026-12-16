import { Calendar, ChevronRight, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { isMatchCutoffPassed } from '../services/matchService';
import type { TournamentMatch } from '../types';
import { formatCoins, formatDateTime } from '../utils/device';

export function MatchCard({
  match,
  currentUid,
  onJoinClick,
}: {
  match: TournamentMatch;
  currentUid: string;
  onJoinClick?: (match: TournamentMatch) => void;
}) {
  const navigate = useNavigate();
  const isJoined = match.joinedUids?.includes(currentUid);
  const isFull = match.slotsFilled >= match.maxPlayers;
  const cutoffPassed = isMatchCutoffPassed(match);
  const progressPct = Math.min(100, Math.round((match.slotsFilled / match.maxPlayers) * 100));

  let ctaLabel = 'Join';
  let ctaDisabled = false;
  let ctaClass = 'bg-red-600 hover:bg-red-500 text-white';

  if (match.status === 'completed') {
    ctaLabel = 'Results';
    ctaClass = 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100';
  } else if (match.status === 'cancelled') {
    ctaLabel = 'Cancelled';
    ctaDisabled = true;
    ctaClass = 'bg-zinc-900 text-zinc-500 border border-zinc-800 cursor-not-allowed';
  } else if (match.status === 'live') {
    ctaLabel = isJoined ? 'Joined · Live' : 'Live';
    ctaDisabled = !isJoined;
    ctaClass = isJoined
      ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/40'
      : 'bg-zinc-900 text-zinc-400 border border-zinc-800';
  } else if (isJoined) {
    ctaLabel = 'Joined';
    ctaClass = 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/40 hover:bg-emerald-600/30';
  } else if (isFull) {
    ctaLabel = 'Full';
    ctaDisabled = true;
    ctaClass = 'bg-zinc-900 text-zinc-400 border border-zinc-800 cursor-not-allowed';
  } else if (cutoffPassed) {
    ctaLabel = 'Registration closed';
    ctaDisabled = true;
    ctaClass = 'bg-zinc-900 text-zinc-500 border border-zinc-800 cursor-not-allowed';
  }

  const handleActionClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (match.status === 'upcoming' && !isJoined && !isFull && !cutoffPassed && onJoinClick) {
      onJoinClick(match);
    } else {
      navigate(`/match/${match.id}`);
    }
  };

  return (
    <div
      onClick={() => navigate(`/match/${match.id}`)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') navigate(`/match/${match.id}`);
      }}
      className="bg-[#111318] border border-zinc-800/90 hover:border-red-500/40 rounded-2xl p-4 space-y-4 cursor-pointer transition-colors"
    >
      {/* Top header: Title + clean unboxed metadata */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h3 className="text-lg font-display font-bold tracking-tight text-white truncate">
            {match.title}
          </h3>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-zinc-400">
            <span className="text-red-400 font-medium">{match.map}</span>
            <span aria-hidden="true">·</span>
            <span className="uppercase font-medium text-zinc-300">{match.mode}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-zinc-500" />
              {formatDateTime(match.startTime)}
            </span>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0 mt-1" />
      </div>

      {/* Financials row */}
      <div className="grid grid-cols-3 gap-2 py-2.5 px-3 rounded-xl bg-[#0B0D11] border border-zinc-800/70">
        <div>
          <p className="text-[11px] text-zinc-500">Prize Pool</p>
          <p className="text-sm font-mono font-bold text-amber-400 tabular-nums">
            {formatCoins(match.prizePool)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-zinc-500">Per Kill</p>
          <p className="text-sm font-mono font-semibold text-zinc-200 tabular-nums">
            {formatCoins(match.perKillPrize)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-zinc-500">Entry Fee</p>
          <p className="text-sm font-mono font-bold text-white tabular-nums">
            {match.entryFee === 0 ? 'Free' : formatCoins(match.entryFee)}
          </p>
        </div>
      </div>

      {/* Slots Progress Bar & Action */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 text-zinc-400 tabular-nums">
              <Users className="w-3.5 h-3.5 text-zinc-500" />
              {match.slotsFilled} / {match.maxPlayers} slots
            </span>
            <span className="text-zinc-500 tabular-nums">
              {Math.max(0, match.maxPlayers - match.slotsFilled)} left
            </span>
          </div>
          <div className="h-1.5 w-full bg-zinc-900 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                isFull ? 'bg-zinc-600' : 'bg-red-600'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          disabled={ctaDisabled}
          onClick={handleActionClick}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${ctaClass}`}
        >
          {ctaLabel}
        </button>
      </div>
    </div>
  );
}
