import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Edit3,
  ImagePlus,
  Megaphone,
  QrCode,
  Save,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { useAuth } from '../hooks/useAuth';
import {
  deleteNotice,
  reviewReelSubmission,
  saveAppSettings,
  saveNotice,
  uploadPaymentQrImage,
} from '../services/adminService';
import type { AppSettings, Notice } from '../types';
import { formatDateTime } from '../utils/device';
import { extractFriendlyError } from '../utils/firestoreError';
import { useAdminData } from './AdminContext';

export function AdminSettings() {
  const { settings, notices } = useAuth();
  const { reelSubmissions } = useAdminData();

  const [form, setForm] = useState<AppSettings>(settings);
  const [qrUploading, setQrUploading] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Notices CRUD state
  const [editingNoticeId, setEditingNoticeId] = useState<string | undefined>(undefined);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');
  const [noticeBadge, setNoticeBadge] = useState('');
  const [noticeIsOffer, setNoticeIsOffer] = useState(false);
  const [savingNotice, setSavingNotice] = useState(false);

  // Reel reward amounts map
  const [reelAmounts, setReelAmounts] = useState<Record<string, string>>({});
  const [busyReelId, setBusyReelId] = useState<string | null>(null);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const handleQrUpload = async (file: File | null) => {
    if (!file) return;
    setFeedback(null);
    setQrUploading(true);
    try {
      const url = await uploadPaymentQrImage(file);
      const updated = { ...form, qrCodeUrl: url };
      setForm(updated);
      await saveAppSettings(updated);
      setFeedback({ type: 'ok', msg: 'QR code uploaded and saved live for all users!' });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    } finally {
      setQrUploading(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSavingSettings(true);
    try {
      await saveAppSettings(form);
      setFeedback({ type: 'ok', msg: 'Payment & App Settings saved live!' });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSavingNotice(true);
    try {
      await saveNotice({
        noticeId: editingNoticeId,
        title: noticeTitle,
        message: noticeMessage,
        badgeText: noticeBadge,
        isOffer: noticeIsOffer,
      });
      setEditingNoticeId(undefined);
      setNoticeTitle('');
      setNoticeMessage('');
      setNoticeBadge('');
      setNoticeIsOffer(false);
      setFeedback({
        type: 'ok',
        msg: editingNoticeId ? 'Notice updated.' : 'Notice published & broadcast to all players.',
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    } finally {
      setSavingNotice(false);
    }
  };

  const startEditNotice = (n: Notice) => {
    setEditingNoticeId(n.id);
    setNoticeTitle(n.title);
    setNoticeMessage(n.message);
    setNoticeBadge(n.badgeText);
    setNoticeIsOffer(n.isOffer);
  };

  const handleReelDecision = async (submissionId: string, approve: boolean) => {
    setFeedback(null);
    setBusyReelId(submissionId);
    try {
      const rewardCoins = Number(reelAmounts[submissionId] || 20);
      await reviewReelSubmission({
        submissionId,
        approve,
        rewardCoins: approve ? rewardCoins : 0,
        adminNote: approve ? 'Great video!' : 'Did not meet reel guidelines',
      });
      setFeedback({
        type: 'ok',
        msg: approve ? `Reel approved and ₹${rewardCoins} credited.` : 'Reel submission rejected.',
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: extractFriendlyError(err) });
    } finally {
      setBusyReelId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-3xl font-display font-extrabold text-white">Settings, Notices & Reels</h2>
        <p className="text-xs text-zinc-400">
          Configure payment UPI/QR, wallet limits, helpline, rules, notices, and reel rewards
        </p>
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

      {/* 1. Payment & App Settings Form */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-6"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Payment UPI & QR */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-red-500" />
              <h3 className="text-xl font-display font-bold text-white">Payment Settings</h3>
            </div>

            <div className="space-y-1 text-xs">
              <label className="text-zinc-300 font-medium">Admin UPI ID</label>
              <input
                type="text"
                value={form.upiId}
                onChange={(e) => setForm({ ...form, upiId: e.target.value })}
                placeholder="e.g. eliteesports@okicici"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
              />
            </div>

            <div className="space-y-2 text-xs">
              <label className="text-zinc-300 font-medium block">Payment QR Code</label>
              <div className="flex items-center gap-4">
                {form.qrCodeUrl && (
                  <img
                    src={form.qrCodeUrl}
                    alt="QR Preview"
                    referrerPolicy="no-referrer"
                    className="w-24 h-24 rounded-xl bg-white p-1.5 object-contain shrink-0"
                  />
                )}
                <label className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#090B0F] border border-dashed border-zinc-700 hover:border-red-500 flex items-center gap-2 cursor-pointer text-zinc-300">
                  <ImagePlus className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{qrUploading ? 'Uploading QR...' : 'Upload QR Code Image'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={qrUploading}
                    className="hidden"
                    onChange={(e) => handleQrUpload(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Limits, Bonus, Support & Push Timing */}
          <div className="space-y-4">
            <h3 className="text-xl font-display font-bold text-white">App Limits & Support</h3>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="text-zinc-300">Min Add Money (₹)</label>
                <input
                  type="number"
                  min={1}
                  value={form.minAddMoney}
                  onChange={(e) => setForm({ ...form, minAddMoney: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-zinc-300">Max Add Money (₹)</label>
                <input
                  type="number"
                  min={1}
                  value={form.maxAddMoney}
                  onChange={(e) => setForm({ ...form, maxAddMoney: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-zinc-300">Min Withdraw (₹)</label>
                <input
                  type="number"
                  min={1}
                  value={form.minWithdraw}
                  onChange={(e) => setForm({ ...form, minWithdraw: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-zinc-300">Max Withdraw (₹)</label>
                <input
                  type="number"
                  min={1}
                  value={form.maxWithdraw}
                  onChange={(e) => setForm({ ...form, maxWithdraw: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-zinc-300">Referral Bonus (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={form.referralBonus}
                  onChange={(e) => setForm({ ...form, referralBonus: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-zinc-300">Match Push Timing (mins)</label>
                <input
                  type="number"
                  min={1}
                  value={form.pushMinutesBeforeMatch}
                  onChange={(e) =>
                    setForm({ ...form, pushMinutesBeforeMatch: Number(e.target.value) })
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="text-zinc-300">Helpline Number (Call / WhatsApp)</label>
                <input
                  type="text"
                  value={form.helplineNumber}
                  onChange={(e) => setForm({ ...form, helplineNumber: e.target.value })}
                  placeholder="+919876543210"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-zinc-300">YouTube Tutorial Channel URL</label>
                <input
                  type="url"
                  value={form.youtubeUrl}
                  onChange={(e) => setForm({ ...form, youtubeUrl: e.target.value })}
                  placeholder="https://youtube.com/@eliteesports"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Rules & Terms Text Editor */}
        <div className="space-y-2 text-xs pt-2 border-t border-zinc-800">
          <label className="text-sm font-semibold text-white block">Rules & Terms Content</label>
          <textarea
            rows={7}
            value={form.rulesText}
            onChange={(e) => setForm({ ...form, rulesText: e.target.value })}
            className="w-full p-3.5 rounded-2xl bg-[#090B0F] border border-zinc-800 text-zinc-200 leading-relaxed"
          />
        </div>

        <button
          type="submit"
          disabled={savingSettings}
          className="min-h-[46px] px-6 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold inline-flex items-center gap-2"
        >
          <Save className="w-4 h-4" />
          <span>{savingSettings ? 'Saving Settings...' : 'Save All Settings'}</span>
        </button>
      </form>

      {/* 2. Notices & Coin Offers CRUD */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={handleSaveNotice}
          className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-red-500" />
              <h3 className="text-xl font-display font-bold text-white">
                {editingNoticeId ? 'Edit Notice / Offer' : 'Post Notice or Offer'}
              </h3>
            </div>
            {editingNoticeId && (
              <button
                type="button"
                onClick={() => {
                  setEditingNoticeId(undefined);
                  setNoticeTitle('');
                  setNoticeMessage('');
                  setNoticeBadge('');
                }}
                className="text-zinc-400 hover:text-white"
              >
                Cancel edit
              </button>
            )}
          </div>

          <input
            type="text"
            required
            value={noticeTitle}
            onChange={(e) => setNoticeTitle(e.target.value)}
            placeholder="Headline (e.g. Weekend 10% Deposit Bonus)"
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-white"
          />
          <textarea
            rows={3}
            required
            value={noticeMessage}
            onChange={(e) => setNoticeMessage(e.target.value)}
            placeholder="Full announcement or offer details..."
            className="w-full p-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-white"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={noticeBadge}
              onChange={(e) => setNoticeBadge(e.target.value)}
              placeholder="Short tag (e.g. Limited Time)"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white"
            />
            <label className="min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 flex items-center gap-2 text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={noticeIsOffer}
                onChange={(e) => setNoticeIsOffer(e.target.checked)}
                className="accent-red-600"
              />
              <span>Coin Offer</span>
            </label>
          </div>
          <button
            type="submit"
            disabled={savingNotice}
            className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold"
          >
            {savingNotice ? 'Publishing...' : editingNoticeId ? 'Update Notice' : 'Publish & Notify All'}
          </button>
        </form>

        <div className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-3">
          <h3 className="text-xl font-display font-bold text-white">
            Published Notices ({notices.length})
          </h3>
          {notices.length === 0 ? (
            <EmptyState
              icon={<Megaphone className="w-5 h-5" />}
              title="No notices published"
              description="Post notices or coin offers to display them on the Home banner."
            />
          ) : (
            <div className="divide-y divide-zinc-800/80 max-h-80 overflow-y-auto">
              {notices.map((n) => (
                <div key={n.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0 space-y-1">
                    <p className="font-bold text-white">{n.title}</p>
                    <p className="text-zinc-400 line-clamp-2">{n.message}</p>
                    <p className="text-[11px] text-zinc-500 tabular-nums">
                      {formatDateTime(n.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditNotice(n)}
                      className="min-w-[34px] min-h-[34px] rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 flex items-center justify-center"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteNotice(n.id)}
                      className="min-w-[34px] min-h-[34px] rounded-lg bg-red-950/40 border border-red-800/50 text-red-400 flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 3. Reel Submissions Review */}
      <section className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Video className="w-4 h-4 text-red-500" />
          <h3 className="text-xl font-display font-bold text-white">
            Reel Submissions ({reelSubmissions.length})
          </h3>
        </div>

        {reelSubmissions.length === 0 ? (
          <EmptyState
            icon={<Video className="w-5 h-5" />}
            title="No reel submissions yet"
            description="YouTube Shorts and Instagram Reels submitted by players appear here."
          />
        ) : (
          <div className="space-y-3">
            {reelSubmissions.map((sub) => (
              <div
                key={sub.id}
                className="p-4 rounded-2xl bg-[#090B0F] border border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white">{sub.gameName}</span>
                    <span className="text-zinc-500">· {sub.platform}</span>
                    <span
                      className={`font-semibold capitalize ${
                        sub.status === 'approved'
                          ? 'text-emerald-400'
                          : sub.status === 'rejected'
                            ? 'text-red-400'
                            : 'text-amber-400'
                      }`}
                    >
                      · {sub.status}
                    </span>
                  </div>
                  <a
                    href={sub.reelUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block text-red-400 hover:underline truncate"
                  >
                    {sub.reelUrl}
                  </a>
                </div>

                {sub.status === 'pending' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="number"
                      min={1}
                      placeholder="Coins (₹)"
                      value={reelAmounts[sub.id] ?? '20'}
                      onChange={(e) =>
                        setReelAmounts({ ...reelAmounts, [sub.id]: e.target.value })
                      }
                      className="w-24 min-h-[38px] px-2.5 rounded-xl bg-[#111318] border border-zinc-800 text-white font-mono"
                    />
                    <button
                      type="button"
                      disabled={busyReelId === sub.id}
                      onClick={() => handleReelDecision(sub.id, true)}
                      className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyReelId === sub.id}
                      onClick={() => handleReelDecision(sub.id, false)}
                      className="min-h-[38px] px-3 rounded-xl bg-red-950/60 border border-red-800 text-red-300 font-semibold inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
