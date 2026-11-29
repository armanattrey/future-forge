import React, { useState, useEffect } from 'react';
import {
  Code2,
  Terminal as TerminalIcon,
  GitBranch,
  FileCode,
  Folder,
  CornerLeftUp,
  Save,
  Check
} from 'lucide-react';
import { DensityMode } from '../../types';

interface DevWorkspaceProps {
  density: DensityMode;
  onLogAudit: (action: string, domain: string, details: string) => void;
}

export const DevWorkspace: React.FC<DevWorkspaceProps> = ({ onLogAudit }) => {
  const [currentDir, setCurrentDir] = useState('');
  const [files, setFiles] = useState<{ name: string; path: string; isDirectory: boolean; size: string; classification: string }[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>('README.md');
  const [fileContent, setFileContent] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [gitCommits, setGitCommits] = useState<{ hash: string; msg: string; author: string; time: string }[]>([]);
  const [terminalInput, setTerminalInput] = useState('');
  const [isExecuting, setIsExecuting] = useState(false);
  const [terminalOutput, setTerminalOutput] = useState<string[]>([
    'NOVA Local Shell (macOS Darwin)',
    'Ready. Run any command (e.g. "ls -la", "git status", "ollama list", "node -v"):'
  ]);

  const loadFiles = (dirPath: string = currentDir) => {
    fetch(`/api/files?path=${encodeURIComponent(dirPath)}`)
      .then(res => res.json())
      .then(data => {
        if (data.files) {
          setFiles(data.files);
        }
      })
      .catch(() => {});
  };

  const loadGitCommits = () => {
    fetch('/api/git/commits')
      .then(res => res.json())
      .then(data => {
        if (data.commits) setGitCommits(data.commits);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadFiles(currentDir);
  }, [currentDir]);

  useEffect(() => {
    if (!selectedFile) return;
    fetch(`/api/files/content?filename=${encodeURIComponent(selectedFile)}`)
      .then(res => res.json())
      .then(data => {
        if (data.content !== undefined) {
          setFileContent(data.content);
        }
      })
      .catch(() => {});
  }, [selectedFile]);

  useEffect(() => {
    loadGitCommits();
  }, []);

  const handleGoUp = () => {
    if (!currentDir) return;
    const parts = currentDir.split('/').filter(Boolean);
    parts.pop();
    setCurrentDir(parts.join('/'));
  };

  const handleSaveFile = () => {
    if (!selectedFile) return;
    setIsSaving(true);
    fetch('/api/files/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: selectedFile, content: fileContent })
    })
      .then(res => res.json())
      .then(data => {
        setIsSaving(false);
        if (data.success) {
          setJustSaved(true);
          setTimeout(() => setJustSaved(false), 2000);
          onLogAudit('FILE_SAVE', 'Editor', `Saved changes to ${selectedFile}`);
        }
      })
      .catch(() => setIsSaving(false));
  };

  const handleTerminalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = terminalInput.trim();
    if (!cmd) return;

    if (cmd === 'clear') {
      setTerminalOutput(['Terminal ready.']);
      setTerminalInput('');
      return;
    }

    setIsExecuting(true);
    setTerminalOutput(prev => [...prev, `$ ${cmd}`]);
    setTerminalInput('');

    fetch('/api/terminal/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command: cmd })
    })
      .then(res => res.json())
      .then(data => {
        setIsExecuting(false);
        setTerminalOutput(prev => [...prev, data.output?.trim() || '(No output)']);
        loadFiles(currentDir);
        loadGitCommits();
      })
      .catch(err => {
        setIsExecuting(false);
        setTerminalOutput(prev => [...prev, `Error: ${err.message}`]);
      });
  };

  return (
    <div className="grid grid-cols-12 gap-2.5 h-[calc(100vh-48px)] p-2.5 overflow-hidden text-xs">
      {/* Left: Recursive Workspace Files */}
      <div className="col-span-12 md:col-span-3 lg:col-span-2 nova-panel rounded-lg flex flex-col overflow-hidden">
        <div className="nova-panel-header px-3 py-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-medium text-slate-200 truncate">
            <FileCode className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span className="truncate">{currentDir || 'Workspace'}</span>
          </div>
          {currentDir && (
            <button onClick={handleGoUp} className="p-0.5 text-slate-400 hover:text-slate-100" title="Up one folder">
              <CornerLeftUp className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="p-1.5 space-y-0.5 overflow-y-auto flex-1 font-mono">
          {files.map(f => (
            <button
              key={f.path || f.name}
              onClick={() => (f.isDirectory ? setCurrentDir(f.path || f.name) : setSelectedFile(f.path || f.name))}
              className={`w-full flex items-center justify-between p-2 rounded transition-colors text-left ${
                selectedFile === (f.path || f.name)
                  ? 'bg-slate-800 text-slate-100 border border-slate-700/80'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
              }`}
            >
              <div className="flex items-center gap-2 truncate">
                {f.isDirectory ? (
                  <Folder className="w-3 h-3 text-amber-400 shrink-0" />
                ) : (
                  <Code2 className="w-3 h-3 text-slate-400 shrink-0" />
                )}
                <span className="truncate">{f.name}</span>
              </div>
              <span className="text-[9px] px-1 rounded text-slate-500">
                {f.size}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Center: Code Editor & Shell */}
      <div className="col-span-12 md:col-span-6 lg:col-span-7 flex flex-col gap-2.5 overflow-hidden">
        <div className="nova-panel rounded-lg flex-1 flex flex-col overflow-hidden">
          <div className="nova-panel-header px-3.5 py-1.5 flex items-center justify-between">
            <span className="font-mono text-slate-200 text-xs font-medium">{selectedFile || 'No file selected'}</span>
            <button
              onClick={handleSaveFile}
              disabled={isSaving || !selectedFile}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs transition-colors border border-slate-700"
            >
              {justSaved ? (
                <>
                  <Check className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-400">Saved</span>
                </>
              ) : (
                <>
                  <Save className="w-3 h-3 text-sky-400" />
                  <span>{isSaving ? 'Saving...' : 'Save File'}</span>
                </>
              )}
            </button>
          </div>
          <div className="flex-1 p-3 bg-nova-bg font-mono overflow-auto text-slate-300">
            <textarea
              value={fileContent}
              onChange={e => setFileContent(e.target.value)}
              className="w-full h-full bg-transparent resize-none focus:outline-none leading-relaxed text-xs"
              spellCheck={false}
            />
          </div>
        </div>

        <div className="nova-panel rounded-lg h-48 flex flex-col overflow-hidden">
          <div className="nova-panel-header px-3 py-1.5 flex items-center justify-between">
            <div className="flex items-center gap-2 font-mono text-[11px] text-slate-300">
              <TerminalIcon className="w-3.5 h-3.5 text-emerald-400" />
              <span>Host Shell (Darwin zsh)</span>
            </div>
            {isExecuting && <span className="text-[10px] text-sky-400 animate-pulse font-mono">Running...</span>}
          </div>
          <div className="flex-1 p-2 bg-black/95 font-mono text-[11px] text-slate-300 overflow-y-auto space-y-0.5">
            {terminalOutput.map((line, i) => (
              <div key={i} className="leading-tight text-slate-300 whitespace-pre-wrap">{line}</div>
            ))}
          </div>
          <form onSubmit={handleTerminalSubmit} className="flex items-center px-2 py-1 bg-slate-950 border-t border-slate-800">
            <span className="text-emerald-400 font-mono text-xs mr-2">nova$</span>
            <input
              type="text"
              value={terminalInput}
              onChange={e => setTerminalInput(e.target.value)}
              placeholder="Run command (e.g. ls, git status, ollama list)..."
              className="w-full bg-transparent text-xs text-slate-100 font-mono focus:outline-none"
            />
          </form>
        </div>
      </div>

      {/* Right: Git History */}
      <div className="col-span-12 md:col-span-3 lg:col-span-3 flex flex-col gap-2.5 overflow-hidden">
        <div className="nova-panel rounded-lg flex-1 flex flex-col overflow-hidden">
          <div className="nova-panel-header px-3 py-1.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-medium text-slate-200">
              <GitBranch className="w-3.5 h-3.5 text-amber-400" />
              <span>Git Commits</span>
            </div>
            <span className="text-[10px] text-slate-500 font-mono">{gitCommits.length}</span>
          </div>
          <div className="p-2 space-y-1.5 overflow-y-auto flex-1 font-mono text-[10px]">
            {gitCommits.length === 0 ? (
              <div className="p-4 text-center text-slate-500">No commits found in active repository.</div>
            ) : (
              gitCommits.map(c => (
                <div key={c.hash} className="p-2 rounded nova-card">
                  <div className="flex items-center justify-between">
                    <span className="text-amber-400 font-semibold">{c.hash}</span>
                    <span className="text-slate-500">{c.time}</span>
                  </div>
                  <div className="text-slate-300 truncate mt-0.5">{c.msg}</div>
                  <div className="text-slate-500 text-[9px] mt-0.5">{c.author}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
