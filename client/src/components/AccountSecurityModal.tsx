import React, { useState, useEffect } from 'react';
import { EmailNotificationLog, User } from '@edusync/shared';
import { authService } from '../services/auth';
import { networkManager } from '../services/network';
import {
  X,
  ShieldCheck,
  Mail,
  Fingerprint,
  CheckCircle2,
  AlertCircle,
  Lock,
  Send,
  KeyRound,
  ArrowRightLeft,
  LifeBuoy
} from 'lucide-react';

interface AccountSecurityModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  onUserUpdated: (user: User) => void;
}

export const AccountSecurityModal: React.FC<AccountSecurityModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onUserUpdated
}) => {
  const [verifyOtp, setVerifyOtp] = useState('');
  const [sandboxOtpNotice, setSandboxOtpNotice] = useState<EmailNotificationLog | null>(null);
  const [googleIdToken, setGoogleIdToken] = useState('');

  // Shift Gmail (user HAS access to current Gmail) vs "Don't have email access -> Central Admin"
  const [noEmailAccessMode, setNoEmailAccessMode] = useState(false);
  const [shiftNewEmail, setShiftNewEmail] = useState('');
  const [shiftAuthOtp, setShiftAuthOtp] = useState('');
  const [shiftPending, setShiftPending] = useState(false);
  const [shiftSandboxOtp, setShiftSandboxOtp] = useState<EmailNotificationLog | null>(null);
  const [recoveryNewEmail, setRecoveryNewEmail] = useState('');
  const [recoveryReason, setRecoveryReason] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdNotice, setPwdNotice] = useState<EmailNotificationLog | null>(null);

  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStatusMsg(null);
    setSandboxOtpNotice(null);
    setShiftSandboxOtp(null);
    setShiftPending(false);
    setNoEmailAccessMode(false);
    setPwdNotice(null);
    networkManager
      .fetch('/api/auth/mail-status')
      .then(r => (r.ok ? r.json() : { googleClientId: null }))
      .then(d => setGoogleClientId(d.googleClientId || null))
      .catch(() => setGoogleClientId(null));
  }, [isOpen]);

  if (!isOpen) return null;

  const handleRequestGmailOtp = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await authService.requestGmailVerification(currentUser.uniqueId);
      if (!res.success) {
        setStatusMsg({ type: 'error', text: res.error || 'Could not dispatch Gmail verification code.' });
        return;
      }
      setSandboxOtpNotice(res.sandboxPreview || null);
      setStatusMsg({
        type: 'success',
        text: `Google verification code dispatched to ${currentUser.email} (${res.deliveryMode === 'LIVE_GMAIL_SMTP' ? 'Live Gmail SMTP' : 'Local Mail Outbox'}).`
      });
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err?.message || 'Network offline.' });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmGmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyOtp.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await authService.confirmGmailVerification(currentUser.uniqueId, verifyOtp.trim());
      if (!res.success || !res.user) {
        setStatusMsg({ type: 'error', text: res.error || 'Invalid OTP code.' });
        return;
      }
      authService.saveSessionUser(res.user);
      onUserUpdated(res.user);
      setVerifyOtp('');
      setSandboxOtpNotice(null);
      setStatusMsg({ type: 'success', text: `Gmail ${res.user.email} is now verified!` });
    } finally {
      setBusy(false);
    }
  };

  const handleRequestSelfGmailShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftNewEmail.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await authService.requestSelfGmailShift(currentUser.id, shiftNewEmail.trim());
      if (!res.success) {
        setStatusMsg({ type: 'error', text: res.error || 'Could not start Gmail shift.' });
        return;
      }
      setShiftPending(true);
      setShiftSandboxOtp(res.sandboxPreview || null);
      setStatusMsg({
        type: 'success',
        text: `Authorization code sent to your current Gmail (${res.currentEmail}). Enter it below to shift to ${res.targetEmail}.`
      });
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err?.message || 'Connect online to authorize a Gmail shift.' });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmSelfGmailShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftAuthOtp.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await authService.confirmSelfGmailShift(currentUser.id, shiftAuthOtp.trim());
      if (!res.success || !res.user) {
        setStatusMsg({ type: 'error', text: res.error || 'Invalid authorization code.' });
        return;
      }
      authService.saveSessionUser(res.user);
      onUserUpdated(res.user);
      setShiftPending(false);
      setShiftNewEmail('');
      setShiftAuthOtp('');
      setShiftSandboxOtp(null);
      setSandboxOtpNotice(res.sandboxPreview || null);
      setStatusMsg({
        type: 'success',
        text: `Shifted connected Gmail to ${res.user.email}. Enter the new verification code above to mark it Google Verified.`
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitNoEmailAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await authService.submitGmailRecoveryRequest({
        identifier: currentUser.uniqueId,
        requestedNewEmail: recoveryNewEmail.trim() || undefined,
        reason: recoveryReason.trim() || 'No access to current Gmail; requesting Central Admin re-binding.'
      });
      if (!res.success) {
        setStatusMsg({ type: 'error', text: res.error || 'Could not submit request to Central Admin.' });
        return;
      }
      setRecoveryNewEmail('');
      setRecoveryReason('');
      setNoEmailAccessMode(false);
      setStatusMsg({
        type: 'success',
        text: `Request (${res.request?.id}) sent to Central Administration for Unique ID ${currentUser.uniqueId}. Only Central Admin can change Gmail without current email access.`
      });
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err?.message || 'Connect online to notify Central Admin.' });
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleOAuthVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleIdToken.trim()) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await authService.verifyWithGoogleToken(currentUser.uniqueId, googleIdToken.trim());
      if (!res.success || !res.user) {
        setStatusMsg({ type: 'error', text: res.error || 'Google OAuth verification failed.' });
        return;
      }
      authService.saveSessionUser(res.user);
      onUserUpdated(res.user);
      setGoogleIdToken('');
      setStatusMsg({ type: 'success', text: `Verified directly via Google Account (${res.user.email}).` });
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    if (newPassword.length < 6) {
      setStatusMsg({ type: 'error', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatusMsg({ type: 'error', text: 'New passwords do not match.' });
      return;
    }
    setBusy(true);
    try {
      const res = await authService.changeOwnPassword(currentUser.id, currentPassword, newPassword);
      if (!res.success) {
        setStatusMsg({ type: 'error', text: res.error || 'Password update failed.' });
        return;
      }
      setPwdNotice(res.notification || null);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setStatusMsg({
        type: 'success',
        text: `Password updated and notification sent to ${currentUser.email}.`
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden my-8">
        <div className="p-5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-100 text-blue-900">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">Account Identity & Gmail Verification</h3>
              <p className="text-[11px] text-slate-500">
                Manage your Unique ID, shift Gmail, or request Central Admin help
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
          {statusMsg && (
            <div
              className={`p-3 rounded-xl border font-semibold flex items-center gap-2 ${
                statusMsg.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              {statusMsg.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* Identity Summary */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-slate-500 font-semibold flex items-center gap-1.5">
                <Fingerprint className="w-3.5 h-3.5 text-indigo-700" />
                Individual Unique ID
              </span>
              <span className="font-mono font-black text-indigo-950 bg-indigo-50 px-2.5 py-0.5 rounded-lg border border-indigo-200 select-all">
                {currentUser.uniqueId}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-semibold flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-blue-700" />
                Connected Gmail / Email
              </span>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold text-slate-900">{currentUser.email}</span>
                {currentUser.emailVerified ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                    Google Verified ✓
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                    Pending Verification
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Verify Gmail Section */}
          <div className="p-4 rounded-2xl border border-blue-200 bg-blue-50/40 space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-blue-800" />
                <span>Google Email Verification</span>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleRequestGmailOtp}
                className="px-3 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-bold text-[11px] flex items-center gap-1"
              >
                <Send className="w-3 h-3" />
                <span>{currentUser.emailVerified ? 'Re-Verify Gmail' : 'Send Verification OTP'}</span>
              </button>
            </div>

            {sandboxOtpNotice?.otpCode && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-[11px]">
                <span className="font-bold">Local Mail Outbox OTP: </span>
                <span className="font-mono font-black tracking-widest select-all">
                  {sandboxOtpNotice.otpCode}
                </span>
              </div>
            )}

            <form onSubmit={handleConfirmGmailOtp} className="flex gap-2">
              <input
                type="text"
                value={verifyOtp}
                onChange={e => setVerifyOtp(e.target.value)}
                placeholder="Enter 6-digit Gmail OTP"
                className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono text-xs"
              />
              <button
                type="submit"
                disabled={busy || !verifyOtp.trim()}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-bold text-xs"
              >
                Confirm OTP
              </button>
            </form>

            {googleClientId && (
              <form onSubmit={handleGoogleOAuthVerify} className="pt-2 border-t border-blue-200/70 space-y-1.5">
                <div className="text-[10px] font-bold uppercase text-blue-900">
                  Or verify with Google OAuth ID Token
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={googleIdToken}
                    onChange={e => setGoogleIdToken(e.target.value)}
                    placeholder="Paste Google OAuth id_token credential"
                    className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-1.5 font-mono text-[11px]"
                  />
                  <button
                    type="submit"
                    disabled={busy || !googleIdToken.trim()}
                    className="px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold text-[11px]"
                  >
                    Verify via Google
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Shift to Another Gmail vs Don't Have Email Access -> Central Admin */}
          <div className="p-4 rounded-2xl border border-indigo-200 bg-indigo-50/30 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-slate-900 flex items-center gap-1.5">
                <ArrowRightLeft className="w-4 h-4 text-indigo-700" />
                <span>Shift Connected Gmail</span>
              </div>
              <button
                type="button"
                onClick={() => setNoEmailAccessMode(v => !v)}
                className="text-[11px] font-bold text-rose-700 hover:text-rose-900 hover:underline flex items-center gap-1"
              >
                <LifeBuoy className="w-3.5 h-3.5" />
                <span>{noEmailAccessMode ? 'Back to Self-Shift' : "Don't have email access? → Central Admin"}</span>
              </button>
            </div>

            {!noEmailAccessMode ? (
              !shiftPending ? (
                <form onSubmit={handleRequestSelfGmailShift} className="space-y-2">
                  <p className="text-[11px] text-slate-600">
                    If you have access to <span className="font-mono font-bold">{currentUser.email}</span>, we will send a 6-digit authorization code there so you can shift to another Google/Gmail account.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="email"
                      value={shiftNewEmail}
                      onChange={e => setShiftNewEmail(e.target.value)}
                      placeholder="New Gmail address (e.g. new.email@gmail.com)"
                      className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono text-xs"
                      required
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-3.5 py-2 rounded-xl bg-indigo-900 hover:bg-indigo-800 text-white font-bold text-xs"
                    >
                      Send Auth Code
                    </button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleConfirmSelfGmailShift} className="space-y-2">
                  {shiftSandboxOtp?.otpCode && (
                    <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-[11px]">
                      Sandbox Auth OTP (sent to {currentUser.email}):{' '}
                      <strong className="font-mono select-all">{shiftSandboxOtp.otpCode}</strong>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={shiftAuthOtp}
                      onChange={e => setShiftAuthOtp(e.target.value)}
                      placeholder="6-digit code from current Gmail"
                      className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-2 font-mono text-xs"
                      required
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs"
                    >
                      Confirm Shift
                    </button>
                  </div>
                </form>
              )
            ) : (
              <form onSubmit={handleSubmitNoEmailAccess} className="space-y-2.5 bg-white p-3 rounded-xl border border-rose-200">
                <p className="text-[11px] text-rose-900 font-semibold">
                  No access to <span className="font-mono">{currentUser.email}</span>? Only Central Administration can re-bind a new Gmail to Unique ID{' '}
                  <span className="font-mono">{currentUser.uniqueId}</span>.
                </p>
                <input
                  type="email"
                  value={recoveryNewEmail}
                  onChange={e => setRecoveryNewEmail(e.target.value)}
                  placeholder="Preferred new Gmail (optional)"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 font-mono text-xs"
                />
                <input
                  type="text"
                  value={recoveryReason}
                  onChange={e => setRecoveryReason(e.target.value)}
                  placeholder="Reason (e.g. Lost old phone / locked out of Gmail)"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold text-xs"
                >
                  Request Central Admin Gmail Re-bind
                </button>
              </form>
            )}
          </div>

          {/* Change Password & Notify Gmail */}
          <form onSubmit={handleChangePassword} className="p-4 rounded-2xl border border-slate-200 space-y-3">
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-slate-700" />
              <span>Change Password (Sends Security Alert to Gmail)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="password"
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono text-xs"
                required
              />
              <input
                type="password"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder="New password"
                className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono text-xs"
                required
              />
              <input
                type="password"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="Confirm new"
                className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono text-xs"
                required
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold flex items-center justify-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Update Password & Notify Connected Gmail</span>
            </button>

            {pwdNotice && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px]">
                <div className="font-bold">{pwdNotice.subject}</div>
                <div className="mt-0.5">
                  Delivered to <span className="font-mono">{pwdNotice.recipientEmail}</span> ({pwdNotice.deliveryMode})
                </div>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};
