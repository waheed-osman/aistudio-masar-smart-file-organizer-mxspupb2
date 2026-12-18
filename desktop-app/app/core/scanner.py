from __future__ import annotations

import os
import string
import threading
import time
from pathlib import Path
from typing import Callable, Iterable, List, Optional, Sequence, Set

from .classifier import classify_extension
from .models import FileRecord, ScanProgress

DEFAULT_EXCLUSIONS: Set[str] = {
    "windows",
    "program files",
    "program files (x86)",
    "appdata",
    "$recycle.bin",
    "system volume information",
    "$winreagent",
    "recovery",
    "programdata",
}


def list_windows_drives() -> List[str]:
    """Return available drive roots (e.g. C:\\, D:\\) on Windows or / on POSIX."""
    if os.name == "nt":
        if hasattr(os, "listdrives"):
            return list(os.listdrives())
        return [
            f"{letter}:\\"
            for letter in string.ascii_uppercase
            if os.path.exists(f"{letter}:\\")
        ]
    return ["/"]


class FileScanner:
    """Multi-root file discovery engine with exclusion filtering and Pause/Resume/Cancel."""

    def __init__(
        self,
        exclusions: Optional[Iterable[str]] = None,
        progress_interval_sec: float = 0.15,
    ) -> None:
        raw = exclusions if exclusions is not None else DEFAULT_EXCLUSIONS
        self.exclusion_names: Set[str] = {item.strip().lower() for item in raw if item.strip()}
        self.progress_interval_sec = progress_interval_sec
        self._pause_event = threading.Event()
        self._pause_event.set()  # Not paused initially
        self._cancel_event = threading.Event()

    def pause(self) -> None:
        self._pause_event.clear()

    def resume(self) -> None:
        self._pause_event.set()

    def cancel(self) -> None:
        self._cancel_event.set()
        self._pause_event.set()

    def is_excluded(self, path: Path) -> bool:
        parts = {part.lower() for part in path.parts}
        if parts & self.exclusion_names:
            return True
        path_lower = str(path).lower()
        return any(excl in path_lower for excl in self.exclusion_names if "\\" in excl or "/" in excl)

    def scan(
        self,
        roots: Sequence[Path],
        estimated_total_files: Optional[int] = None,
        on_progress: Optional[Callable[[ScanProgress], None]] = None,
    ) -> List[FileRecord]:
        self._cancel_event.clear()
        self._pause_event.set()

        records: List[FileRecord] = []
        scanned = 0
        excluded_skipped = 0
        total_bytes = 0
        start_time = time.monotonic()
        last_report = start_time

        stack: List[Path] = [Path(r) for r in reversed(roots) if Path(r).exists()]

        while stack:
            if self._cancel_event.is_set():
                break

            self._pause_event.wait()
            if self._cancel_event.is_set():
                break

            current_dir = stack.pop()
            if self.is_excluded(current_dir):
                excluded_skipped += 1
                continue

            try:
                with os.scandir(current_dir) as entries:
                    for entry in entries:
                        if self._cancel_event.is_set():
                            break
                        self._pause_event.wait()

                        entry_path = Path(entry.path)
                        if entry.name.lower() in self.exclusion_names or self.is_excluded(entry_path):
                            excluded_skipped += 1
                            continue

                        if entry.is_dir(follow_symlinks=False):
                            stack.append(entry_path)
                        elif entry.is_file(follow_symlinks=False):
                            try:
                                stat = entry.stat(follow_symlinks=False)
                            except OSError:
                                continue

                            ext = entry_path.suffix.lower()
                            drive = entry_path.drive or str(entry_path.anchor)
                            records.append(
                                FileRecord(
                                    path=entry_path,
                                    name=entry.name,
                                    extension=ext,
                                    size_bytes=stat.st_size,
                                    modified_ts=stat.st_mtime,
                                    created_ts=stat.st_ctime,
                                    category=classify_extension(ext),
                                    drive=drive,
                                )
                            )
                            scanned += 1
                            total_bytes += stat.st_size

                            now = time.monotonic()
                            if on_progress and (now - last_report >= self.progress_interval_sec):
                                elapsed = now - start_time
                                eta = None
                                if estimated_total_files and scanned > 0 and estimated_total_files > scanned:
                                    rate = scanned / max(elapsed, 0.001)
                                    eta = (estimated_total_files - scanned) / rate
                                on_progress(
                                    ScanProgress(
                                        scanned_files=scanned,
                                        excluded_skipped=excluded_skipped,
                                        total_bytes=total_bytes,
                                        elapsed_seconds=elapsed,
                                        estimated_remaining_seconds=eta,
                                        current_path=entry.path,
                                    )
                                )
                                last_report = now
            except (PermissionError, OSError):
                excluded_skipped += 1
                continue

        if on_progress:
            elapsed = time.monotonic() - start_time
            on_progress(
                ScanProgress(
                    scanned_files=scanned,
                    excluded_skipped=excluded_skipped,
                    total_bytes=total_bytes,
                    elapsed_seconds=elapsed,
                    estimated_remaining_seconds=0.0,
                    current_path="",
                )
            )
        return records
