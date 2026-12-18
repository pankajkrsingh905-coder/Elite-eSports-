import { AlertCircle, ArrowLeft, Megaphone } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '../components/EmptyState';
import { useAuth } from '../hooks/useAuth';
import { formatDateTime } from '../utils/device';

export function NoticesPage() {
  const { notices, noticesError } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="min-h-[40px] px-3.5 rounded-xl bg-[#111318] border border-zinc-800 text-xs font-medium text-zinc-200 inline-flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
      </div>

      <div>
        <h1 className="text-3xl font-display font-extrabold text-white">Notices & Offers</h1>
        <p className="text-xs text-zinc-400">Official announcements and bonus coin offers</p>
      </div>

      {noticesError && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span className="break-words">{noticesError}</span>
        </div>
      )}

      {notices.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="w-5 h-5" />}
          title="No notices yet"
          description="Admin announcements and promotional coin offers will appear here."
        />
      ) : (
        <div className="space-y-3">
          {notices.map((n) => (
            <div
              key={n.id}
              className="bg-[#111318] border border-zinc-800 rounded-2xl p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className={n.isOffer ? 'text-amber-400 font-semibold' : 'text-red-400 font-semibold'}>
                    {n.isOffer ? 'Coin Offer' : 'Notice'}
                  </span>
                  {n.badgeText && (
                    <>
                      <span aria-hidden="true" className="text-zinc-600">
                        ·
                      </span>
                      <span className="text-zinc-300 font-medium">{n.badgeText}</span>
                    </>
                  )}
                </div>
                <span className="text-[11px] text-zinc-500 tabular-nums">
                  {formatDateTime(n.createdAt)}
                </span>
              </div>
              <h2 className="text-base font-bold text-white">{n.title}</h2>
              <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
                {n.message}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
