/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Bell, X } from 'lucide-react';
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
  const { foregroundToast, dismissForegroundToast } = useAuth();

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
        <Outlet />
      </main>

      <BottomNav />
      <NotificationsDrawer open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
}

function AppGate() {
  const { authReady, firebaseUser, userProfile } = useAuth();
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
