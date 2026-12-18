from __future__ import annotations

import json
import shutil
import uuid
from dataclasses import asdict
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional, Sequence

from .classifier import build_destination_path
from .deduplicator import compute_full_sha256
from .models import (
    ActionType,
    DeletionMode,
    DuplicateGroup,
    ExecutionLogEntry,
    FileRecord,
    FolderStructure,
    ImageQualityReport,
    PlannedAction,
)

try:
    from send2trash import send2trash  # type: ignore
    HAS_SEND2TRASH = True
except ImportError:
    HAS_SEND2TRASH = False


def build_action_plan(
    records: Sequence[FileRecord],
    duplicates: Sequence[DuplicateGroup],
    quality_reports: Sequence[ImageQualityReport],
    destination_root: Path,
    structure: FolderStructure = FolderStructure.BY_CATEGORY,
    deletion_mode: DeletionMode = DeletionMode.RECYCLE_BIN,
) -> List[PlannedAction]:
    """
    Create an explicit, unapproved action plan (approved=False by default).
    Zero files are touched during planning.
    """
    actions: List[PlannedAction] = []
    delete_paths = set()

    for group in duplicates:
        for dup in group.candidates:
            delete_paths.add(dup.path)
            actions.append(
                PlannedAction(
                    action_id=str(uuid.uuid4())[:8],
                    action_type=ActionType.DELETE_DUPLICATE,
                    source_path=dup.path,
                    target_path=None,
                    size_bytes=dup.size_bytes,
                    reason=f"Exact SHA-256 duplicate of {group.kept_file.path}",
                    deletion_mode=deletion_mode,
                    approved=False,
                    sha256=group.sha256,
                )
            )

    for report in quality_reports:
        if not report.is_flagged or report.file.path in delete_paths:
            continue
        delete_paths.add(report.file.path)
        actions.append(
            PlannedAction(
                action_id=str(uuid.uuid4())[:8],
                action_type=ActionType.DELETE_LOW_QUALITY,
                source_path=report.file.path,
                target_path=None,
                size_bytes=report.file.size_bytes,
                reason="; ".join(report.reasons),
                deletion_mode=deletion_mode,
                approved=False,
            )
        )

    for rec in records:
        if rec.path in delete_paths:
            continue
        target = build_destination_path(
            destination_root=destination_root,
            file_name=rec.name,
            extension=rec.extension,
            modified_ts=rec.modified_ts,
            structure=structure,
        )
        if target.resolve() == rec.path.resolve():
            continue

        cross_drive = (
            rec.drive.lower().rstrip("\\") != str(destination_root.drive).lower().rstrip("\\")
        )
        action_type = ActionType.COPY_AND_VERIFY if cross_drive else ActionType.MOVE
        actions.append(
            PlannedAction(
                action_id=str(uuid.uuid4())[:8],
                action_type=action_type,
                source_path=rec.path,
                target_path=target,
                size_bytes=rec.size_bytes,
                reason=(
                    f"Cross-drive {rec.category.value} organization ({rec.drive} -> {destination_root.drive})"
                    if cross_drive
                    else f"Organize into {rec.category.value}"
                ),
                deletion_mode=deletion_mode,
                approved=False,
            )
        )

    return actions


def _resolve_collision(target: Path) -> Path:
    if not target.exists():
        return target
    stem = target.stem
    suffix = target.suffix
    counter = 1
    while True:
        candidate = target.with_name(f"{stem} ({counter}){suffix}")
        if not candidate.exists():
            return candidate
        counter += 1


class SafeActionExecutor:
    """Executes ONLY user-approved actions, defaulting to Dry-Run and Windows Recycle Bin."""

    def __init__(self, log_file: Optional[Path] = None) -> None:
        self.log_file = log_file
        self.logs: List[ExecutionLogEntry] = []

    def execute(
        self,
        actions: Sequence[PlannedAction],
        dry_run: bool = True,
    ) -> List[ExecutionLogEntry]:
        approved_actions = [a for a in actions if a.approved]
        batch_id = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-") + str(uuid.uuid4())[:4]
        batch_logs: List[ExecutionLogEntry] = []

        for action in approved_actions:
            ts = datetime.now(timezone.utc).isoformat()
            target_str = str(action.target_path) if action.target_path else (
                "Windows Recycle Bin" if action.deletion_mode == DeletionMode.RECYCLE_BIN else "Permanent Delete"
            )

            if dry_run:
                entry = ExecutionLogEntry(
                    batch_id=batch_id,
                    timestamp_iso=ts,
                    action_type=action.action_type.value,
                    source_path=str(action.source_path),
                    target_path=target_str,
                    size_bytes=action.size_bytes,
                    dry_run=True,
                    deletion_mode=action.deletion_mode.value,
                    status="Simulated (Dry-Run)",
                    reversible=False,
                )
                batch_logs.append(entry)
                continue

            try:
                if action.action_type in (ActionType.MOVE, ActionType.COPY_AND_VERIFY):
                    assert action.target_path is not None
                    action.target_path.parent.mkdir(parents=True, exist_ok=True)
                    dest = _resolve_collision(action.target_path)

                    if action.action_type == ActionType.COPY_AND_VERIFY:
                        src_hash = compute_full_sha256(action.source_path)
                        shutil.copy2(str(action.source_path), str(dest))
                        dst_hash = compute_full_sha256(dest)
                        if src_hash != dst_hash:
                            dest.unlink(missing_ok=True)
                            raise IOError("SHA-256 verification failed after cross-drive copy")
                        action.source_path.unlink()
                    else:
                        shutil.move(str(action.source_path), str(dest))

                    entry = ExecutionLogEntry(
                        batch_id=batch_id,
                        timestamp_iso=ts,
                        action_type=action.action_type.value,
                        source_path=str(action.source_path),
                        target_path=str(dest),
                        size_bytes=action.size_bytes,
                        dry_run=False,
                        deletion_mode=action.deletion_mode.value,
                        status="Completed",
                        reversible=True,
                    )
                else:
                    if action.deletion_mode == DeletionMode.RECYCLE_BIN:
                        if not HAS_SEND2TRASH:
                            raise RuntimeError("send2trash package is required for Recycle Bin deletion")
                        send2trash(str(action.source_path))
                    else:
                        action.source_path.unlink()

                    entry = ExecutionLogEntry(
                        batch_id=batch_id,
                        timestamp_iso=ts,
                        action_type=action.action_type.value,
                        source_path=str(action.source_path),
                        target_path=target_str,
                        size_bytes=action.size_bytes,
                        dry_run=False,
                        deletion_mode=action.deletion_mode.value,
                        status="Completed",
                        reversible=False,
                    )
                batch_logs.append(entry)
            except Exception as exc:
                batch_logs.append(
                    ExecutionLogEntry(
                        batch_id=batch_id,
                        timestamp_iso=ts,
                        action_type=action.action_type.value,
                        source_path=str(action.source_path),
                        target_path=target_str,
                        size_bytes=action.size_bytes,
                        dry_run=False,
                        deletion_mode=action.deletion_mode.value,
                        status=f"Failed: {exc}",
                        reversible=False,
                    )
                )

        self.logs.extend(batch_logs)
        self._persist_logs()
        return batch_logs

    def rollback_entry(self, entry: ExecutionLogEntry) -> bool:
        """Undo a previously executed Move / Copy & Verify operation."""
        if entry.dry_run or not entry.reversible or entry.rolled_back:
            return False
        src = Path(entry.source_path)
        dst = Path(entry.target_path)
        if not dst.exists():
            return False
        src.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(dst), str(src))
        entry.rolled_back = True
        entry.status = "Rolled Back"
        self._persist_logs()
        return True

    def _persist_logs(self) -> None:
        if not self.log_file:
            return
        self.log_file.parent.mkdir(parents=True, exist_ok=True)
        payload = [asdict(entry) for entry in self.logs]
        self.log_file.write_text(json.dumps(payload, indent=2), encoding="utf-8")
