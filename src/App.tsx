/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AlertCircle, Bell, X } from 'lucide-react';
import { AdminDashboard } from './admin/AdminDashboard';
import { AdminFinance } from './admin/AdminFinance';
import { AdminLayout } from './admin/AdminLayout';
import { AdminMatches } from './admin/AdminMatches';
import { AdminPlayers } from './admin/AdminPlayers';
import { AdminSettings } from './admin/AdminSettings';
import { BottomNav } from './components/BottomNav';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoadingSpinner } from './components/LoadingSpinner';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { SplashScreen } from './components/SplashScreen';
import { TopHeader } from './components/TopHeader';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { logoutUser } from './services/authService';
import { HomePage } from './pages/HomePage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { LoginPage } from './pages/LoginPage';
import { MatchDetailsPage } from './pages/MatchDetailsPage';
import { MatchesPage } from './pages/MatchesPage';
import { NoticesPage } from './pages/NoticesPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { ProfilePage } from './pages/ProfilePage';
import { ReferEarnPage } from './pages/ReferEarnPage';
import { RulesAgreementPage } from './pages/RulesAgreementPage';
import { RulesPage } from './pages/RulesPage';
import { WalletPage } from './pages/WalletPage';

function MainLayout() {
  const [notifOpen, setNotifOpen] = useState(false);
  const {
    foregroundToast,
    dismissForegroundToast,
    profileError,
    settingsError,
    noticesError,
    notificationsError,
    clearGlobalError,
  } = useAuth();

  const globalErrors = [
    profileError ? { key: 'profile' as const, msg: `Profile: ${profileError}` } : null,
    settingsError ? { key: 'settings' as const, msg: settingsError } : null,
    noticesError ? { key: 'notices' as const, msg: noticesError } : null,
    notificationsError ? { key: 'notifications' as const, msg: notificationsError } : null,
  ].filter((item): item is { key: 'profile' | 'settings' | 'notices' | 'notifications'; msg: string } =>
    Boolean(item)
  );

  return (
    <div className="min-h-screen bg-[#08090C] text-zinc-100 flex flex-col">
      <TopHeader onOpenNotifications={() => setNotifOpen(true)} />

      {foregroundToast && (
        <div className="fixed top-16 right-4 z-50 max-w-sm w-full bg-[#161922] border border-red-500/50 rounded-2xl p-4 shadow-2xl flex items-start gap-3">
          <Bell className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-xs font-bold text-white">{foregroundToast.title}</p>
            <p className="text-xs text-zinc-300">{foregroundToast.body}</p>
          </div>
          <button
            type="button"
            onClick={dismissForegroundToast}
            className="text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 pt-5 pb-24 md:pb-10">
        {globalErrors.length > 0 && (
          <div className="mb-4 space-y-2">
            {globalErrors.map((err) => (
              <div
                key={err.key}
                role="alert"
                className="p-3 rounded-2xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span className="break-words">{err.msg}</span>
                </div>
                <button
                  type="button"
                  onClick={() => clearGlobalError(err.key)}
                  aria-label="Dismiss error"
                  className="text-red-300 hover:text-white shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
        <Outlet />
      </main>

      <BottomNav />
      <NotificationsDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
}

function AppGate() {
  const { authReady, firebaseUser, userProfile, profileError } = useAuth();
  const [splashDone, setSplashDone] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSplashDone(true), 2000);
    return () => clearTimeout(timer);
  }, []);

  if (!splashDone) {
    return <SplashScreen />;
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#08090C] flex items-center justify-center">
        <LoadingSpinner label="Connecting to Elite E-Sports..." />
      </div>
    );
  }

  if (!firebaseUser) {
    return <LoginPage />;
  }

  if (!userProfile) {
    if (profileError) {
      return (
        <div className="min-h-screen bg-[#08090C] flex items-center justify-center p-5">
          <div
            role="alert"
            className="max-w-md w-full bg-[#111318] border border-red-500/40 rounded-3xl p-6 space-y-4 text-center"
          >
            <div className="w-11 h-11 rounded-2xl bg-red-950/60 border border-red-500/40 text-red-400 flex items-center justify-center mx-auto">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-display font-bold text-white">Unable to Load Profile</h2>
              <p className="text-xs text-red-200 break-words leading-relaxed">{profileError}</p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 min-h-[42px] rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => {
                  logoutUser().catch((err) => console.log('Sign out failed:', err));
                }}
                className="flex-1 min-h-[42px] rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 text-xs font-semibold"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-[#08090C] flex items-center justify-center">
        <LoadingSpinner label="Loading player profile..." />
      </div>
    );
  }

  if (!userProfile.profileCompleted) {
    return <OnboardingPage />;
  }

  if (!userProfile.termsAgreed) {
    return <RulesAgreementPage />;
  }

  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/matches" element={<MatchesPage />} />
        <Route path="/match/:matchId" element={<MatchDetailsPage />} />
        <Route path="/wallet" element={<WalletPage />} />
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        <Route path="/refer" element={<ReferEarnPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/rules" element={<RulesPage />} />
        <Route path="/notices" element={<NoticesPage />} />
      </Route>

      <Route path="/admin" element={<AdminLayout />}>
        <Route index element={<AdminDashboard />} />
        <Route path="matches" element={<AdminMatches />} />
        <Route path="players" element={<AdminPlayers />} />
        <Route path="finance" element={<AdminFinance />} />
        <Route path="settings" element={<AdminSettings />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <AppGate />
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
