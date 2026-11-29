import React, { useState, useEffect } from 'react';
import { networkManager, ConnectionState } from './services/network';
import { syncEngine } from './services/syncEngine';
import { localDB } from './services/db';
import { authService } from './services/auth';
import { SyncQueueItem, User, SEED_LESSONS, SEED_ASSIGNMENTS, SEED_EXAMS, StudentGradeRecord } from '@edusync/shared';
import { Dashboard } from './components/Dashboard';
import { LessonViewer } from './components/LessonViewer';
import { AssignmentsPortal } from './components/AssignmentsPortal';
import { GroupDocs } from './components/GroupDocs';
import { ExamPortal } from './components/ExamPortal';
import { TeacherPortal } from './components/TeacherPortal';
import { AdminPortal } from './components/AdminPortal';
import { LoginScreen } from './components/LoginScreen';
import { TelemetryDrawer } from './components/TelemetryDrawer';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { EvidenceProofsModal } from './components/EvidenceProofsModal';
import { AccountSecurityModal } from './components/AccountSecurityModal';
import {
  LayoutDashboard,
  BookOpen,
  FileCheck2,
  FilePlus,
  FileText,
  Shield,
  ShieldCheck,
  Activity,
  Wifi,
  WifiOff,
  RefreshCw,
  Menu,
  X,
  Layers,
  Search,
  Trophy,
  LogOut,
  Users,
  Accessibility,
  KeyRound
} from 'lucide-react';

export type TabType =
  | 'ADMIN_USERS'
  | 'HOME'
  | 'COURSES'
  | 'ASSIGNMENTS'
  | 'DOCS'
  | 'EXAMS'
  | 'TEACHER_RANKINGS'
  | 'TEACHER_ASSIGNMENTS'
  | 'TEACHER_CREATE_ASGN'
  | 'TEACHER_EXAMS'
  | 'TELEMETRY';

function getDefaultTabForUser(user: User): TabType {
  if (user.role === 'admin') return 'ADMIN_USERS';
  if (user.role === 'instructor' || user.role === 'evaluator') {
    const perms = user.permissions;
    if (!perms || perms.assignments || perms.grading !== false) return 'TEACHER_RANKINGS';
    if (perms.createAssessments !== false) return 'TEACHER_CREATE_ASGN';
    if (perms.exams) return 'TEACHER_EXAMS';
    if (perms.curriculum) return 'COURSES';
    if (perms.docs) return 'DOCS';
    return 'TEACHER_RANKINGS';
  }
  return 'HOME';
}

export function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(() => authService.getStoredSessionUser());
  const [activeTab, setActiveTab] = useState<TabType>(() => {
    const u = authService.getStoredSessionUser();
    return u ? getDefaultTabForUser(u) : 'HOME';
  });
  const [showTelemetryDrawer, setShowTelemetryDrawer] = useState<boolean>(false);
  const [showSearchModal, setShowSearchModal] = useState<boolean>(false);
  const [showProofsModal, setShowProofsModal] = useState<boolean>(false);
  const [showSecurityModal, setShowSecurityModal] = useState<boolean>(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const [isOnline, setIsOnline] = useState<boolean>(networkManager.isOnline());
  const [connState, setConnState] = useState<ConnectionState>(networkManager.getState());
  const [queue, setQueue] = useState<SyncQueueItem[]>([]);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  useEffect(() => {
    const unsubNet = networkManager.subscribe(status => setIsOnline(status));
    const unsubConnState = networkManager.subscribeState(s => setConnState(s));
    const unsubSync = syncEngine.subscribe((q, syncing) => {
      setQueue(q);
      setIsSyncing(syncing);
    });

    // Hydrate IndexedDB from offline seed catalog when running standalone (e.g. GitHub Pages) or first launch
    Promise.all([
      localDB.getLessons(),
      localDB.getAssignments(),
      localDB.getExams(),
      localDB.getRankings()
    ]).then(async ([l, a, e, r]) => {
      if (l.length === 0) await localDB.saveLessons(SEED_LESSONS);
      if (a.length === 0) await localDB.saveAssignments(SEED_ASSIGNMENTS);
      if (e.length === 0) await localDB.saveExams(SEED_EXAMS);
      if (r.length === 0) {
        const defaultRankings: StudentGradeRecord[] = [
          { studentId: 'student-priya', studentName: 'Priya Patel', email: 'priya@msot.org', batch: 'BTECH 2026-30', assignmentScores: { 'asgn-101': 96, 'asgn-102': 94, 'asgn-103': 98 }, examScores: { 'exam-final-2026': 29, 'prac-101': 19 }, totalEarned: 336, totalPossible: 350, percentage: 96, rank: 1, status: 'Distinction' },
          { studentId: 'student-arman', studentName: 'Arman Sharma', email: 'arman@msot.org', batch: 'BTECH 2026-30', assignmentScores: { 'asgn-101': 94, 'asgn-102': 92, 'asgn-103': 91 }, examScores: { 'exam-final-2026': 28, 'prac-101': 18 }, totalEarned: 323, totalPossible: 350, percentage: 92, rank: 2, status: 'Distinction' },
          { studentId: 'student-ananya', studentName: 'Ananya Gupta', email: 'ananya@msot.org', batch: 'BTECH 2026-30', assignmentScores: { 'asgn-101': 92, 'asgn-102': 90, 'asgn-103': 94 }, examScores: { 'exam-final-2026': 27, 'prac-101': 18 }, totalEarned: 321, totalPossible: 350, percentage: 92, rank: 3, status: 'Distinction' },
          { studentId: 'student-rohan', studentName: 'Rohan Mehta', email: 'rohan@msot.org', batch: 'BTECH 2026-30', assignmentScores: { 'asgn-101': 88, 'asgn-102': 86, 'asgn-103': 90 }, examScores: { 'exam-final-2026': 25, 'prac-101': 15 }, totalEarned: 304, totalPossible: 350, percentage: 87, rank: 4, status: 'First Class' },
          { studentId: 'student-siddharth', studentName: 'Siddharth Verma', email: 'siddharth@msot.org', batch: 'BTECH 2026-30', assignmentScores: { 'asgn-101': 78, 'asgn-102': 82, 'asgn-103': 80 }, examScores: { 'exam-final-2026': 22, 'prac-101': 14 }, totalEarned: 276, totalPossible: 350, percentage: 79, rank: 5, status: 'First Class' }
        ];
        await localDB.saveRankings(defaultRankings);
      }
    }).catch(() => {});

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowSearchModal(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      unsubNet();
      unsubConnState();
      unsubSync();
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [currentUser?.id]);

  // Automatically pull latest server catalog & grades whenever connectivity returns mid-work
  useEffect(() => {
    if (!isOnline) return;
    Promise.all([
      networkManager.fetch('/api/lessons').then(r => (r.ok ? r.json() : null)),
      networkManager.fetch('/api/assignments').then(r => (r.ok ? r.json() : null)),
      networkManager.fetch('/api/exams').then(r => (r.ok ? r.json() : null)),
      networkManager.fetch('/api/assignments/submissions/all').then(r => (r.ok ? r.json() : null)),
      networkManager.fetch('/api/submissions').then(r => (r.ok ? r.json() : null)),
      networkManager.fetch('/api/grades/ranking').then(r => (r.ok ? r.json() : null))
    ])
      .then(async ([lessonsData, assignmentsData, examsData, asgnSubsData, examSubsData, rankingsData]) => {
        if (lessonsData?.lessons?.length) await localDB.saveLessons(lessonsData.lessons);
        if (assignmentsData?.assignments?.length) await localDB.saveAssignments(assignmentsData.assignments);
        if (examsData?.exams?.length) await localDB.saveExams(examsData.exams);
        if (asgnSubsData?.submissions?.length) await localDB.saveAssignmentSubmissions(asgnSubsData.submissions);
        if (examSubsData?.submissions?.length) await localDB.saveExamSubmissions(examSubsData.submissions);
        if (rankingsData?.rankings?.length) await localDB.saveRankings(rankingsData.rankings);
      })
      .catch(() => {
        // Offline fallback handled cleanly by localDB
      });
  }, [isOnline, currentUser?.id]);

  const handleLoginSuccess = (user: User) => {
    setCurrentUser(user);
    setActiveTab(getDefaultTabForUser(user));
  };

  const handleLogout = () => {
    authService.logout();
    setCurrentUser(null);
    setShowTelemetryDrawer(false);
    setShowProofsModal(false);
    setShowSearchModal(false);
  };

  if (!currentUser) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  const perms = currentUser.permissions;
  const access = currentUser.accessibility;
  const canViewDiagnostics = currentUser.role === 'admin' || perms?.diagnostics === true;
  const hasAccommodations =
    !!access?.largeText || !!access?.highContrast || (access?.extraExamTimePercent || 0) > 0;

  const pendingCount = queue.filter(q => q.status === 'QUEUED' || q.status === 'IN_FLIGHT').length;

  const adminNavItems = [
    { id: 'ADMIN_USERS' as TabType, label: 'Accounts & Access Control', icon: Users, badge: 'Central' },
    { id: 'TEACHER_RANKINGS' as TabType, label: 'Cohort Rankings', icon: Trophy, badge: null },
    ...(perms?.curriculum !== false
      ? [{ id: 'COURSES' as TabType, label: 'Course Curriculum', icon: BookOpen, badge: 'Offline' }]
      : []),
    ...(perms?.docs !== false
      ? [{ id: 'DOCS' as TabType, label: 'Collaborative Docs', icon: FileText, badge: 'CRDT' }]
      : [])
  ];

  const teacherNavItems = [
    ...(perms?.assignments !== false || perms?.grading !== false
      ? [
          { id: 'TEACHER_RANKINGS' as TabType, label: 'Rankings & Gradebook', icon: Trophy, badge: 'Faculty' },
          { id: 'TEACHER_ASSIGNMENTS' as TabType, label: 'Review & Grade Assignments', icon: FileCheck2, badge: 'Grade' }
        ]
      : []),
    ...(perms?.createAssessments !== false
      ? [{ id: 'TEACHER_CREATE_ASGN' as TabType, label: 'Give New Assignment', icon: FilePlus, badge: null }]
      : []),
    ...(perms?.exams !== false
      ? [{ id: 'TEACHER_EXAMS' as TabType, label: 'Live Test Scores & Exams', icon: Shield, badge: 'Live' }]
      : []),
    ...(perms?.curriculum !== false
      ? [{ id: 'COURSES' as TabType, label: 'Course Curriculum', icon: BookOpen, badge: 'Offline' }]
      : []),
    ...(perms?.docs !== false
      ? [{ id: 'DOCS' as TabType, label: 'Collaborative Docs', icon: FileText, badge: 'CRDT' }]
      : [])
  ];

  const studentNavItems = [
    { id: 'HOME' as TabType, label: 'Dashboard', icon: LayoutDashboard, badge: null },
    ...(perms?.curriculum !== false
      ? [{ id: 'COURSES' as TabType, label: 'Course Curriculum', icon: BookOpen, badge: 'Offline' }]
      : []),
    ...(perms?.assignments !== false
      ? [{ id: 'ASSIGNMENTS' as TabType, label: 'Assignments Lab', icon: FileCheck2, badge: 'Due' }]
      : []),
    ...(perms?.docs !== false
      ? [{ id: 'DOCS' as TabType, label: 'Collaborative Docs', icon: FileText, badge: 'CRDT' }]
      : []),
    ...(perms?.exams !== false
      ? [{ id: 'EXAMS' as TabType, label: 'Examinations & Practice', icon: Shield, badge: null }]
      : [])
  ];

  const navItems =
    currentUser.role === 'admin'
      ? adminNavItems
      : currentUser.role === 'instructor' || currentUser.role === 'evaluator'
      ? teacherNavItems
      : studentNavItems;

  const getBreadcrumb = () => {
    switch (activeTab) {
      case 'ADMIN_USERS':
        return 'Central Administration: Accounts, Permissions & Accessibility';
      case 'HOME':
        return 'Dashboard & System Overview';
      case 'TEACHER_RANKINGS':
        return 'Faculty Gradebook & Cohort Rankings';
      case 'TEACHER_ASSIGNMENTS':
        return 'Review Student Assignments & SpeedGrader';
      case 'TEACHER_CREATE_ASGN':
        return 'Publish New Coursework Assignment';
      case 'TEACHER_EXAMS':
        return 'Live Student Test Scores, Integrity Review & Exam Setup';
      case 'COURSES':
        return 'Course Curriculum & Offline Modules';
      case 'ASSIGNMENTS':
        return 'Assignments & Content-Addressed Storage';
      case 'DOCS':
        return 'Collaborative Notes (RGA Sequence CRDT)';
      case 'EXAMS':
        return 'Examinations & Practice Tests';
      case 'TELEMETRY':
        return 'Cryptographic Audit Ledger & Sync Engine';
      default:
        return 'Overview';
    }
  };

  const handleNavSelect = (tab: TabType) => {
    if (tab === 'TELEMETRY') {
      if (canViewDiagnostics) setShowTelemetryDrawer(true);
    } else {
      setActiveTab(tab);
    }
    setMobileMenuOpen(false);
  };

  return (
    <div
      className={`min-h-screen bg-[#f8fafc] text-slate-900 flex font-sans selection:bg-blue-600 selection:text-white ${
        access?.largeText ? 'text-[112%] leading-relaxed' : ''
      } ${access?.highContrast ? 'contrast-125' : ''}`}
    >
      {/* 1. Sleek EduSync Navy Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#0f172a] text-white flex flex-col justify-between transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:static'
        }`}
      >
        <div className="flex flex-col h-full overflow-y-auto">
          {/* Logo Brand Header */}
          <div className="p-5 flex items-center justify-between border-b border-slate-800/80">
            <div
              onClick={() => {
                setActiveTab(getDefaultTabForUser(currentUser));
                setMobileMenuOpen(false);
              }}
              className="flex items-center gap-3 cursor-pointer group"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-900/30 group-hover:scale-105 transition-transform">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-base font-black tracking-tight text-white">EduSync</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-300 border border-blue-400/30">
                    OS
                  </span>
                </div>
                <div className="text-[10px] text-slate-400 font-medium truncate">
                  Offline-First Learning
                </div>
              </div>
            </div>

            <button
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden text-slate-400 hover:text-white p-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="p-4 space-y-2 flex-1">
            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-3 mb-2">
              {currentUser.role === 'admin'
                ? 'Administration'
                : currentUser.role === 'instructor'
                ? 'Faculty Modules'
                : 'Learning Modules'}
            </div>

            {navItems.map(item => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => handleNavSelect(item.id)}
                  className={`w-full flex items-center justify-between px-4 py-3 rounded-2xl text-xs font-semibold transition ${
                    isActive
                      ? 'bg-blue-600 text-white font-bold shadow-md shadow-blue-900/30'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex items-center gap-3 truncate">
                    <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                    <span className="truncate">{item.label}</span>
                  </div>

                  {item.badge && (
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-mono ${
                        isActive
                          ? 'bg-white/20 text-white font-bold'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Sidebar Footer: Diagnostics (Permission-Scoped) & Profile + Sign Out */}
          <div className="p-5 border-t border-slate-800/80 space-y-3 bg-[#0b1120]">
            {canViewDiagnostics && (
              <button
                onClick={() => setShowTelemetryDrawer(true)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 transition border border-slate-800/60"
              >
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                  <span>Node Diagnostics</span>
                </div>
                <Activity className="w-3.5 h-3.5 text-slate-500" />
              </button>
            )}

            <div className="p-3 rounded-2xl bg-slate-800/80 border border-slate-700 space-y-2.5">
              <div className="flex items-center gap-3 overflow-hidden">
                <div
                  className={`w-9 h-9 rounded-xl text-white font-black text-xs flex items-center justify-center shrink-0 shadow-sm ${
                    currentUser.role === 'admin'
                      ? 'bg-gradient-to-tr from-amber-500 to-orange-600'
                      : currentUser.role === 'instructor'
                      ? 'bg-gradient-to-tr from-amber-500 to-rose-600'
                      : 'bg-gradient-to-tr from-blue-500 to-indigo-600'
                  }`}
                >
                  {currentUser.role === 'admin' ? 'ADM' : currentUser.role === 'instructor' ? 'FAC' : 'ST'}
                </div>
                <div className="overflow-hidden text-left">
                  <div className="text-xs font-bold text-white truncate">{currentUser.name}</div>
                  <div className="text-[10px] font-mono text-blue-300 truncate">
                    {currentUser.uniqueId}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {currentUser.emailVerified ? 'Google Verified ✓' : 'Pending Google Verify'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setShowSecurityModal(true)}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-700/70 hover:bg-blue-700/80 text-slate-200 hover:text-white text-[11px] font-bold flex items-center justify-center gap-1 transition"
                  title="Verify Gmail, view Unique ID & change password"
                >
                  <KeyRound className="w-3 h-3" />
                  <span>Security</span>
                </button>
                <button
                  onClick={handleLogout}
                  className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-700/70 hover:bg-rose-600/80 text-slate-200 hover:text-white text-[11px] font-bold flex items-center justify-center gap-1 transition"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* 2. Main Executive Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="bg-white border-b border-slate-200/90 sticky top-0 z-40 shadow-xs">
          <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-4 flex items-center justify-between gap-4">
            {/* Left: Mobile Toggle & Breadcrumb */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2.5 rounded-xl text-slate-600 hover:bg-slate-100 transition"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div>
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                  <span>EduSync Platform</span>
                  <span>·</span>
                  <span
                    className={`px-2 py-0.2 rounded-full font-bold text-[10px] ${
                      currentUser.role === 'admin'
                        ? 'bg-slate-900 text-amber-300'
                        : currentUser.role === 'instructor'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-blue-100 text-blue-900'
                    }`}
                  >
                    {currentUser.role === 'admin'
                      ? 'Central Admin'
                      : currentUser.role === 'instructor'
                      ? 'Faculty Mode'
                      : 'Student Mode'}
                  </span>
                </div>
                <div className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-1.5">
                  {getBreadcrumb()}
                </div>
              </div>
            </div>

            {/* Right: Accommodations Pill, Evidence & Proofs, Search, Sync Status */}
            <div className="flex items-center gap-2.5 sm:gap-3">
              {hasAccommodations && (
                <span
                  className="hidden md:flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800"
                  title="Accessibility accommodations enabled by Central Admin"
                >
                  <Accessibility className="w-3.5 h-3.5" />
                  <span>Accessibility Active</span>
                </span>
              )}

              {canViewDiagnostics && (
                <button
                  onClick={() => setShowProofsModal(true)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition flex items-center gap-1.5 text-xs font-bold"
                  title="Run Live Verifiable Proofs & Benchmarks"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  <span className="hidden md:inline">Evidence & Proofs</span>
                </button>
              )}

              {/* Offline Full-Text Search Trigger */}
              <button
                onClick={() => setShowSearchModal(true)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 transition flex items-center gap-2 text-xs font-semibold"
                title="Search offline workspace (Cmd+K)"
              >
                <Search className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Search</span>
                <kbd className="hidden md:inline text-[10px] font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200 text-slate-400">
                  ⌘K
                </kbd>
              </button>

              {/* Automatic Network / Sync Pill */}
              <div
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 border transition ${
                  isSyncing
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : isOnline
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : connState === 'WAKING'
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
                title={
                  isOnline
                    ? 'Online: Automatic continuous replication active'
                    : connState === 'WAKING'
                    ? 'Waking cloud backend (~20-40s cold start) — offline workspace active'
                    : 'Offline: Local IndexedDB durable outbox active'
                }
              >
                {isSyncing ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 text-blue-600 animate-spin" />
                    <span>Syncing...</span>
                  </>
                ) : isOnline ? (
                  <>
                    <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Synced</span>
                  </>
                ) : connState === 'WAKING' ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 text-indigo-600 animate-spin" />
                    <span>Waking Node...</span>
                  </>
                ) : (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                    <span>Offline</span>
                  </>
                )}

                {pendingCount > 0 && !isSyncing && (
                  <span className="ml-1 px-1.5 py-0.2 rounded-full bg-amber-200 text-amber-900 text-[10px] font-mono font-bold">
                    {pendingCount}
                  </span>
                )}
              </div>

              {canViewDiagnostics && (
                <button
                  onClick={() => setShowTelemetryDrawer(true)}
                  className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition"
                  title="Open System Diagnostics & Telemetry"
                >
                  <Activity className="w-4 h-4 text-blue-700" />
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Dynamic Content Viewport */}
        <main className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 py-8 sm:py-10 flex-1 w-full">
          {activeTab === 'ADMIN_USERS' && currentUser.role === 'admin' && (
            <AdminPortal
              currentUser={currentUser}
              onUserUpdated={updated => {
                authService.saveSessionUser(updated);
                setCurrentUser(updated);
              }}
            />
          )}

          {activeTab === 'HOME' && currentUser.role === 'student' && (
            <Dashboard
              currentUser={currentUser}
              onNavigate={tab => {
                if (tab === 'COURSES' && perms?.curriculum !== false) setActiveTab('COURSES');
                if (tab === 'ASSIGNMENTS' && perms?.assignments !== false) setActiveTab('ASSIGNMENTS');
                if (tab === 'EXAMS' && perms?.exams !== false) setActiveTab('EXAMS');
                if (tab === 'DOCS' && perms?.docs !== false) setActiveTab('DOCS');
                if (tab === 'TELEMETRY' && canViewDiagnostics) setShowTelemetryDrawer(true);
              }}
            />
          )}

          {(activeTab === 'TEACHER_RANKINGS' ||
            activeTab === 'TEACHER_ASSIGNMENTS' ||
            activeTab === 'TEACHER_CREATE_ASGN' ||
            activeTab === 'TEACHER_EXAMS') &&
            (currentUser.role === 'instructor' || currentUser.role === 'evaluator' || currentUser.role === 'admin') && (
              <TeacherPortal
                currentUser={currentUser}
                initialSubTab={
                  activeTab === 'TEACHER_ASSIGNMENTS'
                    ? 'ASSIGNMENTS_DESK'
                    : activeTab === 'TEACHER_CREATE_ASGN'
                    ? 'CREATE_ASSIGNMENT'
                    : activeTab === 'TEACHER_EXAMS'
                    ? 'EXAMS_STUDIO'
                    : 'RANKINGS'
                }
                onNavigateTab={tab => {
                  if (tab === 'COURSES' && perms?.curriculum !== false) setActiveTab('COURSES');
                  if (tab === 'DOCS' && perms?.docs !== false) setActiveTab('DOCS');
                }}
              />
            )}

          {activeTab === 'COURSES' && perms?.curriculum !== false && <LessonViewer />}

          {activeTab === 'ASSIGNMENTS' &&
            currentUser.role === 'student' &&
            perms?.assignments !== false && <AssignmentsPortal currentUser={currentUser} />}

          {activeTab === 'DOCS' && perms?.docs !== false && <GroupDocs currentUser={currentUser} />}

          {activeTab === 'EXAMS' &&
            currentUser.role === 'student' &&
            perms?.exams !== false && <ExamPortal currentUser={currentUser} />}
        </main>

        {/* Diagnostics Drawer (only rendered when user has permission) */}
        {canViewDiagnostics && (
          <TelemetryDrawer
            isOpen={showTelemetryDrawer}
            onClose={() => setShowTelemetryDrawer(false)}
            onOpenProofs={() => {
              setShowTelemetryDrawer(false);
              setShowProofsModal(true);
            }}
          />
        )}

        {/* In-App Verifiable Evidence & Proofs Runner Modal */}
        {canViewDiagnostics && (
          <EvidenceProofsModal isOpen={showProofsModal} onClose={() => setShowProofsModal(false)} />
        )}

        {/* Global Offline Search Modal */}
        <GlobalSearchModal
          isOpen={showSearchModal}
          onClose={() => setShowSearchModal(false)}
          onNavigate={tab => setActiveTab(tab)}
        />

        {/* Account Security, Unique ID, Gmail Verification & Password Modal */}
        <AccountSecurityModal
          isOpen={showSecurityModal}
          onClose={() => setShowSecurityModal(false)}
          currentUser={currentUser}
          onUserUpdated={updated => {
            authService.saveSessionUser(updated);
            setCurrentUser(updated);
          }}
        />

        {/* Platform Footer */}
        <footer className="bg-white border-t border-slate-200 py-6 text-xs text-slate-500">
          <div className="max-w-7xl mx-auto px-6 sm:px-8 lg:px-10 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-800">EduSync</span>
              <span>·</span>
              <span>Offline-First Distributed Learning Platform</span>
            </div>
            <div className="text-xs text-slate-400">
              Continuous local persistence with zero work loss during network partitions
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

export default App;
