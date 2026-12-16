import { APP_NAME, BRAND_ASSETS } from '../config/constants';

export function SplashScreen() {
  return (
    <div className="min-h-screen bg-[#08090C] flex flex-col items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(220,38,38,0.14),transparent_60%)] pointer-events-none" />
      <div className="relative flex flex-col items-center gap-5 animate-[fadeIn_0.35s_ease-out]">
        <div className="w-28 h-28 rounded-3xl bg-[#111318] border border-red-600/30 p-2 shadow-2xl shadow-red-950/40 overflow-hidden flex items-center justify-center">
          <img
            src={BRAND_ASSETS.logo}
            alt="Elite E-Sports Logo"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover rounded-2xl"
          />
        </div>
        <div className="text-center space-y-1">
          <h1 className="text-4xl font-display font-extrabold tracking-tight text-white">
            {APP_NAME}
          </h1>
          <p className="text-xs font-medium text-red-400 tracking-wide">
            Scarfall Competitive Arena
          </p>
        </div>
        <div className="w-32 h-1 bg-zinc-900 rounded-full overflow-hidden mt-2">
          <div className="h-full bg-red-600 rounded-full animate-[pulse_1.2s_ease-in-out_infinite] w-2/3" />
        </div>
      </div>
    </div>
  );
}
