import { DuplicateGroup, KeepRule, ScannedFile } from '../types/organizer';

function bufferToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function sha256FromBytes(data: ArrayBuffer | Uint8Array): Promise<string> {
  const raw: ArrayBuffer =
    data instanceof Uint8Array
      ? (data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer)
      : data;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', raw);
    return bufferToHex(digest);
  }
  // Deterministic fallback hash if crypto.subtle is unavailable in a non-secure context
  const view = new Uint8Array(raw);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < view.length; i++) {
    h1 ^= view[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= view[i] + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, '0') +
    (h2 >>> 0).toString(16).padStart(8, '0')
  ).repeat(4);
}

export async function computePartialHash(file: ScannedFile): Promise<string> {
  if (file.fileObject) {
    const chunkSize = 65536;
    const head = await file.fileObject.slice(0, chunkSize).arrayBuffer();
    if (file.fileObject.size <= chunkSize * 2) {
      return sha256FromBytes(head);
    }
    const tail = await file.fileObject.slice(file.fileObject.size - chunkSize).arrayBuffer();
    const merged = new Uint8Array(head.byteLength + tail.byteLength);
    merged.set(new Uint8Array(head), 0);
    merged.set(new Uint8Array(tail), head.byteLength);
    return sha256FromBytes(merged);
  }

  const encoder = new TextEncoder();
  const seed = file.contentSeed ?? `${file.name}:${file.sizeBytes}`;
  return sha256FromBytes(encoder.encode(`partial:${seed}:${file.sizeBytes}`));
}

export async function computeFullSha256(file: ScannedFile): Promise<string> {
  if (file.fileObject) {
    const buffer = await file.fileObject.arrayBuffer();
    return sha256FromBytes(buffer);
  }
  const encoder = new TextEncoder();
  const seed = file.contentSeed ?? `${file.name}:${file.sizeBytes}`;
  return sha256FromBytes(encoder.encode(`full:${seed}:${file.sizeBytes}`));
}

export function selectKeptFile(
  files: ScannedFile[],
  rule: KeepRule,
  preferredPrefix?: string,
  manualOverrideId?: string,
): ScannedFile {
  if (manualOverrideId) {
    const found = files.find((f) => f.id === manualOverrideId);
    if (found) return found;
  }

  const sorted = [...files];
  if (rule === 'oldest') {
    sorted.sort((a, b) => a.modifiedAt - b.modifiedAt || a.path.localeCompare(b.path));
    return sorted[0];
  }
  if (rule === 'newest') {
    sorted.sort((a, b) => b.modifiedAt - a.modifiedAt || a.path.length - b.path.length);
    return sorted[0];
  }
  if (rule === 'preferred_path' && preferredPrefix && preferredPrefix.trim()) {
    const pref = preferredPrefix.trim().toLowerCase();
    sorted.sort((a, b) => {
      const aMatch = a.path.toLowerCase().startsWith(pref) ? 0 : 1;
      const bMatch = b.path.toLowerCase().startsWith(pref) ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return a.modifiedAt - b.modifiedAt || a.path.length - b.path.length;
    });
    return sorted[0];
  }
  // shortest_path
  sorted.sort((a, b) => a.path.length - b.path.length || a.modifiedAt - b.modifiedAt);
  return sorted[0];
}

export async function detectDuplicates(
  files: ScannedFile[],
  keepRule: KeepRule,
  preferredPrefix?: string,
  manualOverrides: Record<string, string> = {},
): Promise<DuplicateGroup[]> {
  // Stage 1: Group by exact byte size
  const sizeBuckets = new Map<number, ScannedFile[]>();
  for (const file of files) {
    if (file.sizeBytes <= 0) continue;
    const list = sizeBuckets.get(file.sizeBytes) ?? [];
    list.push(file);
    sizeBuckets.set(file.sizeBytes, list);
  }

  // Stage 2a: Partial hash pre-filter on size collisions
  const partialBuckets = new Map<string, ScannedFile[]>();
  for (const [size, bucket] of sizeBuckets.entries()) {
    if (bucket.length < 2) continue;
    for (const file of bucket) {
      const pHash = file.partialHash ?? (await computePartialHash(file));
      file.partialHash = pHash;
      const key = `${size}:${pHash}`;
      const list = partialBuckets.get(key) ?? [];
      list.push(file);
      partialBuckets.set(key, list);
    }
  }

  // Stage 2b: Full SHA-256 verification
  const fullBuckets = new Map<string, ScannedFile[]>();
  for (const bucket of partialBuckets.values()) {
    if (bucket.length < 2) continue;
    for (const file of bucket) {
      const sha = file.sha256 ?? (await computeFullSha256(file));
      file.sha256 = sha;
      const list = fullBuckets.get(sha) ?? [];
      list.push(file);
      fullBuckets.set(sha, list);
    }
  }

  const groups: DuplicateGroup[] = [];
  for (const [sha256, matched] of fullBuckets.entries()) {
    if (matched.length < 2) continue;
    const keptFile = selectKeptFile(
      matched,
      keepRule,
      preferredPrefix,
      manualOverrides[sha256],
    );
    const candidates = matched.filter((f) => f.id !== keptFile.id);
    groups.push({
      id: sha256.slice(0, 12),
      sha256,
      sizeBytes: keptFile.sizeBytes,
      keptFile,
      candidates,
      allFiles: matched,
    });
  }

  groups.sort(
    (a, b) => b.sizeBytes * b.candidates.length - a.sizeBytes * a.candidates.length,
  );
  return groups;
}
