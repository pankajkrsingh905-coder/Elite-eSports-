import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Users, Wallet, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { joinMatchTransaction, subscribeMatchSlots } from '../services/matchService';
import type { MatchSlot, TeammateInfo, TournamentMatch } from '../types';
import { formatCoins } from '../utils/device';
import { extractFriendlyError } from '../utils/firestoreError';

export function JoinMatchModal({
  match,
  onClose,
  onSuccess,
}: {
  match: TournamentMatch;
  onClose: () => void;
  onSuccess: (slotNumber: number) => void;
}) {
  const { userProfile } = useAuth();
  const navigate = useNavigate();
  const [slots, setSlots] = useState<MatchSlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [autoAssign, setAutoAssign] = useState(true);
  const [step, setStep] = useState<'select' | 'confirm'>('select');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const teammateCount = match.mode === 'duo' ? 1 : match.mode === 'squad' ? 3 : 0;
  const [teammates, setTeammates] = useState<TeammateInfo[]>(() =>
    Array.from({ length: teammateCount }, () => ({ gameName: '', gameUID: '' }))
  );

  useEffect(() => {
    setTeammates(Array.from({ length: teammateCount }, () => ({ gameName: '', gameUID: '' })));
  }, [teammateCount, match.id]);

  useEffect(() => {
    const unsub = subscribeMatchSlots(
      match.id,
      setSlots,
      (errMsg) => setError(`Failed to load slots: ${errMsg}`)
    );
    return unsub;
  }, [match.id]);

  const takenSet = useMemo(() => new Set(slots.map((s) => s.slotNumber)), [slots]);
  const nextFreeSlot = useMemo(() => {
    for (let i = 1; i <= match.maxPlayers; i++) {
      if (!takenSet.has(i)) return i;
    }
    return null;
  }, [takenSet, match.maxPlayers]);

  if (!userProfile) return null;

  const depositBalance = userProfile.depositBalance || 0;
  const winningBalance = userProfile.winningBalance || 0;
  const totalBalance = depositBalance + winningBalance;
  const hasEnough = totalBalance >= match.entryFee;

  const depositToCharge = Math.min(depositBalance, match.entryFee);
  const winningToCharge = Math.max(0, match.entryFee - depositToCharge);

  const handleContinueToConfirm = () => {
    setError('');
    if (!autoAssign && !selectedSlot) {
      setError('Pick an available slot number or keep Auto-Assign enabled.');
      return;
    }
    if (teammateCount > 0) {
      for (let i = 0; i < teammateCount; i++) {
        if (!teammates[i].gameName.trim() || !teammates[i].gameUID.trim()) {
          setError(`Enter Game Name and Game UID for Teammate ${i + 2}.`);
          return;
        }
      }
    }
    setStep('confirm');
  };

  const handleConfirmJoin = async () => {
    setError('');
    setSubmitting(true);
    try {
      const res = await joinMatchTransaction({
        matchId: match.id,
        user: userProfile,
        preferredSlot: autoAssign ? null : selectedSlot,
        takenSlotNumbers: Array.from(takenSet),
        teammates,
      });
      onSuccess(res.slotNumber);
    } catch (err) {
      setError(extractFriendlyError(err));
      setStep('select');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-lg bg-[#111318] border border-zinc-800 rounded-t-3xl sm:rounded-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-display font-bold text-white">{match.title}</h2>
            <p className="text-xs text-zinc-400">
              {match.map} · {match.mode.toUpperCase()} · {match.slotsFilled}/{match.maxPlayers} filled
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="p-3.5 rounded-xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {step === 'select' ? (
            <>
              {/* Slot Selection */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">Select Slot</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAutoAssign(!autoAssign);
                      setSelectedSlot(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      autoAssign
                        ? 'bg-red-600/20 border-red-500/50 text-red-300'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    {autoAssign
                      ? `Auto-Assign (#${nextFreeSlot || '—'})`
                      : 'Manual Pick Active'}
                  </button>
                </div>

                <div className="grid grid-cols-5 sm:grid-cols-6 gap-2 max-h-48 overflow-y-auto p-2 rounded-2xl bg-[#090B0F] border border-zinc-800/80">
                  {Array.from({ length: match.maxPlayers }, (_, idx) => idx + 1).map((slotNum) => {
                    const isTaken = takenSet.has(slotNum);
                    const isPicked = !autoAssign && selectedSlot === slotNum;
                    return (
                      <button
                        key={slotNum}
                        type="button"
                        disabled={isTaken}
                        onClick={() => {
                          setAutoAssign(false);
                          setSelectedSlot(slotNum);
                        }}
                        className={`min-h-[38px] rounded-lg text-xs font-mono font-bold tabular-nums border transition-colors ${
                          isTaken
                            ? 'bg-zinc-900/60 border-zinc-800/50 text-zinc-600 cursor-not-allowed line-through'
                            : isPicked
                              ? 'bg-red-600 border-red-500 text-white'
                              : 'bg-[#141720] border-zinc-800 text-zinc-200 hover:border-red-500/50'
                        }`}
                      >
                        #{slotNum}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Duo / Squad Teammates */}
              {teammateCount > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Users className="w-4 h-4 text-red-500" />
                    <span>Teammates ({match.mode.toUpperCase()})</span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#090B0F] border border-zinc-800/80 text-xs text-zinc-400">
                    Leader (You): <span className="text-white font-semibold">{userProfile.gameName}</span> · UID{' '}
                    <span className="font-mono text-zinc-300">{userProfile.gameUID}</span>
                  </div>
                  {teammates.map((tm, i) => (
                    <div
                      key={i}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-[#090B0F] border border-zinc-800/80"
                    >
                      <input
                        type="text"
                        placeholder={`Player ${i + 2} Game Name`}
                        value={tm.gameName}
                        onChange={(e) => {
                          const next = [...teammates];
                          next[i] = { ...next[i], gameName: e.target.value };
                          setTeammates(next);
                        }}
                        maxLength={40}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#141720] border border-zinc-800 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-red-500"
                      />
                      <input
                        type="text"
                        placeholder={`Player ${i + 2} Game UID`}
                        value={tm.gameUID}
                        onChange={(e) => {
                          const next = [...teammates];
                          next[i] = { ...next[i], gameUID: e.target.value };
                          setTeammates(next);
                        }}
                        maxLength={40}
                        className="w-full px-3 py-2.5 rounded-xl bg-[#141720] border border-zinc-800 text-xs font-mono text-white placeholder:text-zinc-500 focus:outline-none focus:border-red-500"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* Balance Check Preview */}
              {!hasEnough && (
                <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-500/40 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <Wallet className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="text-xs text-amber-200 space-y-1">
                      <p className="font-semibold">Insufficient Balance</p>
                      <p className="text-amber-300/80">
                        Entry fee is {formatCoins(match.entryFee)}, and your total balance is{' '}
                        {formatCoins(totalBalance)}.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      navigate('/wallet');
                    }}
                    className="w-full min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold transition-colors"
                  >
                    Go to Add Money
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#090B0F] border border-zinc-800 space-y-3">
                <p className="text-sm font-semibold text-white">Confirm Entry & Wallet Charge</p>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between text-zinc-400">
                    <span>Assigned Slot</span>
                    <span className="font-mono font-bold text-white">
                      #{autoAssign ? nextFreeSlot : selectedSlot}
                    </span>
                  </div>
                  <div className="flex justify-between text-zinc-400">
                    <span>Entry Fee</span>
                    <span className="font-mono font-bold text-white tabular-nums">
                      {formatCoins(match.entryFee)}
                    </span>
                  </div>
                  <div className="h-px bg-zinc-800 my-1" />
                  <div className="flex justify-between text-zinc-400">
                    <span>Charged from Deposit Wallet</span>
                    <span className="font-mono font-semibold text-emerald-400 tabular-nums">
                      -{formatCoins(depositToCharge)}
                    </span>
                  </div>
                  {winningToCharge > 0 && (
                    <div className="flex justify-between text-zinc-400">
                      <span>Charged from Winning Wallet</span>
                      <span className="font-mono font-semibold text-amber-400 tabular-nums">
                        -{formatCoins(winningToCharge)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Deposit Wallet is always charged first. Room ID & Password will unlock immediately in
                Match Details after confirmation.
              </p>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-zinc-800 bg-[#0D0F14] flex items-center gap-3">
          {step === 'select' ? (
            <button
              type="button"
              disabled={!hasEnough || submitting}
              onClick={handleContinueToConfirm}
              className="w-full min-h-[46px] rounded-xl bg-red-600 hover:bg-red-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-sm font-semibold transition-colors"
            >
              Continue ({formatCoins(match.entryFee)})
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep('select')}
                className="min-h-[46px] px-5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 text-sm font-medium"
              >
                Back
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmJoin}
                className="flex-1 min-h-[46px] rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Check className="w-4 h-4" />
                {submitting ? 'Booking Slot...' : 'Confirm & Join Match'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
