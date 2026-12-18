from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Dict, Set

from .models import FileCategory, FolderStructure

CATEGORY_EXTENSIONS: Dict[FileCategory, Set[str]] = {
    FileCategory.VIDEOS: {
        ".mp4", ".mkv", ".avi", ".mov", ".wmv", ".flv", ".webm", ".m4v", ".3gp",
    },
    FileCategory.AUDIO: {
        ".mp3", ".wav", ".aac", ".flac", ".ogg", ".m4a", ".wma",
    },
    FileCategory.IMAGES: {
        ".jpg", ".jpeg", ".png", ".webp", ".bmp", ".gif", ".heic", ".tiff",
    },
    FileCategory.DOCUMENTS: {
        ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".txt", ".csv",
    },
    FileCategory.ARCHIVES_EXECUTABLES: {
        ".zip", ".rar", ".7z", ".exe", ".msi", ".iso",
    },
}

_EXT_LOOKUP: Dict[str, FileCategory] = {
    ext: category
    for category, extensions in CATEGORY_EXTENSIONS.items()
    for ext in extensions
}


def classify_extension(extension: str) -> FileCategory:
    """Classify a file extension (case-insensitive) into a smart category."""
    normalized = extension.lower().strip()
    if normalized and not normalized.startswith("."):
        normalized = f".{normalized}"
    return _EXT_LOOKUP.get(normalized, FileCategory.OTHERS)


def build_destination_path(
    destination_root: Path,
    file_name: str,
    extension: str,
    modified_ts: float,
    structure: FolderStructure,
) -> Path:
    """Build the organized target path according to the chosen folder template."""
    category = classify_extension(extension)
    ext_folder = extension.lstrip(".").upper() or "NO_EXT"

    if structure == FolderStructure.BY_CATEGORY:
        target_dir = destination_root / category.value
    elif structure == FolderStructure.BY_CATEGORY_EXT:
        target_dir = destination_root / category.value / ext_folder
    elif structure == FolderStructure.BY_CATEGORY_DATE:
        dt = datetime.fromtimestamp(modified_ts)
        target_dir = destination_root / category.value / dt.strftime("%Y-%m")
    else:
        target_dir = destination_root / category.value

    return target_dir / file_name
