import React, { useState } from 'react';
import {
  CheckSquare,
  Play,
  CheckCircle2,
  Plus,
  RotateCcw
} from 'lucide-react';
import { TaskCheckpoint, DensityMode } from '../../types';

interface ProductivityWorkspaceProps {
  density: DensityMode;
  tasks: TaskCheckpoint[];
  onResumeTask: (taskId: string) => void;
  onRetryStep: (taskId: string, stepIndex: number) => void;
  onCreateTask: (title: string, profile: string) => void;
  onLogAudit: (action: string, domain: string, details: string) => void;
}

export const ProductivityWorkspace: React.FC<ProductivityWorkspaceProps> = ({
  tasks,
  onResumeTask,
  onRetryStep,
  onCreateTask
}) => {
  const [selectedTaskId, setSelectedTaskId] = useState<string>(tasks[0]?.taskId || '');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [showNewTaskDialog, setShowNewTaskDialog] = useState(false);

  const selectedTask = tasks.find(t => t.taskId === selectedTaskId) || tasks[0];

  const handleCreateNewTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    onCreateTask(newTaskTitle.trim(), 'Productivity');
    setNewTaskTitle('');
    setShowNewTaskDialog(false);
  };

  return (
    <div className="grid grid-cols-12 gap-2.5 h-[calc(100vh-48px)] p-2.5 overflow-hidden text-xs">
      {/* Left: Tasks Queue */}
      <div className="col-span-12 md:col-span-4 lg:col-span-3 nova-panel rounded-lg flex flex-col overflow-hidden">
        <div className="nova-panel-header px-3 py-2 flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-medium text-slate-200">
            <CheckSquare className="w-3.5 h-3.5 text-emerald-400" />
            <span>Autonomous Tasks</span>
          </div>
          <button
            onClick={() => setShowNewTaskDialog(true)}
            className="flex items-center gap-1 text-[10px] text-slate-300 bg-slate-800 hover:bg-slate-700 px-2 py-0.5 rounded border border-slate-700 transition-colors"
          >
            <Plus className="w-3 h-3 text-emerald-400" />
            <span>New</span>
          </button>
        </div>

        <div className="p-2 space-y-1.5 overflow-y-auto flex-1 font-mono">
          {tasks.length === 0 ? (
            <div className="p-4 text-center text-slate-500 font-sans">
              No tasks active. Click <strong>New</strong> to run a multi-step local Ollama task.
            </div>
          ) : (
            tasks.map(t => {
              const isSelected = t.taskId === selectedTask?.taskId;
              return (
                <button
                  key={t.taskId}
                  onClick={() => setSelectedTaskId(t.taskId)}
                  className={`w-full p-2.5 rounded-lg border text-left transition-all ${
                    isSelected
                      ? 'bg-slate-800/90 border-slate-600 text-slate-100 shadow-sm'
                      : 'nova-card text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-slate-200 text-xs">{t.taskId}</span>
                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-medium ${
                      t.status === 'completed'
                        ? 'bg-emerald-950/60 text-emerald-400'
                        : t.status === 'failed'
                        ? 'bg-red-950/60 text-red-400'
                        : 'bg-sky-950/60 text-sky-400'
                    }`}>
                      {t.status.toUpperCase()}
                    </span>
                  </div>
                  <div className="text-slate-300 text-xs font-sans line-clamp-1 mb-1.5">{t.title}</div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>Step {t.currentStep}/{t.totalSteps}</span>
                    <span>{t.lastCheckpointTime}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Center: Task Execution Graph */}
      <div className="col-span-12 md:col-span-8 lg:col-span-9 flex flex-col gap-2.5 overflow-hidden">
        {selectedTask ? (
          <div className="nova-panel rounded-lg flex-1 flex flex-col overflow-hidden">
            <div className="nova-panel-header px-4 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-semibold text-slate-100">{selectedTask.taskId}</span>
                <span className="text-slate-300 text-xs font-medium">{selectedTask.title}</span>
              </div>
              <div className="flex items-center gap-2">
                {selectedTask.status !== 'completed' && (
                  <button
                    onClick={() => onResumeTask(selectedTask.taskId)}
                    className="flex items-center gap-1.5 px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-semibold text-xs transition-colors shadow-sm"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Run Next Step (Ollama)</span>
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 flex-1 overflow-y-auto space-y-2.5">
              {selectedTask.steps.map(step => (
                <div
                  key={step.index}
                  className={`p-3 rounded-lg border transition-all space-y-2 ${
                    step.status === 'completed'
                      ? 'nova-card text-slate-300'
                      : step.status === 'active'
                      ? 'bg-sky-950/20 border-sky-600/60'
                      : step.status === 'failed'
                      ? 'bg-red-950/20 border-red-700/60'
                      : 'nova-card opacity-65'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-5 h-5 rounded-full flex items-center justify-center font-mono text-[10px] font-semibold ${
                        step.status === 'completed'
                          ? 'bg-emerald-950 text-emerald-400'
                          : step.status === 'active'
                          ? 'bg-sky-950 text-sky-400 border border-sky-600'
                          : 'bg-slate-900 text-slate-500'
                      }`}>
                        {step.status === 'completed' ? <CheckCircle2 className="w-3 h-3" /> : step.index}
                      </div>
                      <span className="font-medium text-slate-200 text-xs">{step.name}</span>
                    </div>
                    <div className="flex items-center gap-2 font-mono text-[10px]">
                      <span className="text-slate-400">{step.agent}</span>
                      <span className="text-slate-600">•</span>
                      <span className="text-sky-400">{step.model}</span>
                      {step.status === 'failed' && (
                        <button
                          onClick={() => onRetryStep(selectedTask.taskId, step.index)}
                          className="ml-2 flex items-center gap-1 px-2 py-0.5 rounded bg-amber-950/60 text-amber-300 border border-amber-700/60"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Retry Fallback</span>
                        </button>
                      )}
                    </div>
                  </div>
                  {step.outputPreview && (
                    <div className="p-2.5 rounded bg-slate-950/80 border border-slate-800 font-mono text-[11px] text-slate-300 whitespace-pre-wrap">
                      {step.outputPreview}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="nova-panel rounded-lg flex-1 flex items-center justify-center text-slate-500">
            No task selected.
          </div>
        )}
      </div>

      {/* New Task Dialog */}
      {showNewTaskDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="nova-panel rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <h3 className="font-semibold text-slate-100 text-sm">New Autonomous Task</h3>
            <form onSubmit={handleCreateNewTask} className="space-y-3">
              <input
                type="text"
                autoFocus
                value={newTaskTitle}
                onChange={e => setNewTaskTitle(e.target.value)}
                placeholder="Describe what NOVA should plan and execute..."
                className="w-full p-2 rounded nova-input text-xs focus:outline-none"
              />
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewTaskDialog(false)}
                  className="px-3 py-1.5 text-slate-400 hover:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-semibold transition-colors"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
