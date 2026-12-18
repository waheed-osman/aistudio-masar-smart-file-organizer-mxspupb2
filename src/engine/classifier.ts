import { FileCategory, FolderStructure } from '../types/organizer';

export const CATEGORY_EXTENSIONS: Record<Exclude<FileCategory, 'Others'>, string[]> = {
  Videos: ['.mp4', '.mkv', '.avi', '.mov', '.wmv', '.flv', '.webm', '.m4v', '.3gp'],
  Audio: ['.mp3', '.wav', '.aac', '.flac', '.ogg', '.m4a', '.wma'],
  Images: ['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.gif', '.heic', '.tiff'],
  Documents: ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.csv'],
  'Archives & Executables': ['.zip', '.rar', '.7z', '.exe', '.msi', '.iso'],
};

const EXT_LOOKUP = new Map<string, FileCategory>();
for (const [category, extensions] of Object.entries(CATEGORY_EXTENSIONS)) {
  for (const ext of extensions) {
    EXT_LOOKUP.set(ext, category as FileCategory);
  }
}

export const ALL_CATEGORIES: FileCategory[] = [
  'Videos',
  'Audio',
  'Images',
  'Documents',
  'Archives & Executables',
  'Others',
];

export function normalizeExtension(extOrFilename: string): string {
  const trimmed = extOrFilename.trim().toLowerCase();
  if (!trimmed) return '';
  const dotIdx = trimmed.lastIndexOf('.');
  if (dotIdx === -1) return `.${trimmed}`;
  return trimmed.slice(dotIdx);
}

export function classifyExtension(extension: string): FileCategory {
  const norm = extension.startsWith('.') ? extension.toLowerCase() : `.${extension.toLowerCase()}`;
  return EXT_LOOKUP.get(norm) ?? 'Others';
}

export function joinWindowsPath(...parts: string[]): string {
  return parts
    .map((p, idx) => {
      if (idx === 0) return p.replace(/[\\/]+$/, '');
      return p.replace(/^[\\/]+|[\\/]+$/g, '');
    })
    .filter(Boolean)
    .join('\\');
}

export function buildDestinationPath(
  destinationRoot: string,
  fileName: string,
  extension: string,
  modifiedAt: number,
  structure: FolderStructure,
): string {
  const category = classifyExtension(extension);
  const cleanExt = extension.replace(/^\./, '').toUpperCase() || 'NO_EXT';

  if (structure === 'category') {
    return joinWindowsPath(destinationRoot, category, fileName);
  }

  if (structure === 'category_ext') {
    return joinWindowsPath(destinationRoot, category, cleanExt, fileName);
  }

  const dt = new Date(modifiedAt);
  const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
  return joinWindowsPath(destinationRoot, category, ym, fileName);
}

export function isPathExcluded(fullPath: string, exclusions: string[]): boolean {
  const normalized = fullPath.toLowerCase().replace(/\//g, '\\');
  const segments = normalized.split('\\').filter(Boolean);
  for (const rawRule of exclusions) {
    const rule = rawRule.trim().toLowerCase().replace(/\//g, '\\');
    if (!rule) continue;
    if (rule.includes('\\')) {
      if (normalized.includes(rule)) return true;
    } else if (segments.includes(rule)) {
      return true;
    }
  }
  return false;
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  return `${value >= 100 || i === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[i]}`;
}
