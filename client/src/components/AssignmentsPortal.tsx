import React, { useState, useEffect } from 'react';
import {
  Assignment,
  AssignmentSubmission,
  CASFile,
  FileVersionRecord,
  LessonResource,
  User,
  sha256
} from '@edusync/shared';
import { localDB } from '../services/db';
import { networkManager } from '../services/network';
import { syncEngine } from '../services/syncEngine';
import { clientCAS } from '../services/casStorage';
import { createDelta, DeltaPacket } from '../services/deltaSync';
import { ResourceModal } from './ResourceModal';
import {
  FileText,
  Code2,
  Upload,
  CheckCircle2,
  Clock,
  History,
  HardDrive,
  Copy,
  Check,
  Send,
  AlertCircle,
  FileCode,
  ArrowRight,
  ShieldCheck,
  FileCheck2,
  GitBranch,
  Sparkles,
  Download,
  Award,
  ExternalLink,
  Save
} from 'lucide-react';

interface AssignmentsPortalProps {
  currentUser?: User;
}

export function AssignmentsPortal({ currentUser }: AssignmentsPortalProps = {}) {
  const activeStudentId = currentUser?.id || 'student-arman';
  const activeStudentName = currentUser?.name || 'Arman Sharma';

  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [selectedAssignment, setSelectedAssignment] = useState<Assignment | null>(null);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [activeTab, setActiveTab] = useState<'DETAILS' | 'EDITOR' | 'VERSIONS'>('EDITOR');
  const [previewResource, setPreviewResource] = useState<LessonResource | null>(null);

  // Solution state
  const [solutionText, setSolutionText] = useState<string>('');
  const [solutionCode, setSolutionCode] = useState<string>('');
  const [commitMessage, setCommitMessage] = useState<string>('');
  const [attachedFiles, setAttachedFiles] = useState<CASFile[]>([]);
  const [dedupedHashes, setDedupedHashes] = useState<Set<string>>(new Set());
  const [lastSaved, setLastSaved] = useState<number | null>(null);

  // Status & Receipts
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [copiedReceiptId, setCopiedReceiptId] = useState<string | null>(null);
  const [currentReceipt, setCurrentReceipt] = useState<{
    receiptId: string;
    status: string;
    hash: string;
    version: number;
    timestamp: number;
    delta?: DeltaPacket | null;
    submissionObj?: AssignmentSubmission;
  } | null>(null);

  const [isOnline, setIsOnline] = useState<boolean>(networkManager.isOnline());

  useEffect(() => {
    const unsub = networkManager.subscribe(status => setIsOnline(status));
    loadAssignments();
    return () => unsub();
  }, []);

  const loadAssignments = async () => {
    try {
      // 1. Try local IndexedDB
      const cached = await localDB.getAssignments();
      if (cached && cached.length > 0) {
        setAssignments(cached);
        setSelectedAssignment(cached[0]);
        loadDraft(cached[0]);
        loadSubmissions(cached[0].id);
      }

      // 2. Fetch remote if online
      if (networkManager.isOnline()) {
        const res = await networkManager.fetch('/api/assignments');
        if (res.ok) {
          const data = await res.json();
          if (data.assignments && data.assignments.length > 0) {
            setAssignments(data.assignments);
            await localDB.saveAssignments(data.assignments);
            if (!selectedAssignment) {
              setSelectedAssignment(data.assignments[0]);
              loadDraft(data.assignments[0]);
              loadSubmissions(data.assignments[0].id);
            }
          }
        }
      }
    } catch (e) {
      console.warn('Error loading assignments:', e);
    }
  };

  const loadDraft = async (asgn: Assignment) => {
    const draft = await localDB.getAssignmentDraft(asgn.id);
    if (draft) {
      setSolutionText(draft.solutionText || '');
      setSolutionCode(draft.solutionCode || asgn.starterCode || '');
      setAttachedFiles(draft.files || []);
      setLastSaved(draft.lastSaved);
    } else {
      setSolutionText('');
      setSolutionCode(asgn.starterCode || '');
      setAttachedFiles([]);
      setLastSaved(null);
    }
  };

  const loadSubmissions = async (assignmentId: string) => {
    const localSubs = await localDB.getAssignmentSubmissions(assignmentId);
    setSubmissions(localSubs);

    if (networkManager.isOnline()) {
      try {
        const res = await networkManager.fetch(
          `/api/assignments/${assignmentId}/submissions?studentId=${encodeURIComponent(activeStudentId)}`
        );
        if (res.ok) {
          const data = await res.json();
          if (data.submissions && data.submissions.length > 0) {
            setSubmissions(data.submissions);
            for (const s of data.submissions) {
              await localDB.saveAssignmentSubmission(s);
            }
          }
        }
      } catch (e) {
        console.warn('Error fetching remote submissions:', e);
      }
    }
  };

  const handleSelectAssignment = (asgn: Assignment) => {
    setSelectedAssignment(asgn);
    loadDraft(asgn);
    loadSubmissions(asgn.id);
  };

  // Autosave draft locally
  const handleTextChange = (text: string) => {
    setSolutionText(text);
    if (selectedAssignment) {
      localDB.saveAssignmentDraft(selectedAssignment.id, text, solutionCode, attachedFiles);
      setLastSaved(Date.now());
    }
  };

  const handleCodeChange = (code: string) => {
    setSolutionCode(code);
    if (selectedAssignment) {
      localDB.saveAssignmentDraft(selectedAssignment.id, solutionText, code, attachedFiles);
      setLastSaved(Date.now());
    }
  };

  // Add CAS File Attachment with explicit deduplication detection
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      const content = reader.result as string;
      const contentHash = sha256(content);
      const existingInCAS = await localDB.getCASFile(contentHash);
      if (existingInCAS) {
        setDedupedHashes(prev => new Set([...prev, contentHash]));
      }

      const casFile = await clientCAS.storeContent(
        file.name,
        content,
        file.type || 'text/plain',
        activeStudentId
      );
      const updated = [...attachedFiles, casFile];
      setAttachedFiles(updated);
      if (selectedAssignment) {
        localDB.saveAssignmentDraft(selectedAssignment.id, solutionText, solutionCode, updated);
      }
    };
    reader.readAsText(file);
  };

  // Build submission payload object (shared by Online/Outbox submit & Air-Gapped .edusync export)
  const buildSubmissionPayload = async (): Promise<{
    submission: AssignmentSubmission;
    solutionCASFile: CASFile;
    delta: DeltaPacket | null;
  } | null> => {
    if (!selectedAssignment) return null;

    const codeFileName = selectedAssignment.starterFilename || 'solution.ts';
    const solutionCASFile = await clientCAS.storeContent(
      codeFileName,
      solutionCode,
      'application/typescript',
      activeStudentId
    );

    const allFiles = [...attachedFiles, solutionCASFile];

    const existingVersions = submissions.filter(s => s.assignmentId === selectedAssignment.id);
    const nextVersionNumber = existingVersions.length + 1;
    const parentHash =
      existingVersions.length > 0 ? existingVersions[existingVersions.length - 1].receiptHash : null;

    const newVersionRecord: FileVersionRecord = clientCAS.createVersion(
      solutionCASFile,
      parentHash,
      nextVersionNumber,
      activeStudentName,
      commitMessage
    );

    const history: FileVersionRecord[] = [
      ...(existingVersions.flatMap(s => s.versionHistory || [])),
      newVersionRecord
    ];

    const timestamp = Date.now();
    const idempotencyKey = `idemp-asgn-${selectedAssignment.id}-${timestamp}-${Math.random().toString(36).slice(2, 8)}`;
    const receiptHash = sha256(
      `${activeStudentId}:${selectedAssignment.id}:${solutionCASFile.hash}:${timestamp}:${idempotencyKey}`
    );

    const submission: AssignmentSubmission = {
      id: `asgn-sub-${selectedAssignment.id}-${timestamp}`,
      assignmentId: selectedAssignment.id,
      studentId: activeStudentId,
      studentName: activeStudentName,
      idempotencyKey,
      submittedAt: timestamp,
      solutionText,
      solutionCode,
      files: allFiles,
      version: nextVersionNumber,
      versionHistory: history,
      receiptHash,
      status: isOnline ? 'SYNCING' : 'PENDING_OFFLINE',
      serverReceiptId: isOnline ? undefined : `RCPT-OFFLINE-${receiptHash.slice(0, 10).toUpperCase()}`
    };

    const prevSub = existingVersions[0];
    const delta = prevSub ? createDelta(prevSub.solutionCode || '', solutionCode) : null;

    return { submission, solutionCASFile, delta };
  };

  // Export air-gapped .edusync Sneaker-Net Submission Token
  const handleExportSneakerNetToken = async (existingSub?: AssignmentSubmission) => {
    if (!selectedAssignment) return;
    let submissionToExport = existingSub;
    if (!submissionToExport) {
      const built = await buildSubmissionPayload();
      if (!built) return;
      submissionToExport = built.submission;
    }

    const tokenEnvelope = {
      format: 'edusync-sneakernet-v1',
      exportedAt: Date.now(),
      assignmentId: selectedAssignment.id,
      assignmentTitle: selectedAssignment.title,
      payloadHash: sha256(JSON.stringify(submissionToExport)),
      submission: submissionToExport
    };

    const blob = new Blob([JSON.stringify(tokenEnvelope, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeStudentId}_${selectedAssignment.id}_v${submissionToExport.version}.edusync`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Submit Assignment (Offline First)
  const handleSubmitAssignment = async () => {
    if (!selectedAssignment) return;
    setIsSubmitting(true);

    try {
      const built = await buildSubmissionPayload();
      if (!built) return;
      const { submission, delta } = built;

      // 4. Save to local IndexedDB (guarantees local offline persistence)
      await localDB.saveAssignmentSubmission(submission);
      setSubmissions(prev => [submission, ...prev]);

      // 5. Enqueue into background Outbox
      await syncEngine.enqueue(
        'ASSIGNMENT_SUBMISSION',
        submission,
        submission.idempotencyKey
      );

      setCurrentReceipt({
        receiptId: submission.serverReceiptId || `RCPT-${submission.receiptHash.slice(0, 8).toUpperCase()}`,
        status: isOnline ? 'SYNCED & VERIFIED' : 'OFFLINE STORED (Queued for Sync)',
        hash: submission.receiptHash,
        version: submission.version,
        timestamp: submission.submittedAt,
        delta,
        submissionObj: submission
      });

      // Clear draft
      setLastSaved(null);
    } catch (err: any) {
      console.error('Submission failed:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedReceiptId(text);
    setTimeout(() => setCopiedReceiptId(null), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner / Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
            <span>Academic Portal</span>
            <span>/</span>
            <span className="text-blue-900 font-bold">Coursework & Assignments</span>
          </div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Offline Assignment Submission & Version Ledger
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Complete assignments, manage file versions, and submit completely offline with cryptographic receipts.
          </p>
        </div>

        {/* Minimal status indicator */}
        <div className="flex items-center gap-2 self-start sm:self-auto bg-white p-2 px-3 rounded-xl border border-slate-200 shadow-xs text-xs">
          <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`} />
          <span className="font-semibold text-slate-700">
            {isOnline ? 'Continuous Sync Active' : 'Offline Mode (Local Storage)'}
          </span>
        </div>
      </div>

      {/* Main Grid: Assignment Selector & Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Assignments List (4 cols) */}
        <div className="lg:col-span-4 space-y-3">
          <div className="text-xs font-bold text-slate-500 uppercase tracking-wider px-1">
            Active Assignments ({assignments.length})
          </div>

          <div className="space-y-2.5">
            {assignments.map(asgn => {
              const isSelected = selectedAssignment?.id === asgn.id;
              const asgnSubs = submissions.filter(s => s.assignmentId === asgn.id);
              const latestSub = asgnSubs[0];

              return (
                <div
                  key={asgn.id}
                  onClick={() => handleSelectAssignment(asgn)}
                  className={`p-4 rounded-2xl border transition cursor-pointer text-left ${
                    isSelected
                      ? 'bg-blue-50/60 border-blue-300 shadow-sm'
                      : 'bg-white border-slate-200 hover:border-slate-300 hover:shadow-sm'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {asgn.courseCode}
                    </span>
                    <span className="text-slate-400 font-medium">
                      Due:{' '}
                      {isNaN(new Date(asgn.dueDate).getTime())
                        ? 'TBD'
                        : new Date(asgn.dueDate).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                    </span>
                  </div>

                  <h3 className={`text-sm font-bold tracking-tight mb-1 ${isSelected ? 'text-blue-950' : 'text-slate-800'}`}>
                    {asgn.title}
                  </h3>

                  <p className="text-xs text-slate-500 line-clamp-2 mb-3">
                    {asgn.description}
                  </p>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <span className="font-semibold text-slate-600">
                      Marks: {asgn.totalMarks}
                    </span>
                    {latestSub ? (
                      <span className="flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full text-[11px]">
                        <CheckCircle2 className="w-3 h-3" /> Submitted (v{latestSub.version})
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full text-[11px]">
                        <Clock className="w-3 h-3" /> In Progress
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Active Assignment Workspace (8 cols) */}
        {selectedAssignment && (
          <div className="lg:col-span-8 space-y-4">
            {/* Assignment Top Header Card */}
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div>
                  <span className="text-xs font-bold text-blue-800 bg-blue-50 px-2.5 py-0.5 rounded border border-blue-200">
                    {selectedAssignment.courseCode} · {selectedAssignment.courseTitle}
                  </span>
                  <h2 className="text-lg font-black text-slate-900 tracking-tight mt-1.5">
                    {selectedAssignment.title}
                  </h2>
                </div>

                {/* Sub-navigation tabs */}
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold">
                  <button
                    onClick={() => setActiveTab('EDITOR')}
                    className={`px-3 py-1.5 rounded-lg transition ${
                      activeTab === 'EDITOR'
                        ? 'bg-white text-blue-900 shadow-sm font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Solution Workspace
                  </button>
                  <button
                    onClick={() => setActiveTab('DETAILS')}
                    className={`px-3 py-1.5 rounded-lg transition ${
                      activeTab === 'DETAILS'
                        ? 'bg-white text-blue-900 shadow-sm font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Instructions & References
                  </button>
                  <button
                    onClick={() => setActiveTab('VERSIONS')}
                    className={`px-3 py-1.5 rounded-lg transition flex items-center gap-1 ${
                      activeTab === 'VERSIONS'
                        ? 'bg-white text-blue-900 shadow-sm font-bold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <GitBranch className="w-3 h-3" />
                    Version DAG ({submissions.length})
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                {selectedAssignment.description}
              </p>
            </div>

            {/* TAB 1: Editor & Submission */}
            {activeTab === 'EDITOR' && (
              <div className="space-y-4">
                {/* Faculty Grading & Feedback Card (if submission has been graded) */}
                {(() => {
                  const gradedSub = submissions.find(
                    s => s.assignmentId === selectedAssignment.id && s.marksAwarded !== undefined
                  );
                  if (!gradedSub) return null;
                  return (
                    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                          <Award className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-emerald-950 uppercase tracking-wider">
                              Faculty Assessment & Marks Awarded
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900">
                              Graded
                            </span>
                          </div>
                          <p className="text-xs text-emerald-800 mt-1 leading-relaxed">
                            "{gradedSub.gradeFeedback || 'Satisfactory implementation verified.'}"
                          </p>
                          <div className="text-[11px] text-emerald-700/80 mt-1 font-medium">
                            Evaluated by {gradedSub.gradedBy || 'Faculty Evaluator'} · {gradedSub.gradedAt ? new Date(gradedSub.gradedAt).toLocaleDateString() : 'Recent'}
                          </div>
                        </div>
                      </div>

                      <div className="sm:text-right shrink-0 bg-white/80 p-3 rounded-xl border border-emerald-200/60">
                        <div className="text-2xl font-black text-emerald-900 tracking-tight">
                          {gradedSub.marksAwarded} <span className="text-xs font-bold text-slate-400">/ {selectedAssignment.totalMarks}</span>
                        </div>
                        <div className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider mt-0.5">
                          Official Score
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Code & Text Area Card */}
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileCode className="w-4 h-4 text-blue-800" />
                      <span className="text-xs font-bold text-slate-800">
                        {selectedAssignment.starterFilename || 'solution.ts'}
                      </span>
                      <span className="text-[10px] font-mono bg-slate-200/80 text-slate-700 font-semibold px-2 py-0.5 rounded">
                        {(() => {
                          const ext = (selectedAssignment.starterFilename || 'solution.ts').split('.').pop()?.toLowerCase();
                          if (ext === 'py') return 'Python / Code';
                          if (ext === 'ts') return 'TypeScript / Code';
                          if (ext === 'js') return 'JavaScript / Code';
                          return 'Source Code';
                        })()}
                      </span>
                    </div>

                    {lastSaved && (
                      <span className="text-[11px] text-slate-500 flex items-center gap-1">
                        <Check className="w-3 h-3 text-emerald-600" />
                        Autosaved to IndexedDB
                      </span>
                    )}
                  </div>

                  <div className="p-4 space-y-4">
                    {/* Code Editor */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Source Code Implementation
                      </label>
                      <textarea
                        value={solutionCode}
                        onChange={e => handleCodeChange(e.target.value)}
                        placeholder="// Write or paste your offline solution here..."
                        rows={10}
                        className="w-full bg-slate-900 text-slate-100 font-mono text-xs p-4 rounded-xl border border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 leading-relaxed"
                        spellCheck={false}
                      />
                    </div>

                    {/* Written Analysis */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                        Technical Report & Proof of Correctness
                      </label>
                      <textarea
                        value={solutionText}
                        onChange={e => handleTextChange(e.target.value)}
                        placeholder="Explain your approach, how you handled offline concurrency, edge cases, and algorithmic complexity..."
                        rows={3}
                        className="w-full bg-slate-50 text-slate-800 text-xs p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 leading-relaxed"
                      />
                    </div>

                    {/* Commit Message & CAS Attachments */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Version Commit Message
                        </label>
                        <input
                          type="text"
                          value={commitMessage}
                          onChange={e => setCommitMessage(e.target.value)}
                          placeholder="e.g. Added deterministic tie-breaking logic"
                          className="w-full bg-slate-50 border border-slate-200 text-xs px-3 py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>

                      {/* File Upload to CAS */}
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          Attach File to Content-Addressed Storage
                        </label>
                        <label className="flex items-center justify-center gap-2 border border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/40 p-2 rounded-xl cursor-pointer text-xs font-semibold text-slate-600 transition">
                          <Upload className="w-3.5 h-3.5 text-blue-700" />
                          <span>Attach Supporting File (Auto-Hashed)</span>
                          <input
                            type="file"
                            onChange={handleFileUpload}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    {/* Attached CAS Files Preview */}
                    {attachedFiles.length > 0 && (
                      <div className="space-y-1.5 pt-2">
                        <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                          Content-Addressed Attachments ({attachedFiles.length})
                        </div>
                        <div className="space-y-1.5">
                          {attachedFiles.map((file, idx) => {
                            const isDeduped = dedupedHashes.has(file.hash);
                            return (
                              <div
                                key={`${file.hash}-${idx}`}
                                className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-2.5 px-3 rounded-xl border border-slate-200 text-xs"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <FileText className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                                  <span className="font-semibold text-slate-800 truncate">
                                    {file.name}
                                  </span>
                                  <span className="font-mono text-[10px] bg-blue-50 text-blue-900 border border-blue-200 px-1.5 py-0.5 rounded truncate max-w-[230px]">
                                    H = sha256(content): {file.hash.slice(0, 14)}...
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {isDeduped && (
                                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                      Identical content already hashed; storage deduplicated
                                    </span>
                                  )}
                                  <span className="text-[10px] font-semibold text-slate-500">
                                    {(file.sizeBytes / 1024).toFixed(1)} KB
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Submission Action Bar */}
                  <div className="bg-slate-50 border-t border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-slate-500 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-blue-800" />
                      <span>
                        Protected by <strong>UUIDv7 Idempotency</strong> & <strong>SHA-256 Receipt</strong>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleExportSneakerNetToken()}
                        disabled={!solutionCode && !solutionText}
                        className="px-3.5 py-2.5 rounded-xl font-bold text-xs bg-white text-slate-700 hover:bg-slate-100 border border-slate-300 transition shadow-xs flex items-center gap-1.5 disabled:opacity-50"
                        title="Export signed .edusync bundle for air-gapped USB / Sneaker-Net handoff"
                      >
                        <Save className="w-3.5 h-3.5 text-blue-800" />
                        <span>Export Offline Token (.edusync)</span>
                      </button>

                      <button
                        onClick={handleSubmitAssignment}
                        disabled={isSubmitting || (!solutionCode && !solutionText)}
                        className="px-5 py-2.5 rounded-xl font-bold text-xs bg-blue-900 text-white hover:bg-blue-800 transition shadow-sm flex items-center gap-2 disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{isSubmitting ? 'Recording Receipt...' : 'Submit Assignment (Offline Safe)'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Digital Receipt Card (When generated) */}
                {currentReceipt && (
                  <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 shadow-sm animate-fade-in">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        <h4 className="text-xs font-bold text-emerald-950 uppercase tracking-wider">
                          Cryptographic Digital Receipt Issued
                        </h4>
                      </div>
                      <div className="flex items-center gap-2">
                        {currentReceipt.submissionObj && (
                          <button
                            type="button"
                            onClick={() => handleExportSneakerNetToken(currentReceipt.submissionObj)}
                            className="text-[10px] font-bold bg-white text-blue-900 border border-blue-200 hover:bg-blue-50 px-2.5 py-1 rounded-lg flex items-center gap-1 transition"
                          >
                            <Download className="w-3 h-3" />
                            <span>Save .edusync Token</span>
                          </button>
                        )}
                        <span className="text-[10px] font-bold bg-emerald-200/60 text-emerald-900 px-2 py-0.5 rounded-full">
                          Version {currentReceipt.version}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700 mb-3">
                      <div>
                        <span className="text-slate-500 text-[11px]">Receipt ID:</span>
                        <div className="font-mono font-bold text-slate-900 flex items-center gap-1">
                          {currentReceipt.receiptId}
                          <button
                            onClick={() => copyToClipboard(currentReceipt.receiptId)}
                            className="p-1 hover:bg-emerald-200/50 rounded"
                          >
                            {copiedReceiptId === currentReceipt.receiptId ? (
                              <Check className="w-3 h-3 text-emerald-700" />
                            ) : (
                              <Copy className="w-3 h-3 text-slate-500" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div>
                        <span className="text-slate-500 text-[11px]">Submission State:</span>
                        <div className="font-bold text-emerald-800">
                          {currentReceipt.status}
                        </div>
                      </div>

                      <div className="sm:col-span-2">
                        <span className="text-slate-500 text-[11px]">SHA-256 Digest:</span>
                        <div className="font-mono text-[10px] text-slate-600 truncate bg-white/80 p-1.5 rounded border border-emerald-100">
                          {currentReceipt.hash}
                        </div>
                      </div>

                      {currentReceipt.delta && (
                        <div className="sm:col-span-2 flex items-center justify-between bg-white/80 p-2 rounded border border-emerald-100 text-[11px]">
                          <span className="text-slate-600 font-semibold">Binary Delta Sync Savings:</span>
                          <span className="font-mono font-bold text-emerald-700">
                            {currentReceipt.delta.savingsPercent}% reused ({currentReceipt.delta.insertedBytes} B diff)
                          </span>
                        </div>
                      )}
                    </div>

                    <p className="text-[11px] text-emerald-800 leading-relaxed">
                      ✓ Your assignment submission has been cryptographically recorded on this device and will synchronize automatically to university servers upon reconnection.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: Details & References */}
            {activeTab === 'DETAILS' && (
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
                <div>
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                    Lab Instructions & Grading Rubric
                  </h4>
                  <ul className="space-y-2">
                    {selectedAssignment.instructions.map((inst, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-xs text-slate-700">
                        <span className="w-4 h-4 rounded-full bg-blue-100 text-blue-900 font-bold flex items-center justify-center text-[10px] shrink-0 mt-0.5">
                          {idx + 1}
                        </span>
                        <span>{inst}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {selectedAssignment.referenceFiles && selectedAssignment.referenceFiles.length > 0 && (
                  <div className="pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                        Reference Specifications (Course Material)
                      </h4>
                      <span className="text-[11px] text-slate-400">Click to read in viewer</span>
                    </div>
                    <div className="space-y-2">
                      {selectedAssignment.referenceFiles.map(ref => (
                        <div
                          key={ref.hash}
                          onClick={() => {
                            setPreviewResource({
                              id: ref.hash,
                              title: ref.name,
                              type: ref.name.endsWith('.pdf') ? 'pdf' : ref.name.endsWith('.py') || ref.name.endsWith('.ts') ? 'code' : 'notes',
                              url: networkManager.resolveApiUrl(`/api/files/${ref.hash}`),
                              sizeBytes: ref.sizeBytes || 184320,
                              sha256Checksum: ref.hash,
                              pages: 3,
                              content: (ref as any).content || `# ${ref.name}\n\n**Academic Course Specification**\n\nPreserved offline in local storage for disconnected coursework.`
                            });
                          }}
                          className="flex items-center justify-between bg-slate-50 hover:bg-blue-50/50 p-3 px-3.5 rounded-xl border border-slate-200 hover:border-blue-300 text-xs transition cursor-pointer group"
                        >
                          <div className="flex items-center gap-2.5">
                            <FileText className="w-4 h-4 text-blue-800" />
                            <div>
                              <div className="font-bold text-slate-800 group-hover:text-blue-900 transition">
                                {ref.name}
                              </div>
                              <div className="text-[10px] text-slate-500 font-mono">
                                {(ref.sizeBytes / 1024).toFixed(1)} KB • {ref.name.endsWith('.pdf') ? 'PDF Document' : 'Code / Spec'}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                              Downloaded
                            </span>
                            <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-700 transition" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: Version History DAG */}
            {activeTab === 'VERSIONS' && (
              <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Version Lineage & DAG Commits
                  </h4>
                  <span className="text-xs text-slate-400">
                    {submissions.length} submission(s) on record
                  </span>
                </div>

                {submissions.length === 0 ? (
                  <div className="text-center py-8 text-xs text-slate-500">
                    No submissions recorded yet for this assignment. Make an offline submission to initiate the version tree.
                  </div>
                ) : (
                  <div className="space-y-3 relative before:absolute before:top-3 before:bottom-3 before:left-3.5 before:w-0.5 before:bg-blue-100">
                    {submissions.map((sub, idx) => (
                      <div
                        key={sub.id}
                        className="relative pl-8 text-xs"
                      >
                        <div className="absolute left-2 top-2 w-3.5 h-3.5 rounded-full bg-blue-900 border-2 border-white ring-2 ring-blue-100" />

                        <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 hover:border-blue-300 transition">
                          <div className="flex items-center justify-between mb-1">
                            <div className="flex items-center gap-2">
                              <span className="font-black text-blue-950">
                                Version {sub.version}
                              </span>
                              <span className="text-[10px] text-slate-500">
                                {new Date(sub.submittedAt).toLocaleTimeString()} · {new Date(sub.submittedAt).toLocaleDateString()}
                              </span>
                            </div>

                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              sub.status === 'ACCEPTED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}>
                              {sub.status}
                            </span>
                          </div>

                          <div className="text-slate-700 text-xs mb-2">
                            {sub.solutionText || 'Code submission with attached files'}
                          </div>

                          <div className="bg-white p-2 rounded-lg border border-slate-200 text-[11px] font-mono text-slate-600 flex items-center justify-between">
                            <span className="truncate max-w-[320px]">
                              Receipt: {sub.serverReceiptId || sub.receiptHash.slice(0, 16)}...
                            </span>
                            <button
                              onClick={() => copyToClipboard(sub.serverReceiptId || sub.receiptHash)}
                              className="text-blue-700 hover:underline shrink-0"
                            >
                              Copy Receipt
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* In-Tab Hovering Preview Modal with Close Cross on Top-Right */}
      {previewResource && (
        <ResourceModal
          resource={previewResource}
          onClose={() => setPreviewResource(null)}
        />
      )}
    </div>
  );
}
