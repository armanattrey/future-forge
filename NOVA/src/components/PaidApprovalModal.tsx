import React from 'react';
import { AlertTriangle, DollarSign, Cpu, Check, X, ShieldAlert } from 'lucide-react';

interface PaidApprovalModalProps {
  isOpen: boolean;
  onClose: () => void;
  approvalData: {
    approvalId: string;
    provider: string;
    model: string;
    taskTitle: string;
    inputTokens: number;
    estimatedCostUsd: number;
    exactPayloadPreview: string;
    timestamp: string;
  } | null;
  onConfirm: () => void;
  onReject: () => void;
}

export const PaidApprovalModal: React.FC<PaidApprovalModalProps> = ({
  isOpen,
  onClose,
  approvalData,
  onConfirm,
  onReject
}) => {
  if (!isOpen || !approvalData) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-nova-panel border border-amber-500/40 rounded-xl max-w-xl w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-3.5 bg-amber-950/20 border-b border-amber-900/40 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-md bg-amber-500/20 text-amber-400">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-100 text-sm">Paid API Confirmation</h3>
              <p className="text-xs text-amber-300/80 font-mono">Zero-Spend Policy Active</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 p-1 rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 text-xs">
          {/* Summary Box */}
          <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-slate-900/80 border border-slate-800 font-mono">
            <div>
              <span className="text-slate-500 block text-[10px] uppercase">Target Provider</span>
              <span className="text-slate-200 font-medium">{approvalData.provider}</span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px] uppercase">Model Identifier</span>
              <span className="text-slate-200 font-medium">{approvalData.model}</span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px] uppercase">Token Estimate</span>
              <span className="text-slate-200 font-medium">{approvalData.inputTokens} Input (~800 Out)</span>
            </div>
            <div>
              <span className="text-slate-500 block text-[10px] uppercase">Estimated Billable Cost</span>
              <span className="text-amber-400 font-semibold text-sm">
                ${approvalData.estimatedCostUsd.toFixed(4)} USD
              </span>
            </div>
          </div>

          {/* Decision 25: Exact Data Preview */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-medium text-slate-300">Payload Preview:</span>
              <span className="text-[10px] text-slate-500 font-mono">ID: {approvalData.approvalId}</span>
            </div>
            <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 font-mono text-slate-300 max-h-36 overflow-y-auto leading-relaxed select-all">
              {approvalData.exactPayloadPreview}
            </div>
          </div>

          <div className="flex items-start gap-2 p-2.5 rounded bg-slate-900/60 border border-slate-800 text-slate-400">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="leading-snug">
              NOVA policy enforces strict zero-spend by default. Authorizing this request will debit your account. Alternatively, reject to fall back onto resident Apple Silicon local models at $0.00 cost.
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 bg-slate-950/80 border-t border-nova-border flex items-center justify-between gap-3">
          <button
            onClick={onReject}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 font-medium transition-colors"
          >
            <Cpu className="w-3.5 h-3.5 text-sky-400" />
            <span>Fallback to Local Model ($0.00)</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3 py-1.5 text-slate-400 hover:text-slate-200"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-slate-950 font-semibold transition-colors"
            >
              <DollarSign className="w-3.5 h-3.5" />
              <span>Authorize ${approvalData.estimatedCostUsd.toFixed(4)} USD</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
