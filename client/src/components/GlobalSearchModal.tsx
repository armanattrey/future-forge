import React, { useState, useEffect, useRef } from 'react';
import { searchOfflineWorkspace, SearchResult, SearchResultType } from '../services/searchIndex';
import { Search, X, BookOpen, FileCheck2, Shield, FileText, ArrowRight } from 'lucide-react';
import type { TabType } from '../App';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (tab: TabType) => void;
}

const TYPE_META: Record<SearchResultType, { label: string; tab: TabType; badgeClass: string; Icon: any }> = {
  LESSON: { label: 'Curriculum', tab: 'COURSES', badgeClass: 'bg-blue-50 text-blue-800 border-blue-200', Icon: BookOpen },
  ASSIGNMENT: { label: 'Assignment', tab: 'ASSIGNMENTS', badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200', Icon: FileCheck2 },
  EXAM: { label: 'Exam', tab: 'EXAMS', badgeClass: 'bg-rose-50 text-rose-800 border-rose-200', Icon: Shield },
  DOC: { label: 'Group Doc', tab: 'DOCS', badgeClass: 'bg-purple-50 text-purple-800 border-purple-200', Icon: FileText },
};

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({ isOpen, onClose, onNavigate }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQuery('');
      setResults([]);
    }
  }, [isOpen]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (!query.trim()) {
        setResults([]);
        return;
      }
      setIsSearching(true);
      const hits = await searchOfflineWorkspace(query);
      if (active) {
        setResults(hits);
        setIsSearching(false);
      }
    };
    const timer = setTimeout(run, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-start justify-center pt-20 px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center gap-3">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search offline lessons, assignments, exams, and notes..."
            className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-3 sm:p-4 space-y-2">
          {!query.trim() ? (
            <div className="py-10 text-center text-xs text-slate-400">
              Type a keyword to search across all locally cached IndexedDB content.
            </div>
          ) : isSearching ? (
            <div className="py-10 text-center text-xs text-slate-400">Searching local index...</div>
          ) : results.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No offline matches found for "{query}".
            </div>
          ) : (
            results.map(item => {
              const meta = TYPE_META[item.type];
              const Icon = meta.Icon;
              return (
                <button
                  key={`${item.type}-${item.id}`}
                  onClick={() => {
                    onNavigate(meta.tab);
                    onClose();
                  }}
                  className="w-full text-left p-4 rounded-2xl border border-slate-200/80 hover:border-blue-300 hover:bg-blue-50/40 transition flex items-start justify-between gap-4 group"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 ${meta.badgeClass}`}>
                        <Icon className="w-3 h-3" />
                        {meta.label}
                      </span>
                      <span className="text-[11px] text-slate-400 truncate">{item.subtitle}</span>
                    </div>
                    <div className="text-sm font-bold text-slate-900 group-hover:text-blue-800 truncate">
                      {item.title}
                    </div>
                    {item.snippet && (
                      <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">{item.snippet}</p>
                    )}
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 shrink-0 mt-1" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
