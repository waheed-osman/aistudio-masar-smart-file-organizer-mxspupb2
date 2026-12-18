import React, { useRef, useState } from 'react';
import {
  FolderOpen,
  HardDrive,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Square,
  Trash2,
} from 'lucide-react';
import {
  DriveVolume,
  FolderStructure,
  KeepRule,
  Language,
  ScanStats,
  ScanStatus,
} from '../types/organizer';
import { formatBytes } from '../engine/classifier';
import { UI_COPY } from '../i18n/translations';

interface ScanDrivesViewProps {
  lang: Language;
  drives: DriveVolume[];
  onToggleDrive: (driveId: string) => void;
  exclusions: string[];
  onAddExclusion: (pattern: string) => void;
  onRemoveExclusion: (pattern: string) => void;
  destinationRoot: string;
  onChangeDestinationRoot: (path: string) => void;
  folderStructure: FolderStructure;
  onChangeFolderStructure: (structure: FolderStructure) => void;
  keepRule: KeepRule;
  onChangeKeepRule: (rule: KeepRule) => void;
  preferredPath: string;
  onChangePreferredPath: (prefix: string) => void;
  scanStatus: ScanStatus;
  scanStats: ScanStats;
  onStartVirtualScan: () => void;
  onPauseScan: () => void;
  onResumeScan: () => void;
  onCancelScan: () => void;
  onResetWorkspace: () => void;
  onLoadLocalFiles: (files: FileList, rootLabel: string) => void;
  onLoadDirectoryHandle: (handle: FileSystemDirectoryHandle) => void;
  onNavigateQueue: () => void;
}

export const ScanDrivesView: React.FC<ScanDrivesViewProps> = ({
  lang,
  drives,
  onToggleDrive,
  exclusions,
  onAddExclusion,
  onRemoveExclusion,
  destinationRoot,
  onChangeDestinationRoot,
  folderStructure,
  onChangeFolderStructure,
  keepRule,
  onChangeKeepRule,
  preferredPath,
  onChangePreferredPath,
  scanStatus,
  scanStats,
  onStartVirtualScan,
  onPauseScan,
  onResumeScan,
  onCancelScan,
  onResetWorkspace,
  onLoadLocalFiles,
  onLoadDirectoryHandle,
  onNavigateQueue,
}) => {
  const t = UI_COPY[lang];
  const [newExclusion, setNewExclusion] = useState('');
  const folderInputRef = useRef<HTMLInputElement>(null);

  const handleAddExcl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExclusion.trim()) return;
    onAddExclusion(newExclusion.trim());
    setNewExclusion('');
  };

  const handlePickLocalFolder = async () => {
    if ('showDirectoryPicker' in window) {
      try {
        const handle = await (window as unknown as {
          showDirectoryPicker: () => Promise<FileSystemDirectoryHandle>;
        }).showDirectoryPicker();
        onLoadDirectoryHandle(handle);
        return;
      } catch {
        // User cancelled or browser restricted picker; fallback to webkitdirectory input
      }
    }
    folderInputRef.current?.click();
  };

  const progressPct =
    scanStats.totalPlanned > 0
      ? Math.min(100, Math.round((scanStats.scannedFiles / scanStats.totalPlanned) * 100))
      : scanStatus === 'completed'
        ? 100
        : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            {t.scan.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
            {t.scan.subtitle}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePickLocalFolder}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>{t.controls.pickLocalFolder}</span>
          </button>
          <button
            type="button"
            onClick={onResetWorkspace}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{t.controls.resetWorkspace}</span>
          </button>
          <input
            ref={folderInputRef}
            type="file"
            className="hidden"
            multiple
            {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                const firstRel = e.target.files[0].webkitRelativePath || 'LocalFolder';
                const folderName = firstRel.split('/')[0] || 'LocalFolder';
                onLoadLocalFiles(e.target.files, folderName);
              }
            }}
          />
        </div>
      </div>

      {/* Multi-Drive Picker + Exclusions Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {t.scan.drivesHeader}
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {drives.filter((d) => d.selected).length} / {drives.length}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {drives.map((drive) => {
                const usedPct = Math.round((drive.usedBytes / Math.max(drive.totalBytes, 1)) * 100);
                return (
                  <label
                    key={drive.id}
                    className={`flex flex-col gap-2.5 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                      drive.selected
                        ? 'border-blue-600 bg-blue-50/40 dark:border-blue-500 dark:bg-blue-950/25'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={drive.selected}
                          onChange={() => onToggleDrive(drive.id)}
                          className="w-4 h-4 accent-blue-600 rounded shrink-0"
                        />
                        <HardDrive className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {drive.label}
                        </span>
                      </div>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0">
                        {drive.fileSystem}
                      </span>
                    </div>

                    <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 dark:bg-blue-500 rounded-full"
                        style={{ width: `${usedPct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span>{drive.rootPath}</span>
                      <span>
                        {formatBytes(drive.usedBytes)} / {formatBytes(drive.totalBytes)}
                      </span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            {t.scan.localFolderHint}
          </p>
        </section>

        {/* Exclusion List */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col">
          <div className="flex items-center gap-2 mb-3">
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.scan.exclusionsHeader}
            </h2>
          </div>

          <form onSubmit={handleAddExcl} className="flex items-center gap-2 mb-3">
            <input
              type="text"
              value={newExclusion}
              onChange={(e) => setNewExclusion(e.target.value)}
              placeholder={t.scan.addExclusionPlaceholder}
              className="flex-1 min-w-0 px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.scan.addButton}</span>
            </button>
          </form>

          <div className="flex-1 divide-y divide-slate-100 dark:divide-slate-800 max-h-52 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
            {exclusions.map((pattern) => (
              <div
                key={pattern}
                className="flex items-center justify-between px-3 py-2 text-xs font-mono text-slate-700 dark:text-slate-300"
              >
                <span className="truncate">{pattern}</span>
                <button
                  type="button"
                  onClick={() => onRemoveExclusion(pattern)}
                  aria-label={`Remove ${pattern}`}
                  className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Destination & Classification Rules */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
          {t.scan.destinationHeader}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              {t.scan.destinationRootLabel}
            </label>
            <input
              type="text"
              dir="ltr"
              value={destinationRoot}
              onChange={(e) => onChangeDestinationRoot(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              {t.scan.structureLabel}
            </label>
            <select
              value={folderStructure}
              onChange={(e) => onChangeFolderStructure(e.target.value as FolderStructure)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="category">{t.scan.structureCategory}</option>
              <option value="category_ext">{t.scan.structureCategoryExt}</option>
              <option value="category_date">{t.scan.structureCategoryDate}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              {t.scan.keepRuleLabel}
            </label>
            <select
              value={keepRule}
              onChange={(e) => onChangeKeepRule(e.target.value as KeepRule)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            >
              <option value="oldest">{t.keepRules.oldest}</option>
              <option value="newest">{t.keepRules.newest}</option>
              <option value="preferred_path">{t.keepRules.preferred_path}</option>
              <option value="shortest_path">{t.keepRules.shortest_path}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              {t.scan.preferredPathLabel}
            </label>
            <input
              type="text"
              dir="ltr"
              value={preferredPath}
              onChange={(e) => onChangePreferredPath(e.target.value)}
              disabled={keepRule !== 'preferred_path'}
              placeholder="G:\\"
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 disabled:opacity-50"
            />
          </div>
        </div>
      </section>

      {/* Non-blocking Background Worker Progress & Controls */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onStartVirtualScan}
              disabled={scanStatus === 'scanning' || scanStatus === 'paused'}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>{t.controls.startScan}</span>
            </button>

            {scanStatus === 'scanning' && (
              <button
                type="button"
                onClick={onPauseScan}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Pause className="w-4 h-4" />
                <span>{t.controls.pauseScan}</span>
              </button>
            )}

            {scanStatus === 'paused' && (
              <button
                type="button"
                onClick={onResumeScan}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>{t.controls.resumeScan}</span>
              </button>
            )}

            {(scanStatus === 'scanning' || scanStatus === 'paused') && (
              <button
                type="button"
                onClick={onCancelScan}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 hover:bg-red-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="w-4 h-4" />
                <span>{t.controls.cancelScan}</span>
              </button>
            )}
          </div>

          {scanStatus === 'completed' && (
            <button
              type="button"
              onClick={onNavigateQueue}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t.controls.buildActionPlan}</span>
            </button>
          )}
        </div>

        {/* Smooth Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 font-mono tabular-nums">
            <span>
              {scanStats.scannedFiles} / {scanStats.totalPlanned || scanStats.scannedFiles}
            </span>
            <span>{progressPct}%</span>
          </div>
          <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-200 ${
                scanStatus === 'paused'
                  ? 'bg-amber-500'
                  : scanStatus === 'cancelled'
                    ? 'bg-red-500'
                    : 'bg-blue-600 dark:bg-blue-500'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* 4-column Scan Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{t.scan.progressScanned}</div>
            <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {scanStats.scannedFiles}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ms-2">
                ({formatBytes(scanStats.totalBytes)})
              </span>
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{t.scan.progressSkipped}</div>
            <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-amber-600 dark:text-amber-400">
              {scanStats.excludedSkipped}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{t.scan.progressElapsed}</div>
            <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {(scanStats.elapsedMs / 1000).toFixed(1)}s
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{t.scan.progressEta}</div>
            <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {scanStats.estimatedRemainingMs !== null
                ? `${(scanStats.estimatedRemainingMs / 1000).toFixed(1)}s`
                : '0.0s'}
            </div>
          </div>
        </div>

        {scanStats.currentPath && (
          <div className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono" dir="ltr">
            {t.scan.progressCurrent}: {scanStats.currentPath}
          </div>
        )}
      </section>
    </div>
  );
};
