from __future__ import annotations

from pathlib import Path
from typing import List, Sequence

from PIL import Image

from .models import FileCategory, FileRecord, ImageQualityReport

try:
    import cv2  # type: ignore
    import numpy as np  # type: ignore
    HAS_CV2 = True
except ImportError:
    HAS_CV2 = False


def compute_laplacian_variance(image_path: Path) -> float:
    """
    Compute Laplacian variance edge-sharpness score.
    Higher values indicate sharper edges; lower values indicate blur.
    """
    if HAS_CV2:
        data = np.fromfile(str(image_path), dtype=np.uint8)
        gray = cv2.imdecode(data, cv2.IMREAD_GRAYSCALE)
        if gray is None:
            return 0.0
        laplacian = cv2.Laplacian(gray, cv2.CV_64F)
        return float(laplacian.var())

    # Pure-Pillow fallback 3x3 Laplacian kernel if OpenCV is unavailable
    with Image.open(image_path) as img:
        gray_img = img.convert("L")
        w, h = gray_img.size
        if w < 3 or h < 3:
            return 0.0
        px = list(gray_img.getdata())
        vals: List[float] = []
        for y in range(1, h - 1):
            row = y * w
            for x in range(1, w - 1):
                c = px[row + x]
                lap = (
                    px[row - w + x]
                    + px[row + w + x]
                    + px[row + x - 1]
                    + px[row + x + 1]
                    - 4 * c
                )
                vals.append(float(lap))
        if not vals:
            return 0.0
        mean = sum(vals) / len(vals)
        return sum((v - mean) ** 2 for v in vals) / len(vals)


def inspect_image_quality(
    record: FileRecord,
    min_width: int = 640,
    min_height: int = 480,
    min_sharpness: float = 85.0,
    min_size_bytes: int = 40_960,
) -> ImageQualityReport:
    """Analyze image resolution, Laplacian blur score, and file-size quality."""
    width = 0
    height = 0
    with Image.open(record.path) as img:
        width, height = img.size

    sharpness = compute_laplacian_variance(record.path)
    megapixels = max((width * height) / 1_000_000.0, 0.0001)
    aspect_ratio = round(width / max(height, 1), 3)
    bytes_per_mp = record.size_bytes / megapixels

    is_low_res = width < min_width or height < min_height
    is_blurry = sharpness < min_sharpness
    is_tiny = record.size_bytes < min_size_bytes

    reasons: List[str] = []
    if is_low_res:
        reasons.append(f"Low resolution ({width}x{height} < {min_width}x{min_height})")
    if is_blurry:
        reasons.append(f"Blurry / out-of-focus (sharpness {sharpness:.1f} < {min_sharpness:.1f})")
    if is_tiny:
        reasons.append(f"Tiny / over-compressed file ({record.size_bytes / 1024:.1f} KB)")

    return ImageQualityReport(
        file=record,
        width=width,
        height=height,
        sharpness_score=round(sharpness, 2),
        aspect_ratio=aspect_ratio,
        bytes_per_megapixel=round(bytes_per_mp, 1),
        is_low_resolution=is_low_res,
        is_blurry=is_blurry,
        is_tiny_file=is_tiny,
        reasons=reasons,
    )


def analyze_images(
    records: Sequence[FileRecord],
    min_width: int = 640,
    min_height: int = 480,
    min_sharpness: float = 85.0,
    min_size_bytes: int = 40_960,
) -> List[ImageQualityReport]:
    reports: List[ImageQualityReport] = []
    for rec in records:
        if rec.category != FileCategory.IMAGES:
            continue
        try:
            reports.append(
                inspect_image_quality(
                    rec,
                    min_width=min_width,
                    min_height=min_height,
                    min_sharpness=min_sharpness,
                    min_size_bytes=min_size_bytes,
                )
            )
        except OSError:
            continue
    return reports
