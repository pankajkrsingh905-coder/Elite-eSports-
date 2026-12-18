import { useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCheck,
  Gift,
  Megaphone,
  Swords,
  UserCheck,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { isBroadcastRead, markNotificationRead } from '../services/communityService';
import type { AppNotification } from '../types';
import { formatDateTime } from '../utils/device';
import { extractFriendlyError } from '../utils/firestoreError';
import { EmptyState } from './EmptyState';

function getCategoryIcon(category: AppNotification['category']) {
  switch (category) {
    case 'wallet':
      return <Wallet className="w-4 h-4 text-emerald-400" />;
    case 'match':
      return <Swords className="w-4 h-4 text-red-400" />;
    case 'referral':
      return <Gift className="w-4 h-4 text-amber-400" />;
    case 'reel':
      return <Video className="w-4 h-4 text-sky-400" />;
    case 'profile':
      return <UserCheck className="w-4 h-4 text-zinc-300" />;
    default:
      return <Megaphone className="w-4 h-4 text-red-400" />;
  }
}

export function NotificationsDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { notifications, notificationsError, firebaseUser } = useAuth();
  const [actionError, setActionError] = useState<string | null>(null);

  if (!open) return null;

  const uid = firebaseUser?.uid || '';

  const handleMarkOneRead = async (item: AppNotification) => {
    setActionError(null);
    try {
      await markNotificationRead(item, uid);
    } catch (err) {
      const msg = extractFriendlyError(err);
      console.log('Mark notification read failed:', err);
      setActionError(msg);
    }
  };

  const handleMarkAllRead = async () => {
    setActionError(null);
    try {
      for (const n of notifications) {
        const unread = n.uid === 'ALL' ? !isBroadcastRead(n.id, uid) : !n.read;
        if (unread) {
          await markNotificationRead(n, uid);
        }
      }
    } catch (err) {
      const msg = extractFriendlyError(err);
      console.log('Mark all notifications read failed:', err);
      setActionError(msg);
    }
  };

  const visibleError = actionError || notificationsError;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-md bg-[#0C0E13] border-l border-zinc-800 h-full flex flex-col">
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-red-500" />
            <h2 className="text-xl font-display font-bold text-white">Notifications</h2>
          </div>
          <div className="flex items-center gap-2">
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="min-h-[36px] px-3 rounded-lg bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-300 hover:text-white inline-flex items-center gap-1.5"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="min-w-[40px] min-h-[40px] rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {visibleError && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-xs text-red-200 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span className="break-words">{visibleError}</span>
            </div>
          )}

          {notifications.length === 0 ? (
            <EmptyState
              icon={<Bell className="w-5 h-5" />}
              title="No notifications yet"
              description="Match alerts, wallet updates, referral rewards, and admin notices will appear here."
            />
          ) : (
            notifications.map((item) => {
              const unread = item.uid === 'ALL' ? !isBroadcastRead(item.id, uid) : !item.read;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleMarkOneRead(item)}
                  className={`w-full text-left p-4 rounded-2xl border transition-colors ${
                    unread
                      ? 'bg-[#141720] border-red-500/40'
                      : 'bg-[#111318] border-zinc-800/80 opacity-80'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center shrink-0 mt-0.5">
                      {getCategoryIcon(item.category)}
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-white truncate">{item.title}</p>
                        {unread && (
                          <span className="text-[11px] font-semibold text-red-400 shrink-0">
                            New
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-400 leading-relaxed">{item.body}</p>
                      <p className="text-[11px] text-zinc-500 tabular-nums">
                        {formatDateTime(item.createdAt)}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
