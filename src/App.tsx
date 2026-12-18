import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CopyCheck,
  Film,
  Image as ImageIcon,
  Languages,
  Lock,
  LockOpen,
  Menu,
  Moon,
  Package,
  Sun,
  X,
} from 'lucide-react';
import {
  DeletionMode,
  DriveVolume,
  DuplicateGroup,
  ExecutionLogEntry,
  FolderStructure,
  ImageQualityReport,
  KeepRule,
  Language,
  PlannedAction,
  QualityThresholds,
  ScanStats,
  ScanStatus,
  ScannedFile,
  ThemeMode,
} from './types/organizer';
import {
  DEFAULT_EXCLUSIONS,
  INITIAL_DRIVES,
  createVirtualDriveSnapshot,
} from './data/virtualDrives';
import { classifyExtension, isPathExcluded } from './engine/classifier';
import { detectDuplicates, sha256FromBytes } from './engine/deduplicator';
import { inspectSingleImage } from './engine/imageQuality';
import {
  buildActionPlan,
  executeApprovedActions,
  rollbackLogEntry,
} from './engine/actionPlanner';
import { UI_COPY } from './i18n/translations';
import { ScanDrivesView } from './components/ScanDrivesView';
import { ClassificationView } from './components/ClassificationView';
import { DuplicatesView } from './components/DuplicatesView';
import { ImageQualityView } from './components/ImageQualityView';
import { ApprovalQueueView } from './components/ApprovalQueueView';
import { DesktopPackageView } from './components/DesktopPackageView';
import { VideoCompressorView } from './components/VideoCompressorView';
import { AppLockView } from './components/AppLockView';

type NavView = 'scan' | 'categories' | 'duplicates' | 'quality' | 'compress' | 'lock' | 'queue' | 'desktop';

const DEFAULT_THRESHOLDS: QualityThresholds = {
  minWidth: 640,
  minHeight: 480,
  minSharpness: 85,
  minSizeKb: 40,
};

export default function App() {
  const [lang, setLang] = useState<Language>('ar');
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [activeView, setActiveView] = useState<NavView>('compress');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [drives, setDrives] = useState<DriveVolume[]>(INITIAL_DRIVES);
  const [exclusions, setExclusions] = useState<string[]>(DEFAULT_EXCLUSIONS);
  const [destinationRoot, setDestinationRoot] = useState('/storage/emulated/0/MasarOrganized');
  const [folderStructure, setFolderStructure] = useState<FolderStructure>('category');
  const [keepRule, setKeepRule] = useState<KeepRule>('oldest');
  const [preferredPath, setPreferredPath] = useState('/storage/emulated/0/DCIM');
  const [manualOverrides, setManualOverrides] = useState<Record<string, string>>({});
  const [thresholds, setThresholds] = useState<QualityThresholds>(DEFAULT_THRESHOLDS);

  const [dryRun, setDryRun] = useState(true);
  const [deletionMode, setDeletionMode] = useState<DeletionMode>('recycle_bin');

  const [scannedFiles, setScannedFiles] = useState<ScannedFile[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateGroup[]>([]);
  const [qualityReports, setQualityReports] = useState<ImageQualityReport[]>([]);
  const [analyzingImages, setAnalyzingImages] = useState(false);

  const [actions, setActions] = useState<PlannedAction[]>([]);
  const [logs, setLogs] = useState<ExecutionLogEntry[]>([]);

  const [pinHash, setPinHash] = useState<string | null>(() => localStorage.getItem('masar_pin_hash'));
  const [lockOnLaunch, setLockOnLaunch] = useState<boolean>(
    () => localStorage.getItem('masar_lock_launch') === 'true',
  );
  const [lockOnDelete, setLockOnDelete] = useState<boolean>(
    () => localStorage.getItem('masar_lock_delete') === 'true',
  );
  const [isLocked, setIsLocked] = useState<boolean>(
    () => Boolean(localStorage.getItem('masar_pin_hash')) && localStorage.getItem('masar_lock_launch') === 'true',
  );
  const [unlockPinInput, setUnlockPinInput] = useState('');
  const [unlockPinError, setUnlockPinError] = useState(false);
  const [vaultFiles, setVaultFiles] = useState<ScannedFile[]>([]);

  const [scanStatus, setScanStatus] = useState<ScanStatus>('idle');
  const [scanStats, setScanStats] = useState<ScanStats>({
    totalPlanned: 0,
    scannedFiles: 0,
    excludedSkipped: 0,
    totalBytes: 0,
    elapsedMs: 0,
    estimatedRemainingMs: null,
    currentPath: '',
  });

  // Mutable refs for cooperative Pause / Resume / Cancel during async scan
  const pausedRef = useRef(false);
  const cancelledRef = useRef(false);

  // Sync HTML dir/lang and .dark class
  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const runPostScanAnalysis = useCallback(
    async (
      files: ScannedFile[],
      rule: KeepRule,
      prefPath: string,
      overrides: Record<string, string>,
      qualThresholds: QualityThresholds,
      destRoot: string,
      structure: FolderStructure,
      delMode: DeletionMode,
    ) => {
      const dupGroups = await detectDuplicates(files, rule, prefPath, overrides);
      setDuplicates(dupGroups);

      setAnalyzingImages(true);
      const imageFiles = files.filter((f) => f.category === 'Images');
      const reports: ImageQualityReport[] = [];
      for (const imgFile of imageFiles) {
        const rep = await inspectSingleImage(imgFile, qualThresholds);
        reports.push(rep);
      }
      setQualityReports(reports);
      setAnalyzingImages(false);

      const plan = buildActionPlan(
        files,
        dupGroups,
        reports,
        destRoot,
        structure,
        delMode,
      );
      setActions(plan);
    },
    [],
  );

  // Run initial baseline analysis on mount so all workspace tabs are immediately populated
  useEffect(() => {
    const snapshot = createVirtualDriveSnapshot();
    const visible = snapshot.filter((f) => !isPathExcluded(f.path, DEFAULT_EXCLUSIONS));
    const skipped = snapshot.length - visible.length;
    const totalBytes = visible.reduce((sum, f) => sum + f.sizeBytes, 0);

    setScannedFiles(visible);
    setScanStatus('completed');
    setScanStats({
      totalPlanned: visible.length,
      scannedFiles: visible.length,
      excludedSkipped: skipped,
      totalBytes,
      elapsedMs: 640,
      estimatedRemainingMs: 0,
      currentPath: '',
    });

    void runPostScanAnalysis(
      visible,
      keepRule,
      preferredPath,
      manualOverrides,
      thresholds,
      destinationRoot,
      folderStructure,
      deletionMode,
    );
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-evaluate duplicate Keep Rule dynamically when user changes Keep Rule or override
  useEffect(() => {
    if (scannedFiles.length === 0) return;
    void (async () => {
      const dupGroups = await detectDuplicates(
        scannedFiles,
        keepRule,
        preferredPath,
        manualOverrides,
      );
      setDuplicates(dupGroups);
    })();
  }, [scannedFiles, keepRule, preferredPath, manualOverrides]);

  const waitWhilePaused = async () => {
    while (pausedRef.current && !cancelledRef.current) {
      await new Promise((r) => setTimeout(r, 80));
    }
  };

  const executeCooperativeScan = async (sourcePool: ScannedFile[]) => {
    pausedRef.current = false;
    cancelledRef.current = false;
    setScanStatus('scanning');

    const startTime = performance.now();
    const collected: ScannedFile[] = [];
    let excludedSkipped = 0;
    let totalBytes = 0;

    setScanStats({
      totalPlanned: sourcePool.length,
      scannedFiles: 0,
      excludedSkipped: 0,
      totalBytes: 0,
      elapsedMs: 0,
      estimatedRemainingMs: null,
      currentPath: '',
    });

    for (let i = 0; i < sourcePool.length; i++) {
      if (cancelledRef.current) {
        setScanStatus('cancelled');
        return;
      }
      await waitWhilePaused();
      if (cancelledRef.current) {
        setScanStatus('cancelled');
        return;
      }

      const file = sourcePool[i];
      if (isPathExcluded(file.path, exclusions)) {
        excludedSkipped += 1;
      } else {
        collected.push(file);
        totalBytes += file.sizeBytes;
      }

      const elapsedMs = performance.now() - startTime;
      const done = i + 1;
      const ratePerMs = done / Math.max(elapsedMs, 1);
      const remaining = (sourcePool.length - done) / ratePerMs;

      setScanStats({
        totalPlanned: sourcePool.length,
        scannedFiles: collected.length,
        excludedSkipped,
        totalBytes,
        elapsedMs,
        estimatedRemainingMs: remaining,
        currentPath: file.path,
      });

      // Small cooperative yield so Pause/Cancel & progress indicators animate smoothly
      await new Promise((r) => setTimeout(r, 45));
    }

    setScannedFiles(collected);
    setScanStatus('completed');
    setScanStats((prev) => ({
      ...prev,
      estimatedRemainingMs: 0,
      currentPath: '',
    }));

    await runPostScanAnalysis(
      collected,
      keepRule,
      preferredPath,
      manualOverrides,
      thresholds,
      destinationRoot,
      folderStructure,
      deletionMode,
    );
  };

  const handleStartVirtualScan = () => {
    const selectedRoots = new Set(
      drives.filter((d) => d.selected).map((d) => d.rootPath.toLowerCase()),
    );
    const snapshot = createVirtualDriveSnapshot().filter((f) =>
      selectedRoots.has(f.drive.toLowerCase()),
    );
    void executeCooperativeScan(snapshot);
  };

  const handleLoadLocalFiles = (fileList: FileList, rootLabel: string) => {
    const converted: ScannedFile[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const rel = file.webkitRelativePath || file.name;
      const winPath = `L:\\${rel.replace(/\//g, '\\')}`;
      const dotIdx = file.name.lastIndexOf('.');
      const extension = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
      converted.push({
        id: `local-${i}-${file.name}`,
        name: file.name,
        extension,
        path: winPath,
        drive: 'L:\\',
        sizeBytes: file.size,
        modifiedAt: file.lastModified || Date.now(),
        createdAt: file.lastModified || Date.now(),
        category: classifyExtension(extension),
        fileObject: file,
      });
    }

    setDrives((prev) => {
      const exists = prev.some((d) => d.id === 'drive-local');
      const localVol: DriveVolume = {
        id: 'drive-local',
        label: `Local (${rootLabel})`,
        rootPath: 'L:\\',
        totalBytes: Math.max(1024 ** 3, converted.reduce((a, b) => a + b.sizeBytes, 0) * 2),
        usedBytes: converted.reduce((a, b) => a + b.sizeBytes, 0),
        fileSystem: 'Local FS',
        selected: true,
        isLocalPick: true,
      };
      return exists ? prev.map((d) => (d.id === 'drive-local' ? localVol : d)) : [localVol, ...prev];
    });

    void executeCooperativeScan(converted);
  };

  const handleLoadDirectoryHandle = async (dirHandle: FileSystemDirectoryHandle) => {
    const collected: ScannedFile[] = [];
    let counter = 0;

    const walk = async (handle: FileSystemDirectoryHandle, prefix: string) => {
      if (isPathExcluded(prefix, exclusions)) return;
      for await (const [, entry] of (
        handle as unknown as {
          entries: () => AsyncIterable<[string, FileSystemHandle]>;
        }
      ).entries()) {
        const nextPath = `${prefix}\\${entry.name}`;
        if (isPathExcluded(nextPath, exclusions)) continue;
        if (entry.kind === 'directory') {
          await walk(entry as FileSystemDirectoryHandle, nextPath);
        } else if (entry.kind === 'file') {
          const file = await (entry as FileSystemFileHandle).getFile();
          const dotIdx = file.name.lastIndexOf('.');
          const extension = dotIdx >= 0 ? file.name.slice(dotIdx).toLowerCase() : '';
          collected.push({
            id: `fsa-${counter++}-${file.name}`,
            name: file.name,
            extension,
            path: nextPath,
            drive: 'L:\\',
            sizeBytes: file.size,
            modifiedAt: file.lastModified || Date.now(),
            createdAt: file.lastModified || Date.now(),
            category: classifyExtension(extension),
            fileObject: file,
          });
        }
      }
    };

    await walk(dirHandle, `L:\\${dirHandle.name}`);
    setDrives((prev) => {
      const exists = prev.some((d) => d.id === 'drive-local');
      const totalUsed = collected.reduce((a, b) => a + b.sizeBytes, 0);
      const localVol: DriveVolume = {
        id: 'drive-local',
        label: `Local (${dirHandle.name})`,
        rootPath: 'L:\\',
        totalBytes: Math.max(1024 ** 3, totalUsed * 2),
        usedBytes: totalUsed,
        fileSystem: 'Local FS',
        selected: true,
        isLocalPick: true,
      };
      return exists ? prev.map((d) => (d.id === 'drive-local' ? localVol : d)) : [localVol, ...prev];
    });
    void executeCooperativeScan(collected);
  };

  const handleResetWorkspace = () => {
    setDrives(INITIAL_DRIVES);
    setExclusions(DEFAULT_EXCLUSIONS);
    setManualOverrides({});
    setLogs([]);
    const snapshot = createVirtualDriveSnapshot();
    void executeCooperativeScan(snapshot);
  };

  const handleReanalyzeImages = async () => {
    setAnalyzingImages(true);
    const imageFiles = scannedFiles.filter((f) => f.category === 'Images');
    const reports: ImageQualityReport[] = [];
    for (const imgFile of imageFiles) {
      reports.push(await inspectSingleImage(imgFile, thresholds));
    }
    setQualityReports(reports);
    setAnalyzingImages(false);
    setActions(
      buildActionPlan(
        scannedFiles,
        duplicates,
        reports,
        destinationRoot,
        folderStructure,
        deletionMode,
      ),
    );
  };

  const handleRebuildPlan = () => {
    setActions(
      buildActionPlan(
        scannedFiles,
        duplicates,
        qualityReports,
        destinationRoot,
        folderStructure,
        deletionMode,
      ),
    );
  };

  const handleExecuteApproved = () => {
    const result = executeApprovedActions(actions, scannedFiles, dryRun);
    setLogs((prev) => [...result.logs, ...prev]);
    if (!dryRun) {
      setScannedFiles(result.updatedFiles);
      setActions(result.remainingActions);
    }
  };

  const handleRollbackLog = (entry: ExecutionLogEntry) => {
    const res = rollbackLogEntry(entry, scannedFiles, logs);
    if (res.success) {
      setScannedFiles(res.updatedFiles);
      setLogs(res.updatedLogs);
    }
  };

  const handleSavePin = async (pin: string) => {
    const bytes = new TextEncoder().encode(`MasarVault::2026::${pin.trim()}`);
    const digest = await sha256FromBytes(bytes);
    localStorage.setItem('masar_pin_hash', digest);
    setPinHash(digest);
  };

  const handleRemovePin = () => {
    localStorage.removeItem('masar_pin_hash');
    localStorage.removeItem('masar_lock_launch');
    localStorage.removeItem('masar_lock_delete');
    setPinHash(null);
    setLockOnLaunch(false);
    setLockOnDelete(false);
    setIsLocked(false);
  };

  const handleUnlockAttempt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinHash) {
      setIsLocked(false);
      return;
    }
    const bytes = new TextEncoder().encode(`MasarVault::2026::${unlockPinInput.trim()}`);
    const digest = await sha256FromBytes(bytes);
    if (digest === pinHash) {
      setIsLocked(false);
      setUnlockPinInput('');
      setUnlockPinError(false);
    } else {
      setUnlockPinError(true);
      setUnlockPinInput('');
    }
  };

  const handleRestoreFromVault = (fileId: string) => {
    const target = vaultFiles.find((f) => f.id === fileId);
    if (!target) return;
    setVaultFiles((prev) => prev.filter((f) => f.id !== fileId));
    setScannedFiles((prev) => [target, ...prev]);
  };

  const t = UI_COPY[lang];
  const flaggedImageCount = qualityReports.filter((r) => r.isFlagged).length;
  const duplicateCandidateCount = duplicates.reduce((acc, g) => acc + g.candidates.length, 0);

  const navItems: {
    id: NavView;
    label: string;
    count?: number;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'compress', label: t.nav.compress, icon: Film },
    { id: 'duplicates', label: t.nav.duplicates, count: duplicateCandidateCount, icon: CopyCheck },
    { id: 'quality', label: t.nav.quality, count: flaggedImageCount, icon: ImageIcon },
    { id: 'lock', label: t.nav.lock, count: vaultFiles.length > 0 ? vaultFiles.length : undefined, icon: Lock },
    { id: 'desktop', label: t.nav.desktop, icon: Package },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeView)?.label ?? t.nav.compress;

  if (isLocked && pinHash) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
        <form
          onSubmit={(e) => void handleUnlockAttempt(e)}
          className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-400">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">{t.brand}</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar' ? 'التطبيق مقفول بالرمز السري' : 'App Locked with PIN'}
              </p>
            </div>
          </div>

          <input
            type="password"
            inputMode="numeric"
            maxLength={8}
            value={unlockPinInput}
            onChange={(e) => {
              setUnlockPinInput(e.target.value.replace(/\D/g, ''));
              setUnlockPinError(false);
            }}
            placeholder={lang === 'ar' ? 'أدخل الرمز السري (PIN)' : 'Enter PIN'}
            className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            autoFocus
          />

          {unlockPinError && (
            <p className="text-xs text-red-600 dark:text-red-400">
              {lang === 'ar' ? 'الرمز السري غير صحيح' : 'Incorrect PIN'}
            </p>
          )}

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
          >
            <LockOpen className="w-4 h-4" />
            <span>{lang === 'ar' ? 'فتح التطبيق' : 'Unlock'}</span>
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left / Start Sidebar (256px) */}
      <aside
        className={`fixed lg:sticky top-0 z-40 h-screen w-64 shrink-0 bg-white dark:bg-slate-900 border-e border-slate-200 dark:border-slate-800 flex flex-col justify-between transition-transform duration-200 ${
          mobileMenuOpen
            ? 'translate-x-0'
            : lang === 'ar'
              ? 'translate-x-full lg:translate-x-0'
              : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div>
          <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              {t.brand}
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveView(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        isActive ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Utility Controls: Language (EN/AR RTL) & Theme (Dark/Light) */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <button
            type="button"
            onClick={() => setLang((prev) => (prev === 'en' ? 'ar' : 'en'))}
            className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Languages className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>{t.controls.language}</span>
            </span>
            <span className="font-mono text-slate-400">{lang === 'en' ? 'RTL' : 'LTR'}</span>
          </button>

          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-500" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" />
              )}
              <span>{theme === 'dark' ? t.controls.lightMode : t.controls.darkMode}</span>
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Top Bar (3-zone workspace contract) */}
        <header className="sticky top-0 z-20 h-16 px-4 lg:px-8 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ms-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">{t.brand}</span>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            <span>{t.controls.dryRunOn}</span>
            <span aria-hidden="true">·</span>
            <span>{t.queue.recycleBinDefault}</span>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setActiveView('desktop')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Package className="w-3.5 h-3.5" />
              <span>{t.nav.desktop}</span>
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          {activeView === 'scan' && (
            <ScanDrivesView
              lang={lang}
              drives={drives}
              onToggleDrive={(id) =>
                setDrives((prev) =>
                  prev.map((d) => (d.id === id ? { ...d, selected: !d.selected } : d)),
                )
              }
              exclusions={exclusions}
              onAddExclusion={(pattern) =>
                setExclusions((prev) => (prev.includes(pattern) ? prev : [...prev, pattern]))
              }
              onRemoveExclusion={(pattern) =>
                setExclusions((prev) => prev.filter((p) => p !== pattern))
              }
              destinationRoot={destinationRoot}
              onChangeDestinationRoot={setDestinationRoot}
              folderStructure={folderStructure}
              onChangeFolderStructure={setFolderStructure}
              keepRule={keepRule}
              onChangeKeepRule={setKeepRule}
              preferredPath={preferredPath}
              onChangePreferredPath={setPreferredPath}
              scanStatus={scanStatus}
              scanStats={scanStats}
              onStartVirtualScan={handleStartVirtualScan}
              onPauseScan={() => {
                pausedRef.current = true;
                setScanStatus('paused');
              }}
              onResumeScan={() => {
                pausedRef.current = false;
                setScanStatus('scanning');
              }}
              onCancelScan={() => {
                cancelledRef.current = true;
                pausedRef.current = false;
              }}
              onResetWorkspace={handleResetWorkspace}
              onLoadLocalFiles={handleLoadLocalFiles}
              onLoadDirectoryHandle={(h) => {
                void handleLoadDirectoryHandle(h);
              }}
              onNavigateQueue={() => {
                handleRebuildPlan();
                setActiveView('queue');
              }}
            />
          )}

          {activeView === 'categories' && (
            <ClassificationView
              lang={lang}
              files={scannedFiles}
              destinationRoot={destinationRoot}
              folderStructure={folderStructure}
            />
          )}

          {activeView === 'duplicates' && (
            <DuplicatesView
              lang={lang}
              groups={duplicates}
              keepRule={keepRule}
              onChangeKeepRule={setKeepRule}
              preferredPath={preferredPath}
              onChangePreferredPath={setPreferredPath}
              onOverrideMaster={(sha256, fileId) =>
                setManualOverrides((prev) => ({ ...prev, [sha256]: fileId }))
              }
            />
          )}

          {activeView === 'quality' && (
            <ImageQualityView
              lang={lang}
              reports={qualityReports}
              thresholds={thresholds}
              onChangeThresholds={setThresholds}
              onReanalyze={() => {
                void handleReanalyzeImages();
              }}
              analyzing={analyzingImages}
            />
          )}

          {activeView === 'compress' && <VideoCompressorView lang={lang} />}

          {activeView === 'lock' && (
            <AppLockView
              lang={lang}
              hasPin={Boolean(pinHash)}
              lockOnLaunch={lockOnLaunch}
              lockOnDelete={lockOnDelete}
              vaultFiles={vaultFiles}
              onSavePin={handleSavePin}
              onRemovePin={handleRemovePin}
              onToggleLockOnLaunch={(enabled) => {
                localStorage.setItem('masar_lock_launch', String(enabled));
                setLockOnLaunch(enabled);
              }}
              onToggleLockOnDelete={(enabled) => {
                localStorage.setItem('masar_lock_delete', String(enabled));
                setLockOnDelete(enabled);
              }}
              onLockNow={() => setIsLocked(true)}
              onRestoreFromVault={handleRestoreFromVault}
            />
          )}

          {activeView === 'queue' && (
            <ApprovalQueueView
              lang={lang}
              actions={actions}
              logs={logs}
              dryRun={dryRun}
              onToggleDryRun={setDryRun}
              deletionMode={deletionMode}
              onChangeDeletionMode={(mode) => {
                setDeletionMode(mode);
                setActions((prev) => prev.map((a) => ({ ...a, deletionMode: mode })));
              }}
              onRebuildPlan={handleRebuildPlan}
              onToggleApprove={(id) =>
                setActions((prev) =>
                  prev.map((a) => (a.id === id ? { ...a, approved: !a.approved } : a)),
                )
              }
              onApproveAll={() =>
                setActions((prev) => prev.map((a) => (a.rejected ? a : { ...a, approved: true })))
              }
              onUncheckAll={() =>
                setActions((prev) => prev.map((a) => ({ ...a, approved: false })))
              }
              onRejectSelected={() =>
                setActions((prev) =>
                  prev.map((a) => (a.approved ? { ...a, rejected: true, approved: false } : a)),
                )
              }
              onExecuteApproved={handleExecuteApproved}
              onRollbackLog={handleRollbackLog}
            />
          )}

          {activeView === 'desktop' && <DesktopPackageView lang={lang} />}
        </main>
      </div>
    </div>
  );
}
