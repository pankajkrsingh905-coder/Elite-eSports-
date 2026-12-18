import {
  AlertCircle,
  ArrowLeft,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Swords,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { AdminProvider, useAdminData } from './AdminContext';

const ADMIN_TABS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { to: '/admin/matches', label: 'Matches', icon: Swords, exact: false },
  { to: '/admin/players', label: 'Players', icon: Users, exact: false },
  { to: '/admin/finance', label: 'Finance', icon: Wallet, exact: false },
  { to: '/admin/settings', label: 'Settings & CMS', icon: Settings, exact: false },
];

function AdminErrorBanner() {
  const { adminError, clearAdminError } = useAdminData();
  if (!adminError) return null;

  return (
    <div
      role="alert"
      className="mb-5 p-3.5 rounded-2xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-start justify-between gap-3"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
        <span className="break-words">{adminError}</span>
      </div>
      <button
        type="button"
        onClick={clearAdminError}
        aria-label="Dismiss error"
        className="text-red-300 hover:text-white shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

export function AdminLayout() {
  const { isAdmin, authReady } = useAuth();
  const location = useLocation();

  if (!authReady) return null;
  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }

  return (
    <AdminProvider>
      <div className="min-h-screen bg-[#08090C] text-zinc-100">
        <header className="sticky top-0 z-30 bg-[#0C0E13]/95 backdrop-blur-md border-b border-red-900/40">
          <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-red-600/20 border border-red-500/40 text-red-400 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl font-display font-extrabold text-white leading-none">
                  Admin Console
                </h1>
                <p className="text-[11px] text-zinc-400 mt-0.5">Elite E-Sports Owner Control</p>
              </div>
            </div>

            <Link
              to="/"
              className="min-h-[38px] px-3.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Player App</span>
            </Link>
          </div>

          <div className="max-w-7xl mx-auto px-4 pb-2.5 flex items-center gap-1.5 overflow-x-auto">
            {ADMIN_TABS.map((item) => {
              const Icon = item.icon;
              const active = item.exact
                ? location.pathname === item.to
                : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-red-600 text-white'
                      : 'bg-[#111318] border border-zinc-800 text-zinc-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </header>

        <main className="max-w-7xl mx-auto p-4 sm:p-6">
          <AdminErrorBanner />
          <Outlet />
        </main>
      </div>
    </AdminProvider>
  );
}
