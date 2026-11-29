import React, { useState } from 'react';
import { EmailNotificationLog, User } from '@edusync/shared';
import { authService } from '../services/auth';
import { networkManager } from '../services/network';
import {
  Layers,
  Lock,
  Mail,
  Eye,
  EyeOff,
  LogIn,
  ShieldCheck,
  Wifi,
  WifiOff,
  AlertCircle,
  KeyRound,
  ArrowLeft,
  CheckCircle2,
  Send,
  Fingerprint,
  LifeBuoy
} from 'lucide-react';

interface LoginScreenProps {
  onLoginSuccess: (user: User) => void;
}

type AuthScreenMode = 'LOGIN' | 'FORGOT_REQUEST' | 'FORGOT_CONFIRM' | 'FORGOT_DONE' | 'NO_EMAIL_ACCESS';

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const [mode, setMode] = useState<AuthScreenMode>('LOGIN');
  const [emailOrUniqueId, setEmailOrUniqueId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Forgot Password State
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetTargetInfo, setResetTargetInfo] = useState<{
    uniqueId?: string;
    maskedEmail?: string;
    deliveryMode?: 'LIVE_GMAIL_SMTP' | 'SANDBOX_OUTBOX';
    sandboxPreview?: EmailNotificationLog;
  } | null>(null);
  const [resetNotice, setResetNotice] = useState<EmailNotificationLog | null>(null);
  const [noAccessUniqueId, setNoAccessUniqueId] = useState('');
  const [noAccessNewEmail, setNoAccessNewEmail] = useState('');
  const [noAccessReason, setNoAccessReason] = useState('');
  const [noAccessSubmitted, setNoAccessSubmitted] = useState<string | null>(null);

  const isOnline = networkManager.isOnline();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authService.login(emailOrUniqueId, password);
      if (!res.success || !res.user) {
        setError(res.error || 'Authentication failed.');
        return;
      }
      onLoginSuccess(res.user);
    } finally {
      setLoading(false);
    }
  };

  const handleRequestResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isOnline) {
      setError('Password recovery requires connectivity to dispatch a verification code to your Gmail.');
      return;
    }
    setLoading(true);
    try {
      const res = await authService.requestPasswordReset(resetIdentifier.trim());
      if (!res.success) {
        setError(res.error || 'Could not locate account for password reset.');
        return;
      }
      setResetTargetInfo({
        uniqueId: res.uniqueId,
        maskedEmail: res.maskedEmail,
        deliveryMode: res.deliveryMode,
        sandboxPreview: res.sandboxPreview
      });
      setMode('FORGOT_CONFIRM');
    } catch (err: any) {
      setError(err?.message || 'Unable to contact EduSync auth node.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await authService.confirmPasswordReset(
        resetTargetInfo?.uniqueId || resetIdentifier.trim(),
        resetOtp.trim(),
        newPassword
      );
      if (!res.success) {
        setError(res.error || 'Reset verification failed.');
        return;
      }
      setResetNotice(res.notification || null);
      setEmailOrUniqueId(res.user?.uniqueId || resetTargetInfo?.uniqueId || resetIdentifier.trim());
      setPassword('');
      setMode('FORGOT_DONE');
    } catch (err: any) {
      setError(err?.message || 'Unable to complete password reset.');
    } finally {
      setLoading(false);
    }
  };

  const quickFill = (idOrEmail: string, demoPass: string) => {
    setMode('LOGIN');
    setEmailOrUniqueId(idOrEmail);
    setPassword(demoPass);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#1e3a8a] flex items-center justify-center p-4 sm:p-6">
      <div className="max-w-md w-full space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-500 to-indigo-500 text-white flex items-center justify-center mx-auto shadow-lg shadow-blue-950/50">
            <Layers className="w-6 h-6" />
          </div>
          <div className="flex items-center justify-center gap-2">
            <h1 className="text-2xl font-black text-white tracking-tight">EduSync OS</h1>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-200 border border-blue-400/30">
              v2.0
            </span>
          </div>
          <p className="text-xs text-slate-300">
            Unique ID Identity, Google-Verified Gmail & Offline-First Learning Infrastructure
          </p>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 p-7 sm:p-8 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-black text-slate-900">
                {mode === 'LOGIN'
                  ? 'Sign In to Workspace'
                  : mode === 'FORGOT_DONE'
                  ? 'Password Updated'
                  : 'Reset Account Password'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {mode === 'LOGIN'
                  ? 'Use your Individual Unique ID or connected Gmail'
                  : 'Security verification & notification sent to your connected Gmail'}
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 border ${
                isOnline
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              <span>{isOnline ? 'Online' : 'Offline Auth'}</span>
            </span>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {mode === 'LOGIN' && (
            <>
              <form onSubmit={handleSubmit} className="space-y-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    Unique ID or Connected Gmail
                  </label>
                  <div className="relative">
                    <Fingerprint className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      value={emailOrUniqueId}
                      onChange={e => setEmailOrUniqueId(e.target.value)}
                      placeholder="EDU-STU-2026-001 or admin@edusync.edu"
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-10 pr-4 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 font-medium"
                      required
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block font-bold text-slate-700">Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setResetIdentifier(emailOrUniqueId);
                        setMode('FORGOT_REQUEST');
                      }}
                      className="text-[11px] font-bold text-blue-700 hover:text-blue-900 hover:underline"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-10 pr-10 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 font-mono"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(p => !p)}
                      className="absolute right-3 top-2.5 p-0.5 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 bg-[#1e3a8a] hover:bg-[#172554] text-white font-bold rounded-xl shadow-md transition flex items-center justify-center gap-2 text-xs"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{loading ? 'Authenticating...' : 'Sign In'}</span>
                </button>
              </form>

              {/* Seeded Accounts Quick Fill Helper */}
              <div className="pt-4 border-t border-slate-100 space-y-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <KeyRound className="w-3 h-3" />
                  <span>Initial Accounts (Click to Autofill)</span>
                </div>

                <div className="grid grid-cols-1 gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => quickFill('EDU-ADM-0001', 'Admin@2026')}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-indigo-50/70 hover:bg-indigo-100/80 border border-indigo-200 text-left transition"
                  >
                    <div>
                      <span className="font-bold text-indigo-950">Central Admin</span>
                      <span className="text-indigo-700/80 ml-1.5 font-mono text-[10px]">
                        EDU-ADM-0001 · admin@edusync.edu
                      </span>
                    </div>
                    <span className="text-[10px] font-mono bg-white px-2 py-0.5 rounded border border-indigo-200 text-indigo-900 font-bold">
                      Admin@2026
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => quickFill('EDU-FAC-1001', 'Faculty@2026')}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/70 hover:bg-amber-100/80 border border-amber-200 text-left transition"
                  >
                    <div>
                      <span className="font-bold text-amber-950">Teacher (Nishant)</span>
                      <span className="text-amber-700/80 ml-1.5 font-mono text-[10px]">
                        EDU-FAC-1001
                      </span>
                    </div>
                    <span className="text-[10px] font-mono bg-white px-2 py-0.5 rounded border border-amber-200 text-amber-900 font-bold">
                      Faculty@2026
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => quickFill('EDU-STU-2026-001', 'Student@2026')}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-blue-50/70 hover:bg-blue-100/80 border border-blue-200 text-left transition"
                  >
                    <div>
                      <span className="font-bold text-blue-950">Student (Arman)</span>
                      <span className="text-blue-700/80 ml-1.5 font-mono text-[10px]">
                        EDU-STU-2026-001
                      </span>
                    </div>
                    <span className="text-[10px] font-mono bg-white px-2 py-0.5 rounded border border-blue-200 text-blue-900 font-bold">
                      Student@2026
                    </span>
                  </button>
                </div>
              </div>
            </>
          )}

          {mode === 'FORGOT_REQUEST' && (
            <form onSubmit={handleRequestResetOtp} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  Your Individual Unique ID or Connected Gmail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={resetIdentifier}
                    onChange={e => setResetIdentifier(e.target.value)}
                    placeholder="e.g. EDU-STU-2026-001 or yourname@gmail.com"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-10 pr-4 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 font-mono"
                    required
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5">
                  A 6-digit reset OTP will be sent to the Gmail linked to this Unique ID. After resetting, a confirmation notification will also be delivered to your Gmail.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('LOGIN');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-xl shadow-sm flex items-center justify-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{loading ? 'Dispatching Code...' : 'Send Reset OTP to Gmail'}</span>
                </button>
              </div>

              <div className="pt-3 border-t border-slate-100 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setNoAccessSubmitted(null);
                    setNoAccessUniqueId(resetIdentifier);
                    setMode('NO_EMAIL_ACCESS');
                  }}
                  className="text-[11px] font-bold text-rose-700 hover:text-rose-900 hover:underline inline-flex items-center gap-1.5"
                >
                  <LifeBuoy className="w-3.5 h-3.5" />
                  <span>Don&apos;t have email access? → Contact Central Admin</span>
                </button>
              </div>
            </form>
          )}

          {mode === 'NO_EMAIL_ACCESS' && (
            <form
              onSubmit={async e => {
                e.preventDefault();
                setError(null);
                if (!isOnline) {
                  setError('Submitting a Central Admin recovery request requires connectivity.');
                  return;
                }
                setLoading(true);
                try {
                  const res = await authService.submitGmailRecoveryRequest({
                    identifier: noAccessUniqueId.trim(),
                    requestedNewEmail: noAccessNewEmail.trim() || undefined,
                    reason: noAccessReason.trim() || 'Lost access to current Gmail; requesting Central Admin re-bind.'
                  });
                  if (!res.success) {
                    setError(res.error || 'Could not submit recovery request.');
                    return;
                  }
                  setNoAccessSubmitted(
                    `Request ${res.request?.id} queued for Central Administration (${res.request?.uniqueId}). Once Central Admin approves and re-binds your Gmail, you can reset your password.`
                  );
                } finally {
                  setLoading(false);
                }
              }}
              className="space-y-3.5 text-xs"
            >
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-[11px] leading-relaxed">
                <strong>No access to your current Gmail?</strong> Only <strong>Central Administration</strong> can re-bind a new Gmail to your Individual Unique ID when you cannot receive OTPs on the old email.
              </div>

              {noAccessSubmitted && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-semibold">
                  {noAccessSubmitted}
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Your Individual Unique ID</label>
                <input
                  type="text"
                  value={noAccessUniqueId}
                  onChange={e => setNoAccessUniqueId(e.target.value)}
                  placeholder="e.g. EDU-STU-2026-001"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">New Gmail You Want Linked</label>
                <input
                  type="email"
                  value={noAccessNewEmail}
                  onChange={e => setNoAccessNewEmail(e.target.value)}
                  placeholder="your.new.account@gmail.com"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Reason (Optional)</label>
                <input
                  type="text"
                  value={noAccessReason}
                  onChange={e => setNoAccessReason(e.target.value)}
                  placeholder="e.g. Lost access to old phone / Gmail"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('LOGIN');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-xl shadow-sm"
                >
                  {loading ? 'Sending Request...' : 'Send Request to Central Admin'}
                </button>
              </div>
            </form>
          )}

          {mode === 'FORGOT_CONFIRM' && (
            <form onSubmit={handleConfirmReset} className="space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-950 space-y-1.5">
                <div className="font-bold flex items-center justify-between">
                  <span>Unique ID: {resetTargetInfo?.uniqueId}</span>
                  <span className="text-[10px] font-mono bg-white px-2 py-0.5 rounded border border-blue-200">
                    {resetTargetInfo?.deliveryMode === 'LIVE_GMAIL_SMTP' ? 'Live Gmail SMTP' : 'Local Mail Outbox'}
                  </span>
                </div>
                <p className="text-[11px] text-blue-800">
                  Reset OTP sent to <span className="font-mono font-bold">{resetTargetInfo?.maskedEmail}</span>.
                </p>
                {resetTargetInfo?.sandboxPreview?.otpCode && (
                  <div className="mt-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-[11px]">
                    <div className="font-bold">Local Sandbox Outbox Preview (No SMTP configured yet):</div>
                    <div className="mt-0.5">
                      6-Digit Reset OTP:{' '}
                      <span className="font-mono font-black text-sm tracking-wider select-all">
                        {resetTargetInfo.sandboxPreview.otpCode}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">6-Digit Gmail Reset Code</label>
                <input
                  type="text"
                  value={resetOtp}
                  onChange={e => setResetOtp(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 font-mono tracking-widest"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">New Password</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={e => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Confirm Password</label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-mono"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setMode('FORGOT_REQUEST');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl shadow-sm"
                >
                  {loading ? 'Updating Password...' : 'Change Password & Notify Gmail'}
                </button>
              </div>
            </form>
          )}

          {mode === 'FORGOT_DONE' && (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-2">
                <div className="flex items-center gap-2 font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  <span>Password Successfully Changed</span>
                </div>
                <p className="text-[11px] leading-relaxed text-emerald-900">
                  A security confirmation notification has been dispatched to{' '}
                  <span className="font-mono font-bold">{resetNotice?.recipientEmail}</span> via{' '}
                  <span className="font-bold">
                    {resetNotice?.deliveryMode === 'LIVE_GMAIL_SMTP' ? 'Live Gmail SMTP' : 'Local Mail Outbox'}
                  </span>
                  .
                </p>
                {resetNotice && (
                  <div className="p-2.5 rounded-lg bg-white border border-emerald-200 text-[11px] text-slate-700">
                    <div className="font-bold text-slate-900">{resetNotice.subject}</div>
                    <div className="text-slate-500 mt-0.5">{resetNotice.bodyPreview}</div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setMode('LOGIN');
                }}
                className="w-full py-3 bg-[#1e3a8a] hover:bg-[#172554] text-white font-bold rounded-xl shadow-sm"
              >
                Return to Sign In
              </button>
            </div>
          )}
        </div>

        <div className="text-center text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Salted SHA-256 credentials synced securely for offline access</span>
        </div>
      </div>
    </div>
  );
};
