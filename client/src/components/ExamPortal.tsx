import React, { useState, useEffect, useRef } from 'react';
import { Exam, ExamQuestion, ExamSubmission, ProctorEvent, User, sha256 } from '@edusync/shared';
import { localDB } from '../services/db';
import { networkManager } from '../services/network';
import { syncEngine } from '../services/syncEngine';
import { lockdown } from '../services/lockdown';
import {
  FileCheck,
  Clock,
  ShieldAlert,
  Send,
  CheckCircle2,
  XCircle,
  Lock,
  EyeOff,
  Maximize2,
  Sparkles,
  Award,
  Code2,
  RotateCcw
} from 'lucide-react';

interface QuestionReviewItem {
  question: ExamQuestion;
  selectedAnswer: string | number | undefined;
  isMcq: boolean;
  isCorrect: boolean;
  earnedMarks: number;
}

interface PracticeEvaluation {
  mcqEarned: number;
  mcqPossible: number;
  totalPossible: number;
  correctCount: number;
  totalMcqCount: number;
  subjectiveCount: number;
  passingMarks: number;
  percentage: number;
  passed: boolean;
  reviews: QuestionReviewItem[];
}

function evaluatePracticeSubmission(
  exam: Exam,
  answers: Record<string, string | number>
): PracticeEvaluation {
  let mcqEarned = 0;
  let mcqPossible = 0;
  let correctCount = 0;
  let totalMcqCount = 0;
  let subjectiveCount = 0;

  const reviews: QuestionReviewItem[] = exam.questions.map(q => {
    const selectedAnswer = answers[q.id];
    const isMcq = q.type === 'multiple_choice' && Array.isArray(q.options);

    if (isMcq) {
      totalMcqCount += 1;
      mcqPossible += q.marks;
      const isCorrect =
        selectedAnswer !== undefined &&
        selectedAnswer !== '' &&
        q.correctOptionIndex !== undefined &&
        Number(selectedAnswer) === q.correctOptionIndex;
      const earnedMarks = isCorrect ? q.marks : 0;
      if (isCorrect) {
        correctCount += 1;
        mcqEarned += q.marks;
      }
      return { question: q, selectedAnswer, isMcq: true, isCorrect, earnedMarks };
    }

    subjectiveCount += 1;
    return { question: q, selectedAnswer, isMcq: false, isCorrect: false, earnedMarks: 0 };
  });

  const totalPossible =
    exam.totalMarks || exam.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
  const hasMcqs = totalMcqCount > 0 && mcqPossible > 0;
  const effectiveDenominator = hasMcqs ? mcqPossible : Math.max(totalPossible, 1);

  const rawPassingMarks = exam.passingMarks ?? Math.ceil(Math.max(totalPossible, 1) * 0.5);
  const passingMarks = !hasMcqs
    ? rawPassingMarks
    : subjectiveCount > 0
    ? Math.min(mcqPossible, Math.max(1, Math.round((rawPassingMarks / Math.max(totalPossible, 1)) * mcqPossible)))
    : Math.min(mcqPossible, Math.max(1, rawPassingMarks));

  const percentage = hasMcqs
    ? Math.round((mcqEarned / Math.max(effectiveDenominator, 1)) * 100)
    : 0;

  return {
    mcqEarned,
    mcqPossible,
    totalPossible,
    correctCount,
    totalMcqCount,
    subjectiveCount,
    passingMarks,
    percentage,
    passed: hasMcqs ? mcqEarned >= passingMarks : true,
    reviews
  };
}

interface ExamPortalProps {
  currentUser?: User;
}

export const ExamPortal: React.FC<ExamPortalProps> = ({ currentUser }) => {
  const [exams, setExams] = useState<Exam[]>([]);
  const [activeExam, setActiveExam] = useState<Exam | null>(null);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [timeLeft, setTimeLeft] = useState<number>(15 * 60);
  const [isExamStarted, setIsExamStarted] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submissionReceipt, setSubmissionReceipt] = useState<any | null>(null);
  const [proctorEvents, setProctorEvents] = useState<ProctorEvent[]>([]);
  const [studentName, setStudentName] = useState(currentUser?.name || 'Arman Sharma');
  const [studentId, setStudentId] = useState(currentUser?.id || 'student-arman');
  const [autosaveStatus, setAutosaveStatus] = useState<'Saved' | 'Saving...'>('Saved');

  // Lockdown & Control Seizure state
  const [isLockdownBreached, setIsLockdownBreached] = useState<boolean>(false);
  const [breachReason, setBreachReason] = useState<string>('');
  const [breachCountdown, setBreachCountdown] = useState<number>(15);
  const breachTimerRef = useRef<any>(null);

  const timerRef = useRef<any>(null);
  const activeExamRef = useRef<Exam | null>(activeExam);
  const answersRef = useRef<Record<string, any>>(answers);
  const proctorEventsRef = useRef<ProctorEvent[]>(proctorEvents);
  const timeLeftRef = useRef<number>(timeLeft);
  const isSubmittedRef = useRef<boolean>(isSubmitted);
  const studentNameRef = useRef<string>(studentName);
  const studentIdRef = useRef<string>(studentId);

  useEffect(() => { activeExamRef.current = activeExam; }, [activeExam]);
  useEffect(() => { answersRef.current = answers; }, [answers]);
  useEffect(() => { proctorEventsRef.current = proctorEvents; }, [proctorEvents]);
  useEffect(() => { timeLeftRef.current = timeLeft; }, [timeLeft]);
  useEffect(() => { isSubmittedRef.current = isSubmitted; }, [isSubmitted]);
  useEffect(() => { studentNameRef.current = studentName; }, [studentName]);
  useEffect(() => { studentIdRef.current = studentId; }, [studentId]);

  useEffect(() => {
    if (currentUser) {
      setStudentName(currentUser.name);
      setStudentId(currentUser.id);
    }
  }, [currentUser]);

  useEffect(() => {
    loadExams();
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (breachTimerRef.current) clearInterval(breachTimerRef.current);
      lockdown.releaseControl();
    };
  }, []);

  const loadExams = async () => {
    try {
      const cached = await localDB.getExams();
      if (cached.length > 0) {
        setExams(cached);
        setActiveExam(cached[0]);
      }

      if (networkManager.isOnline()) {
        const res = await networkManager.fetch('/api/exams');
        if (res.ok) {
          const data = await res.json();
          const remoteExams: Exam[] = data.exams || [];
          setExams(remoteExams);
          if (remoteExams.length > 0) {
            await localDB.saveExams(remoteExams);
            setActiveExam(prev => prev ? remoteExams.find(e => e.id === prev.id) || remoteExams[0] : remoteExams[0]);
          }
        }
      }
    } catch (e) {
      console.warn('Network fetch failed, using local offline exams:', e);
    }
  };

  const logProctorEvent = (type: ProctorEvent['type'], details: string) => {
    const timestamp = Date.now();
    const eventHash = sha256(`${timestamp}:${type}:${details}`);
    const event: ProctorEvent = { timestamp, type, details, eventHash };
    proctorEventsRef.current = [...proctorEventsRef.current, event];
    setProctorEvents(proctorEventsRef.current);
  };

  const handleStartExam = async () => {
    if (!activeExam) return;
    isSubmittedRef.current = false;
    setIsSubmitted(false);
    setSubmissionReceipt(null);

    // Check for saved draft in IndexedDB
    const savedDraft = await localDB.getExamDraft(activeExam.id);
    if (savedDraft) {
      const initialAnswers = savedDraft.answers || {};
      const initialEvents = savedDraft.proctorEvents || [];
      answersRef.current = initialAnswers;
      proctorEventsRef.current = initialEvents;
      setAnswers(initialAnswers);
      setProctorEvents(initialEvents);
    } else {
      answersRef.current = {};
      proctorEventsRef.current = [];
      setAnswers({});
      setProctorEvents([]);
    }

    const extraPercent = currentUser?.accessibility?.extraExamTimePercent || 0;
    const initialSeconds = Math.round((activeExam.durationMinutes || 15) * 60 * (1 + extraPercent / 100));
    timeLeftRef.current = initialSeconds;
    setTimeLeft(initialSeconds);
    setIsExamStarted(true);
    logProctorEvent(
      'OFFLINE_MODE_ACTIVE',
      activeExam.isPractice
        ? 'Student initiated self-paced offline practice session.'
        : 'Student initiated local offline examination session.'
    );

    // 1. Engage Full-Screen & Keyboard Hardware Seizure for Proctored Exams
    if (!activeExam.isPractice) {
      lockdown.setViolationHandler((reason: string) => {
        triggerLockdownBreach(reason);
      });
      await lockdown.seizeControl();
    }

    // 2. Start Exam Countdown Timer
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timerRef.current);
          handleSubmitExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const triggerLockdownBreach = (reason: string) => {
    setBreachReason(reason);
    setIsLockdownBreached(true);
    setBreachCountdown(15);
    logProctorEvent('TAB_BLUR', reason);

    // Audio warning buzzer
    lockdown.playAlarmSound();

    if (breachTimerRef.current) clearInterval(breachTimerRef.current);
    breachTimerRef.current = setInterval(() => {
      setBreachCountdown(prev => {
        if (prev <= 1) {
          clearInterval(breachTimerRef.current);
          // Auto-submit with violation
          handleSubmitExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleRestoreLockdown = async () => {
    if (breachTimerRef.current) clearInterval(breachTimerRef.current);
    setIsLockdownBreached(false);
    logProctorEvent('TAB_FOCUS', 'Student re-engaged full-screen kiosk mode and cleared countdown.');

    try {
      await lockdown.seizeControl();
    } catch (e) {
      console.warn('Re-lock error:', e);
    }
  };

  const handleAnswerChange = (questionId: string, value: any) => {
    const updated = { ...answersRef.current, [questionId]: value };
    answersRef.current = updated;
    setAnswers(updated);
    setAutosaveStatus('Saving...');

    if (activeExam) {
      localDB.saveExamDraft(activeExam.id, updated, proctorEventsRef.current).then(() => {
        setTimeout(() => setAutosaveStatus('Saved'), 300);
      });
    }
  };

  const handleSubmitExam = async () => {
    const currentExam = activeExamRef.current;
    if (!currentExam || isSubmittedRef.current) return;
    isSubmittedRef.current = true;

    const currentAnswers = answersRef.current;
    const currentProctorEvents = proctorEventsRef.current;
    const currentStudentId = studentIdRef.current;
    const currentStudentName = studentNameRef.current;
    const currentTimeLeft = timeLeftRef.current;

    if (timerRef.current) clearInterval(timerRef.current);
    if (breachTimerRef.current) clearInterval(breachTimerRef.current);
    setIsLockdownBreached(false);
    lockdown.releaseControl();

    const submissionId = `sub-${currentExam.id}-${Date.now()}`;
    const idempotencyKey = `idemp-${currentExam.id}-${currentStudentId}-${Date.now()}`;
    const submittedAt = Date.now();

    // Client-side SHA-256 seal
    const answersHash = sha256(JSON.stringify(currentAnswers));
    const clientSignature = sha256(`${currentStudentId}:${currentExam.id}:${answersHash}:${submittedAt}`);

    const practiceEvaluation = currentExam.isPractice
      ? evaluatePracticeSubmission(currentExam, currentAnswers)
      : null;

    const submissionPayload: ExamSubmission = {
      id: submissionId,
      examId: currentExam.id,
      studentId: currentStudentId,
      studentName: currentStudentName,
      idempotencyKey,
      startedAt: submittedAt - Math.max(0, (currentExam.durationMinutes * 60 - currentTimeLeft) * 1000),
      submittedAt,
      answers: currentAnswers,
      proctorEvents: currentProctorEvents,
      clientSignature,
      status: 'PENDING_OFFLINE',
      ...(practiceEvaluation
        ? {
            score: practiceEvaluation.mcqEarned,
            totalMarks: practiceEvaluation.totalPossible
          }
        : {}),
      integrityProof: {
        prevHash: 'LOCAL_PENDING',
        payloadHash: answersHash,
        chainHash: clientSignature
      }
    };

    // 1. Enqueue into IndexedDB Outbox and clear local draft
    await syncEngine.enqueue('EXAM_SUBMISSION', submissionPayload, idempotencyKey);
    await localDB.saveExamDraft(currentExam.id, {}, []);

    setIsSubmitted(true);
    setSubmissionReceipt({
      id: submissionId,
      idempotencyKey,
      submittedAt,
      answersCount: Object.keys(currentAnswers).length,
      proctorEventsCount: currentProctorEvents.length,
      clientSignature,
      isOnline: networkManager.isOnline(),
      isPractice: Boolean(currentExam.isPractice),
      practiceEvaluation
    });
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {!isExamStarted ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm space-y-6">
          {/* Exam & Practice Test Selector */}
          {exams.length > 1 && (
            <div className="space-y-2 pb-4 border-b border-slate-100">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Select Assessment ({exams.length} Available)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {exams.map(exam => {
                  const isSelected = activeExam?.id === exam.id;
                  return (
                    <div
                      key={exam.id}
                      onClick={() => setActiveExam(exam)}
                      className={`p-3.5 rounded-xl border cursor-pointer transition text-left flex items-start justify-between ${
                        isSelected
                          ? 'bg-blue-50/70 border-blue-400 shadow-xs'
                          : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            exam.isPractice
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}>
                            {exam.isPractice ? 'Practice Test' : 'Proctored Exam'}
                          </span>
                          <span className="text-[10px] text-slate-400 font-mono">
                            {exam.durationMinutes} mins
                          </span>
                        </div>
                        <div className="text-xs font-bold text-slate-900 line-clamp-1">
                          {exam.title}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {exam.totalMarks} Marks • {exam.questions.length} Questions
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-50 rounded-xl text-blue-900 border border-blue-200">
              <FileCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-black text-slate-900">
                {activeExam?.title || 'Distributed Systems Examination'}
              </h2>
              <p className="text-xs text-slate-500">
                {activeExam?.subject} • Duration: {activeExam?.durationMinutes} Minutes • Total Marks: {activeExam?.totalMarks}
                {(currentUser?.accessibility?.extraExamTimePercent || 0) > 0 && (
                  <span className="ml-2 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                    +{currentUser?.accessibility?.extraExamTimePercent}% Extended Time Accommodation Applied
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Student Identifiers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Student Full Name</label>
              <input
                type="text"
                value={studentName}
                onChange={e => setStudentName(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Student ID / Roll No</label>
              <input
                type="text"
                value={studentId}
                onChange={e => setStudentId(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Instructions */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Examination Instructions & Integrity Protocol
            </h4>
            <ul className="space-y-2 text-xs text-slate-600">
              {activeExam?.instructions.map((inst, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="text-blue-900 font-bold">•</span>
                  <span>{inst}</span>
                </li>
              ))}
            </ul>
          </div>

          {activeExam?.isPractice ? (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-start gap-3 text-xs text-emerald-950">
              <Sparkles className="w-5 h-5 shrink-0 mt-0.5 text-emerald-700" />
              <div className="space-y-1">
                <strong className="block font-bold">Self-Paced Practice Mode (Instant Offline Auto-Grading):</strong>
                <div>
                  No fullscreen lockdown or keyboard seizure is enforced. Upon completion, multiple-choice questions are auto-graded immediately in your browser with a full answer-key review — even while offline.
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-xs text-amber-900">
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-amber-700" />
              <div className="space-y-1">
                <strong className="block font-bold">Strict Hardware & Browser Control Seizure:</strong>
                <div>Starting this exam locks full-screen, suppresses system shortcuts (Cmd+Tab, Escape, Cmd+W, DevTools), and records all violations into the cryptographic ledger.</div>
                <div className="text-[11px] text-amber-800 font-mono pt-1">
                  🖥️ Native macOS Kiosk Helper: Run <code className="bg-amber-100 px-1 py-0.5 rounded text-amber-950 font-bold">./scripts/mac-lockdown.sh</code> for hardware-level kiosk launch.
                </div>
              </div>
            </div>
          )}

          <button
            onClick={handleStartExam}
            className={`w-full py-3 text-white font-bold rounded-xl shadow transition flex items-center justify-center gap-2 ${
              activeExam?.isPractice
                ? 'bg-emerald-700 hover:bg-emerald-600'
                : 'bg-[#1e3a8a] hover:bg-[#172554]'
            }`}
          >
            {activeExam?.isPractice ? <Sparkles className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            <span>
              {activeExam?.isPractice ? 'Start Self-Paced Practice Test' : 'Begin Secure Offline Examination'}
            </span>
          </button>
        </div>
      ) : !isSubmitted ? (
        <div className="space-y-6 relative">
          {/* Emergency Lockdown Breach Overlay */}
          {isLockdownBreached && (
            <div className="fixed inset-0 z-50 bg-slate-900/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150">
              <div className="max-w-lg w-full bg-white border-2 border-rose-500 rounded-2xl p-6 shadow-2xl text-center space-y-4">
                <div className="inline-flex p-4 rounded-full bg-rose-50 text-rose-600 border border-rose-200 animate-bounce">
                  <ShieldAlert className="w-10 h-10" />
                </div>

                <div>
                  <h3 className="text-xl font-black text-slate-900">
                    CRITICAL SECURITY LOCKDOWN BREACH
                  </h3>
                  <p className="text-xs text-rose-600 font-bold mt-1">
                    {breachReason || 'Full-screen kiosk mode was exited or window focus was lost.'}
                  </p>
                </div>

                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  <div className="text-3xl font-black font-mono text-rose-600 animate-pulse">
                    {breachCountdown}s
                  </div>
                  <p className="text-[11px] text-slate-500">
                    You must re-engage full-screen kiosk mode before the timer expires, or your exam will be auto-submitted with a tamper violation flag.
                  </p>
                </div>

                <button
                  onClick={handleRestoreLockdown}
                  className="w-full py-3 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl text-sm shadow-lg flex items-center justify-center gap-2 transition"
                >
                  <Maximize2 className="w-4 h-4" />
                  <span>Re-Seize Fullscreen Kiosk Mode Now</span>
                </button>
              </div>
            </div>
          )}

          {/* Active Exam Sticky Banner */}
          <div className="sticky top-16 z-40 bg-white/95 backdrop-blur border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl font-mono font-bold text-sm ${
                  timeLeft < 300
                    ? 'bg-rose-50 text-rose-600 border border-rose-200 animate-pulse'
                    : 'bg-slate-100 text-blue-900 border border-slate-200'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>{formatTime(timeLeft)}</span>
              </div>
              <div className="text-xs text-slate-500">
                <span className="font-bold text-slate-800">{studentName}</span> ({studentId})
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <span className="text-emerald-700 font-semibold flex items-center gap-1 font-mono">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Autosave: {autosaveStatus}</span>
              </span>

              {proctorEvents.length > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1 font-bold">
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>{proctorEvents.length} Flag{proctorEvents.length > 1 ? 's' : ''}</span>
                </span>
              )}

              <button
                onClick={handleSubmitExam}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow-sm transition flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{activeExam?.isPractice ? 'Submit Practice Test' : 'Submit Exam'}</span>
              </button>
            </div>
          </div>

          {/* Exam Questions */}
          <div className="space-y-6">
            {activeExam?.questions.map((q, idx) => (
              <div
                key={q.id}
                className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-900 border border-blue-200">
                      Question {idx + 1} ({q.marks} Marks)
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 uppercase">
                      {q.type === 'multiple_choice'
                        ? 'Multiple Choice'
                        : q.type === 'code'
                        ? 'Code Prompt'
                        : 'Short Answer'}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono">
                    ID: {q.id}
                  </span>
                </div>

                <p className="text-sm font-bold text-slate-900 leading-relaxed">
                  {q.prompt}
                </p>

                {q.type === 'multiple_choice' && q.options && (
                  <div className="space-y-2 pt-2">
                    {q.options.map((opt, optIdx) => (
                      <label
                        key={optIdx}
                        className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition text-xs ${
                          answers[q.id] === optIdx
                            ? 'bg-blue-50/70 border-blue-400 text-blue-950 font-bold'
                            : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={answers[q.id] === optIdx}
                          onChange={() => handleAnswerChange(q.id, optIdx)}
                          className="accent-blue-600"
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                )}

                {q.type === 'short_answer' && (
                  <div className="pt-2">
                    <textarea
                      rows={4}
                      value={answers[q.id] || ''}
                      onChange={e => handleAnswerChange(q.id, e.target.value)}
                      placeholder="Type your structured engineering explanation here..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 leading-relaxed font-sans"
                    />
                  </div>
                )}

                {q.type === 'code' && (
                  <div className="pt-2 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                      <Code2 className="w-3.5 h-3.5 text-blue-700" />
                      <span>Code Response Editor</span>
                    </div>
                    <textarea
                      rows={6}
                      value={answers[q.id] || ''}
                      onChange={e => handleAnswerChange(q.id, e.target.value)}
                      placeholder="// Write your algorithm, pseudocode, or implementation here..."
                      spellCheck={false}
                      className="w-full bg-slate-900 text-slate-100 border border-slate-800 rounded-xl p-3.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 leading-relaxed font-mono"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : submissionReceipt?.isPractice && submissionReceipt?.practiceEvaluation ? (
        /* Practice Test Instant Auto-Graded Results & Answer-Key Review */
        <div className="space-y-6">
          {(() => {
            const ev: PracticeEvaluation = submissionReceipt.practiceEvaluation;
            const denominator = ev.mcqPossible > 0 ? ev.mcqPossible : ev.totalPossible;
            return (
              <>
                <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-6">
                    <div className="flex items-start gap-4">
                      <div
                        className={`p-3.5 rounded-2xl border shrink-0 ${
                          ev.passed
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}
                      >
                        <Award className="w-8 h-8" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                              ev.totalMcqCount === 0
                                ? 'bg-blue-100 text-blue-900 border-blue-200'
                                : ev.passed
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                : 'bg-rose-100 text-rose-800 border-rose-200'
                            }`}
                          >
                            {ev.totalMcqCount === 0
                              ? 'SUBMITTED FOR REVIEW'
                              : ev.passed
                              ? 'PASSED'
                              : 'NEEDS REVIEW / DID NOT PASS'}
                          </span>
                          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-900 border border-blue-200">
                            {ev.totalMcqCount === 0 ? 'Self / Faculty Review' : 'Instant Offline Auto-Grade'}
                          </span>
                        </div>
                        <h2 className="text-xl sm:text-2xl font-black text-slate-900 mt-1.5">
                          {activeExam?.title} — Practice Results
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {ev.totalMcqCount > 0
                            ? `${ev.correctCount} of ${ev.totalMcqCount} MCQ${ev.totalMcqCount === 1 ? '' : 's'} answered correctly • Passing threshold: ${ev.passingMarks}/${denominator} MCQ marks`
                            : 'No auto-graded MCQs in this practice set'}
                          {ev.subjectiveCount > 0
                            ? ` • ${ev.subjectiveCount} open-ended prompt${ev.subjectiveCount === 1 ? '' : 's'} recorded for self/faculty check`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 px-6 text-center shrink-0">
                      <div className="text-3xl font-black font-mono text-blue-900">
                        {ev.totalMcqCount > 0 ? ev.mcqEarned : ev.subjectiveCount}
                        <span className="text-sm text-slate-400 font-bold">
                          {ev.totalMcqCount > 0 ? ` / ${denominator}` : ' Prompts'}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-600 mt-0.5">
                        {ev.totalMcqCount > 0 ? `${ev.percentage}% Auto-Graded Score` : 'Responses Saved'}
                      </div>
                    </div>
                  </div>

                  {/* Compact Offline Sync Receipt Strip */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 px-4 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                    <div className="text-slate-600">
                      <span className="text-slate-400">RECEIPT:</span>{' '}
                      <span className="font-bold text-blue-900">{submissionReceipt.id}</span>
                    </div>
                    <div className="text-emerald-700 font-bold">
                      {submissionReceipt.isOnline
                        ? 'Synced to Server Ledger'
                        : 'Graded & Queued Offline (Will sync on reconnect)'}
                    </div>
                  </div>

                  {/* Question-by-Question Answer-Key Review */}
                  <div className="space-y-4">
                    <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      Question-by-Question Answer Key Review
                    </h3>

                    {ev.reviews.map((item, idx) => {
                      const q = item.question;
                      return (
                        <div
                          key={q.id}
                          className={`rounded-2xl border p-5 space-y-3 ${
                            item.isMcq
                              ? item.isCorrect
                                ? 'bg-emerald-50/30 border-emerald-200'
                                : 'bg-rose-50/30 border-rose-200'
                              : 'bg-slate-50/70 border-slate-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-800">
                                Question {idx + 1}
                              </span>
                              {item.isMcq ? (
                                item.isCorrect ? (
                                  <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                                    <CheckCircle2 className="w-4 h-4" />
                                    <span>Correct (+{item.earnedMarks}/{q.marks} Marks)</span>
                                  </span>
                                ) : (
                                  <span className="text-xs font-bold text-rose-700 flex items-center gap-1">
                                    <XCircle className="w-4 h-4" />
                                    <span>
                                      {item.selectedAnswer === undefined
                                        ? `Unanswered (0/${q.marks} Marks)`
                                        : `Incorrect (0/${q.marks} Marks)`}
                                    </span>
                                  </span>
                                )
                              ) : (
                                <span className="text-xs font-bold text-blue-800">
                                  Open-Ended ({q.marks} Marks • Self/Faculty Review)
                                </span>
                              )}
                            </div>
                          </div>

                          <p className="text-sm font-bold text-slate-900 leading-relaxed">{q.prompt}</p>

                          {item.isMcq && q.options ? (
                            <div className="space-y-2">
                              {q.options.map((opt, optIdx) => {
                                const isCorrectOption = q.correctOptionIndex === optIdx;
                                const isStudentPick =
                                  item.selectedAnswer !== undefined &&
                                  Number(item.selectedAnswer) === optIdx;

                                let rowClass = 'bg-white border-slate-200 text-slate-700';
                                if (isCorrectOption) {
                                  rowClass =
                                    'bg-emerald-50 border-emerald-400 text-emerald-950 font-bold';
                                } else if (isStudentPick && !isCorrectOption) {
                                  rowClass =
                                    'bg-rose-50 border-rose-400 text-rose-950 font-semibold';
                                }

                                return (
                                  <div
                                    key={optIdx}
                                    className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${rowClass}`}
                                  >
                                    <div className="flex items-center gap-2.5">
                                      <span className="font-mono font-bold text-[11px] w-5">
                                        {String.fromCharCode(65 + optIdx)}.
                                      </span>
                                      <span>{opt}</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0 text-[10px] font-bold">
                                      {isStudentPick && (
                                        <span
                                          className={`px-2 py-0.5 rounded-full ${
                                            isCorrectOption
                                              ? 'bg-emerald-200 text-emerald-900'
                                              : 'bg-rose-200 text-rose-900'
                                          }`}
                                        >
                                          Your Answer
                                        </span>
                                      )}
                                      {isCorrectOption && (
                                        <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                                          ✓ Answer Key
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="bg-white border border-slate-200 rounded-xl p-3 text-xs text-slate-700">
                              <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">
                                Your Submitted Response
                              </div>
                              <pre className="whitespace-pre-wrap font-sans text-slate-800">
                                {item.selectedAnswer ? String(item.selectedAnswer) : 'No response entered.'}
                              </pre>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex justify-center pt-2">
                    <button
                      onClick={() => {
                        isSubmittedRef.current = false;
                        answersRef.current = {};
                        proctorEventsRef.current = [];
                        setIsExamStarted(false);
                        setIsSubmitted(false);
                        setSubmissionReceipt(null);
                        setAnswers({});
                        setProctorEvents([]);
                      }}
                      className="px-5 py-2.5 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl transition flex items-center gap-2 shadow-sm"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Return to Assessments / Retake Practice</span>
                    </button>
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      ) : (
        /* Proctored Exam Submission Receipt Screen (Strictly Receipt-Only Until Faculty Release) */
        <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm space-y-6 text-center">
          <div className="inline-flex p-4 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-200 mb-2">
            <CheckCircle2 className="w-10 h-10" />
          </div>

          <h2 className="text-2xl font-black text-slate-900">
            Examination Successfully Submitted!
          </h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Your proctored examination payload has been locally committed to IndexedDB and enqueued into the resilient sync outbox. Scores and answer keys remain locked until faculty evaluation and release.
          </p>

          {/* Cryptographic Digital Receipt Card */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 text-left max-w-xl mx-auto space-y-3 font-mono text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <span className="text-slate-500">RECEIPT NUMBER</span>
              <span className="text-blue-900 font-bold">{submissionReceipt.id}</span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <span className="text-slate-500">IDEMPOTENCY KEY</span>
              <span className="text-slate-700">{submissionReceipt.idempotencyKey}</span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <span className="text-slate-500">CLIENT INTEGRITY SIGNATURE</span>
              <span className="text-emerald-700 truncate max-w-xs">{submissionReceipt.clientSignature}</span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <span className="text-slate-500">PROCTOR INTEGRITY FLAGS</span>
              <span className="text-amber-700">{submissionReceipt.proctorEventsCount} Recorded</span>
            </div>
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <span className="text-slate-500">GRADING STATUS</span>
              <span className="text-slate-700 font-bold">Locked — Awaiting Faculty Release</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">OUTBOX SYNC STATE</span>
              <span className="text-blue-900 font-bold">
                {submissionReceipt.isOnline ? 'Synced to Server Ledger' : 'Queued Locally (Will sync automatically on reconnect)'}
              </span>
            </div>
          </div>

          <div className="flex justify-center gap-3 pt-4">
            <button
              onClick={() => {
                isSubmittedRef.current = false;
                answersRef.current = {};
                proctorEventsRef.current = [];
                setIsExamStarted(false);
                setIsSubmitted(false);
                setSubmissionReceipt(null);
                setAnswers({});
                setProctorEvents([]);
              }}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition"
            >
              Return to Assessments
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
