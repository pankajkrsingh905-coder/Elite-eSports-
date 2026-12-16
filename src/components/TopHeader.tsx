import { Bell, Wallet } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { APP_NAME, BRAND_ASSETS } from '../config/constants';
import { useAuth } from '../hooks/useAuth';
import { formatCoins } from '../utils/device';

export function TopHeader({ onOpenNotifications }: { onOpenNotifications: () => void }) {
  const { userProfile, unreadCount } = useAuth();
  const location = useLocation();
  const totalBalance = (userProfile?.depositBalance || 0) + (userProfile?.winningBalance || 0);

  return (
    <header className="sticky top-0 z-30 h-14 bg-[#08090C]/90 backdrop-blur-md border-b border-zinc-800/80">
      <div className="max-w-6xl mx-auto h-full px-4 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 min-w-0 shrink-0">
          <img
            src={BRAND_ASSETS.logo}
            alt={APP_NAME}
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover border border-red-600/30 shrink-0"
          />
          <span className="font-display text-xl font-extrabold tracking-tight text-white whitespace-nowrap">
            {APP_NAME}
          </span>
        </Link>

        {/* Desktop navigation links (hidden on mobile where BottomNav handles navigation) */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400">
          {[
            { to: '/', label: 'Home' },
            { to: '/matches', label: 'Matches' },
            { to: '/wallet', label: 'Wallet' },
            { to: '/leaderboard', label: 'Leaderboard' },
            { to: '/profile', label: 'Profile' },
          ].map((item) => {
            const active =
              item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`whitespace-nowrap shrink-0 transition-colors py-1 ${
                  active ? 'text-white border-b-2 border-red-500' : 'hover:text-white'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Notifications"
            className="relative min-w-[40px] min-h-[40px] rounded-xl bg-[#111318] border border-zinc-800 hover:border-zinc-700 text-zinc-200 flex items-center justify-center transition-colors"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          <Link
            to="/wallet"
            className="min-h-[40px] px-3 rounded-xl bg-[#111318] border border-zinc-800 hover:border-red-500/50 text-white inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
          >
            <Wallet className="w-4 h-4 text-red-500 shrink-0" />
            <span className="text-xs font-mono font-bold tabular-nums">
              {formatCoins(totalBalance)}
            </span>
          </Link>
        </div>
      </div>
    </header>
  );
}
