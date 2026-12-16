import { useState } from 'react';
import { AlertTriangle, Shield, Trophy, Wallet } from 'lucide-react';
import { APP_NAME, BRAND_ASSETS } from '../config/constants';
import { useAuth } from '../hooks/useAuth';
import { signInWithGoogleAccount } from '../services/authService';
import { extractFriendlyError } from '../utils/firestoreError';

export function LoginPage() {
  const { authBlockMessage, clearAuthBlockMessage } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleSignIn = async () => {
    clearAuthBlockMessage();
    setError('');
    setLoading(true);
    try {
      await signInWithGoogleAccount();
    } catch (err) {
      const msg = extractFriendlyError(err);
      if (!msg.includes('popup-closed-by-user')) {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const displayError = authBlockMessage || error;

  return (
    <div className="min-h-screen bg-[#08090C] flex flex-col justify-between p-6 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(220,38,38,0.16),transparent_55%)] pointer-events-none" />

      <div className="max-w-md w-full mx-auto pt-10 relative space-y-8">
        <div className="flex flex-col items-center text-center space-y-4">
          <div className="w-20 h-20 rounded-2xl bg-[#111318] border border-red-600/35 p-1.5 shadow-xl shadow-red-950/30 overflow-hidden">
            <img
              src={BRAND_ASSETS.logo}
              alt={APP_NAME}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover rounded-xl"
            />
          </div>
          <div className="space-y-2">
            <h1 className="text-4xl font-display font-extrabold tracking-tight text-white">
              {APP_NAME}
            </h1>
            <p className="text-sm text-zinc-400 max-w-xs mx-auto leading-relaxed">
              Competitive Scarfall tournaments. Pick your slot, drop in, and claim verified cash
              prizes.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {[
            { icon: Trophy, title: 'BR, TDM & 1v1', sub: 'Daily rooms' },
            { icon: Wallet, title: 'Dual Wallets', sub: 'UPI payouts' },
            { icon: Shield, title: 'Anti-Cheat', sub: '1 device lock' },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="bg-[#111318] border border-zinc-800/80 rounded-2xl p-3 text-center space-y-1.5"
              >
                <Icon className="w-4 h-4 text-red-500 mx-auto" />
                <p className="text-xs font-semibold text-white">{feat.title}</p>
                <p className="text-[11px] text-zinc-500">{feat.sub}</p>
              </div>
            );
          })}
        </div>

        {displayError && (
          <div className="p-4 rounded-2xl bg-red-950/50 border border-red-500/50 text-xs text-red-200 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold text-red-100">Access Restricted</p>
              <p className="leading-relaxed">{displayError}</p>
            </div>
          </div>
        )}

        <div className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-4">
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleSignIn}
            className="w-full min-h-[50px] px-5 rounded-2xl bg-white hover:bg-zinc-100 disabled:opacity-60 text-zinc-950 text-sm font-bold inline-flex items-center justify-center gap-3 transition-colors shadow-lg"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>{loading ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>

          <p className="text-[11px] text-center text-zinc-500 leading-relaxed">
            One Google account per device is strictly enforced to prevent smurfing and multi-account
            abuse.
          </p>
        </div>
      </div>

      <p className="text-center text-[11px] text-zinc-600 py-4">
        Elite E-Sports · Scarfall Paid Tournament Platform
      </p>
    </div>
  );
}
