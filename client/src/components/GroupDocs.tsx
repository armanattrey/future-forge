import React, { useState, useEffect, useRef } from 'react';
import { EduSyncCRDT, User } from '@edusync/shared';
import { localDB } from '../services/db';
import { networkManager } from '../services/network';
import { syncEngine } from '../services/syncEngine';
import {
  FileText,
  Clock,
  Check,
  RefreshCw,
  WifiOff,
  Eye,
  Send,
  ShieldCheck,
  Users,
  Zap,
  GitMerge,
  CheckCircle2
} from 'lucide-react';

const DOC_ID = 'doc-dist-sys-research';
const DOC_TITLE = 'EduSync: Collaborative Research on Disconnected Learning';
const INITIAL_CONTENT =
  'EduSync Distributed Systems Research Group.\n\nAbstract: Rural and intermittent connectivity environments face severe challenges in delivering uninterrupted education. Traditional web architectures fail immediately when TCP connection terminates.';

const BASE_SPLIT_TEXT = 'Section 4: Offline Peer Reconciliation Benchmark.';

interface GroupDocsProps {
  currentUser?: User;
}

function createBaseCRDT(authorName: string): EduSyncCRDT {
  const genesis = new EduSyncCRDT(DOC_ID, DOC_TITLE, 'Server_Genesis', INITIAL_CONTENT);
  return EduSyncCRDT.fromState(genesis.getDocument(), authorName);
}

export const GroupDocs: React.FC<GroupDocsProps> = ({ currentUser }) => {
  const authorName = currentUser?.name || 'Arman Sharma';
  const authorNameRef = useRef<string>(authorName);
  useEffect(() => {
    authorNameRef.current = authorName;
  }, [authorName]);

  const [crdt, setCrdt] = useState<EduSyncCRDT>(() => createBaseCRDT(authorName));

  const [inputText, setInputText] = useState<string>('');
  const [isOnline, setIsOnline] = useState<boolean>(networkManager.isOnline());
  const [showAttribution, setShowAttribution] = useState<boolean>(true);
  const [syncStatus, setSyncStatus] = useState<'SYNCED' | 'SAVED_LOCAL' | 'SYNCING'>('SYNCED');

  // Dual-Replica Split-Screen Simulator state (Addition A)
  const [splitMode, setSplitMode] = useState<boolean>(false);
  const [armanDraft, setArmanDraft] = useState<string>(
    ' [Arman offline: Verified Vector Clock causal ordering with O(N log N) linearization.]'
  );
  const [priyaDraft, setPriyaDraft] = useState<string>(
    ' [Priya offline: Added SHA-256 Content-Addressed Storage deduplication benchmark.]'
  );
  const [mergedDoc, setMergedDoc] = useState<EduSyncCRDT | null>(null);
  const [secVerified, setSecVerified] = useState<boolean>(false);

  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    loadLocalDocument();

    const unsubNet = networkManager.subscribe(status => {
      setIsOnline(status);
      if (status) {
        connectWebSocket();
      } else {
        setSyncStatus('SAVED_LOCAL');
      }
    });

    if (networkManager.isOnline()) {
      connectWebSocket();
    }

    return () => {
      unsubNet();
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  useEffect(() => {
    setCrdt(prev => EduSyncCRDT.fromState(prev.getDocument(), authorName));
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'SUBSCRIBE_DOC',
        documentId: DOC_ID,
        clientId: authorName
      }));
    }
  }, [authorName]);

  const loadLocalDocument = async () => {
    try {
      const cached = await localDB.getCRDTDocument(DOC_ID);
      if (cached) {
        const hasCanonicalBase = Boolean(cached.nodes?.['Server_Genesis@1']);
        const hasUserEdits = Object.values(cached.nodes || {}).some(
          (n: any) => n.client !== 'Genesis' && n.client !== 'Server_Genesis' && n.client !== 'System'
        );
        if (hasCanonicalBase || hasUserEdits) {
          setCrdt(EduSyncCRDT.fromState(cached, authorNameRef.current));
        }
      }
    } catch (e) {
      console.warn('Error reading local CRDT document:', e);
    }
  };

  const connectWebSocket = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setSyncStatus('SYNCED');
        ws.send(JSON.stringify({
          type: 'SUBSCRIBE_DOC',
          documentId: DOC_ID,
          clientId: authorNameRef.current
        }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'DOC_SNAPSHOT' && msg.documentId === DOC_ID && msg.document) {
            setCrdt(prev => {
              const next = EduSyncCRDT.fromState(prev.getDocument(), authorNameRef.current);
              next.mergeState(msg.document);
              localDB.saveCRDTDocument(next.getDocument());
              return next;
            });
          } else if (msg.type === 'REMOTE_OPS' && msg.documentId === DOC_ID) {
            setCrdt(prev => {
              const next = EduSyncCRDT.fromState(prev.getDocument(), authorNameRef.current);
              for (const op of msg.operations) {
                next.applyRemoteOperation(op);
              }
              localDB.saveCRDTDocument(next.getDocument());
              return next;
            });
          }
        } catch (err) {
          console.error('Error processing remote CRDT operation:', err);
        }
      };

      ws.onclose = () => {
        if (!networkManager.isOnline()) {
          setSyncStatus('SAVED_LOCAL');
        }
      };
    } catch (e) {
      setSyncStatus('SAVED_LOCAL');
    }
  };

  const handleAppendText = (textToAppend: string) => {
    if (!textToAppend.trim()) return;

    const nextCrdt = EduSyncCRDT.fromState(crdt.getDocument(), authorName);
    const visibleLen = nextCrdt.getVisibleNodes().length;
    const ops = nextCrdt.localInsertAtVisibleIndex(visibleLen, '\n' + textToAppend, authorName);

    setCrdt(nextCrdt);
    localDB.saveCRDTDocument(nextCrdt.getDocument());

    if (isOnline && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      setSyncStatus('SYNCING');
      wsRef.current.send(JSON.stringify({
        type: 'CRDT_OP',
        documentId: DOC_ID,
        operations: ops
      }));
      setTimeout(() => setSyncStatus('SYNCED'), 300);
    } else {
      setSyncStatus('SAVED_LOCAL');
      syncEngine.enqueue('CRDT_OP', { documentId: DOC_ID, operations: ops }, `CRDT-${Date.now()}`);
    }
  };

  // Dual-Replica Offline Reconciliation execution
  const handleReconnectAndMerge = () => {
    const genesis = new EduSyncCRDT('split-sim-doc', 'Split Sim', 'Genesis', BASE_SPLIT_TEXT);
    const baseState = genesis.getDocument();

    const crdtInstanceA = EduSyncCRDT.fromState(baseState, 'Arman Sharma');
    const crdtInstanceB = EduSyncCRDT.fromState(baseState, 'Priya Patel');

    const baseLen = BASE_SPLIT_TEXT.length;
    if (armanDraft.trim()) {
      crdtInstanceA.localInsertAtVisibleIndex(baseLen, '\n' + armanDraft.trim(), 'Arman Sharma');
    }
    if (priyaDraft.trim()) {
      crdtInstanceB.localInsertAtVisibleIndex(baseLen, '\n' + priyaDraft.trim(), 'Priya Patel');
    }

    // Commutative CRDT Merge: A.merge(B) and B.merge(A)
    crdtInstanceA.merge(crdtInstanceB);
    crdtInstanceB.merge(crdtInstanceA);

    const converged = crdtInstanceA.getText() === crdtInstanceB.getText();
    setMergedDoc(crdtInstanceA);
    setSecVerified(converged);
  };

  const visibleNodes = crdt.getVisibleNodes();
  const wordCount = crdt.getText().trim().split(/\s+/).filter(Boolean).length;

  const getAuthorStyle = (client: string) => {
    if (client === 'System' || client === 'Genesis' || client === 'Server_Genesis') {
      return 'text-slate-700';
    }
    if (client === 'Arman Sharma' || client === 'Local Author') {
      return 'bg-blue-50 text-blue-950 border-b-2 border-blue-400';
    }
    if (client === 'Priya Patel') {
      return 'bg-emerald-50 text-emerald-950 border-b-2 border-emerald-400';
    }
    if (client === 'Prof. Nishant Singh') {
      return 'bg-amber-50 text-amber-950 border-b-2 border-amber-400';
    }
    if (client === 'Prof. Deepika Bhansali') {
      return 'bg-purple-50 text-purple-950 border-b-2 border-purple-400';
    }
    return 'bg-indigo-50 text-indigo-950 border-b-2 border-indigo-400';
  };

  const getAuthorBadgeDot = (client: string) => {
    if (client === 'Arman Sharma' || client === 'Local Author') return 'bg-blue-500';
    if (client === 'Priya Patel') return 'bg-emerald-500';
    if (client === 'Prof. Nishant Singh') return 'bg-amber-500';
    if (client === 'Prof. Deepika Bhansali') return 'bg-purple-500';
    return 'bg-indigo-500';
  };

  const activeContributors = Array.from(
    new Set(
      visibleNodes
        .map(n => n.client)
        .filter(c => c !== 'System' && c !== 'Genesis' && c !== 'Server_Genesis')
    )
  );

  return (
    <div className="space-y-5">
      {/* Document Workspace Header Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center font-bold">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-slate-900">{DOC_TITLE}</h1>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-900 border border-blue-200">
                  RGA CRDT Live
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Shared Project Workspace • Causal Tree Offline Collaboration
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Dual-Replica Split Simulator Toggle (Addition A) */}
            <button
              onClick={() => {
                setSplitMode(prev => !prev);
                setMergedDoc(null);
                setSecVerified(false);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition shadow-xs ${
                splitMode
                  ? 'bg-indigo-900 text-white border-indigo-900'
                  : 'bg-indigo-50 text-indigo-900 border-indigo-200 hover:bg-indigo-100'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>⚡ Simulate Disconnected 2-Student Split</span>
            </button>

            {/* Automatic Sync Status */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              {syncStatus === 'SYNCED' && (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700 font-bold">Replicas Synced</span>
                </>
              )}
              {syncStatus === 'SAVED_LOCAL' && (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                  <span className="text-amber-800 font-bold">Saved to IndexedDB (Offline)</span>
                </>
              )}
              {syncStatus === 'SYNCING' && (
                <>
                  <RefreshCw className="w-3.5 h-3.5 text-blue-600 animate-spin" />
                  <span className="text-blue-700 font-bold">Reconciling nodes...</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Document Stats Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 text-xs text-slate-500">
          <div className="flex items-center gap-4">
            <span>{wordCount} words</span>
            <span>Revision v{crdt.getDocument().version}</span>
            <span className="flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              <span>Last updated {new Date(crdt.getDocument().lastModified).toLocaleTimeString()}</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 text-[11px] text-slate-500">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              <span>RGA Vector Clock Convergence</span>
            </div>
            <button
              onClick={() => setShowAttribution(!showAttribution)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                showAttribution
                  ? 'bg-blue-50 text-blue-900 border border-blue-200'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{showAttribution ? 'Contributor Colors: ON' : 'Contributor Colors: OFF'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ADDITION A: Dual-Replica Split-Screen Offline CRDT Simulator */}
      {splitMode && (
        <div className="bg-slate-900 text-white border border-slate-800 rounded-2xl p-6 shadow-xl space-y-5 animate-in fade-in">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-widest bg-amber-500/20 text-amber-300 border border-amber-400/30 px-2.5 py-0.5 rounded-full">
                  Dual-Replica Offline Proof
                </span>
                <span className="text-xs text-slate-400 font-mono">RGA Sequence CRDT</span>
              </div>
              <h2 className="text-base font-bold text-white mt-1">
                Disconnected Concurrent Editing & Deterministic Reconciliation
              </h2>
            </div>

            <button
              onClick={handleReconnectAndMerge}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md flex items-center gap-2 transition"
            >
              <GitMerge className="w-4 h-4" />
              <span>🔄 Reconnect & Merge Both Nodes</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Panel A: Arman Sharma Offline Node 1 */}
            <div className="bg-slate-800/70 border border-blue-500/40 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-400" />
                  <span className="text-xs font-bold text-white">Panel A: Arman Sharma (Offline Node 1)</span>
                </div>
                <span className="text-[10px] font-mono bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded">
                  DISCONNECTED
                </span>
              </div>
              <div className="text-[11px] font-mono text-slate-400 bg-slate-950/60 p-2 rounded border border-slate-800">
                Base: "{BASE_SPLIT_TEXT}"
              </div>
              <textarea
                rows={3}
                value={armanDraft}
                onChange={e => {
                  setArmanDraft(e.target.value);
                  setSecVerified(false);
                }}
                placeholder="Type Arman's independent offline edits..."
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-xs text-blue-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Panel B: Priya Patel Offline Node 2 */}
            <div className="bg-slate-800/70 border border-emerald-500/40 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  <span className="text-xs font-bold text-white">Panel B: Priya Patel (Offline Node 2)</span>
                </div>
                <span className="text-[10px] font-mono bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded">
                  DISCONNECTED
                </span>
              </div>
              <div className="text-[11px] font-mono text-slate-400 bg-slate-950/60 p-2 rounded border border-slate-800">
                Base: "{BASE_SPLIT_TEXT}"
              </div>
              <textarea
                rows={3}
                value={priyaDraft}
                onChange={e => {
                  setPriyaDraft(e.target.value);
                  setSecVerified(false);
                }}
                placeholder="Type Priya's independent offline edits..."
                className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-xs text-emerald-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Merged Result Output */}
          {mergedDoc && (
            <div className="bg-white text-slate-900 rounded-xl p-5 space-y-3 border border-emerald-300">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>
                    {secVerified
                      ? '✔ Strong Eventual Consistency Verified — Zero Silent Work Loss'
                      : 'Reconciled Output'}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded bg-blue-500" />
                    <span className="font-semibold text-slate-700">Arman Sharma</span>
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded bg-emerald-500" />
                    <span className="font-semibold text-slate-700">Priya Patel</span>
                  </span>
                </div>
              </div>

              <div className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap font-sans">
                {mergedDoc.getVisibleNodes().map(node => (
                  <span
                    key={node.id}
                    className={`rounded px-0.5 ${getAuthorStyle(node.client)}`}
                    title={`Author: ${node.client} • Lamport Clock: ${node.lamport}`}
                  >
                    {node.value}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Production Document Surface */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10 shadow-sm space-y-6 min-h-[420px]">
        {/* Document Content */}
        <div className="max-w-none text-xs sm:text-sm leading-loose font-sans text-slate-800 whitespace-pre-wrap">
          {showAttribution ? (
            visibleNodes.map(node => (
              <span
                key={node.id}
                className={`rounded px-0.5 transition-colors ${getAuthorStyle(node.client)}`}
                title={`Contributor: ${node.client} • Lamport Clock: ${node.lamport}`}
              >
                {node.value}
              </span>
            ))
          ) : (
            <span>{crdt.getText()}</span>
          )}
        </div>

        {/* Input Text Box (No Cloud Speech-to-Text Dependency) */}
        <div className="pt-6 border-t border-slate-100 space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 block uppercase tracking-wider">
              Add paragraph or collaborative insight to document:
            </label>
            <span className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>100% Offline Ready</span>
            </span>
          </div>
          <div className="flex gap-2">
            <textarea
              rows={2}
              placeholder="Type your notes or analysis here... Changes save locally in IndexedDB and sync automatically upon reconnection."
              value={inputText}
              onChange={e => setInputText(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey && inputText.trim()) {
                  e.preventDefault();
                  handleAppendText(inputText);
                  setInputText('');
                }
              }}
              className="flex-1 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 font-sans leading-relaxed"
            />
            <button
              onClick={() => {
                if (inputText.trim()) {
                  handleAppendText(inputText);
                  setInputText('');
                }
              }}
              className="px-5 bg-[#1e3a8a] hover:bg-[#172554] text-white rounded-xl text-xs font-bold shadow transition self-end py-3 flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
          <div className="text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
            <span>Press Enter to save. Persists locally in IndexedDB; synchronizes automatically when connected.</span>
            {showAttribution && (
              <div className="flex flex-wrap items-center gap-3 text-slate-600 font-medium">
                <span className="flex items-center gap-1.5">
                  <span className={`w-2.5 h-2.5 rounded ${getAuthorBadgeDot(authorName)}`}></span>
                  <span>Active Author: <strong className="text-slate-900">{authorName}</strong></span>
                </span>
                {activeContributors
                  .filter(c => c !== authorName)
                  .map(contributor => (
                    <span key={contributor} className="flex items-center gap-1.5">
                      <span className={`w-2.5 h-2.5 rounded ${getAuthorBadgeDot(contributor)}`}></span>
                      <span>{contributor}</span>
                    </span>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
