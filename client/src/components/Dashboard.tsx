import React, { useState, useEffect } from 'react';
import { Lesson, Assignment, Exam, User } from '@edusync/shared';
import { localDB } from '../services/db';
import { networkManager } from '../services/network';
import { syncEngine } from '../services/syncEngine';
import {
  BookOpen,
  FileCheck2,
  FileText,
  Shield,
  Clock,
  CheckCircle2,
  ChevronRight,
  Wifi,
  WifiOff,
  Sparkles,
  Layers,
  ArrowRight,
  HardDrive,
  Database,
  ShieldCheck,
  Activity
} from 'lucide-react';
import { StorageQuotaCard } from './StorageQuotaCard';

interface DashboardProps {
  currentUser?: User;
  onNavigate: (tab: 'HOME' | 'COURSES' | 'ASSIGNMENTS' | 'DOCS' | 'EXAMS' | 'TELEMETRY') => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ currentUser, onNavigate }) => {
  const perms = currentUser?.permissions;
  const canCurriculum = perms?.curriculum !== false;
  const canAssignments = perms?.assignments !== false;
  const canDocs = perms?.docs !== false;
  const canExams = perms?.exams !== false;
  const canDiagnostics = perms?.diagnostics === true;
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [outboxCount, setOutboxCount] = useState<number>(0);
  const [isOnline, setIsOnline] = useState<boolean>(networkManager.isOnline());

  useEffect(() => {
    loadStats();
    const unsubNet = networkManager.subscribe(status => setIsOnline(status));
    const unsubSync = syncEngine.subscribe(q => {
      setOutboxCount(q.filter(item => item.status === 'QUEUED' || item.status === 'IN_FLIGHT').length);
    });

    return () => {
      unsubNet();
      unsubSync();
    };
  }, []);

  const loadStats = async () => {
    const l = await localDB.getLessons();
    const a = await localDB.getAssignments();
    const e = await localDB.getExams();
    const outbox = await localDB.getOutboxItems();
    setLessons(l);
    setAssignments(a);
    setExams(e);
    setOutboxCount(outbox.filter(item => item.status === 'QUEUED' || item.status === 'IN_FLIGHT').length);
  };

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* 1. Executive Welcome & Node Status Hero Banner */}
      <div className="bg-white rounded-3xl p-8 sm:p-10 lg:p-12 border border-slate-200/90 shadow-sm relative overflow-hidden">
        {/* Subtle decorative gradient glow in corner */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-br from-blue-50/80 via-indigo-50/40 to-transparent rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 sm:gap-8">
          <div className="space-y-3 sm:space-y-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-[11px] font-bold px-3.5 py-1.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200/80 uppercase tracking-wider flex items-center gap-1.5 shadow-xs">
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                <span>Offline-First Distributed Learning Platform</span>
              </span>
              <span className="text-xs text-slate-400 font-medium">Local Browser Node</span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 tracking-tight leading-tight">
              Learning Workspace
            </h1>

            <p className="text-xs sm:text-sm text-slate-500 max-w-2xl leading-relaxed">
              Course curriculum, laboratory assignments, and collaborative documents remain 100% accessible and editable even when completely offline. Changes are saved locally and synced automatically when connected.
            </p>
          </div>

          {/* Device & Sync Status */}
          <div className="flex items-center gap-3 self-start lg:self-auto shrink-0 pt-2 lg:pt-0">
            <div className="bg-slate-50/90 border border-slate-200/90 rounded-2xl p-4 px-5 flex items-center gap-3.5 shadow-xs">
              <div className={`p-2.5 rounded-xl ${isOnline ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                {isOnline ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
              </div>
              <div className="text-left">
                <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <span>{isOnline ? 'Online Synced' : 'Offline Mode'}</span>
                  <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {outboxCount > 0 ? `${outboxCount} changes queued` : 'Local storage up to date'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2. Core Functional Action Tiles (4-Card Hub Grid) */}
      <div className="space-y-4 sm:space-y-5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider">
            Workspace Quick Access
          </h2>
          <span className="text-xs text-slate-400 font-medium">Autonomous Local-First Engine</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
          {/* Card 1: Curriculum */}
          {canCurriculum && (
            <div
              onClick={() => onNavigate('COURSES')}
              className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/90 shadow-xs hover:shadow-md hover:border-blue-400/80 transition-all cursor-pointer group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-xs">
                    <BookOpen className="w-5 h-5 stroke-[1.8]" />
                  </div>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-100">
                    {lessons.length} Modules
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-700 transition">
                  Course Curriculum
                </h3>
                <p className="text-xs text-slate-500 mt-2 line-clamp-2 leading-relaxed">
                  Downloadable course modules, study materials, and code snippets downloaded for offline reading.
                </p>
              </div>
              <div className="pt-5 mt-6 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-blue-700 group-hover:translate-x-1 transition-transform">
                <span>View curriculum</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          )}

          {/* Card 2: Assignments & CAS */}
          {canAssignments && (
            <div
              onClick={() => onNavigate('ASSIGNMENTS')}
              className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/90 shadow-xs hover:shadow-md hover:border-indigo-400/80 transition-all cursor-pointer group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-xs">
                    <FileCheck2 className="w-5 h-5 stroke-[1.8]" />
                  </div>
                  <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full border border-indigo-100">
                    {assignments.length} Tasks
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 group-hover:text-indigo-700 transition">
                  Assignments Lab
                </h3>
                <p className="text-xs text-slate-500 mt-2 line-clamp-2 leading-relaxed">
                  Draft solutions offline, manage version histories, and submit with cryptographic receipts.
                </p>
              </div>
              <div className="pt-5 mt-6 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-indigo-700 group-hover:translate-x-1 transition-transform">
                <span>Submit assignment</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          )}

          {/* Card 3: Collaborative Docs (RGA CRDT) */}
          {canDocs && (
            <div
              onClick={() => onNavigate('DOCS')}
              className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/90 shadow-xs hover:shadow-md hover:border-purple-400/80 transition-all cursor-pointer group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="w-12 h-12 rounded-2xl bg-purple-50 text-purple-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-xs">
                    <FileText className="w-5 h-5 stroke-[1.8]" />
                  </div>
                  <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-full border border-purple-100">
                    CRDT Sync
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 group-hover:text-purple-700 transition">
                  Collaborative Docs
                </h3>
                <p className="text-xs text-slate-500 mt-2 line-clamp-2 leading-relaxed">
                  Multi-student offline collaborative notes with deterministic merge and zero work loss.
                </p>
              </div>
              <div className="pt-5 mt-6 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-purple-700 group-hover:translate-x-1 transition-transform">
                <span>Open live editor</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          )}

          {/* Card 4: Proctored Exams */}
          {canExams && (
            <div
              onClick={() => onNavigate('EXAMS')}
              className="bg-white p-6 sm:p-7 rounded-3xl border border-slate-200/90 shadow-xs hover:shadow-md hover:border-rose-400/80 transition-all cursor-pointer group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-5">
                  <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-800 flex items-center justify-center group-hover:scale-105 transition-transform shadow-xs">
                    <Shield className="w-5 h-5 stroke-[1.8]" />
                  </div>
                  <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2.5 py-1 rounded-full border border-rose-100">
                    {exams.length} Ready
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 group-hover:text-rose-700 transition">
                  Examinations
                </h3>
                <p className="text-xs text-slate-500 mt-2 line-clamp-2 leading-relaxed">
                  Fullscreen kiosk lock, keyboard control seizure, and local tamper-evident anti-cheat ledger.
                </p>
              </div>
              <div className="pt-5 mt-6 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-rose-700 group-hover:translate-x-1 transition-transform">
                <span>Start exam portal</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Main Split View: Course Modules (Left 7 cols) & Coursework/Exam Readiness (Right 5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
        {/* Left Column: Academic Curriculum & Modules (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider">
              Course Curriculum & Modules
            </h2>
            <button
              onClick={() => onNavigate('COURSES')}
              className="text-xs font-bold text-blue-700 hover:text-blue-900 transition flex items-center gap-1"
            >
              <span>View all ({lessons.length})</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-4">
            {lessons.slice(0, 3).map((lesson, idx) => (
              <div
                key={lesson.id}
                onClick={() => onNavigate('COURSES')}
                className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/90 shadow-xs hover:border-blue-400 hover:shadow-md transition cursor-pointer space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200">
                      Module {idx + 1}
                    </span>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700">
                      Offline Ready
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-500">
                    {lesson.estimatedMinutes ? `${lesson.estimatedMinutes} mins` : 'Self-paced'}
                  </div>
                </div>

                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
                  {lesson.title}
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                  {lesson.description}
                </p>
              </div>
            ))}

            {lessons.length === 0 && (
              <div className="bg-white p-8 rounded-2xl border border-dashed border-slate-200 text-center text-slate-400 text-xs">
                No offline lessons downloaded yet. Open Course Curriculum to view and download study modules.
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Pending Coursework & Examination Readiness (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs sm:text-sm font-bold text-slate-900 uppercase tracking-wider">
                Coursework & Submissions
              </h2>
              <button
                onClick={() => onNavigate('ASSIGNMENTS')}
                className="text-xs font-bold text-blue-700 hover:text-blue-900 transition flex items-center gap-1"
              >
                <span>View all</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Assignments List */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-indigo-700" />
                  <span>Active Assignments</span>
                </span>
                <span className="text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200 px-2.5 py-0.5 rounded-full">
                  {assignments.length} Available
                </span>
              </div>

              <div className="space-y-3">
                {assignments.slice(0, 2).map(asgn => (
                  <div
                    key={asgn.id}
                    onClick={() => onNavigate('ASSIGNMENTS')}
                    className="p-4 rounded-xl bg-slate-50/80 hover:bg-indigo-50/50 border border-slate-200/80 hover:border-indigo-200 transition cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">{asgn.title}</div>
                      <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-2">
                        <Clock className="w-3 h-3 text-amber-600" />
                        <span>Marks: {asgn.totalMarks}</span>
                      </div>
                    </div>
                    <button className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-xs shrink-0">
                      Open
                    </button>
                  </div>
                ))}

                {assignments.length === 0 && (
                  <div className="text-center text-xs text-slate-400 py-3">
                    No active assignments found.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Exam Readiness Card */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-xs flex items-center justify-between gap-6">
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-900 uppercase tracking-wider">Examination Portal</div>
              <div className="text-xs text-slate-500">
                {exams.length > 0
                  ? `${exams.length} ${exams.length === 1 ? 'assessment' : 'assessments'} ready for offline access`
                  : 'All exams up to date'}
              </div>
              <div className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5 pt-1">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Kiosk Lock & Local Autosave Active</span>
              </div>
            </div>

            {canExams && (
              <button
                onClick={() => onNavigate('EXAMS')}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow-xs shrink-0"
              >
                Start Exam
              </button>
            )}
          </div>

          {/* Storage Quota Health */}
          <StorageQuotaCard />

          {/* Compact Unobtrusive Sync & Node State Footer Pill */}
          <div className="bg-slate-50 p-3.5 px-4 rounded-2xl border border-slate-200 flex items-center justify-between text-xs text-slate-500 shadow-xs">
            <div className="flex items-center gap-2.5">
              <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`} />
              <span className="text-slate-700 font-medium">
                {isOnline ? 'Local node synchronized with cloud' : 'Operating offline (mutations queued)'}
              </span>
            </div>
            {canDiagnostics && (
              <button
                onClick={() => onNavigate('TELEMETRY')}
                className="text-blue-700 hover:text-blue-900 font-semibold text-xs"
              >
                Diagnostics →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
