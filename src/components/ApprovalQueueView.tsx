import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckSquare,
  Play,
  RotateCcw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  ActionType,
  DeletionMode,
  ExecutionLogEntry,
  Language,
  PlannedAction,
} from '../types/organizer';
import { formatBytes } from '../engine/classifier';
import { UI_COPY } from '../i18n/translations';

interface ApprovalQueueViewProps {
  lang: Language;
  actions: PlannedAction[];
  logs: ExecutionLogEntry[];
  dryRun: boolean;
  onToggleDryRun: (next: boolean) => void;
  deletionMode: DeletionMode;
  onChangeDeletionMode: (mode: DeletionMode) => void;
  onRebuildPlan: () => void;
  onToggleApprove: (actionId: string) => void;
  onApproveAll: () => void;
  onUncheckAll: () => void;
  onRejectSelected: () => void;
  onExecuteApproved: () => void;
  onRollbackLog: (entry: ExecutionLogEntry) => void;
}

export const ApprovalQueueView: React.FC<ApprovalQueueViewProps> = ({
  lang,
  actions,
  logs,
  dryRun,
  onToggleDryRun,
  deletionMode,
  onChangeDeletionMode,
  onRebuildPlan,
  onToggleApprove,
  onApproveAll,
  onUncheckAll,
  onRejectSelected,
  onExecuteApproved,
  onRollbackLog,
}) => {
  const t = UI_COPY[lang];
  const [filterType, setFilterType] = useState<ActionType | 'All'>('All');
  const [permanentConsent, setPermanentConsent] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const visibleActions = useMemo(() => {
    return actions.filter((a) => !a.rejected && (filterType === 'All' || a.actionType === filterType));
  }, [actions, filterType]);

  const approvedActions = useMemo(
    () => actions.filter((a) => a.approved && !a.rejected),
    [actions],
  );

  const summary = useMemo(() => {
    const moveCount = approvedActions.filter((a) => a.actionType === 'Move').length;
    const copyCount = approvedActions.filter((a) => a.actionType === 'Copy & Verify').length;
    const dupDelCount = approvedActions.filter((a) => a.actionType === 'Delete Duplicate').length;
    const qualDelCount = approvedActions.filter((a) => a.actionType === 'Delete Low-Quality Image').length;
    const totalBytes = approvedActions.reduce((acc, a) => acc + a.sizeBytes, 0);
    return { moveCount, copyCount, dupDelCount, qualDelCount, totalBytes };
  }, [approvedActions]);

  const canSwitchToPermanent = deletionMode === 'permanent' || permanentConsent;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            {t.queue.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
            {t.queue.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={onRebuildPlan}
          className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {t.controls.buildActionPlan}
        </button>
      </div>

      {/* Zero Unapproved Actions & Safety Controls */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
        <div className="flex items-center gap-2.5 text-sm font-medium text-emerald-700 dark:text-emerald-400">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{t.queue.zeroUnapprovedBanner}</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
          {/* Dry-Run Toggle */}
          <label className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {t.controls.dryRunLabel}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {dryRun ? t.controls.dryRunOn : t.controls.dryRunOff}
              </div>
            </div>
            <input
              type="checkbox"
              checked={dryRun}
              onChange={(e) => onToggleDryRun(e.target.checked)}
              className="w-4 h-4 accent-blue-600"
            />
          </label>

          {/* Recycle Bin Default vs Permanent Delete */}
          <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {t.queue.deletionTargetLabel}
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-950 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    onChangeDeletionMode('recycle_bin');
                    setPermanentConsent(false);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    deletionMode === 'recycle_bin'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.queue.recycleBinDefault}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (permanentConsent) {
                      onChangeDeletionMode('permanent');
                    }
                  }}
                  disabled={!canSwitchToPermanent}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer disabled:opacity-40 ${
                    deletionMode === 'permanent'
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.queue.permanentDelete}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-400 cursor-pointer">
              <input
                type="checkbox"
                checked={permanentConsent}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setPermanentConsent(checked);
                  if (!checked) onChangeDeletionMode('recycle_bin');
                }}
                className="w-3.5 h-3.5 accent-red-600"
              />
              <span>{t.queue.permanentWarning}</span>
            </label>
          </div>
        </div>
      </section>

      {/* Queue Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          {(['All', 'Move', 'Copy & Verify', 'Delete Duplicate', 'Delete Low-Quality Image'] as const).map(
            (type) => (
              <button
                key={type}
                type="button"
                onClick={() => setFilterType(type)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterType === type
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {type === 'All' ? t.categories.all : t.actionNames[type]}
              </button>
            ),
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onApproveAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>{t.controls.approveAll}</span>
          </button>
          <button
            type="button"
            onClick={onUncheckAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <span>{t.controls.uncheckAll}</span>
          </button>
          <button
            type="button"
            onClick={onRejectSelected}
            disabled={approvedActions.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40 transition-colors cursor-pointer"
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>{t.controls.rejectSelected}</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            disabled={approvedActions.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>
              {dryRun ? t.controls.simulateDryRun : t.controls.executeApproved} ({approvedActions.length})
            </span>
          </button>
        </div>
      </div>

      {/* Approval Queue Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 text-center w-16">{t.queue.colApprove}</th>
                <th className="py-3 px-4 text-start">{t.queue.colAction}</th>
                <th className="py-3 px-4 text-start">{t.queue.colSource}</th>
                <th className="py-3 px-4 text-start">{t.queue.colTarget}</th>
                <th className="py-3 px-4 text-end">{t.queue.colSize}</th>
                <th className="py-3 px-4 text-start">{t.queue.colReason}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {visibleActions.map((action) => {
                const isDel =
                  action.actionType === 'Delete Duplicate' ||
                  action.actionType === 'Delete Low-Quality Image';
                return (
                  <tr
                    key={action.id}
                    className={`transition-colors ${
                      action.approved
                        ? 'bg-blue-50/40 dark:bg-blue-950/20'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-2.5 px-4 text-center">
                      <input
                        type="checkbox"
                        checked={action.approved}
                        onChange={() => onToggleApprove(action.id)}
                        className="w-4 h-4 accent-blue-600 cursor-pointer"
                      />
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          isDel
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-blue-700 dark:text-blue-400'
                        }
                      >
                        {t.actionNames[action.actionType]}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-300 max-w-xs truncate" dir="ltr">
                      {action.sourcePath}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-600 dark:text-slate-400 max-w-xs truncate" dir="ltr">
                      {action.targetPath
                        ? action.targetPath
                        : deletionMode === 'recycle_bin'
                          ? 'Windows Recycle Bin ($RECYCLE.BIN)'
                          : 'Permanent Delete'}
                    </td>
                    <td className="py-2.5 px-4 text-end font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatBytes(action.sizeBytes)}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-500 dark:text-slate-400 max-w-sm truncate">
                      {action.reason}
                    </td>
                  </tr>
                );
              })}
              {visibleActions.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    {t.queue.emptyQueue}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Operation & Rollback Log */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {t.queue.logTitle}
        </h2>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4 text-start">Time / Batch</th>
                  <th className="py-2.5 px-4 text-start">{t.queue.colAction}</th>
                  <th className="py-2.5 px-4 text-start">{t.queue.colSource}</th>
                  <th className="py-2.5 px-4 text-start">{t.queue.colTarget}</th>
                  <th className="py-2.5 px-4 text-start">Status</th>
                  <th className="py-2.5 px-4 text-end">Undo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleTimeString()} · {entry.batchId}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {t.actionNames[entry.actionType]}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-400 max-w-xs truncate" dir="ltr">
                      {entry.sourcePath}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-400 max-w-xs truncate" dir="ltr">
                      {entry.targetPath}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={
                          entry.status === 'Rolled Back'
                            ? 'text-slate-500 dark:text-slate-400'
                            : entry.dryRun
                              ? 'text-blue-700 dark:text-blue-400'
                              : 'text-emerald-700 dark:text-emerald-400'
                        }
                      >
                        {entry.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-end whitespace-nowrap">
                      {entry.reversible && !entry.rolledBack && !entry.dryRun ? (
                        <button
                          type="button"
                          onClick={() => onRollbackLog(entry)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{t.queue.undoBtn}</span>
                        </button>
                      ) : entry.rolledBack ? (
                        <span className="text-slate-400">{t.queue.rolledBackLabel}</span>
                      ) : (
                        <span className="text-slate-300 dark:text-slate-700">—</span>
                      )}
                    </td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                      {t.queue.emptyLogs}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Final Confirmation Summary Modal */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-3">
              {dryRun ? (
                <ShieldCheck className="w-6 h-6 text-blue-600 dark:text-blue-400 shrink-0" />
              ) : (
                <AlertOctagon className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0" />
              )}
              <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {t.queue.modalTitle}
              </h3>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-400">
              {dryRun ? t.queue.modalDryRunNote : t.queue.modalLiveNote}
            </p>

            <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2 text-sm tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">{t.actionNames.Move}</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{summary.moveCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">{t.actionNames['Copy & Verify']}</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{summary.copyCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">{t.actionNames['Delete Duplicate']}</span>
                <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">{summary.dupDelCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">{t.actionNames['Delete Low-Quality Image']}</span>
                <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">{summary.qualDelCount}</span>
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between font-semibold">
                <span className="text-slate-900 dark:text-slate-100">
                  Total ({approvedActions.length} files)
                </span>
                <span className="font-mono text-blue-600 dark:text-blue-400">
                  {formatBytes(summary.totalBytes)}
                </span>
              </div>
              <div className="pt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {t.queue.deletionTargetLabel}:{' '}
                  {deletionMode === 'recycle_bin' ? t.queue.recycleBinDefault : t.queue.permanentDelete}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {t.queue.modalCancelBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmOpen(false);
                  onExecuteApproved();
                }}
                className={`px-4 py-2 text-sm font-semibold rounded-lg text-white cursor-pointer ${
                  dryRun
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                {t.queue.modalConfirmBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
