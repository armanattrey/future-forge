import React, { useState } from 'react';
import { LessonResource } from '@edusync/shared';
import { renderMarkdownWithMath } from '../utils/markdown';
import {
  X,
  Download,
  FileText,
  FileCode,
  File,
  Check,
  Copy,
  Printer,
  ZoomIn,
  ZoomOut,
  Maximize2,
  BookOpen
} from 'lucide-react';

interface ResourceModalProps {
  resource: LessonResource | null;
  onClose: () => void;
}

export const ResourceModal: React.FC<ResourceModalProps> = ({ resource, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [zoom, setZoom] = useState(100);

  if (!resource) return null;

  const handleDownload = () => {
    const content = resource.content || `File: ${resource.title}\nSize: ${resource.sizeBytes} bytes\nSHA-256: ${resource.sha256Checksum}`;
    const mime = resource.type === 'pdf' ? 'application/pdf' : resource.type === 'code' ? 'text/plain' : 'text/markdown';
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = resource.title.replace(/[\(\)]/g, '').replace(/\s+/g, '_') + (resource.type === 'code' ? '.py' : resource.type === 'pdf' ? '.pdf' : '.txt');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopy = () => {
    if (resource.content) {
      navigator.clipboard.writeText(resource.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const renderContent = () => {
    if (resource.type === 'code') {
      const lines = (resource.content || '').split('\n');
      return (
        <div className="bg-[#0f172a] text-slate-100 rounded-xl p-4 font-mono text-xs overflow-x-auto leading-relaxed border border-slate-800">
          <table className="w-full border-collapse">
            <tbody>
              {lines.map((line, idx) => (
                <tr key={idx} className="hover:bg-slate-800/50">
                  <td className="text-slate-500 select-none pr-4 text-right w-10 border-r border-slate-800 text-[11px]">
                    {idx + 1}
                  </td>
                  <td className="pl-4 whitespace-pre font-mono text-slate-200">
                    {line}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    if (resource.type === 'pdf') {
      const html = resource.content
        ? renderMarkdownWithMath(resource.content)
        : '<p>Loading document content...</p>';

      return (
        <div className="space-y-4">
          {/* PDF Viewer Top Toolbar */}
          <div className="bg-slate-100 border border-slate-200 rounded-xl p-2 px-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-700">Document Reader</span>
              <span className="text-slate-400">•</span>
              <span className="text-slate-500 font-medium">Pages: {resource.pages || 3}</span>
              <span className="text-slate-400">•</span>
              <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded text-[10px]">
                Downloaded for Offline
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setZoom(z => Math.max(z - 10, 70))}
                className="p-1.5 hover:bg-slate-200 rounded text-slate-600 transition"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-[11px] text-slate-600 w-12 text-center">
                {zoom}%
              </span>
              <button
                onClick={() => setZoom(z => Math.min(z + 10, 150))}
                className="p-1.5 hover:bg-slate-200 rounded text-slate-600 transition"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <div className="h-4 w-px bg-slate-300 mx-1" />
              <button
                onClick={() => window.print()}
                className="p-1.5 hover:bg-slate-200 rounded text-slate-600 transition"
                title="Print Document"
              >
                <Printer className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Academic Paper Surface */}
          <div
            style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
            className="transition-transform duration-150"
          >
            <div className="bg-white border border-slate-300 rounded-xl p-8 sm:p-12 shadow-md max-w-3xl mx-auto space-y-6 text-slate-800">
              <div className="border-b border-slate-200 pb-4 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold tracking-widest text-blue-900 uppercase">
                    EduSync • Course Resource Library
                  </span>
                  <div className="text-xs text-slate-500 mt-0.5 font-medium">
                    Department of Computer Science & Engineering
                  </div>
                </div>
                <div className="w-8 h-8 rounded-lg bg-blue-900 text-white font-black text-xs flex items-center justify-center">
                  E
                </div>
              </div>

              <div
                className="prose max-w-none text-xs sm:text-sm leading-relaxed text-slate-800 space-y-4"
                dangerouslySetInnerHTML={{ __html: html }}
              />

              <div className="border-t border-slate-200 pt-4 text-center text-[10px] text-slate-400 font-mono">
                Official Course Resource • Verified with Local Storage
              </div>
            </div>
          </div>
        </div>
      );
    }

    // Generic text/notes
    const html = resource.content
      ? renderMarkdownWithMath(resource.content)
      : '<p>Loading document content...</p>';

    return (
      <div
        className="prose max-w-none text-xs sm:text-sm leading-relaxed text-slate-800 space-y-4 bg-white p-6 rounded-xl border border-slate-200"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-hidden animate-in fade-in duration-150">
      <div className="w-full max-w-4xl bg-slate-50 border border-slate-200 rounded-2xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Modal Top Bar */}
        <div className="p-4 bg-white border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center font-bold">
              {resource.type === 'pdf' ? (
                <FileText className="w-5 h-5 text-blue-900" />
              ) : resource.type === 'code' ? (
                <FileCode className="w-5 h-5 text-indigo-700" />
              ) : (
                <File className="w-5 h-5 text-purple-700" />
              )}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900 tracking-tight">
                  {resource.title}
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 uppercase">
                  {resource.type}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                {(resource.sizeBytes / 1024).toFixed(1)} KB • Downloaded Offline
              </div>
            </div>
          </div>

          {/* Action buttons + Close Cross (X) Button */}
          <div className="flex items-center gap-2">
            {resource.type === 'code' && (
              <button
                onClick={handleCopy}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition"
                title="Copy Code"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            )}

            <button
              onClick={handleDownload}
              className="px-3 py-1.5 bg-blue-900 hover:bg-blue-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 transition shadow-sm"
              title="Save to local device"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save File</span>
            </button>

            {/* Cross Option on Top Right */}
            <button
              onClick={onClose}
              className="p-2 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-900 transition ml-1"
              title="Close (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Scrollable Content Viewport */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1">
          {renderContent()}
        </div>
      </div>
    </div>
  );
};
