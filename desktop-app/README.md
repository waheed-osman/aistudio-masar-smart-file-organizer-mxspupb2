# Masar Smart File Organizer — Windows Desktop Edition

A high-performance, bilingual (English LTR / Arabic RTL) Windows desktop application built with **Python 3.11+ & PySide6 (Qt 6)** for multi-drive discovery, type-based organization, SHA-256 duplicate detection, OpenCV Laplacian image quality inspection, dry-run simulation, and approval-gated file operations with Recycle Bin safety and rollback.

## Recommended Stack Rationale

- **UI Framework (`PySide6 / Qt 6`)**: Native Windows performance, built-in `Qt.RightToLeft` mirroring for Arabic, responsive `QThreadPool` workers, and clean Dark/Light QSS styling.
- **Image Quality (`OpenCV + Pillow`)**: Industry-standard Laplacian variance blur scoring (`cv2.Laplacian`) and fast header-only resolution inspection via `Pillow`.
- **Safe Deletion (`send2trash`)**: Native Windows `SHFileOperation` / `IFileOperation` Recycle Bin integration so deleted duplicates and low-quality images are recoverable by default.
- **Deduplication (`hashlib`)**: Two-stage exact-size grouping followed by 64 KB partial-hash pre-filtering and full SHA-256 verification.

## Quick Setup & Run (Windows PowerShell / CMD)

```powershell
# 1. Create and activate a virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# 2. Install dependencies
pip install -r requirements.txt

# 3. Launch the desktop application
python -m app.main
```

## Running Unit Tests

```powershell
pytest -v tests/test_organizer.py
```

## Packaging as a Standalone Windows `.exe`

```powershell
pip install pyinstaller
pyinstaller --noconfirm --windowed --name "MasarFileOrganizer" app/main.py
```

The compiled executable will appear in `dist/MasarFileOrganizer/MasarFileOrganizer.exe`.

## Project Structure

```text
desktop-app/
├── requirements.txt
├── README.md
├── app/
│   ├── main.py
│   ├── i18n/
│   │   └── translations.py
│   ├── core/
│   │   ├── models.py
│   │   ├── classifier.py
│   │   ├── scanner.py
│   │   ├── deduplicator.py
│   │   ├── image_quality.py
│   │   └── executor.py
│   └── ui/
│       └── main_window.py
└── tests/
    └── test_organizer.py
```
