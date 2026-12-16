import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Edit3,
  KeyRound,
  Plus,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { useAuth } from '../hooks/useAuth';
import {
  createOrUpdateMatch,
  deleteMatchWithAutoRefund,
  postMatchResults,
  saveMatchRoomCredentials,
  updateMatchStatus,
} from '../services/adminService';
import { subscribeMatchParticipants, subscribeMatchSecret } from '../services/matchService';
import type {
  MatchMap,
  MatchMode,
  MatchParticipant,
  MatchStatus,
  PrizeTier,
  TournamentMatch,
} from '../types';
import { formatCoins, formatDateTime } from '../utils/device';
import { extractFriendlyError } from '../utils/firestoreError';

function toLocalDatetimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function AdminMatches() {
  const { matches } = useAuth();
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Create / Edit match modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingMatchId, setEditingMatchId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [map, setMap] = useState<MatchMap>('Battle Ground');
  const [mode, setMode] = useState<MatchMode>('solo');
  const [entryFee, setEntryFee] = useState('20');
  const [prizePool, setPrizePool] = useState('1500');
  const [perKillPrize, setPerKillPrize] = useState('10');
  const [startTimeStr, setStartTimeStr] = useState(() =>
    toLocalDatetimeInput(new Date(Date.now() + 3600_000))
  );
  const [joinCutoffMinutes, setJoinCutoffMinutes] = useState('10');
  const [maxPlayers, setMaxPlayers] = useState('100');
  const [rules, setRules] = useState(
    'No hacking, no teaming, and no third-party tools. Join room 10 mins before start.'
  );
  const [prizeDistribution, setPrizeDistribution] = useState<PrizeTier[]>([
    { rank: 1, label: '1st Place', amount: 700 },
    { rank: 2, label: '2nd Place', amount: 400 },
    { rank: 3, label: '3rd Place', amount: 200 },
  ]);
  const [savingMatch, setSavingMatch] = useState(false);

  // Room ID/Password modal
  const [roomModalMatch, setRoomModalMatch] = useState<TournamentMatch | null>(null);
  const [roomId, setRoomId] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [savingRoom, setSavingRoom] = useState(false);

  // Post Results modal
  const [resultsMatch, setResultsMatch] = useState<TournamentMatch | null>(null);
  const [participants, setParticipants] = useState<MatchParticipant[]>([]);
  const [resultRows, setResultRows] = useState<
    Record<string, { rank: number; kills: number; prizeWon: number }>
  >({});
  const [postingResults, setPostingResults] = useState(false);

  // Delete confirmation modal
  const [deletingMatch, setDeletingMatch] = useState<TournamentMatch | null>(null);

  useEffect(() => {
    if (!roomModalMatch) return;
    const unsub = subscribeMatchSecret(roomModalMatch.id, (sec) => {
      setRoomId(sec?.roomId || '');
      setRoomPassword(sec?.roomPassword || '');
    });
    return unsub;
  }, [roomModalMatch]);

  useEffect(() => {
    if (!resultsMatch) return;
    const unsub = subscribeMatchParticipants(resultsMatch.id, (parts) => {
      setParticipants(parts);
      const initial: Record<string, { rank: number; kills: number; prizeWon: number }> = {};
      for (const p of parts) {
        initial[p.uid] = { rank: p.rank || 0, kills: p.kills || 0, prizeWon: p.prizeWon || 0 };
      }
      setResultRows(initial);
    });
    return unsub;
  }, [resultsMatch]);

  const openCreateModal = () => {
    setEditingMatchId(undefined);
    setTitle('');
    setMap('Battle Ground');
    setMode('solo');
    setEntryFee('20');
    setPrizePool('1500');
    setPerKillPrize('10');
    setStartTimeStr(toLocalDatetimeInput(new Date(Date.now() + 3600_000)));
    setJoinCutoffMinutes('10');
    setMaxPlayers('100');
    setRules('No hacking, no teaming, and no third-party tools. Join room 10 mins before start.');
    setPrizeDistribution([
      { rank: 1, label: '1st Place', amount: 700 },
      { rank: 2, label: '2nd Place', amount: 400 },
      { rank: 3, label: '3rd Place', amount: 200 },
    ]);
    setFormOpen(true);
  };

  const openEditModal = (m: TournamentMatch) => {
    setEditingMatchId(m.id);
    setTitle(m.title);
    setMap(m.map);
    setMode(m.mode);
    setEntryFee(String(m.entryFee));
    setPrizePool(String(m.prizePool));
    setPerKillPrize(String(m.perKillPrize || 0));
    setStartTimeStr(toLocalDatetimeInput(m.startTime.toDate()));
    setJoinCutoffMinutes(String(m.joinCutoffMinutes));
    setMaxPlayers(String(m.maxPlayers));
    setRules(m.rules || '');
    setPrizeDistribution(m.prizeDistribution || []);
    setFormOpen(true);
  };

  const handleModeDefaults = (nextMode: MatchMode) => {
    setMode(nextMode);
    if (!editingMatchId) {
      if (nextMode === 'solo') setMaxPlayers('100');
      else if (nextMode === 'duo') setMaxPlayers('50');
      else if (nextMode === 'squad') setMaxPlayers('25');
      else if (nextMode === '1v1') {
        setMap('TDM');
        setMaxPlayers('2');
      }
    }
  };

  const handleSaveMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSavingMatch(true);
    try {
      await createOrUpdateMatch({
        matchId: editingMatchId,
        title,
        map,
        mode,
        entryFee: Number(entryFee),
        prizePool: Number(prizePool),
        perKillPrize: Number(perKillPrize),
        prizeDistribution: prizeDistribution.filter((t) => t.amount >= 0),
        rules,
        startTime: new Date(startTimeStr),
        joinCutoffMinutes: Number(joinCutoffMinutes),
        maxPlayers: Number(maxPlayers),
      });
      setFormOpen(false);
      setFeedback({
        type: 'ok',
        msg: editingMatchId ? 'Match updated successfully.' : 'New match created!',
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    } finally {
      setSavingMatch(false);
    }
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomModalMatch) return;
    setSavingRoom(true);
    try {
      await saveMatchRoomCredentials(roomModalMatch.id, roomId, roomPassword);
      setRoomModalMatch(null);
      setFeedback({ type: 'ok', msg: 'Room ID & Password saved (visible to joined players only).' });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    } finally {
      setSavingRoom(false);
    }
  };

  const handleStatusChange = async (matchId: string, nextStatus: MatchStatus) => {
    setFeedback(null);
    try {
      await updateMatchStatus(matchId, nextStatus);
      setFeedback({
        type: 'ok',
        msg:
          nextStatus === 'cancelled'
            ? 'Match cancelled and all joined players automatically refunded.'
            : `Match status updated to ${nextStatus}.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    }
  };

  const handleDeleteMatch = async () => {
    if (!deletingMatch) return;
    try {
      await deleteMatchWithAutoRefund(deletingMatch.id);
      setFeedback({
        type: 'ok',
        msg: `Deleted "${deletingMatch.title}" (unstarted joined players refunded automatically).`,
      });
      setDeletingMatch(null);
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    }
  };

  const updateRowAndAutoPrize = (uid: string, field: 'rank' | 'kills' | 'prizeWon', val: number) => {
    setResultRows((prev) => {
      const current = prev[uid] || { rank: 0, kills: 0, prizeWon: 0 };
      const updated = { ...current, [field]: val };
      if (field !== 'prizeWon' && resultsMatch) {
        const tier = resultsMatch.prizeDistribution?.find((t) => t.rank === updated.rank);
        const rankPrize = tier ? Number(tier.amount) : 0;
        const killPrize = updated.kills * Number(resultsMatch.perKillPrize || 0);
        updated.prizeWon = rankPrize + killPrize;
      }
      return { ...prev, [uid]: updated };
    });
  };

  const handlePostResults = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resultsMatch) return;
    setPostingResults(true);
    try {
      const payload = participants.map((p) => ({
        uid: p.uid,
        rank: resultRows[p.uid]?.rank || 0,
        kills: resultRows[p.uid]?.kills || 0,
        prizeWon: resultRows[p.uid]?.prizeWon || 0,
      }));
      await postMatchResults({ matchId: resultsMatch.id, results: payload });
      setResultsMatch(null);
      setFeedback({
        type: 'ok',
        msg: 'Results posted! Winnings, kills, wins, leaderboard, and referral bonuses updated.',
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    } finally {
      setPostingResults(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-3xl font-display font-extrabold text-white">Matches Manager</h2>
          <p className="text-xs text-zinc-400">
            Create tournaments, set Room IDs, control live status, and post payouts
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-[42px] px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>Create Match</span>
        </button>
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

      {matches.length === 0 ? (
        <EmptyState
          icon={<Trophy className="w-5 h-5" />}
          title="No matches created yet"
          description="Create your first Battle Ground, TDM, or 1 vs 1 Scarfall tournament."
        />
      ) : (
        <div className="space-y-3">
          {matches.map((m) => (
            <div
              key={m.id}
              className="bg-[#111318] border border-zinc-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-display font-bold text-white">{m.title}</h3>
                  <span className="text-xs font-semibold uppercase text-red-400">{m.status}</span>
                </div>
                <p className="text-xs text-zinc-400 tabular-nums">
                  {m.map} · {m.mode.toUpperCase()} · Fee {formatCoins(m.entryFee)} · Pool{' '}
                  {formatCoins(m.prizePool)} · {m.slotsFilled}/{m.maxPlayers} slots ·{' '}
                  {formatDateTime(m.startTime)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={m.status}
                  onChange={(e) => handleStatusChange(m.id, e.target.value as MatchStatus)}
                  className="min-h-[38px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-xs text-white"
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="live">Live</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled (Auto-Refund)</option>
                </select>

                <button
                  type="button"
                  onClick={() => setRoomModalMatch(m)}
                  className="min-h-[38px] px-3 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5 text-emerald-400" />
                  Room ID
                </button>

                <button
                  type="button"
                  onClick={() => setResultsMatch(m)}
                  className="min-h-[38px] px-3 rounded-xl bg-amber-500/15 border border-amber-500/40 hover:bg-amber-500/25 text-xs font-semibold text-amber-300 inline-flex items-center gap-1.5"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  {m.resultsPosted ? 'Results Paid' : 'Post Results'}
                </button>

                <button
                  type="button"
                  onClick={() => openEditModal(m)}
                  aria-label="Edit match"
                  className="min-w-[38px] min-h-[38px] rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white flex items-center justify-center"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setDeletingMatch(m)}
                  aria-label="Delete match"
                  className="min-w-[38px] min-h-[38px] rounded-xl bg-red-950/40 border border-red-800/50 text-red-400 hover:text-red-300 flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Match Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveMatch}
            className="max-w-xl w-full bg-[#111318] border border-zinc-800 rounded-3xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
              <h3 className="text-xl font-display font-bold text-white">
                {editingMatchId ? 'Edit Match' : 'Create Scarfall Match'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="min-w-[36px] min-h-[36px] rounded-xl bg-zinc-900 text-zinc-400 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <div className="space-y-1">
                <label className="text-zinc-300 font-medium">Match Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Scarfall Prime Solo #12"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-zinc-300 font-medium">Map</label>
                  <select
                    value={map}
                    onChange={(e) => setMap(e.target.value as MatchMap)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white"
                  >
                    <option value="Battle Ground">Battle Ground</option>
                    <option value="TDM">TDM</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-zinc-300 font-medium">Mode</label>
                  <select
                    value={mode}
                    onChange={(e) => handleModeDefaults(e.target.value as MatchMode)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white"
                  >
                    <option value="solo">Solo</option>
                    <option value="duo">Duo</option>
                    <option value="squad">Squad</option>
                    <option value="1v1">1 vs 1</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-zinc-300 font-medium">Entry Fee (₹)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={entryFee}
                    onChange={(e) => setEntryFee(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-zinc-300 font-medium">Prize Pool (₹)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={prizePool}
                    onChange={(e) => setPrizePool(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-zinc-300 font-medium">Per Kill (₹)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={perKillPrize}
                    onChange={(e) => setPerKillPrize(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1 sm:col-span-1">
                  <label className="text-zinc-300 font-medium">Max Players/Teams</label>
                  <input
                    type="number"
                    min={2}
                    max={200}
                    required
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                  />
                </div>
                <div className="space-y-1 sm:col-span-1">
                  <label className="text-zinc-300 font-medium">Cutoff (mins before)</label>
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    required
                    value={joinCutoffMinutes}
                    onChange={(e) => setJoinCutoffMinutes(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                  />
                </div>
                <div className="space-y-1 sm:col-span-1">
                  <label className="text-zinc-300 font-medium">Start Time</label>
                  <input
                    type="datetime-local"
                    required
                    value={startTimeStr}
                    onChange={(e) => setStartTimeStr(e.target.value)}
                    className="w-full min-h-[42px] px-2.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-white"
                  />
                </div>
              </div>

              {/* Prize Distribution Tiers */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-zinc-300 font-medium">Prize Distribution per Rank</label>
                  <button
                    type="button"
                    onClick={() =>
                      setPrizeDistribution((prev) => [
                        ...prev,
                        {
                          rank: prev.length + 1,
                          label: `Rank #${prev.length + 1}`,
                          amount: 100,
                        },
                      ])
                    }
                    className="text-red-400 font-semibold"
                  >
                    + Add Rank Tier
                  </button>
                </div>
                <div className="space-y-2">
                  {prizeDistribution.map((tier, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="number"
                        min={1}
                        value={tier.rank}
                        onChange={(e) => {
                          const next = [...prizeDistribution];
                          next[idx] = { ...next[idx], rank: Number(e.target.value) };
                          setPrizeDistribution(next);
                        }}
                        placeholder="#"
                        className="col-span-2 min-h-[38px] px-2 rounded-lg bg-[#090B0F] border border-zinc-800 text-white font-mono"
                      />
                      <input
                        type="text"
                        value={tier.label}
                        onChange={(e) => {
                          const next = [...prizeDistribution];
                          next[idx] = { ...next[idx], label: e.target.value };
                          setPrizeDistribution(next);
                        }}
                        placeholder="Label"
                        className="col-span-5 min-h-[38px] px-2.5 rounded-lg bg-[#090B0F] border border-zinc-800 text-white"
                      />
                      <input
                        type="number"
                        min={0}
                        value={tier.amount}
                        onChange={(e) => {
                          const next = [...prizeDistribution];
                          next[idx] = { ...next[idx], amount: Number(e.target.value) };
                          setPrizeDistribution(next);
                        }}
                        placeholder="₹"
                        className="col-span-4 min-h-[38px] px-2.5 rounded-lg bg-[#090B0F] border border-zinc-800 text-white font-mono"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPrizeDistribution((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="col-span-1 text-zinc-500 hover:text-red-400 flex justify-center"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-zinc-300 font-medium">Match Rules</label>
                <textarea
                  rows={3}
                  value={rules}
                  onChange={(e) => setRules(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white"
                />
              </div>
            </div>

            <div className="p-4 border-t border-zinc-800 bg-[#0D0F14]">
              <button
                type="submit"
                disabled={savingMatch}
                className="w-full min-h-[46px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold"
              >
                {savingMatch ? 'Saving Match...' : editingMatchId ? 'Update Match' : 'Publish Match'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Room ID & Password Modal */}
      {roomModalMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSaveRoom}
            className="max-w-md w-full bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-display font-bold text-white">Room Credentials</h3>
              <button
                type="button"
                onClick={() => setRoomModalMatch(null)}
                className="min-w-[36px] min-h-[36px] rounded-xl bg-zinc-900 text-zinc-400 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400">
              {roomModalMatch.title} — Only joined players can read these credentials.
            </p>
            <input
              type="text"
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              placeholder="Scarfall Room ID"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-sm font-mono text-white"
            />
            <input
              type="text"
              value={roomPassword}
              onChange={(e) => setRoomPassword(e.target.value)}
              placeholder="Room Password"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-sm font-mono text-white"
            />
            <button
              type="submit"
              disabled={savingRoom}
              className="w-full min-h-[46px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold"
            >
              {savingRoom ? 'Saving...' : 'Save Room Credentials'}
            </button>
          </form>
        </div>
      )}

      {/* Post Results Modal */}
      {resultsMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <form
            onSubmit={handlePostResults}
            className="max-w-2xl w-full bg-[#111318] border border-zinc-800 rounded-3xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
              <div>
                <h3 className="text-xl font-display font-bold text-white">Post Results & Payout</h3>
                <p className="text-xs text-zinc-400">
                  {resultsMatch.title} · Per Kill: {formatCoins(resultsMatch.perKillPrize)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResultsMatch(null)}
                className="min-w-[36px] min-h-[36px] rounded-xl bg-zinc-900 text-zinc-400 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {participants.length === 0 ? (
                <p className="text-xs text-zinc-400">No players joined this match.</p>
              ) : (
                participants.map((p) => {
                  const row = resultRows[p.uid] || { rank: 0, kills: 0, prizeWon: 0 };
                  return (
                    <div
                      key={p.uid}
                      className="p-3.5 rounded-2xl bg-[#090B0F] border border-zinc-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center text-xs"
                    >
                      <div className="sm:col-span-5 min-w-0">
                        <p className="font-semibold text-white truncate">
                          #{p.slotNumber} · {p.gameName}
                        </p>
                        <p className="text-[11px] font-mono text-zinc-500">UID: {p.gameUID}</p>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] text-zinc-500 mb-1">Rank</label>
                        <input
                          type="number"
                          min={0}
                          disabled={p.prizePaid}
                          value={row.rank}
                          onChange={(e) =>
                            updateRowAndAutoPrize(p.uid, 'rank', Number(e.target.value))
                          }
                          className="w-full min-h-[36px] px-2 rounded-lg bg-[#111318] border border-zinc-800 text-white font-mono"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] text-zinc-500 mb-1">Kills</label>
                        <input
                          type="number"
                          min={0}
                          disabled={p.prizePaid}
                          value={row.kills}
                          onChange={(e) =>
                            updateRowAndAutoPrize(p.uid, 'kills', Number(e.target.value))
                          }
                          className="w-full min-h-[36px] px-2 rounded-lg bg-[#111318] border border-zinc-800 text-white font-mono"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[10px] text-zinc-500 mb-1">Prize (₹)</label>
                        <input
                          type="number"
                          min={0}
                          disabled={p.prizePaid}
                          value={row.prizeWon}
                          onChange={(e) =>
                            updateRowAndAutoPrize(p.uid, 'prizeWon', Number(e.target.value))
                          }
                          className="w-full min-h-[36px] px-2 rounded-lg bg-[#111318] border border-zinc-800 text-amber-400 font-mono font-bold"
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-4 border-t border-zinc-800 bg-[#0D0F14]">
              <button
                type="submit"
                disabled={postingResults || participants.length === 0 || resultsMatch.resultsPosted}
                className="w-full min-h-[46px] rounded-xl bg-red-600 hover:bg-red-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white text-sm font-semibold"
              >
                {resultsMatch.resultsPosted
                  ? 'Results Already Posted & Paid'
                  : postingResults
                    ? 'Crediting Winners...'
                    : 'Save Results & Credit Winnings'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Match Confirmation */}
      {deletingMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="max-w-sm w-full bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-4">
            <h3 className="text-xl font-display font-bold text-white">Delete Match?</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              This will permanently remove <span className="text-white">{deletingMatch.title}</span>.
              If the match has not started yet, all {deletingMatch.slotsFilled} joined players will
              be refunded automatically.
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDeletingMatch(null)}
                className="flex-1 min-h-[42px] rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-semibold text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteMatch}
                className="flex-1 min-h-[42px] rounded-xl bg-red-600 hover:bg-red-500 text-xs font-semibold text-white"
              >
                Delete & Refund
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
