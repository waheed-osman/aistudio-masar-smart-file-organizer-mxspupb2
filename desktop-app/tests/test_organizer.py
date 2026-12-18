from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from PIL import Image, ImageDraw, ImageFilter

from app.core.classifier import build_destination_path, classify_extension
from app.core.deduplicator import find_duplicates
from app.core.executor import SafeActionExecutor, build_action_plan
from app.core.image_quality import inspect_image_quality
from app.core.models import (
    ActionType,
    DeletionMode,
    FileCategory,
    FileRecord,
    FolderStructure,
    KeepRule,
)
from app.core.scanner import FileScanner


def _make_record(path: Path, size: int, mtime: float, drive: str = "G:\\") -> FileRecord:
    return FileRecord(
        path=path,
        name=path.name,
        extension=path.suffix.lower(),
        size_bytes=size,
        modified_ts=mtime,
        created_ts=mtime,
        category=classify_extension(path.suffix),
        drive=drive,
    )


def test_extension_classification_and_destination_structure(tmp_path: Path) -> None:
    assert classify_extension(".MKV") == FileCategory.VIDEOS
    assert classify_extension(".flac") == FileCategory.AUDIO
    assert classify_extension(".HEIC") == FileCategory.IMAGES
    assert classify_extension(".xlsx") == FileCategory.DOCUMENTS
    assert classify_extension(".7z") == FileCategory.ARCHIVES_EXECUTABLES
    assert classify_extension(".xyz") == FileCategory.OTHERS

    dest = build_destination_path(
        destination_root=tmp_path / "Organized",
        file_name="clip.mp4",
        extension=".mp4",
        modified_ts=1735689600.0,  # 2025-01-01
        structure=FolderStructure.BY_CATEGORY_EXT,
    )
    assert dest == tmp_path / "Organized" / "Videos" / "MP4" / "clip.mp4"


def test_two_stage_sha256_duplicate_detection_and_keep_rules(tmp_path: Path) -> None:
    f1 = tmp_path / "G_folder" / "holiday_photo.jpg"
    f2 = tmp_path / "H_backup" / "IMG_9921_copy.jpg"
    f3 = tmp_path / "unique.jpg"
    f1.parent.mkdir()
    f2.parent.mkdir()

    payload = b"exact-binary-content-1234567890" * 100
    f1.write_bytes(payload)
    f2.write_bytes(payload)
    f3.write_bytes(b"completely-different-content" * 100)

    records = [
        _make_record(f1, len(payload), 1000.0),
        _make_record(f2, len(payload), 2000.0),
        _make_record(f3, len(b"completely-different-content" * 100), 1500.0),
    ]

    groups_oldest = find_duplicates(records, keep_rule=KeepRule.OLDEST)
    assert len(groups_oldest) == 1
    assert groups_oldest[0].kept_file.path == f1
    assert [c.path for c in groups_oldest[0].candidates] == [f2]

    groups_newest = find_duplicates(records, keep_rule=KeepRule.NEWEST)
    assert groups_newest[0].kept_file.path == f2


def test_image_quality_blur_and_resolution_detection(tmp_path: Path) -> None:
    sharp_path = tmp_path / "sharp_checker.png"
    img = Image.new("RGB", (800, 600), "white")
    draw = ImageDraw.Draw(img)
    for x in range(0, 800, 20):
        for y in range(0, 600, 20):
            if (x // 20 + y // 20) % 2 == 0:
                draw.rectangle([x, y, x + 19, y + 19], fill="black")
    img.save(sharp_path)

    blurry_path = tmp_path / "blurry_lowres.jpg"
    blurry = img.resize((320, 240)).filter(ImageFilter.GaussianBlur(radius=6))
    blurry.save(blurry_path, quality=35)

    sharp_rec = _make_record(sharp_path, sharp_path.stat().st_size, 1000.0)
    blurry_rec = _make_record(blurry_path, blurry_path.stat().st_size, 1000.0)

    sharp_rep = inspect_image_quality(sharp_rec, min_width=640, min_height=480, min_sharpness=50.0)
    blurry_rep = inspect_image_quality(blurry_rec, min_width=640, min_height=480, min_sharpness=50.0)

    assert not sharp_rep.is_blurry
    assert not sharp_rep.is_low_resolution
    assert blurry_rep.is_low_resolution
    assert blurry_rep.is_blurry
    assert blurry_rep.sharpness_score < sharp_rep.sharpness_score


def test_scanner_exclusions_and_dry_run_approval_gate_and_rollback(tmp_path: Path) -> None:
    win_dir = tmp_path / "Windows"
    win_dir.mkdir()
    (win_dir / "kernel32.dll").write_bytes(b"sys")

    user_dir = tmp_path / "Media"
    user_dir.mkdir()
    doc = user_dir / "report.pdf"
    doc.write_bytes(b"%PDF-1.4 sample document bytes")

    scanner = FileScanner(exclusions={"windows"})
    scanned = scanner.scan([tmp_path])
    assert [r.path for r in scanned] == [doc]

    dest_root = tmp_path / "Organized"
    plan = build_action_plan(
        records=scanned,
        duplicates=[],
        quality_reports=[],
        destination_root=dest_root,
        structure=FolderStructure.BY_CATEGORY,
        deletion_mode=DeletionMode.RECYCLE_BIN,
    )
    assert len(plan) == 1
    assert plan[0].approved is False  # Zero unapproved actions by default

    executor = SafeActionExecutor(log_file=tmp_path / "log.json")

    # Executing without approval touches nothing
    assert executor.execute(plan, dry_run=False) == []
    assert doc.exists()

    # Approving + Dry-Run touches nothing on disk
    plan[0].approved = True
    sim_logs = executor.execute(plan, dry_run=True)
    assert len(sim_logs) == 1
    assert sim_logs[0].dry_run is True
    assert doc.exists()
    assert not (dest_root / "Documents" / "report.pdf").exists()

    # Approving + Live Move + Rollback
    live_logs = executor.execute(plan, dry_run=False)
    assert len(live_logs) == 1
    assert not doc.exists()
    assert (dest_root / "Documents" / "report.pdf").exists()

    assert executor.rollback_entry(live_logs[0]) is True
    assert doc.exists()
    assert not (dest_root / "Documents" / "report.pdf").exists()
