from __future__ import annotations

import hashlib
from collections import defaultdict
from pathlib import Path
from typing import Callable, Dict, List, Optional, Sequence

from .models import DuplicateGroup, FileRecord, KeepRule

PARTIAL_HASH_BYTES = 65_536  # 64 KB fast pre-filter
READ_CHUNK_BYTES = 1_048_576  # 1 MB streaming buffer


def compute_partial_hash(path: Path, byte_limit: int = PARTIAL_HASH_BYTES) -> str:
    """Compute a fast SHA-256 over the first 64 KB + last 64 KB for large files."""
    digest = hashlib.sha256()
    size = path.stat().st_size
    with path.open("rb") as fh:
        digest.update(fh.read(byte_limit))
        if size > byte_limit * 2:
            fh.seek(-byte_limit, 2)
            digest.update(fh.read(byte_limit))
    return digest.hexdigest()


def compute_full_sha256(path: Path) -> str:
    """Compute exact full-file SHA-256 digest."""
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        while chunk := fh.read(READ_CHUNK_BYTES):
            digest.update(chunk)
    return digest.hexdigest()


def select_kept_file(
    files: Sequence[FileRecord],
    rule: KeepRule,
    preferred_prefix: Optional[str] = None,
) -> FileRecord:
    """Pick the single master copy to retain according to the user's Keep Rule."""
    if rule == KeepRule.OLDEST:
        return min(files, key=lambda f: (f.modified_ts, str(f.path)))
    if rule == KeepRule.NEWEST:
        return max(files, key=lambda f: (f.modified_ts, -len(str(f.path))))
    if rule == KeepRule.PREFERRED_PATH and preferred_prefix:
        pref = preferred_prefix.lower()
        return min(
            files,
            key=lambda f: (
                0 if str(f.path).lower().startswith(pref) else 1,
                f.modified_ts,
                len(str(f.path)),
            ),
        )
    # SHORTEST_PATH fallback
    return min(files, key=lambda f: (len(str(f.path)), f.modified_ts))


def find_duplicates(
    records: Sequence[FileRecord],
    keep_rule: KeepRule = KeepRule.OLDEST,
    preferred_prefix: Optional[str] = None,
    on_progress: Optional[Callable[[int, int], None]] = None,
) -> List[DuplicateGroup]:
    """
    Two-stage exact duplicate detector:
      Stage 1: Group by exact byte size (skip unique sizes & empty files).
      Stage 2: Partial 64KB hash pre-filter -> Full SHA-256 verification.
    """
    size_buckets: Dict[int, List[FileRecord]] = defaultdict(list)
    for rec in records:
        if rec.size_bytes > 0:
            size_buckets[rec.size_bytes].append(rec)

    candidate_buckets = [bucket for bucket in size_buckets.values() if len(bucket) > 1]
    total_candidates = sum(len(b) for b in candidate_buckets)
    processed = 0

    partial_buckets: Dict[tuple[int, str], List[FileRecord]] = defaultdict(list)
    for bucket in candidate_buckets:
        for rec in bucket:
            try:
                rec.partial_hash = compute_partial_hash(rec.path)
                partial_buckets[(rec.size_bytes, rec.partial_hash)].append(rec)
            except OSError:
                continue
            processed += 1
            if on_progress:
                on_progress(processed, total_candidates)

    full_buckets: Dict[str, List[FileRecord]] = defaultdict(list)
    for bucket in partial_buckets.values():
        if len(bucket) < 2:
            continue
        for rec in bucket:
            try:
                rec.sha256 = compute_full_sha256(rec.path)
                full_buckets[rec.sha256].append(rec)
            except OSError:
                continue

    groups: List[DuplicateGroup] = []
    for sha, matched in full_buckets.items():
        if len(matched) < 2:
            continue
        kept = select_kept_file(matched, keep_rule, preferred_prefix)
        candidates = [f for f in matched if f.path != kept.path]
        groups.append(
            DuplicateGroup(
                sha256=sha,
                size_bytes=kept.size_bytes,
                kept_file=kept,
                candidates=candidates,
            )
        )

    groups.sort(key=lambda g: g.size_bytes * len(g.candidates), reverse=True)
    return groups
