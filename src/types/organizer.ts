export type Language = 'en' | 'ar';
export type ThemeMode = 'light' | 'dark';

export type FileCategory =
  | 'Videos'
  | 'Audio'
  | 'Images'
  | 'Documents'
  | 'Archives & Executables'
  | 'Others';

export type FolderStructure = 'category' | 'category_ext' | 'category_date';

export type KeepRule = 'oldest' | 'newest' | 'preferred_path' | 'shortest_path';

export type ActionType =
  | 'Move'
  | 'Copy & Verify'
  | 'Delete Duplicate'
  | 'Delete Low-Quality Image';

export type DeletionMode = 'recycle_bin' | 'permanent';

export type ScanStatus = 'idle' | 'scanning' | 'paused' | 'completed' | 'cancelled';

export interface DriveVolume {
  id: string;
  label: string;
  rootPath: string;
  totalBytes: number;
  usedBytes: number;
  fileSystem: string;
  selected: boolean;
  isLocalPick?: boolean;
}

export interface VirtualBlurProfile {
  sourceImageUrl: string;
  targetWidth: number;
  targetHeight: number;
  blurPx: number;
}

export interface ScannedFile {
  id: string;
  name: string;
  extension: string;
  path: string;
  drive: string;
  sizeBytes: number;
  modifiedAt: number; // epoch ms
  createdAt: number;
  category: FileCategory;
  contentSeed?: string; // deterministic binary payload seed for virtual SHA-256
  partialHash?: string;
  sha256?: string;
  fileObject?: File; // real browser File handle if loaded via local folder picker
  imageProfile?: VirtualBlurProfile;
  previewUrl?: string;
}

export interface DuplicateGroup {
  id: string;
  sha256: string;
  sizeBytes: number;
  keptFile: ScannedFile;
  candidates: ScannedFile[];
  allFiles: ScannedFile[];
}

export interface ImageQualityReport {
  file: ScannedFile;
  width: number;
  height: number;
  sharpnessScore: number;
  aspectRatio: number;
  bytesPerMegapixel: number;
  isLowResolution: boolean;
  isBlurry: boolean;
  isTinyFile: boolean;
  isFlagged: boolean;
  reasons: string[];
  previewDataUrl: string;
}

export interface QualityThresholds {
  minWidth: number;
  minHeight: number;
  minSharpness: number;
  minSizeKb: number;
}

export interface PlannedAction {
  id: string;
  fileId: string;
  actionType: ActionType;
  sourcePath: string;
  targetPath: string | null;
  sizeBytes: number;
  reason: string;
  deletionMode: DeletionMode;
  approved: boolean;
  rejected: boolean;
  sha256?: string;
}

export interface ExecutionLogEntry {
  id: string;
  batchId: string;
  timestamp: number;
  actionType: ActionType;
  sourcePath: string;
  targetPath: string;
  sizeBytes: number;
  dryRun: boolean;
  deletionMode: DeletionMode;
  status: 'Simulated (Dry-Run)' | 'Completed' | 'Rolled Back' | 'Failed';
  reversible: boolean;
  rolledBack: boolean;
  fileId: string;
}

export interface ScanStats {
  totalPlanned: number;
  scannedFiles: number;
  excludedSkipped: number;
  totalBytes: number;
  elapsedMs: number;
  estimatedRemainingMs: number | null;
  currentPath: string;
}
