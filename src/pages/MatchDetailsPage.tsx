import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  Copy,
  KeyRound,
  Lock,
  Trophy,
  Users,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { JoinMatchModal } from '../components/JoinMatchModal';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAuth } from '../hooks/useAuth';
import {
  isMatchCutoffPassed,
  subscribeMatchById,
  subscribeMatchParticipants,
  subscribeMatchSecret,
} from '../services/matchService';
import type { MatchParticipant, MatchSecret, TournamentMatch } from '../types';
import { formatCoins, formatDateTime } from '../utils/device';

export function MatchDetailsPage() {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();
  const { userProfile, isAdmin } = useAuth();

  const [match, setMatch] = useState<TournamentMatch | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [participants, setParticipants] = useState<MatchParticipant[]>([]);
  const [secret, setSecret] = useState<MatchSecret | null>(null);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [copiedField, setCopiedField] = useState<'id' | 'pass' | null>(null);

  const uid = userProfile?.uid || '';

  useEffect(() => {
    if (!matchId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setPageError(null);
    const unsubMatch = subscribeMatchById(
      matchId,
      (data) => {
        setMatch(data);
        setLoading(false);
      },
      (errMsg) => {
        setPageError(`Failed to load match: ${errMsg}`);
        setLoading(false);
      }
    );
    const unsubParts = subscribeMatchParticipants(
      matchId,
      setParticipants,
      (errMsg) => {
        setPageError(`Failed to load joined players: ${errMsg}`);
      }
    );
    return () => {
      unsubMatch();
      unsubParts();
    };
  }, [matchId]);

  const myParticipant = useMemo(
    () => participants.find((p) => p.uid === uid),
    [participants, uid]
  );
  const isJoined = Boolean(myParticipant) || Boolean(match?.joinedUids?.includes(uid));

  // Subscribe to Room ID & Password ONLY if joined or admin
  useEffect(() => {
    if (!matchId || (!isJoined && !isAdmin)) {
      setSecret(null);
      return;
    }
    const unsubSecret = subscribeMatchSecret(
      matchId,
      setSecret,
      (errMsg) => {
        setPageError(`Failed to load room credentials: ${errMsg}`);
      }
    );
    return unsubSecret;
  }, [matchId, isJoined, isAdmin]);

  const winnersList = useMemo(() => {
    return [...participants]
      .filter((p) => p.rank > 0 || p.prizeWon > 0 || p.kills > 0)
      .sort((a, b) => {
        if (a.rank > 0 && b.rank > 0) return a.rank - b.rank;
        if (a.rank > 0) return -1;
        if (b.rank > 0) return 1;
        return b.kills - a.kills;
      });
  }, [participants]);

  const copyText = async (value: string, field: 'id' | 'pass') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  if (loading) return <LoadingSpinner label="Loading match details..." />;

  if (!match) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="min-h-[40px] px-3 rounded-xl bg-[#111318] border border-zinc-800 text-xs text-zinc-300 inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        {pageError ? (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span className="break-words">{pageError}</span>
          </div>
        ) : (
          <EmptyState
            icon={<Trophy className="w-5 h-5" />}
            title="Match not found"
            description="This match may have been removed by the admin."
          />
        )}
      </div>
    );
  }

  const isFull = match.slotsFilled >= match.maxPlayers;
  const cutoffPassed = isMatchCutoffPassed(match);
  const canJoin = match.status === 'upcoming' && !isJoined && !isFull && !cutoffPassed;

  return (
    <div className="space-y-6 pb-20">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="min-h-[40px] px-3.5 rounded-xl bg-[#111318] border border-zinc-800 hover:border-zinc-700 text-xs font-medium text-zinc-200 inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <span className="text-xs font-semibold uppercase tracking-wide text-red-400">
          {match.status}
        </span>
      </div>

      {pageError && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span className="break-words">{pageError}</span>
        </div>
      )}

      {/* Match Header Summary */}
      <section className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-4">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-display font-extrabold text-white">{match.title}</h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
            <span className="text-red-400 font-medium">{match.map}</span>
            <span aria-hidden="true">·</span>
            <span className="uppercase text-zinc-200 font-medium">{match.mode}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-zinc-500" />
              {formatDateTime(match.startTime)}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="p-3 rounded-2xl bg-[#0A0C10] border border-zinc-800/70">
            <p className="text-[11px] text-zinc-500">Entry Fee</p>
            <p className="text-base font-mono font-bold text-white tabular-nums">
              {match.entryFee === 0 ? 'Free' : formatCoins(match.entryFee)}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-[#0A0C10] border border-zinc-800/70">
            <p className="text-[11px] text-zinc-500">Prize Pool</p>
            <p className="text-base font-mono font-bold text-amber-400 tabular-nums">
              {formatCoins(match.prizePool)}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-[#0A0C10] border border-zinc-800/70">
            <p className="text-[11px] text-zinc-500">Per Kill</p>
            <p className="text-base font-mono font-bold text-zinc-200 tabular-nums">
              {formatCoins(match.perKillPrize)}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-[#0A0C10] border border-zinc-800/70">
            <p className="text-[11px] text-zinc-500">Slots</p>
            <p className="text-base font-mono font-bold text-zinc-200 tabular-nums">
              {match.slotsFilled} / {match.maxPlayers}
            </p>
          </div>
        </div>

        <p className="text-xs text-zinc-400">
          Registration closes {match.joinCutoffMinutes} minutes before match start.
          {myParticipant && (
            <span className="text-emerald-400 font-semibold ml-2">
              Your Slot: #{myParticipant.slotNumber}
            </span>
          )}
        </p>
      </section>

      {/* Room ID & Password Section (Hidden until joined) */}
      <section className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          {isJoined || isAdmin ? (
            <KeyRound className="w-4 h-4 text-emerald-400" />
          ) : (
            <Lock className="w-4 h-4 text-zinc-500" />
          )}
          <h2 className="text-xl font-display font-bold text-white">Room Credentials</h2>
        </div>

        {!isJoined && !isAdmin ? (
          <p className="text-xs text-zinc-400 leading-relaxed">
            Room ID and Password are hidden until you join this match. Book a slot to unlock room
            details.
          </p>
        ) : !secret || (!secret.roomId && !secret.roomPassword) ? (
          <p className="text-xs text-zinc-400">
            You are registered! The admin will publish the Room ID and Password here shortly before
            match start.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-[#0A0C10] border border-zinc-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] text-zinc-500">Room ID</p>
                <p className="text-sm font-mono font-bold text-white truncate">
                  {secret.roomId || 'Pending'}
                </p>
              </div>
              {secret.roomId && (
                <button
                  type="button"
                  onClick={() => copyText(secret.roomId, 'id')}
                  className="min-h-[36px] px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-200 inline-flex items-center gap-1.5"
                >
                  {copiedField === 'id' ? (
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

            <div className="p-3.5 rounded-2xl bg-[#0A0C10] border border-zinc-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] text-zinc-500">Password</p>
                <p className="text-sm font-mono font-bold text-white truncate">
                  {secret.roomPassword || 'Pending'}
                </p>
              </div>
              {secret.roomPassword && (
                <button
                  type="button"
                  onClick={() => copyText(secret.roomPassword, 'pass')}
                  className="min-h-[36px] px-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-200 inline-flex items-center gap-1.5"
                >
                  {copiedField === 'pass' ? (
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
          </div>
        )}
      </section>

      {/* Winners List (when Completed / Results posted) */}
      {(match.status === 'completed' || winnersList.length > 0) && (
        <section className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400" />
            <h2 className="text-xl font-display font-bold text-white">Winners List</h2>
          </div>

          {winnersList.length === 0 ? (
            <p className="text-xs text-zinc-400">Results are being finalized by the admin.</p>
          ) : (
            <div className="divide-y divide-zinc-800/80">
              {winnersList.map((w) => (
                <div
                  key={w.uid}
                  className="py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg font-mono font-bold flex items-center justify-center shrink-0 ${
                        w.rank === 1
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : w.rank === 2
                            ? 'bg-zinc-300/15 text-zinc-200 border border-zinc-400/30'
                            : w.rank === 3
                              ? 'bg-orange-500/15 text-orange-300 border border-orange-500/30'
                              : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                      }`}
                    >
                      #{w.rank || '-'}
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">{w.gameName}</p>
                      <p className="text-zinc-400 tabular-nums">{w.kills} kills</p>
                    </div>
                  </div>
                  <span className="font-mono font-bold text-emerald-400 tabular-nums shrink-0">
                    +{formatCoins(w.prizeWon)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Prize Distribution & Rules */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-3">
          <h2 className="text-xl font-display font-bold text-white">Prize Distribution</h2>
          {match.prizeDistribution && match.prizeDistribution.length > 0 ? (
            <div className="divide-y divide-zinc-800/80">
              {match.prizeDistribution.map((tier, idx) => (
                <div key={idx} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="text-zinc-300 font-medium">
                    {tier.label || `Rank #${tier.rank}`}
                  </span>
                  <span className="font-mono font-bold text-amber-400 tabular-nums">
                    {formatCoins(tier.amount)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-zinc-400">
              Total prize pool of {formatCoins(match.prizePool)} distributed based on final rank and
              kills.
            </p>
          )}
        </section>

        <section className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-3">
          <h2 className="text-xl font-display font-bold text-white">Match Rules</h2>
          <p className="text-xs text-zinc-400 leading-relaxed whitespace-pre-wrap">
            {match.rules ||
              'No hacking, no teaming, and no third-party tools. Join the room 10 minutes before start time.'}
          </p>
        </section>
      </div>

      {/* Joined Players Roster */}
      <section className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-red-500" />
            <h2 className="text-xl font-display font-bold text-white">Joined Players</h2>
          </div>
          <span className="text-xs font-mono text-zinc-400 tabular-nums">
            {participants.length} / {match.maxPlayers}
          </span>
        </div>

        {participants.length === 0 ? (
          <p className="text-xs text-zinc-400">No players have joined yet. Be the first!</p>
        ) : (
          <div className="divide-y divide-zinc-800/80">
            {participants.map((p) => (
              <div key={p.uid} className="py-3 space-y-1">
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="px-2 py-1 rounded-md bg-zinc-900 border border-zinc-800 font-mono text-zinc-300 tabular-nums shrink-0">
                      #{p.slotNumber}
                    </span>
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">
                        {p.gameName}
                        {p.uid === uid && (
                          <span className="text-emerald-400 ml-1.5">(You)</span>
                        )}
                      </p>
                      <p className="text-[11px] font-mono text-zinc-500">UID: {p.gameUID}</p>
                    </div>
                  </div>
                </div>
                {p.teammates && p.teammates.length > 0 && (
                  <div className="pl-10 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-zinc-400">
                    {p.teammates.map((tm, idx) => (
                      <span key={idx}>
                        +{tm.gameName} ({tm.gameUID})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Bottom Join Sticky Bar if eligible */}
      {canJoin && (
        <div className="fixed bottom-16 md:bottom-4 left-0 right-0 z-30 px-4 pointer-events-none">
          <div className="max-w-lg mx-auto pointer-events-auto">
            <button
              type="button"
              onClick={() => setShowJoinModal(true)}
              className="w-full min-h-[48px] rounded-2xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold shadow-xl shadow-red-950/50 transition-colors"
            >
              Join Match · {match.entryFee === 0 ? 'Free' : formatCoins(match.entryFee)}
            </button>
          </div>
        </div>
      )}

      {showJoinModal && (
        <JoinMatchModal
          match={match}
          onClose={() => setShowJoinModal(false)}
          onSuccess={() => setShowJoinModal(false)}
        />
      )}
    </div>
  );
}
