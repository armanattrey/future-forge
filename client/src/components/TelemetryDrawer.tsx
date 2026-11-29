import React, { useState, useEffect } from 'react';
import { syncEngine } from '../services/syncEngine';
import { networkManager } from '../services/network';
import { getStorageReport, StorageReport } from '../services/storageQuota';
import { SyncQueueItem } from '@edusync/shared';
import {
  X,
  Layers,
  ShieldCheck,
  RefreshCw,
  Search,
  CheckCircle2,
  XCircle,
  Activity,
  HardDrive,
  Wifi,
  WifiOff,
  Database,
  Cpu,
  FlaskConical,
  ChevronDown,
  ChevronRight,
  Play,
  ArrowRight
} from 'lucide-react';
import { P2PMeshPanel } from './P2PMeshPanel';

interface TelemetryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenProofs?: () => void;
}

export const TelemetryDrawer: React.FC<TelemetryDrawerProps> = ({ isOpen, onClose, onOpenProofs }) => {
  const [queue, setQueue] = useState<SyncQueueItem[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [serverHealth, setServerHealth] = useState<any>(null);
  const [merkleData, setMerkleData] = useState<any>(null);
  const [auditChain, setAuditChain] = useState<any[]>([]);
  const [searchReceiptId, setSearchReceiptId] = useState('');
  const [verificationResult, setVerificationResult] = useState<any | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(networkManager.isOnline());
  const [storageReport, setStorageReport] = useState<StorageReport | null>(null);
  const [showExperimentalLab, setShowExperimentalLab] = useState(false);

  useEffect(() => {
    const unsubNet = networkManager.subscribe(status => setIsOnline(status));
    const unsub = syncEngine.subscribe((q, s) => {
      setQueue(q);
      setIsSyncing(s);
    });

    if (isOpen) {
      fetchTelemetry();
      getStorageReport().then(setStorageReport);
    }

    return () => {
      unsubNet();
      unsub();
    };
  }, [isOpen]);

  const fetchTelemetry = async () => {
    if (!networkManager.isOnline()) return;
    try {
      const [hRes, mRes, aRes] = await Promise.all([
        networkManager.fetch('/api/health'),
        networkManager.fetch('/api/sync/merkle'),
        networkManager.fetch('/api/audit/chain')
      ]);
      if (hRes.ok) setServerHealth(await hRes.json());
      if (mRes.ok) setMerkleData(await mRes.json());
      if (aRes.ok) {
        const data = await aRes.json();
        setAuditChain(data.auditChain || []);
      }
    } catch (e) {
      // offline
    }
  };

  const handleVerifyReceipt = async (targetId?: string) => {
    const target = (targetId || searchReceiptId).trim();
    if (!target) return;

    setIsVerifying(true);
    setVerificationResult(null);

    try {
      const res = await networkManager.fetch(`/api/audit/verify/${encodeURIComponent(target)}`);
      const data = await res.json();
      setVerificationResult(data);
    } catch (err: any) {
      setVerificationResult({ verified: false, reason: err.message });
    } finally {
      setIsVerifying(false);
    }
  };

  if (!isOpen) return null;

  const pgConnected = serverHealth?.postgres?.connected ?? false;
  const redisConnected = serverHealth?.redis?.connected ?? false;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-slate-900/60 backdrop-blur-sm flex justify-end">
      <div className="w-full max-w-xl bg-white border-l border-slate-200 h-full overflow-y-auto flex flex-col shadow-2xl animate-in slide-in-from-right duration-200">
        {/* Drawer Header */}
        <div className="p-6 bg-slate-50/90 border-b border-slate-200 flex items-center justify-between sticky top-0 z-10 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-800 flex items-center justify-center shadow-xs">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">System Diagnostics & Verification</h2>
              <p className="text-xs text-slate-500 mt-0.5">Replication health and digital receipt checker</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-200/80 hover:bg-slate-300 text-slate-700 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 sm:p-8 space-y-6 sm:space-y-8 flex-1 text-xs">
          {/* Network & Cloud Node State */}
          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/90 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className={`p-3 rounded-xl ${isOnline ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                {isOnline ? <Wifi className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">
                  {isOnline ? 'Cloud Replication Active' : 'Offline Persistence Mode'}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {isOnline ? 'Automatic continuous sync with remote server' : 'All actions safely queued in local browser database'}
                </div>
              </div>
            </div>

            <span className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 ${
              isOnline ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-amber-100 text-amber-800 border border-amber-200'
            }`}>
              {isOnline ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>

          {/* Primary Synchronization Path Banner */}
          <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-blue-900 uppercase tracking-wider">
                Primary Synchronization Path
              </span>
              {onOpenProofs && (
                <button
                  onClick={onOpenProofs}
                  className="px-2.5 py-1 bg-blue-900 hover:bg-blue-800 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 transition"
                >
                  <Play className="w-3 h-3" />
                  <span>Run Evidence & Proofs</span>
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono font-bold text-blue-950">
              <span className="bg-white px-2 py-1 rounded border border-blue-200">IndexedDB</span>
              <ArrowRight className="w-3 h-3 text-blue-600" />
              <span className="bg-white px-2 py-1 rounded border border-blue-200">Transactional Outbox</span>
              <ArrowRight className="w-3 h-3 text-blue-600" />
              <span className="bg-white px-2 py-1 rounded border border-blue-200">WS / REST Gateway</span>
              <ArrowRight className="w-3 h-3 text-blue-600" />
              <span className="bg-white px-2 py-1 rounded border border-blue-200">PostgreSQL / Redis</span>
            </div>
            {storageReport && (
              <div className="text-[11px] text-slate-600 pt-1 flex items-center justify-between">
                <span>
                  Verifiable Browser Quota (<code className="font-mono">navigator.storage.estimate()</code>):
                </span>
                <span className="font-mono font-bold text-slate-900">
                  {storageReport.usedFormatted} / {storageReport.quotaFormatted}
                </span>
              </div>
            )}
          </div>

          {/* Database Layer: PostgreSQL & Redis Status */}
          <div className="space-y-3">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider px-1">
              Storage & Caching Layer
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/90 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Database className="w-4 h-4 text-blue-700" />
                    <span>PostgreSQL</span>
                  </span>
                  <span className={`w-2 h-2 rounded-full ${pgConnected ? 'bg-emerald-500' : 'bg-blue-500'}`} />
                </div>
                <div className="text-xs font-semibold text-slate-700">
                  {pgConnected ? 'Connected' : 'Durable Local Ledger'}
                </div>
                <div className="text-[11px] text-slate-400">ACID Durable Persistence</div>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/90 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Cpu className="w-4 h-4 text-blue-700" />
                    <span>Redis Cache</span>
                  </span>
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                </div>
                <div className="text-xs font-semibold text-slate-700">
                  {redisConnected ? 'Connected' : 'In-Memory Cache'}
                </div>
                <div className="text-[11px] text-slate-400">Idempotency & Deduplication</div>
              </div>
            </div>
          </div>

          {/* Outbox Queue Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <div>
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-blue-700" />
                  <span>
                    Transactional Outbox ({queue.filter(q => q.status !== 'COMPLETED').length} pending / {queue.length} total)
                  </span>
                </div>
                <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                  Backoff: t = min(30000, 1000 × 2^attempts) + rand(0, 500) ms
                </div>
              </div>
              <button
                onClick={() => syncEngine.processQueue()}
                disabled={!networkManager.isOnline() || isSyncing}
                className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shadow-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Flush Outbox</span>
              </button>
            </div>

            {queue.length === 0 ? (
              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 text-center text-xs text-slate-500 leading-relaxed">
                Outbox is clean. All offline changes are synchronized.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-48 overflow-y-auto">
                {queue.map(item => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="text-blue-900 font-bold">{item.action}</span>
                      <span className="text-slate-500 ml-2">Attempts: {item.attempts}</span>
                      <div className="text-slate-400 text-[11px] truncate max-w-xs mt-0.5">{item.idempotencyKey}</div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        item.status === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : item.status === 'IN_FLIGHT'
                          ? 'bg-blue-100 text-blue-800 border border-blue-200 animate-pulse'
                          : 'bg-amber-100 text-amber-800 border border-amber-200'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Receipt Verifier */}
          <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200/90 space-y-3.5">
            <div className="font-bold text-slate-800 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span className="text-xs uppercase tracking-wider">Verify Digital Submission Receipt</span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Paste Receipt ID (e.g. RCPT-...)"
                value={searchReceiptId}
                onChange={e => setSearchReceiptId(e.target.value)}
                className="flex-1 bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                onClick={() => handleVerifyReceipt()}
                disabled={isVerifying}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition shadow-xs"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Verify</span>
              </button>
            </div>

            {verificationResult && (
              <div
                className={`p-4 rounded-xl border text-xs font-mono space-y-2 ${
                  verificationResult.verified
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : 'bg-rose-50 border-rose-300 text-rose-900'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-xs">
                  {verificationResult.verified ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>CRYPTOGRAPHICALLY VERIFIED & REGISTERED</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 text-rose-600" />
                      <span>INVALID OR UNREGISTERED RECEIPT</span>
                    </>
                  )}
                </div>
                {verificationResult.verified && (
                  <div className="space-y-1 text-slate-700 text-[11px] pt-1">
                    <div>Block Index: #{verificationResult.blockIndex}</div>
                    <div className="truncate">Block Chain Hash: {verificationResult.chainHash}</div>
                    <div className="truncate">Payload Hash: {verificationResult.payloadHash}</div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Optional Experimental Lab / Protocol R&D (De-emphasized WebRTC P2P Mesh) */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden bg-slate-50/70">
            <button
              type="button"
              onClick={() => setShowExperimentalLab(prev => !prev)}
              className="w-full p-4 flex items-center justify-between text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 transition"
            >
              <div className="flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-slate-500" />
                <span>Experimental Lab / Protocol R&D (Optional Peer Mesh)</span>
              </div>
              {showExperimentalLab ? (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400" />
              )}
            </button>
            {showExperimentalLab && (
              <div className="p-4 pt-0 border-t border-slate-200">
                <P2PMeshPanel />
              </div>
            )}
          </div>

          {/* Recent Audit History */}
          {auditChain.length > 0 && (
            <div className="space-y-3">
              <div className="text-slate-500 text-xs uppercase font-bold tracking-wider px-1">
                Recent Audit History ({auditChain.length} Records)
              </div>
              <div className="space-y-2">
                {auditChain.slice(-4).reverse().map(b => (
                  <div
                    key={b.hash}
                    onClick={() => {
                      setSearchReceiptId(b.entityId);
                      handleVerifyReceipt(b.entityId);
                    }}
                    className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 flex items-center justify-between text-xs hover:border-blue-400 cursor-pointer transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-slate-800 font-semibold">{b.action}</span>
                      <span className="text-slate-400 text-[11px]">#{b.blockIndex}</span>
                    </div>
                    <div className="text-slate-400 font-mono text-[10px] truncate max-w-[120px]">{b.hash.slice(0, 10)}...</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
