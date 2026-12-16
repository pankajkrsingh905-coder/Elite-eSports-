import { ArrowDownLeft, ArrowUpRight, Clock, Swords, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAuth } from '../hooks/useAuth';
import { formatCoins } from '../utils/device';
import { useAdminData } from './AdminContext';

export function AdminDashboard() {
  const { matches } = useAuth();
  const {
    users,
    addMoneyRequests,
    withdrawRequests,
    reelSubmissions,
    profileChangeRequests,
    loading,
  } = useAdminData();

  if (loading) return <LoadingSpinner label="Loading admin overview..." />;

  const totalDeposits = addMoneyRequests
    .filter((r) => r.status === 'approved')
    .reduce((sum, r) => sum + (r.amount || 0), 0);

  const totalWithdrawals = withdrawRequests
    .filter((r) => r.status === 'approved')
    .reduce((sum, r) => sum + (r.amount || 0), 0);

  const pendingAdd = addMoneyRequests.filter((r) => r.status === 'pending').length;
  const pendingWithdraw = withdrawRequests.filter((r) => r.status === 'pending').length;
  const pendingReels = reelSubmissions.filter((r) => r.status === 'pending').length;
  const pendingProfile = profileChangeRequests.filter((r) => r.status === 'pending').length;
  const totalPending = pendingAdd + pendingWithdraw + pendingReels + pendingProfile;

  const activeMatches = matches.filter(
    (m) => m.status === 'upcoming' || m.status === 'live'
  ).length;

  const kpis = [
    { label: 'Total Users', value: String(users.length), icon: Users, color: 'text-white' },
    {
      label: 'Total Deposits',
      value: formatCoins(totalDeposits),
      icon: ArrowDownLeft,
      color: 'text-emerald-400',
    },
    {
      label: 'Total Withdrawals',
      value: formatCoins(totalWithdrawals),
      icon: ArrowUpRight,
      color: 'text-amber-400',
    },
    {
      label: 'Pending Requests',
      value: String(totalPending),
      icon: Clock,
      color: 'text-red-400',
    },
    {
      label: 'Active Matches',
      value: String(activeMatches),
      icon: Swords,
      color: 'text-sky-400',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-display font-extrabold text-white">Dashboard</h2>
        <p className="text-xs text-zinc-400">Live platform metrics and pending review queue</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-[#111318] border border-zinc-800 rounded-2xl p-4 space-y-2"
            >
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>{kpi.label}</span>
                <Icon className={`w-4 h-4 ${kpi.color}`} />
              </div>
              <p className={`text-2xl font-mono font-bold tabular-nums ${kpi.color}`}>
                {kpi.value}
              </p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[#111318] border border-zinc-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-xl font-display font-bold text-white">Action Queue</h3>
          <div className="divide-y divide-zinc-800/80 text-xs">
            <Link
              to="/admin/finance"
              className="py-3 flex items-center justify-between hover:text-red-400"
            >
              <span>Pending Add-Money Requests</span>
              <span className="font-mono font-bold text-amber-400 tabular-nums">{pendingAdd}</span>
            </Link>
            <Link
              to="/admin/finance"
              className="py-3 flex items-center justify-between hover:text-red-400"
            >
              <span>Pending Withdraw Requests</span>
              <span className="font-mono font-bold text-amber-400 tabular-nums">
                {pendingWithdraw}
              </span>
            </Link>
            <Link
              to="/admin/settings"
              className="py-3 flex items-center justify-between hover:text-red-400"
            >
              <span>Pending Reel Submissions</span>
              <span className="font-mono font-bold text-amber-400 tabular-nums">
                {pendingReels}
              </span>
            </Link>
            <Link
              to="/admin/players"
              className="py-3 flex items-center justify-between hover:text-red-400"
            >
              <span>Pending Game ID Change Requests</span>
              <span className="font-mono font-bold text-amber-400 tabular-nums">
                {pendingProfile}
              </span>
            </Link>
          </div>
        </div>

        <div className="bg-[#111318] border border-zinc-800 rounded-2xl p-5 space-y-3">
          <h3 className="text-xl font-display font-bold text-white">Quick Shortcuts</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <Link
              to="/admin/matches"
              className="min-h-[44px] px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold flex items-center justify-center"
            >
              Create Match
            </Link>
            <Link
              to="/admin/finance"
              className="min-h-[44px] px-4 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-200 text-xs font-semibold flex items-center justify-center"
            >
              Review Deposits
            </Link>
            <Link
              to="/admin/players"
              className="min-h-[44px] px-4 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-200 text-xs font-semibold flex items-center justify-center"
            >
              Manage Players
            </Link>
            <Link
              to="/admin/settings"
              className="min-h-[44px] px-4 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-200 text-xs font-semibold flex items-center justify-center"
            >
              UPI / QR & Rules
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
