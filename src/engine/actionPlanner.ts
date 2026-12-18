import {
  DeletionMode,
  DuplicateGroup,
  ExecutionLogEntry,
  FolderStructure,
  ImageQualityReport,
  PlannedAction,
  ScannedFile,
} from '../types/organizer';
import { buildDestinationPath } from './classifier';

export function buildActionPlan(
  files: ScannedFile[],
  duplicates: DuplicateGroup[],
  qualityReports: ImageQualityReport[],
  destinationRoot: string,
  structure: FolderStructure,
  deletionMode: DeletionMode,
): PlannedAction[] {
  const actions: PlannedAction[] = [];
  const markedForDeletionIds = new Set<string>();

  // 1. Duplicate deletion candidates
  for (const grp of duplicates) {
    for (const candidate of grp.candidates) {
      markedForDeletionIds.add(candidate.id);
      actions.push({
        id: `act-dup-${candidate.id}`,
        fileId: candidate.id,
        actionType: 'Delete Duplicate',
        sourcePath: candidate.path,
        targetPath: null,
        sizeBytes: candidate.sizeBytes,
        reason: `SHA-256 match (${grp.sha256.slice(0, 10)}) · Master kept at ${grp.keptFile.path}`,
        deletionMode,
        approved: false,
        rejected: false,
        sha256: grp.sha256,
      });
    }
  }

  // 2. Low-quality / blurry image deletion candidates
  for (const rep of qualityReports) {
    if (!rep.isFlagged || markedForDeletionIds.has(rep.file.id)) continue;
    markedForDeletionIds.add(rep.file.id);
    actions.push({
      id: `act-qual-${rep.file.id}`,
      fileId: rep.file.id,
      actionType: 'Delete Low-Quality Image',
      sourcePath: rep.file.path,
      targetPath: null,
      sizeBytes: rep.file.sizeBytes,
      reason: rep.reasons.join(' · '),
      deletionMode,
      approved: false,
      rejected: false,
    });
  }

  // 3. Smart organization moves / cross-drive copy & verify
  const destDrive = destinationRoot.slice(0, 2).toLowerCase();
  for (const file of files) {
    if (markedForDeletionIds.has(file.id)) continue;
    const targetPath = buildDestinationPath(
      destinationRoot,
      file.name,
      file.extension,
      file.modifiedAt,
      structure,
    );
    if (targetPath.toLowerCase() === file.path.toLowerCase()) continue;

    const srcDrive = file.drive.slice(0, 2).toLowerCase();
    const isCrossDrive = srcDrive !== destDrive;
    actions.push({
      id: `act-org-${file.id}`,
      fileId: file.id,
      actionType: isCrossDrive ? 'Copy & Verify' : 'Move',
      sourcePath: file.path,
      targetPath,
      sizeBytes: file.sizeBytes,
      reason: isCrossDrive
        ? `Cross-drive ${file.category} transfer (${file.drive} → ${destinationRoot.slice(0, 2)}\\ )`
        : `Organize into ${file.category}`,
      deletionMode,
      approved: false,
      rejected: false,
    });
  }

  return actions;
}

export function executeApprovedActions(
  actions: PlannedAction[],
  currentFiles: ScannedFile[],
  dryRun: boolean,
): {
  logs: ExecutionLogEntry[];
  updatedFiles: ScannedFile[];
  remainingActions: PlannedAction[];
} {
  const approved = actions.filter((a) => a.approved && !a.rejected);
  if (approved.length === 0) {
    return { logs: [], updatedFiles: currentFiles, remainingActions: actions };
  }

  const batchId = `BATCH-${Date.now().toString(36).toUpperCase()}`;
  const now = Date.now();
  const logs: ExecutionLogEntry[] = [];
  let nextFiles = [...currentFiles];
  const executedIds = new Set<string>();

  for (const action of approved) {
    const targetDisplay =
      action.targetPath ??
      (action.deletionMode === 'recycle_bin'
        ? 'Windows Recycle Bin ($RECYCLE.BIN)'
        : 'Permanent Delete');

    if (dryRun) {
      logs.push({
        id: `log-${action.id}-${now}`,
        batchId,
        timestamp: now,
        actionType: action.actionType,
        sourcePath: action.sourcePath,
        targetPath: targetDisplay,
        sizeBytes: action.sizeBytes,
        dryRun: true,
        deletionMode: action.deletionMode,
        status: 'Simulated (Dry-Run)',
        reversible: false,
        rolledBack: false,
        fileId: action.fileId,
      });
      continue;
    }

    executedIds.add(action.id);
    if (action.actionType === 'Move' || action.actionType === 'Copy & Verify') {
      const targetPath = action.targetPath!;
      const newDrive = `${targetPath.slice(0, 2)}\\`;
      nextFiles = nextFiles.map((f) =>
        f.id === action.fileId
          ? { ...f, path: targetPath, drive: newDrive }
          : f,
      );
      logs.push({
        id: `log-${action.id}-${now}`,
        batchId,
        timestamp: now,
        actionType: action.actionType,
        sourcePath: action.sourcePath,
        targetPath,
        sizeBytes: action.sizeBytes,
        dryRun: false,
        deletionMode: action.deletionMode,
        status: 'Completed',
        reversible: true,
        rolledBack: false,
        fileId: action.fileId,
      });
    } else {
      nextFiles = nextFiles.filter((f) => f.id !== action.fileId);
      logs.push({
        id: `log-${action.id}-${now}`,
        batchId,
        timestamp: now,
        actionType: action.actionType,
        sourcePath: action.sourcePath,
        targetPath: targetDisplay,
        sizeBytes: action.sizeBytes,
        dryRun: false,
        deletionMode: action.deletionMode,
        status: 'Completed',
        reversible: false,
        rolledBack: false,
        fileId: action.fileId,
      });
    }
  }

  const remainingActions = dryRun
    ? actions
    : actions.filter((a) => !executedIds.has(a.id));

  return { logs, updatedFiles: nextFiles, remainingActions };
}

export function rollbackLogEntry(
  entry: ExecutionLogEntry,
  files: ScannedFile[],
  logs: ExecutionLogEntry[],
): { updatedFiles: ScannedFile[]; updatedLogs: ExecutionLogEntry[]; success: boolean } {
  if (entry.dryRun || !entry.reversible || entry.rolledBack) {
    return { updatedFiles: files, updatedLogs: logs, success: false };
  }

  const sourceDrive = `${entry.sourcePath.slice(0, 2)}\\`;
  const updatedFiles = files.map((f) =>
    f.id === entry.fileId
      ? { ...f, path: entry.sourcePath, drive: sourceDrive }
      : f,
  );
  const updatedLogs = logs.map((l) =>
    l.id === entry.id ? { ...l, rolledBack: true, status: 'Rolled Back' as const } : l,
  );
  return { updatedFiles, updatedLogs, success: true };
}
