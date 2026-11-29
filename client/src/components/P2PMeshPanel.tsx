import React, { useState, useEffect } from 'react';
import { p2pMesh, P2PState, P2PSyncSummary } from '../services/p2pMesh';
import { Radio, Copy, Check, Link2, RefreshCw, Unplug } from 'lucide-react';

export const P2PMeshPanel: React.FC = () => {
  const [state, setState] = useState<P2PState>('IDLE');
  const [summary, setSummary] = useState<P2PSyncSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [localCode, setLocalCode] = useState('');
  const [remoteCode, setRemoteCode] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return p2pMesh.subscribe((s, sum, err) => {
      setState(s);
      setSummary(sum);
      setError(err);
    });
  }, []);

  const handleHostOffer = async () => {
    const code = await p2pMesh.createOfferCode();
    setLocalCode(code);
  };

  const handleJoinOffer = async () => {
    if (!remoteCode.trim()) return;
    const answer = await p2pMesh.acceptOfferAndCreateAnswer(remoteCode);
    setLocalCode(answer);
  };

  const handleCompleteAnswer = async () => {
    if (!remoteCode.trim()) return;
    await p2pMesh.completeConnectionWithAnswer(remoteCode);
  };

  const copyCode = () => {
    if (!localCode) return;
    navigator.clipboard.writeText(localCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200/90 space-y-3.5">
      <div className="flex items-center justify-between">
        <div className="font-bold text-slate-800 flex items-center gap-2">
          <Radio className="w-4 h-4 text-indigo-600" />
          <span className="text-xs uppercase tracking-wider">Local P2P Mesh Sync (WebRTC)</span>
        </div>
        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
          state === 'CONNECTED'
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
            : 'bg-white text-slate-600 border-slate-200'
        }`}>
          {state}
        </span>
      </div>

      <p className="text-[11px] text-slate-500 leading-relaxed">
        Sync cached lessons and collaborative notes directly with a nearby peer over local Wi-Fi/hotspot without a server.
      </p>

      {error && (
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
          {error}
        </div>
      )}

      {state === 'CONNECTED' ? (
        <div className="space-y-3">
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-1">
            <div className="font-bold">Peer DataChannel Connected</div>
            {summary && (
              <div className="text-[11px] text-emerald-800">
                Received {summary.lessonsReceived} lesson(s), {summary.docsMerged} collaborative doc(s).
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => p2pMesh.sendWorkspaceSnapshot()}
              className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Push Snapshot</span>
            </button>
            <button
              onClick={() => {
                p2pMesh.disconnect();
                setLocalCode('');
                setRemoteCode('');
              }}
              className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1 transition"
            >
              <Unplug className="w-3.5 h-3.5" />
              <span>Disconnect</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex gap-2">
            <button
              onClick={handleHostOffer}
              className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>1. Create Host Offer</span>
            </button>
          </div>

          {localCode && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-600 font-semibold">
                <span>Your Session Code (Share with peer)</span>
                <button onClick={copyCode} className="text-indigo-700 flex items-center gap-1 hover:underline">
                  {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <textarea
                readOnly
                rows={2}
                value={localCode}
                className="w-full bg-white border border-slate-200 rounded-xl p-2 text-[10px] font-mono text-slate-600"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <textarea
              rows={2}
              value={remoteCode}
              onChange={e => setRemoteCode(e.target.value)}
              placeholder="Paste peer Offer or Answer code here..."
              className="w-full bg-white border border-slate-200 rounded-xl p-2.5 text-[11px] font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="flex gap-2">
              <button
                onClick={handleJoinOffer}
                disabled={!remoteCode.trim()}
                className="flex-1 py-2 bg-white hover:bg-slate-100 disabled:opacity-50 border border-slate-300 text-slate-800 rounded-xl text-xs font-semibold transition"
              >
                Accept Peer Offer
              </button>
              <button
                onClick={handleCompleteAnswer}
                disabled={!remoteCode.trim() || state !== 'WAITING_FOR_ANSWER'}
                className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold transition"
              >
                Complete Handshake
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
