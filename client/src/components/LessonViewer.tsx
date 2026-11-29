import React, { useState, useEffect } from 'react';
import { Lesson, LessonResource } from '@edusync/shared';
import { localDB } from '../services/db';
import { networkManager } from '../services/network';
import { renderMarkdownWithMath } from '../utils/markdown';
import { BookOpen, Download, CheckCircle2, FileText, Clock, HardDrive, FileCode, ExternalLink } from 'lucide-react';
import { ResourceModal } from './ResourceModal';

export const LessonViewer: React.FC = () => {
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [cachedIds, setCachedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [previewResource, setPreviewResource] = useState<LessonResource | null>(null);

  useEffect(() => {
    loadLessons();
  }, []);

  const loadLessons = async () => {
    setLoading(true);
    try {
      // 1. Check local IndexedDB cache first
      const localCached = await localDB.getLessons();
      if (localCached.length > 0) {
        setLessons(localCached);
        setSelectedLesson(localCached[0]);
        setCachedIds(new Set(localCached.map(l => l.id)));
      }

      // 2. If online, fetch fresh server metadata and reconcile
      if (networkManager.isOnline()) {
        const res = await networkManager.fetch('/api/lessons');
        if (res.ok) {
          const data = await res.json();
          const remoteLessons: Lesson[] = data.lessons || [];
          setLessons(remoteLessons);
          await localDB.saveLessons(remoteLessons);
          setCachedIds(new Set(remoteLessons.map(l => l.id)));
          if (remoteLessons.length > 0) {
            setSelectedLesson(prev =>
              prev ? remoteLessons.find(r => r.id === prev.id) || remoteLessons[0] : remoteLessons[0]
            );
          }
        }
      }
    } catch (e) {
      console.warn('Network fetch failed, using local offline lessons:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadOffline = async (lesson: Lesson) => {
    setDownloadingId(lesson.id);
    try {
      await localDB.saveLessons([lesson]);
      setCachedIds(prev => new Set([...prev, lesson.id]));
    } catch (err) {
      console.error('Failed to download lesson:', err);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadAllOffline = async () => {
    setDownloadingId('ALL');
    try {
      await localDB.saveLessons(lessons);
      setCachedIds(new Set(lessons.map(l => l.id)));
    } catch (err) {
      console.error('Failed to download all lessons:', err);
    } finally {
      setDownloadingId(null);
    }
  };

  const renderMarkdown = (content: string) => {
    try {
      return renderMarkdownWithMath(content);
    } catch (e) {
      return content;
    }
  };

  if (loading && lessons.length === 0) {
    return (
      <div className="flex items-center justify-center p-12 text-slate-500">
        <Clock className="w-5 h-5 animate-spin mr-2 text-blue-900" />
        <span>Loading curriculum from local storage...</span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Column: Lesson Modules List (4 cols) */}
      <div className="lg:col-span-4 space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-blue-900" />
              <span>Curriculum Modules</span>
            </h2>
            <button
              onClick={handleDownloadAllOffline}
              disabled={downloadingId !== null}
              className="text-xs font-semibold px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-900 rounded-lg border border-blue-200 flex items-center gap-1 transition"
            >
              <Download className="w-3 h-3" />
              <span>Download All</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {lessons.map(lesson => {
              const isSelected = selectedLesson?.id === lesson.id;
              const isCached = cachedIds.has(lesson.id);

              return (
                <div
                  key={lesson.id}
                  onClick={() => setSelectedLesson(lesson)}
                  className={`p-3.5 rounded-xl cursor-pointer border transition text-left ${
                    isSelected
                      ? 'bg-blue-50/70 border-blue-300 shadow-sm'
                      : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[10px] font-bold text-blue-900 uppercase tracking-wider">
                      {lesson.moduleTitle}
                    </span>
                    {isCached ? (
                      <span className="flex items-center gap-1 text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Downloaded</span>
                      </span>
                    ) : (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadOffline(lesson);
                        }}
                        disabled={downloadingId === lesson.id}
                        className="text-[10px] text-slate-500 hover:text-blue-900 flex items-center gap-0.5"
                      >
                        <Download className="w-3 h-3" />
                        <span>Download</span>
                      </button>
                    )}
                  </div>

                  <h3 className="text-xs font-bold text-slate-900 mt-1 line-clamp-1">
                    {lesson.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                    {lesson.description}
                  </p>

                  <div className="flex items-center gap-3 mt-2 text-[10px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>{lesson.estimatedMinutes} mins</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <HardDrive className="w-3 h-3" />
                      <span>{lesson.resources.length} files</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right Column: Selected Lesson Content (8 cols) */}
      <div className="lg:col-span-8">
        {selectedLesson ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
            {/* Clean Header without hash clutter */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-900 border border-blue-200">
                  {selectedLesson.moduleTitle}
                </span>
                <span className="text-xs text-slate-400 font-medium">
                  Estimated: {selectedLesson.estimatedMinutes} mins
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                {selectedLesson.title}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                {selectedLesson.description}
              </p>
            </div>

            {/* Offline Status Banner */}
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-slate-700">
                  {cachedIds.has(selectedLesson.id)
                    ? 'Saved to Local Device — Fully readable without internet access.'
                    : 'Available online. Click to save permanently offline.'}
                </span>
              </div>
              {!cachedIds.has(selectedLesson.id) && (
                <button
                  onClick={() => handleDownloadOffline(selectedLesson)}
                  disabled={downloadingId === selectedLesson.id}
                  className="px-3 py-1.5 bg-[#1e3a8a] hover:bg-[#172554] text-white rounded-lg font-semibold flex items-center gap-1 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download for Offline</span>
                </button>
              )}
            </div>

            {/* Markdown Content Body */}
            <div
              className="prose max-w-none text-xs sm:text-sm leading-relaxed border-t border-slate-100 pt-6 text-slate-800 space-y-4"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(selectedLesson.contentMarkdown) }}
            />

            {/* Attached Resources (Clickable & Opens Hovering Reader Modal) */}
            {selectedLesson.resources.length > 0 && (
              <div className="border-t border-slate-100 pt-5">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Attached Study Resources
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    Click any file to preview offline
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {selectedLesson.resources.map(res => (
                    <div
                      key={res.id}
                      onClick={() => setPreviewResource(res)}
                      className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-blue-400 hover:bg-blue-50/30 transition-all cursor-pointer flex items-center justify-between text-xs group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-blue-900 group-hover:bg-blue-900 group-hover:text-white transition">
                          {res.type === 'pdf' ? (
                            <FileText className="w-4 h-4" />
                          ) : res.type === 'code' ? (
                            <FileCode className="w-4 h-4" />
                          ) : (
                            <FileText className="w-4 h-4" />
                          )}
                        </div>
                        <div className="truncate">
                          <div className="font-bold text-slate-800 group-hover:text-blue-950 transition truncate">
                            {res.title}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {(res.sizeBytes / 1024).toFixed(1)} KB • {res.type.toUpperCase()}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                          Downloaded
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-900 transition" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-400">
            Select a module to begin reading
          </div>
        )}
      </div>

      {/* Hovering Reader Modal in Same Tab with Top-Right Close Button */}
      {previewResource && (
        <ResourceModal
          resource={previewResource}
          onClose={() => setPreviewResource(null)}
        />
      )}
    </div>
  );
};
