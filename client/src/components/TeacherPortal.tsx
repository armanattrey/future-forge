import React, { useState, useEffect, useRef } from 'react';
import {
  Assignment,
  AssignmentSubmission,
  Exam,
  ExamQuestion,
  ExamSubmission,
  StudentGradeRecord,
  User,
  sha256
} from '@edusync/shared';
import { localDB } from '../services/db';
import { networkManager } from '../services/network';
import {
  FileCheck2,
  FilePlus,
  Calendar,
  Clock,
  Award,
  CheckCircle2,
  Check,
  Search,
  Plus,
  Trash2,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trophy,
  Upload,
  RefreshCw,
  AlertTriangle,
  Eye,
  X,
  Download,
  BarChart3,
  ChevronUp,
  ChevronDown,
  Code2,
  ListChecks
} from 'lucide-react';

export type TeacherSubTab = 'RANKINGS' | 'ASSIGNMENTS_DESK' | 'CREATE_ASSIGNMENT' | 'EXAMS_STUDIO';

interface TeacherPortalProps {
  currentUser: User;
  initialSubTab?: TeacherSubTab;
  onNavigateTab?: (tab: string) => void;
}

export const TeacherPortal: React.FC<TeacherPortalProps> = ({
  currentUser,
  initialSubTab = 'RANKINGS'
}) => {
  const [activeSubTab, setActiveSubTab] = useState<TeacherSubTab>(initialSubTab);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [submissions, setSubmissions] = useState<AssignmentSubmission[]>([]);
  const [examSubmissions, setExamSubmissions] = useState<ExamSubmission[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [rankings, setRankings] = useState<StudentGradeRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Sync sub-tab when sidebar navigation changes
  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  // Filter & Search states
  const [rankSearchQuery, setRankSearchQuery] = useState('');
  const [selectedAssignmentFilter, setSelectedAssignmentFilter] = useState<string>('ALL');

  // Split-Pane SpeedGrader Selection
  const [selectedSubId, setSelectedSubId] = useState<string | null>(null);
  const selectedSubIdRef = useRef<string | null>(null);
  useEffect(() => {
    selectedSubIdRef.current = selectedSubId;
  }, [selectedSubId]);
  const [gradingMarks, setGradingMarks] = useState<number>(95);
  const [gradingFeedback, setGradingFeedback] = useState<string>(
    'Well structured implementation with correct edge case handling.'
  );
  const [isGrading, setIsGrading] = useState<boolean>(false);
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Exam Submission Review Modal
  const [inspectExamSub, setInspectExamSub] = useState<ExamSubmission | null>(null);
  const [examGradingScore, setExamGradingScore] = useState<number>(28);
  const [examGradingFeedback, setExamGradingFeedback] = useState<string>('Strong conceptual answers.');

  // Create Assignment Form State
  const [newAsgnTitle, setNewAsgnTitle] = useState('');
  const [newAsgnCourseCode, setNewAsgnCourseCode] = useState('CS-402');
  const [newAsgnCourseTitle, setNewAsgnCourseTitle] = useState('Distributed Systems & Cloud Computing');
  const [newAsgnDescription, setNewAsgnDescription] = useState('');
  const [newAsgnDueDate, setNewAsgnDueDate] = useState('');
  const [newAsgnTotalMarks, setNewAsgnTotalMarks] = useState(100);
  const [newAsgnStarterFilename, setNewAsgnStarterFilename] = useState('solution.py');
  const [newAsgnStarterCode, setNewAsgnStarterCode] = useState('# Implement your solution\ndef solve():\n    pass\n');
  const [newAsgnInstructions, setNewAsgnInstructions] = useState<string[]>([
    'Write clean, modular code with comments.',
    'Test locally while offline before final submission.'
  ]);
  const [newInstructionText, setNewInstructionText] = useState('');

  // Create Exam / Practice Test Form State
  const createDefaultQuestion = (index: number, type: ExamQuestion['type'] = 'multiple_choice'): ExamQuestion => {
    const uid = `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (type === 'multiple_choice') {
      return {
        id: uid,
        prompt:
          index === 1
            ? 'What mathematical property ensures CRDT operations can be applied multiple times without side effects?'
            : '',
        type: 'multiple_choice',
        options:
          index === 1
            ? ['Commutativity', 'Idempotence', 'Associativity', 'Transitivity']
            : ['', '', '', ''],
        correctOptionIndex: index === 1 ? 1 : 0,
        marks: 10
      };
    }
    return {
      id: uid,
      prompt: '',
      type,
      marks: 15
    };
  };

  const [newExamTitle, setNewExamTitle] = useState('');
  const [newExamSubject, setNewExamSubject] = useState('Distributed Systems & Web Architecture');
  const [newExamDuration, setNewExamDuration] = useState(30);
  const [newExamPassingMarks, setNewExamPassingMarks] = useState(5);
  const [passingMarksEdited, setPassingMarksEdited] = useState(false);
  const [newExamIsPractice, setNewExamIsPractice] = useState(false);
  const [newExamQuestions, setNewExamQuestions] = useState<ExamQuestion[]>(() => [
    createDefaultQuestion(1, 'multiple_choice')
  ]);

  const computedExamTotalMarks = newExamQuestions.reduce(
    (sum, q) => sum + Math.max(0, Number(q.marks) || 0),
    0
  );

  useEffect(() => {
    if (!passingMarksEdited) {
      setNewExamPassingMarks(Math.max(1, Math.ceil(computedExamTotalMarks * 0.5)));
    }
  }, [computedExamTotalMarks, passingMarksEdited]);

  useEffect(() => {
    loadAllData();
    // Poll live exam scores & submissions every 8s when online
    const interval = setInterval(() => {
      if (networkManager.isOnline()) {
        refreshLiveData();
      }
    }, 8000);
    return () => clearInterval(interval);
  }, []);

  const showNotice = (text: string, type: 'success' | 'error' = 'success') => {
    setStatusBanner({ text, type });
    setTimeout(() => setStatusBanner(null), 4000);
  };

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [localAsgns, localExams, localSubs, localExamSubs, localRankings] = await Promise.all([
        localDB.getAssignments(),
        localDB.getExams(),
        localDB.getAssignmentSubmissions(),
        localDB.getExamSubmissions(),
        localDB.getRankings()
      ]);

      if (localAsgns.length > 0) setAssignments(localAsgns);
      if (localExams.length > 0) setExams(localExams);
      if (localSubs.length > 0) {
        setSubmissions(localSubs);
        setSelectedSubId(prev => prev || localSubs[0].id);
        setGradingMarks(localSubs[0].marksAwarded ?? 95);
        setGradingFeedback(
          localSubs[0].gradeFeedback || 'Solution correctly satisfies Strong Eventual Consistency invariants.'
        );
      }
      if (localExamSubs.length > 0) setExamSubmissions(localExamSubs);
      if (localRankings.length > 0) setRankings(localRankings);

      if (networkManager.isOnline()) {
        await refreshLiveData();
      }
    } catch (e) {
      console.warn('Failed to fetch remote teacher data, using offline fallback:', e);
    } finally {
      setLoading(false);
    }
  };

  const refreshLiveData = async () => {
    try {
      const [asgnsRes, examsRes, subsRes, examSubsRes, rankRes] = await Promise.all([
        networkManager.fetch('/api/assignments'),
        networkManager.fetch('/api/exams'),
        networkManager.fetch('/api/assignments/submissions/all'),
        networkManager.fetch('/api/submissions'),
        networkManager.fetch('/api/grades/ranking')
      ]);

      if (asgnsRes.ok) {
        const d = await asgnsRes.json();
        setAssignments(d.assignments || []);
        await localDB.saveAssignments(d.assignments || []);
      }

      if (examsRes.ok) {
        const d = await examsRes.json();
        setExams(d.exams || []);
        await localDB.saveExams(d.exams || []);
      }

      if (subsRes.ok) {
        const d = await subsRes.json();
        const remoteSubs: AssignmentSubmission[] = d.submissions || [];
        setSubmissions(remoteSubs);
        await localDB.saveAssignmentSubmissions(remoteSubs);
        if (remoteSubs.length > 0) {
          const hadSelection = Boolean(selectedSubIdRef.current);
          setSelectedSubId(prev => prev || remoteSubs[0].id);
          const target = remoteSubs[0];
          if (!hadSelection) {
            setGradingMarks(target.marksAwarded ?? 95);
            setGradingFeedback(
              target.gradeFeedback || 'Solution correctly satisfies Strong Eventual Consistency invariants.'
            );
          }
        }
      }

      if (examSubsRes.ok) {
        const d = await examSubsRes.json();
        const remoteExamSubs: ExamSubmission[] = d.submissions || [];
        setExamSubmissions(remoteExamSubs);
        await localDB.saveExamSubmissions(remoteExamSubs);
      }

      if (rankRes.ok) {
        const d = await rankRes.json();
        const remoteRankings: StudentGradeRecord[] = d.rankings || [];
        setRankings(remoteRankings);
        await localDB.saveRankings(remoteRankings);
      }
    } catch {
      // Offline mode
    }
  };

  const activeSpeedGraderSub =
    submissions.find(s => s.id === selectedSubId) || submissions[0] || null;

  // Grade an assignment submission (SpeedGrader)
  const handleGradeSubmission = async () => {
    if (!activeSpeedGraderSub) return;
    setIsGrading(true);

    const updatedSub: AssignmentSubmission = {
      ...activeSpeedGraderSub,
      marksAwarded: Number(gradingMarks),
      gradeFeedback: gradingFeedback,
      gradedAt: Date.now(),
      gradedBy: currentUser.name
    };

    try {
      await localDB.gradeAssignmentSubmission(
        activeSpeedGraderSub.id,
        Number(gradingMarks),
        gradingFeedback,
        currentUser.name
      );

      if (networkManager.isOnline()) {
        await networkManager.fetch(`/api/assignments/submissions/${activeSpeedGraderSub.id}/grade`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            marksAwarded: Number(gradingMarks),
            gradeFeedback: gradingFeedback,
            gradedBy: currentUser.name
          })
        });
      }

      setSubmissions(prev =>
        prev.map(s => (s.id === activeSpeedGraderSub.id ? updatedSub : s))
      );
      showNotice(`Assigned ${gradingMarks} marks to ${activeSpeedGraderSub.studentName}.`);
      await refreshLiveData();
    } catch (err) {
      console.error('Failed to grade submission:', err);
      showNotice('Saved grade locally in IndexedDB; will sync when connected.', 'success');
    } finally {
      setIsGrading(false);
    }
  };

  // Addition D: Import Air-Gapped Sneaker-Net Submission (.edusync Token)
  const handleImportSneakerNet = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(reader.result as string);
        if (parsed.format !== 'edusync-sneakernet-v1' || !parsed.submission) {
          showNotice('Invalid .edusync submission token format.', 'error');
          return;
        }

        const expectedHash = sha256(JSON.stringify(parsed.submission));
        if (parsed.payloadHash && parsed.payloadHash !== expectedHash) {
          showNotice('Tamper alert: .edusync token SHA-256 verification failed!', 'error');
          return;
        }

        const sub: AssignmentSubmission = {
          ...parsed.submission,
          status: 'ACCEPTED'
        };

        await localDB.saveAssignmentSubmission(sub);
        if (networkManager.isOnline()) {
          await networkManager.fetch(`/api/assignments/${sub.assignmentId}/submit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(sub)
          });
        }

        await refreshLiveData();
        setSelectedSubId(sub.id);
        showNotice(`Imported air-gapped submission from ${sub.studentName} into school ledger.`);
      } catch (err: any) {
        showNotice(`Failed to parse .edusync token: ${err.message}`, 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Grade Exam Submission
  const handleGradeExamSubmission = async () => {
    if (!inspectExamSub) return;
    try {
      if (networkManager.isOnline()) {
        await networkManager.fetch(`/api/submissions/${inspectExamSub.id}/grade`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            score: Number(examGradingScore),
            gradeFeedback: examGradingFeedback,
            gradedBy: currentUser.name
          })
        });
      }

      const updatedList = examSubmissions.map(s =>
        s.id === inspectExamSub.id
          ? { ...s, score: Number(examGradingScore), gradeFeedback: examGradingFeedback, gradedBy: currentUser.name }
          : s
      );
      setExamSubmissions(updatedList);
      await localDB.saveExamSubmissions(updatedList);
      setInspectExamSub(prev =>
        prev
          ? { ...prev, score: Number(examGradingScore), gradeFeedback: examGradingFeedback, gradedBy: currentUser.name }
          : null
      );
      showNotice(`Recorded live exam score (${examGradingScore}) for ${inspectExamSub.studentName}.`);
      await refreshLiveData();
    } catch (e) {
      console.error('Exam grade error:', e);
    }
  };

  // Addition C: Human-in-the-Loop Exam Integrity Review Action
  const handleProctorDecision = async (
    sub: ExamSubmission,
    decision: 'WAIVED_FALSE_POSITIVE' | 'CONFIRMED_VIOLATION'
  ) => {
    const note =
      decision === 'WAIVED_FALSE_POSITIVE'
        ? 'Waived by faculty as benign OS/browser notification focus loss.'
        : 'Confirmed academic integrity violation after human inspection.';

    try {
      if (networkManager.isOnline()) {
        await networkManager.fetch(`/api/submissions/${sub.id}/proctor-review`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: decision,
            note,
            reviewer: currentUser.name
          })
        });
      }

      const updatedExamSubs = examSubmissions.map(item =>
        item.id === sub.id
          ? { ...item, proctorReviewStatus: decision, proctorReviewNote: note, proctorReviewedBy: currentUser.name }
          : item
      );
      setExamSubmissions(updatedExamSubs);
      await localDB.saveExamSubmissions(updatedExamSubs);
      if (inspectExamSub?.id === sub.id) {
        setInspectExamSub({
          ...inspectExamSub,
          proctorReviewStatus: decision,
          proctorReviewNote: note,
          proctorReviewedBy: currentUser.name
        });
      }
      showNotice(
        decision === 'WAIVED_FALSE_POSITIVE'
          ? `Waived focus flag for ${sub.studentName} (False Positive).`
          : `Confirmed integrity flag for ${sub.studentName}.`
      );
    } catch (err) {
      console.error('Proctor review failed:', err);
    }
  };

  // Extend assignment deadline
  const handleExtendDeadline = async (asgn: Assignment, daysToAdd: number = 3) => {
    let currentDue = new Date(asgn.dueDate);
    if (isNaN(currentDue.getTime())) currentDue = new Date();
    currentDue.setDate(currentDue.getDate() + daysToAdd);
    const newDueDateISO = currentDue.toISOString();

    try {
      await localDB.updateAssignmentDeadline(asgn.id, newDueDateISO);

      if (networkManager.isOnline()) {
        await networkManager.fetch(`/api/assignments/${asgn.id}/deadline`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dueDate: newDueDateISO })
        });
      }

      setAssignments(prev =>
        prev.map(a => (a.id === asgn.id ? { ...a, dueDate: newDueDateISO, version: a.version + 1 } : a))
      );
      showNotice(`Extended submission deadline for "${asgn.title}" by ${daysToAdd} day(s).`);
    } catch (err) {
      console.error('Failed to extend deadline:', err);
    }
  };

  // Create Assignment
  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAsgnTitle.trim()) return;

    const newAsgn: Assignment = {
      id: `asgn-${Date.now()}`,
      courseCode: newAsgnCourseCode || 'CS-402',
      courseTitle: newAsgnCourseTitle,
      title: newAsgnTitle.trim(),
      description: newAsgnDescription.trim() || 'Laboratory assignment.',
      dueDate: newAsgnDueDate
        ? new Date(newAsgnDueDate).toISOString()
        : new Date(Date.now() + 7 * 86400000).toISOString(),
      totalMarks: Number(newAsgnTotalMarks) || 100,
      instructions:
        newAsgnInstructions.length > 0 ? newAsgnInstructions : ['Submit solution with documentation.'],
      starterCode: newAsgnStarterCode,
      starterFilename: newAsgnStarterFilename || 'solution.py',
      referenceFiles: [],
      version: 1,
      checksum: sha256(newAsgnTitle + Date.now())
    };

    try {
      await localDB.saveAssignment(newAsgn);
      if (networkManager.isOnline()) {
        await networkManager.fetch('/api/assignments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newAsgn)
        });
      }

      setAssignments(prev => [newAsgn, ...prev]);
      showNotice(`Assignment "${newAsgn.title}" created and published to students.`);
      setNewAsgnTitle('');
      setNewAsgnDescription('');
      setActiveSubTab('ASSIGNMENTS_DESK');
    } catch (err) {
      console.error('Failed to create assignment:', err);
    }
  };

  // Multi-Question Exam Builder helpers
  const handleAddExamQuestion = (type: ExamQuestion['type']) => {
    setNewExamQuestions(prev => [...prev, createDefaultQuestion(prev.length + 1, type)]);
  };

  const handleRemoveExamQuestion = (index: number) => {
    setNewExamQuestions(prev => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));
  };

  const handleMoveExamQuestion = (index: number, direction: -1 | 1) => {
    setNewExamQuestions(prev => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleUpdateExamQuestion = (index: number, patch: Partial<ExamQuestion>) => {
    setNewExamQuestions(prev =>
      prev.map((q, i) => {
        if (i !== index) return q;
        const updated: ExamQuestion = { ...q, ...patch };
        if (patch.type === 'multiple_choice' && (!updated.options || updated.options.length < 2)) {
          updated.options = ['', '', '', ''];
          updated.correctOptionIndex = 0;
        } else if (patch.type && patch.type !== 'multiple_choice') {
          delete updated.options;
          delete updated.correctOptionIndex;
        }
        return updated;
      })
    );
  };

  const handleUpdateMcqOption = (qIndex: number, optIndex: number, value: string) => {
    setNewExamQuestions(prev =>
      prev.map((q, i) => {
        if (i !== qIndex) return q;
        const options = [...(q.options || [])];
        options[optIndex] = value;
        return { ...q, options };
      })
    );
  };

  const handleAddMcqOption = (qIndex: number) => {
    setNewExamQuestions(prev =>
      prev.map((q, i) => {
        if (i !== qIndex) return q;
        const options = [...(q.options || [])];
        if (options.length >= 6) return q;
        return { ...q, options: [...options, ''] };
      })
    );
  };

  const handleRemoveMcqOption = (qIndex: number, optIndex: number) => {
    setNewExamQuestions(prev =>
      prev.map((q, i) => {
        if (i !== qIndex) return q;
        const options = [...(q.options || [])];
        if (options.length <= 2) return q;
        options.splice(optIndex, 1);
        const currentCorrect = q.correctOptionIndex ?? 0;
        const nextCorrect =
          currentCorrect === optIndex
            ? 0
            : currentCorrect > optIndex
            ? currentCorrect - 1
            : currentCorrect;
        return { ...q, options, correctOptionIndex: nextCorrect };
      })
    );
  };

  // Create Exam / Practice Test
  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExamTitle.trim()) {
      showNotice('Please enter an assessment title.', 'error');
      return;
    }

    if (newExamQuestions.length === 0) {
      showNotice('Please add at least one question to the assessment.', 'error');
      return;
    }

    for (let i = 0; i < newExamQuestions.length; i++) {
      const q = newExamQuestions[i];
      if (!q.prompt.trim()) {
        showNotice(`Question ${i + 1} is missing a prompt.`, 'error');
        return;
      }
      if ((Number(q.marks) || 0) <= 0) {
        showNotice(`Question ${i + 1} must have positive marks.`, 'error');
        return;
      }
      if (q.type === 'multiple_choice') {
        const opts = (q.options || []).map(o => o.trim());
        if (opts.length < 2 || opts.some(o => !o)) {
          showNotice(`Question ${i + 1} needs at least 2 non-empty MCQ options.`, 'error');
          return;
        }
      }
    }

    const normalizedQuestions: ExamQuestion[] = newExamQuestions.map((q, idx) => ({
      id: `q${idx + 1}`,
      prompt: q.prompt.trim(),
      type: q.type,
      marks: Number(q.marks) || 1,
      ...(q.type === 'multiple_choice'
        ? {
            options: (q.options || []).map(o => o.trim()),
            correctOptionIndex: Math.min(
              Math.max(0, q.correctOptionIndex ?? 0),
              (q.options || []).length - 1
            )
          }
        : {})
    }));

    const totalMarksSum = normalizedQuestions.reduce((sum, q) => sum + q.marks, 0);
    const boundedPassing = Math.min(
      Math.max(1, Number(newExamPassingMarks) || Math.ceil(totalMarksSum * 0.5)),
      totalMarksSum
    );

    const newExam: Exam = {
      id: newExamIsPractice ? `prac-${Date.now()}` : `exam-${Date.now()}`,
      title: newExamTitle.trim(),
      subject: newExamSubject.trim() || 'Computer Science & Engineering',
      durationMinutes: Math.max(1, Number(newExamDuration) || 30),
      totalMarks: totalMarksSum,
      passingMarks: boundedPassing,
      isPractice: newExamIsPractice,
      isLocked: !newExamIsPractice,
      instructions: [
        newExamIsPractice
          ? 'Practice test: Self-paced assessment without fullscreen lockdown.'
          : 'Proctored examination: Fullscreen lockdown and anti-cheat ledger active.'
      ],
      questions: normalizedQuestions,
      createdBy: currentUser.id,
      version: 1,
      checksum: sha256(newExamTitle + Date.now())
    };

    try {
      await localDB.saveExam(newExam);
      if (networkManager.isOnline()) {
        await networkManager.fetch('/api/exams', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newExam)
        });
      }

      setExams(prev => [newExam, ...prev]);
      showNotice(
        `${newExamIsPractice ? 'Practice test' : 'Proctored exam'} "${newExam.title}" deployed (${normalizedQuestions.length} questions, ${totalMarksSum} marks).`
      );
      setNewExamTitle('');
      setPassingMarksEdited(false);
      setNewExamQuestions([createDefaultQuestion(1, 'multiple_choice')]);
    } catch (err) {
      console.error('Failed to create exam:', err);
      showNotice('Failed to publish assessment.', 'error');
    }
  };

  // CSV Gradebook Export
  const handleExportGradebookCSV = () => {
    const rowsToExport = filteredRankings.length > 0 ? filteredRankings : rankings;
    if (rowsToExport.length === 0) {
      showNotice('No gradebook records available to export.', 'error');
      return;
    }

    const csvEscape = (value: string | number | undefined) => {
      const str = value === undefined ? '' : String(value);
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const headers = [
      'Rank',
      'Student ID',
      'Student Name',
      'Email',
      'Batch',
      'Asgn 1 (CRDT /100)',
      'Asgn 2 (Merkle /100)',
      'Asgn 3 (Outbox /100)',
      'Final Exam (/30)',
      'Practice Test (/20)',
      'Total Earned',
      'Total Possible',
      'Percentage (%)',
      'Standing'
    ];

    const lines = [
      headers.map(csvEscape).join(','),
      ...rowsToExport.map(r =>
        [
          r.rank,
          r.studentId,
          r.studentName,
          r.email,
          r.batch,
          r.assignmentScores['asgn-101'] ?? '',
          r.assignmentScores['asgn-102'] ?? '',
          r.assignmentScores['asgn-103'] ?? '',
          r.examScores['exam-final-2026'] ?? '',
          r.examScores['prac-101'] ?? '',
          r.totalEarned,
          r.totalPossible,
          r.percentage,
          r.status
        ]
          .map(csvEscape)
          .join(',')
      )
    ];

    const csvContent = lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `edusync-gradebook-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showNotice(`Exported ${rowsToExport.length} student gradebook record(s) to CSV.`);
  };

  const filteredRankings = rankings.filter(
    r =>
      r.studentName.toLowerCase().includes(rankSearchQuery.toLowerCase()) ||
      r.email.toLowerCase().includes(rankSearchQuery.toLowerCase()) ||
      r.batch.toLowerCase().includes(rankSearchQuery.toLowerCase())
  );

  const filteredSubmissions = submissions.filter(s => {
    if (selectedAssignmentFilter === 'ALL') return true;
    return s.assignmentId === selectedAssignmentFilter;
  });

  const flaggedExamSubmissions = examSubmissions.filter(
    sub => (sub.proctorEvents || []).some(ev => ev.type === 'TAB_BLUR' || ev.type === 'WINDOW_HIDDEN')
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#0f172a] via-[#1e293b] to-[#1e3a8a] text-white p-6 sm:p-8 rounded-3xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6 border border-slate-800">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-widest text-blue-300 bg-blue-950/80 px-2.5 py-0.5 rounded-full border border-blue-400/30">
              Faculty Workspace
            </span>
            <span className="text-xs text-slate-400">·</span>
            <span className="text-xs text-slate-300 font-medium">
              {currentUser.department || 'Department of Computer Science & Engineering'}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Teacher SpeedGrader, Live Exam Monitor & Gradebook
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
            Review student submissions, import air-gapped `.edusync` tokens, assign rubric marks, audit exam integrity flags with human-in-the-loop safeguards, and monitor live student scores.
          </p>
        </div>

        {/* Quick KPI stats */}
        <div className="flex items-center gap-3 self-start md:self-auto shrink-0">
          <div className="bg-white/10 backdrop-blur-md p-3 px-4 rounded-2xl border border-white/10 text-center">
            <div className="text-xl font-black text-white">{submissions.length}</div>
            <div className="text-[10px] text-slate-300 uppercase tracking-wider font-semibold">
              Asgn Subs
            </div>
          </div>
          <div className="bg-white/10 backdrop-blur-md p-3 px-4 rounded-2xl border border-white/10 text-center">
            <div className="text-xl font-black text-amber-300">
              {submissions.filter(s => s.marksAwarded === undefined).length}
            </div>
            <div className="text-[10px] text-slate-300 uppercase tracking-wider font-semibold">
              Pending Grade
            </div>
          </div>
          <div className="bg-white/10 backdrop-blur-md p-3 px-4 rounded-2xl border border-white/10 text-center">
            <div className="text-xl font-black text-emerald-300">{examSubmissions.length}</div>
            <div className="text-[10px] text-slate-300 uppercase tracking-wider font-semibold">
              Live Test Scores
            </div>
          </div>
        </div>
      </div>

      {/* Faculty Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        {(currentUser.permissions?.assignments !== false || currentUser.permissions?.grading !== false) && (
          <>
            <button
              onClick={() => setActiveSubTab('RANKINGS')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
                activeSubTab === 'RANKINGS'
                  ? 'bg-blue-900 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <Trophy className="w-4 h-4" />
              <span>Class Rankings & Gradebook</span>
              <span className="text-[10px] font-mono bg-white/20 px-1.5 py-0.2 rounded-full">
                {rankings.length || 5}
              </span>
            </button>

            <button
              onClick={() => setActiveSubTab('ASSIGNMENTS_DESK')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
                activeSubTab === 'ASSIGNMENTS_DESK'
                  ? 'bg-blue-900 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <FileCheck2 className="w-4 h-4" />
              <span>Review & SpeedGrader</span>
              <span className="text-[10px] font-mono bg-white/20 px-1.5 py-0.2 rounded-full">
                {submissions.length}
              </span>
            </button>
          </>
        )}

        {currentUser.permissions?.createAssessments !== false && (
          <button
            onClick={() => setActiveSubTab('CREATE_ASSIGNMENT')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
              activeSubTab === 'CREATE_ASSIGNMENT'
                ? 'bg-blue-900 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <FilePlus className="w-4 h-4" />
            <span>Give New Assignment</span>
          </button>
        )}

        {currentUser.permissions?.exams !== false && (
          <button
            onClick={() => setActiveSubTab('EXAMS_STUDIO')}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition ${
              activeSubTab === 'EXAMS_STUDIO'
                ? 'bg-blue-900 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Shield className="w-4 h-4" />
            <span>Live Test Scores, Integrity & Exam Setup</span>
            <span className="text-[10px] font-mono bg-white/20 px-1.5 py-0.2 rounded-full">
              {examSubmissions.length}
            </span>
          </button>
        )}
      </div>

      {/* Notification Banner */}
      {statusBanner && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2 border animate-in fade-in ${
            statusBanner.type === 'error'
              ? 'bg-rose-50 border-rose-300 text-rose-900'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          <CheckCircle2
            className={`w-4 h-4 shrink-0 ${
              statusBanner.type === 'error' ? 'text-rose-600' : 'text-emerald-600'
            }`}
          />
          <span>{statusBanner.text}</span>
        </div>
      )}

      {/* ======================================================== */}
      {/* 1. STUDENT RANKINGS & GRADEBOOK TAB                     */}
      {/* ======================================================== */}
      {activeSubTab === 'RANKINGS' && (() => {
        const cohortCount = rankings.length;
        const classAvgPct =
          cohortCount > 0
            ? Number((rankings.reduce((acc, r) => acc + r.percentage, 0) / cohortCount).toFixed(1))
            : 0;
        const topPerformer = rankings[0] || null;
        const distinctionCount = rankings.filter(r => r.status === 'Distinction').length;
        const firstClassCount = rankings.filter(r => r.status === 'First Class').length;
        const passingOrLowerCount = rankings.filter(
          r => r.status === 'Passing' || r.status === 'Needs Attention'
        ).length;
        const distinctionRate = cohortCount > 0 ? Math.round((distinctionCount / cohortCount) * 100) : 0;

        const assessmentAverages = [
          {
            label: 'Asgn 1 (CRDT)',
            max: 100,
            values: rankings.map(r => r.assignmentScores['asgn-101']).filter((v): v is number => v !== undefined)
          },
          {
            label: 'Asgn 2 (Merkle)',
            max: 100,
            values: rankings.map(r => r.assignmentScores['asgn-102']).filter((v): v is number => v !== undefined)
          },
          {
            label: 'Asgn 3 (Outbox)',
            max: 100,
            values: rankings.map(r => r.assignmentScores['asgn-103']).filter((v): v is number => v !== undefined)
          },
          {
            label: 'Final Exam',
            max: 30,
            values: rankings.map(r => r.examScores['exam-final-2026']).filter((v): v is number => v !== undefined)
          },
          {
            label: 'Practice Test',
            max: 20,
            values: rankings.map(r => r.examScores['prac-101']).filter((v): v is number => v !== undefined)
          }
        ].map(item => {
          const avg =
            item.values.length > 0
              ? Number((item.values.reduce((a, b) => a + b, 0) / item.values.length).toFixed(1))
              : 0;
          const pct = Math.min(100, Math.round((avg / item.max) * 100));
          return { ...item, avg, pct };
        });

        return (
          <div className="space-y-6">
            {/* Cohort Analytics & Score Distribution Summary Panel */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-blue-900" />
                    <span>Cohort Analytics & Score Distribution</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Aggregate cohort summary and per-assessment performance breakdown across {cohortCount} students.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                    Distinction: {distinctionCount}
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-800 border border-blue-200 font-bold">
                    First Class: {firstClassCount}
                  </span>
                  {passingOrLowerCount > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold">
                      Passing / Attention: {passingOrLowerCount}
                    </span>
                  )}
                </div>
              </div>

              {/* 3 KPI Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Class Average
                  </div>
                  <div className="text-2xl font-black font-mono text-blue-900 mt-1">
                    {classAvgPct}%
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 mt-2 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(100, classAvgPct)}%` }}
                    />
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Top Performer
                  </div>
                  <div className="text-base font-black text-slate-900 mt-1 truncate">
                    {topPerformer ? topPerformer.studentName : '—'}
                  </div>
                  <div className="text-xs font-mono font-bold text-emerald-700 mt-1">
                    {topPerformer
                      ? `${topPerformer.percentage}% (${topPerformer.totalEarned}/${topPerformer.totalPossible})`
                      : 'No data'}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Distinction Rate (≥ 90%)
                  </div>
                  <div className="text-2xl font-black font-mono text-emerald-700 mt-1">
                    {distinctionRate}%
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    {distinctionCount} of {cohortCount} students at Distinction standing
                  </div>
                </div>
              </div>

              {/* Visual Assessment Performance Bars */}
              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Assessment Mean Score Breakdown
                </div>
                <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                  {assessmentAverages.map(item => (
                    <div
                      key={item.label}
                      className="p-3 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-slate-700 truncate">{item.label}</span>
                        <span className="font-mono font-bold text-blue-900">{item.pct}%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            item.pct >= 90
                              ? 'bg-emerald-500'
                              : item.pct >= 75
                              ? 'bg-blue-600'
                              : 'bg-amber-500'
                          }`}
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        Avg: {item.avg} / {item.max}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Rankings Table Card */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-amber-500" />
                    <span>Live Cohort Rankings & Complete Gradebook</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Real-time aggregate performance across assignments, practice tests, and proctored examinations.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-64">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Search student or batch..."
                      value={rankSearchQuery}
                      onChange={e => setRankSearchQuery(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <button
                    onClick={handleExportGradebookCSV}
                    className="px-3.5 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold flex items-center gap-1.5 transition shadow-xs"
                    title="Download Gradebook as CSV"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Gradebook (CSV)</span>
                  </button>
                  <button
                    onClick={refreshLiveData}
                    className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition"
                    title="Refresh live scores"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Ranking Table */}
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                      <th className="p-3.5 pl-4 text-center w-16">Rank</th>
                      <th className="p-3.5">Student Name & Email</th>
                      <th className="p-3.5 text-center">Asgn 1 (CRDT)</th>
                      <th className="p-3.5 text-center">Asgn 2 (Merkle)</th>
                      <th className="p-3.5 text-center">Asgn 3 (Outbox)</th>
                      <th className="p-3.5 text-center">Final Exam</th>
                      <th className="p-3.5 text-center">Practice Test</th>
                      <th className="p-3.5 text-center">Total Marks</th>
                      <th className="p-3.5 text-center">Percentage</th>
                      <th className="p-3.5 text-center pr-4">Standing</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRankings.map(student => {
                      const medalEmoji =
                        student.rank === 1 ? '🥇' : student.rank === 2 ? '🥈' : student.rank === 3 ? '🥉' : null;

                      return (
                        <tr key={student.studentId} className="hover:bg-slate-50/80 transition">
                          <td className="p-3.5 pl-4 text-center">
                            <div className="flex items-center justify-center">
                              {medalEmoji ? (
                                <span className="text-base">{medalEmoji}</span>
                              ) : (
                                <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-600 font-bold flex items-center justify-center text-[11px]">
                                  #{student.rank}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="p-3.5">
                            <div className="font-bold text-slate-900">{student.studentName}</div>
                            <div className="text-[11px] text-slate-400 font-mono">
                              {student.email} · {student.batch}
                            </div>
                          </td>

                          <td className="p-3.5 text-center font-mono font-bold text-slate-800">
                            {student.assignmentScores['asgn-101'] ?? '—'}
                            <span className="text-slate-400 font-normal text-[10px]"> / 100</span>
                          </td>

                          <td className="p-3.5 text-center font-mono font-bold text-slate-800">
                            {student.assignmentScores['asgn-102'] ?? '—'}
                            <span className="text-slate-400 font-normal text-[10px]"> / 100</span>
                          </td>

                          <td className="p-3.5 text-center font-mono font-bold text-slate-800">
                            {student.assignmentScores['asgn-103'] ?? '—'}
                            <span className="text-slate-400 font-normal text-[10px]"> / 100</span>
                          </td>

                          <td className="p-3.5 text-center font-mono font-bold text-slate-800">
                            {student.examScores['exam-final-2026'] ?? '—'}
                            <span className="text-slate-400 font-normal text-[10px]"> / 30</span>
                          </td>

                          <td className="p-3.5 text-center font-mono font-bold text-slate-800">
                            {student.examScores['prac-101'] ?? '—'}
                            <span className="text-slate-400 font-normal text-[10px]"> / 20</span>
                          </td>

                          <td className="p-3.5 text-center font-mono font-bold text-blue-900">
                            {student.totalEarned}
                            <span className="text-slate-400 font-normal text-[10px]"> / {student.totalPossible}</span>
                          </td>

                          <td className="p-3.5 text-center">
                            <div className="font-mono font-black text-slate-900">{student.percentage}%</div>
                            <div className="w-16 h-1.5 rounded-full bg-slate-100 mx-auto mt-1 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  student.percentage >= 90
                                    ? 'bg-emerald-500'
                                    : student.percentage >= 75
                                    ? 'bg-blue-600'
                                    : 'bg-amber-500'
                                }`}
                                style={{ width: `${Math.min(100, student.percentage)}%` }}
                              />
                            </div>
                          </td>

                          <td className="p-3.5 text-center pr-4">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                                student.status === 'Distinction'
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  : student.status === 'First Class'
                                  ? 'bg-blue-100 text-blue-800 border border-blue-200'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {student.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ======================================================== */}
      {/* 2. SPLIT-PANE SPEEDGRADER & DEADLINE MANAGER TAB         */}
      {/* ======================================================== */}
      {activeSubTab === 'ASSIGNMENTS_DESK' && (
        <div className="space-y-6">
          {/* Active Assignments Overview with Deadline Extender & Sneaker-Net Import */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-blue-900" />
                  <span>Assignment Deadlines & Air-Gapped Sneaker-Net Import</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Extend coursework submission dates or import offline `.edusync` submission tokens directly into the ledger.
                </p>
              </div>

              {/* Addition D: Import Sneaker-Net Submission Button */}
              <label className="px-4 py-2.5 bg-indigo-900 hover:bg-indigo-800 text-white rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer shadow-sm transition">
                <Upload className="w-4 h-4" />
                <span>📥 Import Sneaker-Net Submission (.edusync)</span>
                <input
                  type="file"
                  accept=".edusync,.json"
                  onChange={handleImportSneakerNet}
                  className="hidden"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {assignments.map(asgn => {
                const subCount = submissions.filter(s => s.assignmentId === asgn.id).length;
                const dueDateObj = new Date(asgn.dueDate);
                const isPast = !isNaN(dueDateObj.getTime()) && dueDateObj.getTime() < Date.now();

                return (
                  <div
                    key={asgn.id}
                    className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between space-y-3"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-bold text-blue-900">{asgn.courseCode}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            isPast ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isPast ? 'Deadline Passed' : 'Active'}
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 line-clamp-1">{asgn.title}</h4>
                      <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>
                          Due: {dueDateObj.toLocaleDateString()}{' '}
                          {dueDateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {subCount} submission(s) received
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-1 text-[11px]">
                      <span className="font-semibold text-slate-600">Extend:</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleExtendDeadline(asgn, 1)}
                          className="px-2 py-1 bg-white hover:bg-slate-200 border border-slate-300 rounded font-bold text-slate-700 transition"
                        >
                          +1d
                        </button>
                        <button
                          onClick={() => handleExtendDeadline(asgn, 3)}
                          className="px-2 py-1 bg-white hover:bg-slate-200 border border-slate-300 rounded font-bold text-slate-700 transition"
                        >
                          +3d
                        </button>
                        <button
                          onClick={() => handleExtendDeadline(asgn, 7)}
                          className="px-2 py-1 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded font-bold text-blue-900 transition"
                        >
                          +1w
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SPLIT-PANE SPEEDGRADER */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="p-4 px-6 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Award className="w-4 h-4 text-emerald-600" />
                  <span>Faculty SpeedGrader (Split-Pane Evaluation)</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Left: student source code & cryptographic receipt • Right: rubric slider, feedback & live rankings
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 font-semibold">Assignment:</span>
                <select
                  value={selectedAssignmentFilter}
                  onChange={e => setSelectedAssignmentFilter(e.target.value)}
                  className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-medium"
                >
                  <option value="ALL">All Assignments ({submissions.length})</option>
                  {assignments.map(a => (
                    <option key={a.id} value={a.id}>
                      {a.courseCode} — {a.title.slice(0, 32)}...
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Horizontal Student Submission Strip */}
            <div className="p-3 px-6 bg-slate-50/50 border-b border-slate-200 flex gap-2 overflow-x-auto">
              {filteredSubmissions.length === 0 ? (
                <div className="text-xs text-slate-400 py-1">
                  No submissions found for this filter.
                </div>
              ) : (
                filteredSubmissions.map(sub => {
                  const isActive = activeSpeedGraderSub?.id === sub.id;
                  const isGraded = sub.marksAwarded !== undefined;
                  return (
                    <button
                      key={sub.id}
                      onClick={() => {
                        setSelectedSubId(sub.id);
                        setGradingMarks(sub.marksAwarded ?? 95);
                        setGradingFeedback(
                          sub.gradeFeedback || 'Solution correctly satisfies distributed invariants.'
                        );
                      }}
                      className={`px-3.5 py-2 rounded-xl border text-left shrink-0 transition flex items-center gap-2.5 ${
                        isActive
                          ? 'bg-blue-900 text-white border-blue-900 shadow-xs'
                          : 'bg-white text-slate-800 border-slate-200 hover:border-blue-300'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold">{sub.studentName}</div>
                        <div className={`text-[10px] ${isActive ? 'text-blue-200' : 'text-slate-400'}`}>
                          {sub.assignmentId}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isGraded
                            ? isActive
                              ? 'bg-emerald-400/20 text-emerald-200'
                              : 'bg-emerald-100 text-emerald-800'
                            : isActive
                            ? 'bg-amber-400/20 text-amber-200'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {isGraded ? `${sub.marksAwarded}/100` : 'Pending'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {activeSpeedGraderSub ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
                {/* LEFT PANE: Student Code, Technical Report, CAS Hashes & Receipt (7 cols) */}
                <div className="lg:col-span-7 p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-black text-slate-900">
                        {activeSpeedGraderSub.studentName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {assignments.find(a => a.id === activeSpeedGraderSub.assignmentId)?.title ||
                          activeSpeedGraderSub.assignmentId}{' '}
                        · Version {activeSpeedGraderSub.version}
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] font-mono bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-1 rounded-lg font-bold">
                        Receipt: {activeSpeedGraderSub.serverReceiptId || activeSpeedGraderSub.receiptHash.slice(0, 14)}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                      Submitted Source Code
                    </label>
                    <pre className="bg-slate-900 text-slate-100 font-mono text-xs p-4 rounded-xl overflow-x-auto max-h-72 leading-relaxed border border-slate-800">
                      {activeSpeedGraderSub.solutionCode || '// No source code attached'}
                    </pre>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                      Student Written Analysis
                    </label>
                    <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs text-slate-800 leading-relaxed">
                      {activeSpeedGraderSub.solutionText || 'No written explanation submitted.'}
                    </div>
                  </div>

                  {activeSpeedGraderSub.files && activeSpeedGraderSub.files.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                        Content-Addressed Storage (CAS) Artifacts
                      </div>
                      {activeSpeedGraderSub.files.map((f, i) => (
                        <div
                          key={i}
                          className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-xs"
                        >
                          <span className="font-semibold text-slate-800">{f.name}</span>
                          <span className="font-mono text-[10px] text-blue-900">
                            H = sha256: {f.hash.slice(0, 20)}...
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* RIGHT PANE: Rubric Scoring Slider, Feedback & Live Rankings Snapshot (5 cols) */}
                <div className="lg:col-span-5 p-6 space-y-6 bg-slate-50/40">
                  <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                        Rubric Scoring
                      </span>
                      <span className="text-2xl font-black text-blue-900 font-mono">
                        {gradingMarks} <span className="text-xs text-slate-400 font-normal">/ 100</span>
                      </span>
                    </div>

                    {/* Interactive Rubric Slider */}
                    <div className="space-y-2">
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={gradingMarks}
                        onChange={e => setGradingMarks(Number(e.target.value))}
                        className="w-full accent-blue-900 cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] font-mono text-slate-400">
                        <span>0 (Incomplete)</span>
                        <span>50 (Pass)</span>
                        <span>75 (Merit)</span>
                        <span>100 (Full)</span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Exact Marks Override
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={gradingMarks}
                        onChange={e => setGradingMarks(Math.min(100, Math.max(0, Number(e.target.value))))}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Instructor Feedback & Remarks
                      </label>
                      <textarea
                        rows={3}
                        value={gradingFeedback}
                        onChange={e => setGradingFeedback(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <button
                      onClick={handleGradeSubmission}
                      disabled={isGrading}
                      className="w-full py-2.5 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-xl text-xs shadow-sm flex items-center justify-center gap-2 transition"
                    >
                      <Check className="w-4 h-4" />
                      <span>{isGrading ? 'Recording Grade...' : 'Record & Publish Grade'}</span>
                    </button>
                  </div>

                  {/* Live Cohort Rankings Snapshot inside SpeedGrader */}
                  <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5 text-amber-500" />
                      <span>Live Cohort Standings</span>
                    </div>
                    <div className="space-y-1.5">
                      {rankings.slice(0, 5).map(r => (
                        <div
                          key={r.studentId}
                          className="flex items-center justify-between text-xs py-1.5 px-2.5 rounded-lg bg-slate-50 border border-slate-100"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-black text-blue-900 w-5">#{r.rank}</span>
                            <span className="font-semibold text-slate-800">{r.studentName}</span>
                          </div>
                          <span className="font-mono font-bold text-emerald-700">{r.percentage}%</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-10 text-center text-xs text-slate-400">
                No student submissions available yet.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 3. GIVE NEW ASSIGNMENT TAB                              */}
      {/* ======================================================== */}
      {activeSubTab === 'CREATE_ASSIGNMENT' && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 max-w-3xl mx-auto space-y-6">
          <div>
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <FilePlus className="w-5 h-5 text-blue-900" />
              <span>Create New Coursework Assignment</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Publish lab coursework for offline student development with starter code and grading rubrics.
            </p>
          </div>

          <form onSubmit={handleCreateAssignment} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Course Code</label>
                <input
                  type="text"
                  value={newAsgnCourseCode}
                  onChange={e => setNewAsgnCourseCode(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Total Marks</label>
                <input
                  type="number"
                  value={newAsgnTotalMarks}
                  onChange={e => setNewAsgnTotalMarks(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Assignment Title</label>
              <input
                type="text"
                value={newAsgnTitle}
                onChange={e => setNewAsgnTitle(e.target.value)}
                placeholder="e.g. Assignment 4: Paxos Consensus State Machine"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold"
                required
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Description & Objective</label>
              <textarea
                value={newAsgnDescription}
                onChange={e => setNewAsgnDescription(e.target.value)}
                rows={3}
                placeholder="Explain the algorithmic problem and expected convergence guarantees..."
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-slate-900"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Submission Due Date & Time</label>
                <input
                  type="datetime-local"
                  value={newAsgnDueDate}
                  onChange={e => setNewAsgnDueDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Starter Filename</label>
                <input
                  type="text"
                  value={newAsgnStarterFilename}
                  onChange={e => setNewAsgnStarterFilename(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Starter Code Template</label>
              <textarea
                value={newAsgnStarterCode}
                onChange={e => setNewAsgnStarterCode(e.target.value)}
                rows={5}
                className="w-full bg-slate-900 text-slate-100 font-mono text-xs p-3 rounded-xl border border-slate-800"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Rubric Instructions</label>
              <div className="space-y-1.5 mb-2">
                {newAsgnInstructions.map((inst, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between bg-slate-50 p-2 rounded-lg border border-slate-200"
                  >
                    <span className="text-slate-700">
                      {idx + 1}. {inst}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNewAsgnInstructions(prev => prev.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newInstructionText}
                  onChange={e => setNewInstructionText(e.target.value)}
                  placeholder="Add specific test case requirement..."
                  className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-900"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newInstructionText.trim()) {
                      setNewAsgnInstructions(prev => [...prev, newInstructionText.trim()]);
                      setNewInstructionText('');
                    }
                  }}
                  className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl font-bold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex justify-end">
              <button
                type="submit"
                className="px-6 py-2.5 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-xl shadow-sm transition flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>Publish Assignment</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ======================================================== */}
      {/* 4. LIVE TEST SCORES, INTEGRITY REVIEW & EXAM STUDIO      */}
      {/* ======================================================== */}
      {activeSubTab === 'EXAMS_STUDIO' && (
        <div className="space-y-6">
          {/* LIVE SCORES OF ALL STUDENTS TABLE (Fixes Image 4) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Award className="w-5 h-5 text-blue-900" />
                  <span>Live Student Exam & Practice Test Scores ({examSubmissions.length} Submissions)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Real-time view of all student exam attempts, auto-calculated MCQ scores, and short-answer grading.
                </p>
              </div>

              <button
                onClick={refreshLiveData}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh Live Scores</span>
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider text-[11px]">
                    <th className="p-3.5">Student</th>
                    <th className="p-3.5">Assessment & Type</th>
                    <th className="p-3.5 text-center">Submitted At</th>
                    <th className="p-3.5 text-center">Live Score</th>
                    <th className="p-3.5 text-center">Proctor Integrity</th>
                    <th className="p-3.5 text-right pr-4">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {examSubmissions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        No exam or practice submissions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    examSubmissions.map(sub => {
                      const examObj = exams.find(e => e.id === sub.examId);
                      const suspicious = (sub.proctorEvents || []).filter(
                        ev => ev.type === 'TAB_BLUR' || ev.type === 'WINDOW_HIDDEN'
                      );
                      const maxMarks = sub.totalMarks || examObj?.totalMarks || 30;

                      return (
                        <tr key={sub.id} className="hover:bg-slate-50/80 transition">
                          <td className="p-3.5">
                            <div className="font-bold text-slate-900">{sub.studentName}</div>
                            <div className="text-[10px] font-mono text-slate-400">{sub.studentId}</div>
                          </td>
                          <td className="p-3.5">
                            <div className="font-semibold text-slate-800 line-clamp-1">
                              {examObj?.title || sub.examId}
                            </div>
                            <span
                              className={`inline-block mt-0.5 text-[10px] font-bold px-2 py-0.2 rounded-full ${
                                examObj?.isPractice
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-blue-100 text-blue-900'
                              }`}
                            >
                              {examObj?.isPractice ? 'Practice Test' : 'Proctored Exam'}
                            </span>
                          </td>
                          <td className="p-3.5 text-center font-mono text-[11px] text-slate-500">
                            {new Date(sub.submittedAt).toLocaleDateString()}{' '}
                            {new Date(sub.submittedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className="p-3.5 text-center">
                            <span className="font-mono font-black text-sm text-blue-900">
                              {sub.score ?? 0}
                            </span>
                            <span className="text-[11px] text-slate-400 font-mono"> / {maxMarks}</span>
                          </td>
                          <td className="p-3.5 text-center">
                            {suspicious.length === 0 ? (
                              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                Clean (0 flags)
                              </span>
                            ) : sub.proctorReviewStatus === 'WAIVED_FALSE_POSITIVE' ? (
                              <span className="px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold">
                                Waived (False Positive)
                              </span>
                            ) : sub.proctorReviewStatus === 'CONFIRMED_VIOLATION' ? (
                              <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                                Violation Confirmed
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                                {suspicious.length} Focus Event(s) — Review
                              </span>
                            )}
                          </td>
                          <td className="p-3.5 text-right pr-4">
                            <button
                              onClick={() => {
                                setInspectExamSub(sub);
                                setExamGradingScore(sub.score ?? 0);
                                setExamGradingFeedback(sub.gradeFeedback || '');
                              }}
                              className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold rounded-lg text-[11px] inline-flex items-center gap-1 transition"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Inspect & Grade</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* ADDITION C: Human-in-the-Loop Exam Integrity Review Desk */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                  <span>Exam Integrity Review (Human-in-the-Loop Safeguards)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Automated browser focus telemetry never auto-penalizes students. Faculty review incidents alongside privacy-preserving metadata to distinguish OS notifications from violations.
                </p>
              </div>
              <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-blue-50 text-blue-900 border border-blue-200">
                No Webcam/Mic Surveillance • Privacy Preserved
              </span>
            </div>

            {flaggedExamSubmissions.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                No focus-loss or tab-switch events pending human review.
              </div>
            ) : (
              <div className="space-y-3">
                {flaggedExamSubmissions.map(sub => {
                  const suspicious = (sub.proctorEvents || []).filter(
                    ev => ev.type === 'TAB_BLUR' || ev.type === 'WINDOW_HIDDEN'
                  );

                  return (
                    <div
                      key={sub.id}
                      className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold text-slate-900">{sub.studentName}</span>
                          <span className="text-xs text-slate-400 ml-2 font-mono">{sub.examId}</span>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                            sub.proctorReviewStatus === 'WAIVED_FALSE_POSITIVE'
                              ? 'bg-emerald-100 text-emerald-800'
                              : sub.proctorReviewStatus === 'CONFIRMED_VIOLATION'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {sub.proctorReviewStatus === 'WAIVED_FALSE_POSITIVE'
                            ? 'Waived as False Positive'
                            : sub.proctorReviewStatus === 'CONFIRMED_VIOLATION'
                            ? 'Confirmed Violation'
                            : 'Awaiting Faculty Review'}
                        </span>
                      </div>

                      {/* Incident Timeline */}
                      <div className="bg-white rounded-lg border border-slate-200 p-3 space-y-1.5 text-xs">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Incident Timeline ({suspicious.length} Event{suspicious.length === 1 ? '' : 's'})
                        </div>
                        {suspicious.map((ev, idx) => (
                          <div key={idx} className="flex items-center gap-2 text-slate-700 font-mono text-[11px]">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                            <span className="font-bold text-slate-900">
                              {new Date(ev.timestamp).toLocaleTimeString()}
                            </span>
                            <span>—</span>
                            <span>{ev.details || ev.type}</span>
                          </div>
                        ))}
                      </div>

                      {/* Two Faculty Review Action Buttons */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          onClick={() => handleProctorDecision(sub, 'WAIVED_FALSE_POSITIVE')}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition shadow-xs"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>🛡️ Waive as False Positive (e.g., OS Notification)</span>
                        </button>
                        <button
                          onClick={() => handleProctorDecision(sub, 'CONFIRMED_VIOLATION')}
                          className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 transition shadow-xs"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>⚠️ Confirm Violation</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Exam & Practice Test Creator Form */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Shield className="w-5 h-5 text-blue-900" />
                <span>Create Exam or Practice Assessment</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure proctored examinations or self-paced practice tests for students.
              </p>
            </div>

            <form onSubmit={handleCreateExam} className="space-y-4 text-xs">
              <div className="bg-slate-100 p-1.5 rounded-xl flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNewExamIsPractice(false)}
                  className={`flex-1 py-2 rounded-lg font-bold text-xs transition flex items-center justify-center gap-1.5 ${
                    !newExamIsPractice ? 'bg-white text-blue-950 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5 text-rose-600" />
                  <span>Proctored Exam (Lockdown Seizure)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setNewExamIsPractice(true)}
                  className={`flex-1 py-2 rounded-lg font-bold text-xs transition flex items-center justify-center gap-1.5 ${
                    newExamIsPractice ? 'bg-white text-emerald-950 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Practice Test (Self-Paced Practice)</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Assessment Title</label>
                  <input
                    type="text"
                    value={newExamTitle}
                    onChange={e => setNewExamTitle(e.target.value)}
                    placeholder={
                      newExamIsPractice
                        ? 'e.g. Practice Test: Distributed Consensus & Lamport Clocks'
                        : 'e.g. CS-402 Midterm Examination'
                    }
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Course / Subject</label>
                  <input
                    type="text"
                    value={newExamSubject}
                    onChange={e => setNewExamSubject(e.target.value)}
                    placeholder="e.g. Distributed Systems & Web Architecture"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Duration (Minutes)</label>
                  <input
                    type="number"
                    min={1}
                    value={newExamDuration}
                    onChange={e => setNewExamDuration(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Total Marks (Auto-Summed)
                  </label>
                  <div className="w-full bg-blue-50 border border-blue-200 rounded-xl px-3 py-2 text-blue-950 font-mono font-black flex items-center justify-between">
                    <span>{computedExamTotalMarks} Marks</span>
                    <span className="text-[10px] font-semibold text-blue-700">
                      {newExamQuestions.length} Q{newExamQuestions.length === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Passing Marks</label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, computedExamTotalMarks)}
                    value={newExamPassingMarks}
                    onChange={e => {
                      setPassingMarksEdited(true);
                      setNewExamPassingMarks(Number(e.target.value));
                    }}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900"
                    required
                  />
                </div>
              </div>

              {/* Dynamic Multi-Question Builder */}
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                      <ListChecks className="w-4 h-4 text-blue-900" />
                      <span>Multi-Question Assessment Builder ({newExamQuestions.length})</span>
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Add multiple-choice (auto-graded on practice tests), short-answer, or code prompts. Total marks update automatically.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleAddExamQuestion('multiple_choice')}
                      className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 font-bold flex items-center gap-1 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add MCQ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddExamQuestion('short_answer')}
                      className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 font-bold flex items-center gap-1 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Short Answer</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddExamQuestion('code')}
                      className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 font-bold flex items-center gap-1 transition"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      <span>Add Code Prompt</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  {newExamQuestions.map((q, qIdx) => (
                    <div
                      key={q.id}
                      className="p-4 sm:p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
                    >
                      {/* Question Header Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-blue-900 text-white font-bold text-[11px]">
                            Q{qIdx + 1}
                          </span>
                          <select
                            value={q.type}
                            onChange={e =>
                              handleUpdateExamQuestion(qIdx, {
                                type: e.target.value as ExamQuestion['type']
                              })
                            }
                            className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-800"
                          >
                            <option value="multiple_choice">Multiple Choice (MCQ)</option>
                            <option value="short_answer">Short Answer</option>
                            <option value="code">Code Prompt</option>
                          </select>

                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-bold text-slate-600">Marks:</span>
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={q.marks}
                              onChange={e =>
                                handleUpdateExamQuestion(qIdx, {
                                  marks: Math.max(1, Number(e.target.value) || 1)
                                })
                              }
                              className="w-16 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-mono font-bold text-slate-900"
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMoveExamQuestion(qIdx, -1)}
                            disabled={qIdx === 0}
                            className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                            title="Move question up"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveExamQuestion(qIdx, 1)}
                            disabled={qIdx === newExamQuestions.length - 1}
                            className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                            title="Move question down"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveExamQuestion(qIdx)}
                            disabled={newExamQuestions.length <= 1}
                            className="p-1.5 rounded-lg bg-white border border-slate-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                            title="Delete question"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Question Prompt */}
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Question Prompt
                        </label>
                        <textarea
                          rows={2}
                          value={q.prompt}
                          onChange={e =>
                            handleUpdateExamQuestion(qIdx, { prompt: e.target.value })
                          }
                          placeholder={
                            q.type === 'code'
                              ? 'e.g. Implement a deterministic Lamport tie-breaker function in TypeScript...'
                              : 'Enter question prompt...'
                          }
                          className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          required
                        />
                      </div>

                      {/* MCQ Options & Correct Key Selector */}
                      {q.type === 'multiple_choice' && (
                        <div className="space-y-2 pt-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-600">
                              Options (Select the Correct Answer Key)
                            </span>
                            {(q.options?.length || 0) < 6 && (
                              <button
                                type="button"
                                onClick={() => handleAddMcqOption(qIdx)}
                                className="text-[11px] font-bold text-blue-800 hover:text-blue-950 flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add Option</span>
                              </button>
                            )}
                          </div>

                          <div className="space-y-1.5">
                            {(q.options || []).map((opt, optIdx) => {
                              const isCorrect = (q.correctOptionIndex ?? 0) === optIdx;
                              return (
                                <div key={optIdx} className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdateExamQuestion(qIdx, { correctOptionIndex: optIdx })
                                    }
                                    className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-bold shrink-0 transition flex items-center gap-1 ${
                                      isCorrect
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                                    }`}
                                    title="Mark as correct answer key"
                                  >
                                    <Check className="w-3 h-3" />
                                    <span>{String.fromCharCode(65 + optIdx)}</span>
                                  </button>
                                  <input
                                    type="text"
                                    value={opt}
                                    onChange={e =>
                                      handleUpdateMcqOption(qIdx, optIdx, e.target.value)
                                    }
                                    placeholder={`Option ${String.fromCharCode(65 + optIdx)}...`}
                                    className={`flex-1 bg-white border rounded-lg px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                                      isCorrect ? 'border-emerald-400 font-semibold' : 'border-slate-300'
                                    }`}
                                    required
                                  />
                                  {(q.options?.length || 0) > 2 && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveMcqOption(qIdx, optIdx)}
                                      className="p-1.5 text-slate-400 hover:text-rose-600"
                                      title="Remove option"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {q.type !== 'multiple_choice' && (
                        <div className="text-[11px] text-slate-500 bg-white border border-slate-200 rounded-xl px-3 py-2">
                          {q.type === 'code'
                            ? 'Students will see a monospace code editor. Graded via faculty review (or recorded for self-check on practice tests).'
                            : 'Students will see a structured written response box. Graded via faculty review.'}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  className="px-6 py-2.5 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-xl shadow-sm transition flex items-center gap-2"
                >
                  <Check className="w-4 h-4" />
                  <span>{newExamIsPractice ? 'Publish Practice Test' : 'Deploy Examination'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Exam Answer Inspection & Score Override Modal */}
      {inspectExamSub && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto flex flex-col animate-in fade-in">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Exam Submission: {inspectExamSub.studentName}
                </h3>
                <p className="text-xs text-slate-500 font-mono">{inspectExamSub.serverReceiptId}</p>
              </div>
              <button
                onClick={() => setInspectExamSub(null)}
                className="p-2 text-slate-400 hover:text-slate-800 rounded-lg hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              {Object.entries(inspectExamSub.answers || {}).map(([qId, ans]) => (
                <div key={qId} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                  <div className="font-bold text-blue-900 uppercase font-mono">Question {qId}</div>
                  <div className="text-slate-800">
                    Answer: <span className="font-semibold">{String(ans)}</span>
                  </div>
                </div>
              ))}

              <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
                <div className="font-bold text-blue-950 uppercase tracking-wider text-[11px]">
                  Assign / Update Final Exam Score
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Score Awarded (Max {inspectExamSub.totalMarks || 30})
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={inspectExamSub.totalMarks || 100}
                      value={examGradingScore}
                      onChange={e => setExamGradingScore(Number(e.target.value))}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Evaluator Notes</label>
                    <input
                      type="text"
                      value={examGradingFeedback}
                      onChange={e => setExamGradingFeedback(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                onClick={() => setInspectExamSub(null)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-xl text-xs"
              >
                Close
              </button>
              <button
                onClick={handleGradeExamSubmission}
                className="px-5 py-2 bg-blue-900 hover:bg-blue-800 text-white font-bold rounded-xl text-xs"
              >
                Save Score
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
