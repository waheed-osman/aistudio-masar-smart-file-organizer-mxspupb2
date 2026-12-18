from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import List, Optional


class FileCategory(str, Enum):
    VIDEOS = "Videos"
    AUDIO = "Audio"
    IMAGES = "Images"
    DOCUMENTS = "Documents"
    ARCHIVES_EXECUTABLES = "Archives & Executables"
    OTHERS = "Others"


class FolderStructure(str, Enum):
    BY_CATEGORY = "category"
    BY_CATEGORY_EXT = "category_ext"
    BY_CATEGORY_DATE = "category_date"


class KeepRule(str, Enum):
    OLDEST = "oldest"
    NEWEST = "newest"
    PREFERRED_PATH = "preferred_path"
    SHORTEST_PATH = "shortest_path"


class ActionType(str, Enum):
    MOVE = "Move"
    COPY_AND_VERIFY = "Copy & Verify"
    DELETE_DUPLICATE = "Delete Duplicate"
    DELETE_LOW_QUALITY = "Delete Low-Quality Image"


class DeletionMode(str, Enum):
    RECYCLE_BIN = "recycle_bin"
    PERMANENT = "permanent"


@dataclass(slots=True)
class FileRecord:
    path: Path
    name: str
    extension: str
    size_bytes: int
    modified_ts: float
    created_ts: float
    category: FileCategory
    drive: str
    partial_hash: Optional[str] = None
    sha256: Optional[str] = None


@dataclass(slots=True)
class ScanProgress:
    scanned_files: int
    excluded_skipped: int
    total_bytes: int
    elapsed_seconds: float
    estimated_remaining_seconds: Optional[float]
    current_path: str


@dataclass(slots=True)
class DuplicateGroup:
    sha256: str
    size_bytes: int
    kept_file: FileRecord
    candidates: List[FileRecord]


@dataclass(slots=True)
class ImageQualityReport:
    file: FileRecord
    width: int
    height: int
    sharpness_score: float
    aspect_ratio: float
    bytes_per_megapixel: float
    is_low_resolution: bool
    is_blurry: bool
    is_tiny_file: bool
    reasons: List[str] = field(default_factory=list)

    @property
    def is_flagged(self) -> bool:
        return self.is_low_resolution or self.is_blurry or self.is_tiny_file


@dataclass(slots=True)
class PlannedAction:
    action_id: str
    action_type: ActionType
    source_path: Path
    target_path: Optional[Path]
    size_bytes: int
    reason: str
    deletion_mode: DeletionMode = DeletionMode.RECYCLE_BIN
    approved: bool = False
    sha256: Optional[str] = None


@dataclass(slots=True)
class ExecutionLogEntry:
    batch_id: str
    timestamp_iso: str
    action_type: str
    source_path: str
    target_path: str
    size_bytes: int
    dry_run: bool
    deletion_mode: str
    status: str
    reversible: bool
    rolled_back: bool = False
