import React, { useState } from 'react';
import { Fingerprint, ShieldCheck, Key, Laptop, X, CheckCircle2, Lock, Unlock, AlertCircle } from 'lucide-react';

interface BiometricModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVerifyBiometric: () => Promise<{ success: boolean; error?: string }>;
  onLockSession: () => Promise<void>;
  isVerified: boolean;
  trustedDevice: string;
}

export const BiometricModal: React.FC<BiometricModalProps> = ({
  isOpen,
  onClose,
  onVerifyBiometric,
  onLockSession,
  isVerified,
  trustedDevice
}) => {
  const [isScanning, setIsScanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleScan = async () => {
    setIsScanning(true);
    setErrorMsg(null);
    try {
      const result = await onVerifyBiometric();
      if (!result.success) {
        setErrorMsg(result.error || 'macOS biometric authentication was cancelled or failed.');
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setIsScanning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-nova-panel border border-nova-border rounded-xl max-w-md w-full shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900/60 border-b border-nova-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-100 text-sm">Biometric Autonomous Gate</h3>
              <p className="text-xs text-slate-400 font-mono">macOS Touch ID / LocalAuthentication</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-200">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 text-xs">
          <p className="text-slate-400 leading-relaxed">
            Verify with macOS Touch ID or your system password to unlock low-restriction autonomous local execution (shell commands, file edits, and local agent tools).
          </p>

          <div className="flex flex-col items-center justify-center py-4 bg-slate-950/80 rounded-xl border border-slate-800">
            <button
              onClick={handleScan}
              disabled={isScanning}
              className={`relative flex items-center justify-center w-20 h-20 rounded-full border-2 transition-all ${
                isScanning
                  ? 'border-emerald-400 bg-emerald-950/30 animate-pulse'
                  : isVerified
                  ? 'border-emerald-500/80 bg-emerald-950/20'
                  : 'border-slate-700 bg-slate-900 hover:border-slate-500'
              }`}
            >
              <Fingerprint className={`w-10 h-10 ${isScanning ? 'text-emerald-300' : isVerified ? 'text-emerald-400' : 'text-slate-400'}`} />
              {isScanning && (
                <div className="absolute inset-0 rounded-full border-t-2 border-emerald-400 animate-spin" />
              )}
            </button>
            <span className="mt-3 font-medium text-slate-200">
              {isScanning
                ? 'Prompting macOS Touch ID...'
                : isVerified
                ? 'Autonomous Local Mode Unlocked'
                : 'Click sensor to authenticate with macOS'}
            </span>
            <span className="text-[11px] text-slate-500 font-mono mt-0.5">LAContext Hardware Verification</span>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-red-950/40 border border-red-900/60 text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="space-y-2 font-mono">
            <div className="flex items-center justify-between p-2.5 rounded bg-slate-900/60 border border-slate-800">
              <div className="flex items-center gap-2">
                <Laptop className="w-3.5 h-3.5 text-sky-400" />
                <span className="text-slate-400">Trusted Host:</span>
              </div>
              <span className="text-slate-200 font-medium">{trustedDevice}</span>
            </div>

            <div className="flex items-center justify-between p-2.5 rounded bg-slate-900/60 border border-slate-800">
              <div className="flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-slate-400">Credential Vault:</span>
              </div>
              <span className="text-slate-200 font-medium">macOS Keychain + AES-256-GCM</span>
            </div>

            <div className="flex items-center justify-between p-2.5 rounded bg-slate-900/60 border border-slate-800">
              <div className="flex items-center gap-2">
                <Key className="w-3.5 h-3.5 text-purple-400" />
                <span className="text-slate-400">Execution Policy:</span>
              </div>
              <span className={`${isVerified ? 'text-emerald-400' : 'text-amber-400'} flex items-center gap-1 font-medium`}>
                {isVerified ? <><CheckCircle2 className="w-3 h-3" /> Low-Restriction Local</> : <><Lock className="w-3 h-3" /> Locked</>}
              </span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-950/80 border-t border-nova-border flex items-center justify-between">
          {isVerified ? (
            <button
              onClick={onLockSession}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-950/50 hover:bg-red-900/50 text-red-300 border border-red-900/60 text-xs font-medium"
            >
              <Lock className="w-3 h-3" />
              <span>Lock Session</span>
            </button>
          ) : (
            <button
              onClick={handleScan}
              disabled={isScanning}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-slate-950 text-xs font-semibold"
            >
              <Unlock className="w-3 h-3" />
              <span>Verify Touch ID</span>
            </button>
          )}
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
