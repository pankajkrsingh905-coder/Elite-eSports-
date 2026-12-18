import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Edit3,
  ImagePlus,
  Megaphone,
  QrCode,
  RefreshCw,
  Save,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { EmptyState } from '../components/EmptyState';
import { useAuth } from '../hooks/useAuth';
import {
  deleteNotice,
  describeQrImageSource,
  fetchPaymentSettings,
  normalizeQrImageSrc,
  reviewReelSubmission,
  saveAppSettings,
  saveNotice,
  savePaymentSettings,
  subscribePaymentSettings,
  uploadPaymentQrImage,
} from '../services/adminService';
import type { AppSettings, Notice } from '../types';
import { formatDateTime } from '../utils/device';
import { extractFriendlyError } from '../utils/firestoreError';
import { useAdminData } from './AdminContext';

export function AdminSettings() {
  const { settings, notices, settingsError } = useAuth();
  const { reelSubmissions } = useAdminData();

  // General app settings (settings/app)
  const [form, setForm] = useState<AppSettings>(settings);
  const [appDirty, setAppDirty] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Permanent payment settings (settings/payment)
  const [paymentUpi, setPaymentUpi] = useState(settings.upiId || '');
  const [paymentQr, setPaymentQr] = useState('');
  const [paymentExists, setPaymentExists] = useState(false);
  const [paymentLoaded, setPaymentLoaded] = useState(false);
  const [upiDirty, setUpiDirty] = useState(false);
  const upiDirtyRef = useRef(false);
  const [qrImgError, setQrImgError] = useState<string | null>(null);
  const [qrUploading, setQrUploading] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentLoadError, setPaymentLoadError] = useState<string | null>(null);
  const [paymentRetryKey, setPaymentRetryKey] = useState(0);
  const [paymentFeedback, setPaymentFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );

  // Notices CRUD state
  const [editingNoticeId, setEditingNoticeId] = useState<string | undefined>(undefined);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');
  const [noticeBadge, setNoticeBadge] = useState('');
  const [noticeIsOffer, setNoticeIsOffer] = useState(false);
  const [savingNotice, setSavingNotice] = useState(false);
  const [deletingNoticeId, setDeletingNoticeId] = useState<string | null>(null);

  // Reel reward amounts map
  const [reelAmounts, setReelAmounts] = useState<Record<string, string>>({});
  const [busyReelId, setBusyReelId] = useState<string | null>(null);

  useEffect(() => {
    upiDirtyRef.current = upiDirty;
  }, [upiDirty]);

  // Keep general app settings synced without overwriting unsaved edits
  useEffect(() => {
    if (!appDirty) {
      setForm(settings);
    }
  }, [settings, appDirty]);

  // Populate legacy UPI ID from settings/app only if settings/payment does not exist yet
  useEffect(() => {
    if (!paymentExists && !upiDirty && !paymentUpi && settings.upiId) {
      setPaymentUpi(settings.upiId);
    }
  }, [paymentExists, upiDirty, paymentUpi, settings.upiId]);

  // Load saved payment settings from Firestore (settings/payment) on mount + subscribe live
  useEffect(() => {
    let active = true;
    setPaymentLoadError(null);

    setPaymentLoaded(false);

    fetchPaymentSettings({ fromServer: true })
      .then((res) => {
        if (!active) return;
        setPaymentExists(res.exists);
        if (res.exists) {
          setPaymentQr(res.data.qrImage || '');
          if (!upiDirtyRef.current && res.data.upiId) {
            setPaymentUpi(res.data.upiId);
          }
        }
        setPaymentLoaded(true);
      })
      .catch((err) => {
        if (!active) return;
        const msg = extractFriendlyError(err);
        console.log('Load payment settings failed:', err);
        setPaymentLoadError(`Could not load settings/payment: ${msg}`);
        setPaymentLoaded(true);
      });

    const unsub = subscribePaymentSettings(
      (res) => {
        if (!active) return;
        setPaymentLoadError(null);
        setPaymentExists(res.exists);
        setPaymentLoaded(true);
        if (res.exists) {
          setPaymentQr(res.data.qrImage || '');
          if (!upiDirtyRef.current && res.data.upiId) {
            setPaymentUpi(res.data.upiId);
          }
        } else {
          setPaymentQr('');
        }
      },
      (errMsg) => {
        if (!active) return;
        setPaymentLoadError(`Could not sync settings/payment: ${errMsg}`);
        setPaymentLoaded(true);
      }
    );

    return () => {
      active = false;
      unsub();
    };
  }, [paymentRetryKey]);

  const rawPreviewQr = paymentQr.trim();
  const previewQr = normalizeQrImageSrc(rawPreviewQr);

  useEffect(() => {
    setQrImgError(null);
  }, [rawPreviewQr]);

  const updateForm = (patch: Partial<AppSettings>) => {
    setAppDirty(true);
    setForm((prev) => ({ ...prev, ...patch }));
  };

  const handleQrUpload = async (file: File | null) => {
    if (!file) return;
    setPaymentFeedback(null);
    setFeedback(null);
    setQrUploading(true);
    try {
      const result = await uploadPaymentQrImage(file);
      // Write only allowed fields (qrImage, optional upiId, updatedAt) via merge: true.
      // Only include upiId when creating a new doc (once loaded) or when the admin edited it.
      const trimmedUpi = paymentUpi.trim();
      const shouldIncludeUpi =
        (paymentLoaded && !paymentLoadError && !paymentExists) ||
        (Boolean(trimmedUpi) && (!paymentExists || upiDirty));
      await savePaymentSettings({
        qrImage: result.qrImage,
        ...(shouldIncludeUpi ? { upiId: trimmedUpi } : {}),
      });

      // Read back directly from Firestore server so we confirm it survives a reload
      const verified = await fetchPaymentSettings({ fromServer: true });
      if (!verified.exists || !verified.data.qrImage) {
        throw new Error(
          'QR image was written, but reading back settings/payment from Firestore returned empty. Please check Firestore rules and try again.'
        );
      }

      setPaymentQr(verified.data.qrImage);
      setPaymentExists(true);
      if (shouldIncludeUpi) {
        setUpiDirty(false);
      }
      setPaymentLoadError(null);
      setQrImgError(null);
      if (paymentLoadError) {
        setPaymentRetryKey((k) => k + 1);
      }
      const savedKb = Math.max(1, Math.round(result.sizeBytes / 1024));
      setPaymentFeedback({
        type: 'ok',
        msg: `QR image saved (${savedKb} KB, ${result.charLength.toLocaleString()} chars) in Firestore (settings/payment).`,
      });
    } catch (err) {
      const msg = extractFriendlyError(err);
      console.log('QR upload/save failed:', err);
      setPaymentFeedback({ type: 'err', msg: `QR save failed: ${msg}` });
    } finally {
      setQrUploading(false);
    }
  };

  const handleSavePayment = async () => {
    setPaymentFeedback(null);
    setFeedback(null);
    setSavingPayment(true);
    try {
      // Save only upiId (plus server updatedAt) with merge: true so saved qrImage is untouched.
      await savePaymentSettings({ upiId: paymentUpi });
      setUpiDirty(false);
      setPaymentExists(true);
      setPaymentLoadError(null);
      setPaymentFeedback({
        type: 'ok',
        msg: 'UPI ID saved to Firestore (settings/payment). Saved QR image was preserved.',
      });
    } catch (err) {
      const msg = extractFriendlyError(err);
      console.log('Save payment settings failed:', err);
      setPaymentFeedback({ type: 'err', msg: `Save failed: ${msg}` });
    } finally {
      setSavingPayment(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setPaymentFeedback(null);
    setSavingSettings(true);
    try {
      await savePaymentSettings({ upiId: paymentUpi });
      setUpiDirty(false);
      setPaymentExists(true);
      setPaymentLoadError(null);
      await saveAppSettings({ ...form, upiId: paymentUpi });
      setAppDirty(false);
      setFeedback({ type: 'ok', msg: 'Payment & App Settings saved live!' });
    } catch (err) {
      const msg = extractFriendlyError(err);
      console.log('Save all settings failed:', err);
      setFeedback({ type: 'err', msg });
      setPaymentFeedback({ type: 'err', msg: `Save failed: ${msg}` });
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
      const msg = extractFriendlyError(err);
      console.log('Save notice failed:', err);
      setFeedback({ type: 'err', msg });
    } finally {
      setSavingNotice(false);
    }
  };

  const handleDeleteNotice = async (noticeId: string) => {
    setFeedback(null);
    setDeletingNoticeId(noticeId);
    try {
      await deleteNotice(noticeId);
      if (editingNoticeId === noticeId) {
        setEditingNoticeId(undefined);
        setNoticeTitle('');
        setNoticeMessage('');
        setNoticeBadge('');
        setNoticeIsOffer(false);
      }
      setFeedback({ type: 'ok', msg: 'Notice deleted.' });
    } catch (err) {
      const msg = extractFriendlyError(err);
      console.log('Delete notice failed:', err);
      setFeedback({ type: 'err', msg });
    } finally {
      setDeletingNoticeId(null);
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
      const msg = extractFriendlyError(err);
      console.log('Reel review failed:', err);
      setFeedback({ type: 'err', msg });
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

      {settingsError && (
        <div
          role="alert"
          className="p-3.5 rounded-2xl border bg-red-950/50 border-red-500/40 text-red-200 text-xs flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span className="break-words">{settingsError}</span>
        </div>
      )}

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`p-3.5 rounded-2xl border text-xs flex items-start justify-between gap-3 ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
              : 'bg-red-950/50 border-red-500/40 text-red-200'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="break-words">{feedback.msg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="text-current opacity-70 hover:opacity-100 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. Payment & App Settings Form */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-[#111318] border border-zinc-800 rounded-3xl p-5 space-y-6"
      >
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Payment UPI & QR (saved permanently in Firestore settings/payment) */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <QrCode className="w-4 h-4 text-red-500" />
              <h3 className="text-xl font-display font-bold text-white">Payment Settings</h3>
            </div>

            {paymentLoadError && (
              <div
                role="alert"
                className="p-3 rounded-xl border bg-red-950/50 border-red-500/40 text-red-200 text-xs flex items-start justify-between gap-2"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span className="break-words">{paymentLoadError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentRetryKey((k) => k + 1)}
                  className="px-2.5 py-1 rounded-lg bg-red-900/60 border border-red-500/40 text-red-100 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <RefreshCw className="w-3 h-3" />
                  Retry
                </button>
              </div>
            )}

            {paymentFeedback && (
              <div
                role={paymentFeedback.type === 'err' ? 'alert' : 'status'}
                className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                  paymentFeedback.type === 'ok'
                    ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                    : 'bg-red-950/50 border-red-500/40 text-red-200'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="break-words">{paymentFeedback.msg}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentFeedback(null)}
                  aria-label="Dismiss payment message"
                  className="text-current opacity-70 hover:opacity-100 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div className="space-y-1 text-xs">
              <label className="text-zinc-300 font-medium">Admin UPI ID</label>
              <input
                type="text"
                value={paymentUpi}
                onChange={(e) => {
                  setUpiDirty(true);
                  setPaymentUpi(e.target.value);
                }}
                placeholder="e.g. eliteesports@okicici"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
              />
            </div>

            <div className="space-y-2 text-xs">
              <label className="text-zinc-300 font-medium block">Payment QR Code</label>
              <div className="flex items-center gap-4">
                {rawPreviewQr ? (
                  !previewQr || qrImgError ? (
                    <div className="w-24 h-24 rounded-xl bg-red-950/40 border border-red-500/40 p-2 flex items-center justify-center text-center text-[10px] text-red-200 shrink-0">
                      Preview failed to load. Re-upload QR.
                    </div>
                  ) : (
                    <img
                      src={previewQr}
                      alt="QR Preview"
                      referrerPolicy="no-referrer"
                      onError={() => {
                        const detail = describeQrImageSource(previewQr);
                        console.log('Admin QR preview failed to render:', detail);
                        setQrImgError(
                          `Saved QR image could not be displayed (${detail}). Please upload a fresh PNG or JPG screenshot.`
                        );
                      }}
                      className="w-24 h-24 rounded-xl bg-white p-1.5 object-contain shrink-0"
                    />
                  )
                ) : (
                  <div className="w-24 h-24 rounded-xl bg-[#090B0F] border border-zinc-800 p-2 flex items-center justify-center text-center text-[10px] text-zinc-500 shrink-0">
                    {paymentLoaded ? (paymentLoadError ? 'Load error' : 'No QR saved yet') : 'Loading QR...'}
                  </div>
                )}
                <label className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#090B0F] border border-dashed border-zinc-700 hover:border-red-500 flex items-center gap-2 cursor-pointer text-zinc-300">
                  <ImagePlus className="w-4 h-4 text-red-400 shrink-0" />
                  <span>{qrUploading ? 'Compressing & Saving QR...' : 'Upload QR Code Image'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={qrUploading}
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      e.target.value = '';
                      handleQrUpload(file);
                    }}
                  />
                </label>
              </div>
              {rawPreviewQr && (!previewQr || qrImgError) && (
                <p role="alert" className="text-[11px] text-red-300 break-words">
                  {qrImgError ||
                    `Saved QR value is not a supported image (${describeQrImageSource(rawPreviewQr)}). Please re-upload.`}
                </p>
              )}
              <p className="text-[11px] text-zinc-500">
                Resized to max 400 px on the longest side, compressed under 900,000 characters as a
                base64 data URL, and saved in Firestore (settings/payment). Changing only your UPI
                ID will never erase the saved QR image.
              </p>
            </div>

            <button
              type="button"
              disabled={savingPayment || qrUploading}
              onClick={handleSavePayment}
              className="min-h-[42px] px-4 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-red-500/60 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-2"
            >
              <Save className="w-3.5 h-3.5 text-red-400" />
              <span>{savingPayment ? 'Saving UPI ID...' : 'Save Payment Settings'}</span>
            </button>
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
                  onChange={(e) => updateForm({ minAddMoney: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-zinc-300">Max Add Money (₹)</label>
                <input
                  type="number"
                  min={1}
                  value={form.maxAddMoney}
                  onChange={(e) => updateForm({ maxAddMoney: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-zinc-300">Min Withdraw (₹)</label>
                <input
                  type="number"
                  min={1}
                  value={form.minWithdraw}
                  onChange={(e) => updateForm({ minWithdraw: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-zinc-300">Max Withdraw (₹)</label>
                <input
                  type="number"
                  min={1}
                  value={form.maxWithdraw}
                  onChange={(e) => updateForm({ maxWithdraw: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-zinc-300">Referral Bonus (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={form.referralBonus}
                  onChange={(e) => updateForm({ referralBonus: Number(e.target.value) })}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-zinc-300">Match Push Timing (mins)</label>
                <input
                  type="number"
                  min={1}
                  value={form.pushMinutesBeforeMatch}
                  onChange={(e) => updateForm({ pushMinutesBeforeMatch: Number(e.target.value) })}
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
                  onChange={(e) => updateForm({ helplineNumber: e.target.value })}
                  placeholder="+919876543210"
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#090B0F] border border-zinc-800 text-white font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="text-zinc-300">YouTube Tutorial Channel URL</label>
                <input
                  type="url"
                  value={form.youtubeUrl}
                  onChange={(e) => updateForm({ youtubeUrl: e.target.value })}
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
            onChange={(e) => updateForm({ rulesText: e.target.value })}
            className="w-full p-3.5 rounded-2xl bg-[#090B0F] border border-zinc-800 text-zinc-200 leading-relaxed"
          />
        </div>

        <button
          type="submit"
          disabled={savingSettings || qrUploading}
          className="min-h-[46px] px-6 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2"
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
                  setNoticeIsOffer(false);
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
            className="w-full min-h-[44px] rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white font-semibold"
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
                      aria-label="Edit notice"
                      className="min-w-[34px] min-h-[34px] rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 flex items-center justify-center"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingNoticeId === n.id}
                      onClick={() => handleDeleteNotice(n.id)}
                      aria-label="Delete notice"
                      className="min-w-[34px] min-h-[34px] rounded-lg bg-red-950/40 border border-red-800/50 text-red-400 disabled:opacity-50 flex items-center justify-center"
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
