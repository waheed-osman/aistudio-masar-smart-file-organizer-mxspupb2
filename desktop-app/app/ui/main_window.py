from __future__ import annotations

from pathlib import Path
from typing import List, Optional

from PySide6.QtCore import QObject, QRunnable, Qt, QThreadPool, Signal
from PySide6.QtGui import QPixmap
from PySide6.QtWidgets import (
    QCheckBox,
    QComboBox,
    QFileDialog,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QListWidget,
    QListWidgetItem,
    QMainWindow,
    QMessageBox,
    QPushButton,
    QProgressBar,
    QSpinBox,
    QDoubleSpinBox,
    QTabWidget,
    QTableWidget,
    QTableWidgetItem,
    QVBoxLayout,
    QWidget,
)

from ..core.deduplicator import find_duplicates
from ..core.executor import SafeActionExecutor, build_action_plan
from ..core.image_quality import analyze_images
from ..core.models import (
    ActionType,
    DeletionMode,
    DuplicateGroup,
    FileRecord,
    FolderStructure,
    ImageQualityReport,
    KeepRule,
    PlannedAction,
    ScanProgress,
)
from ..core.scanner import DEFAULT_EXCLUSIONS, FileScanner, list_windows_drives
from ..i18n.translations import TRANSLATIONS


class ScanSignals(QObject):
    progress = Signal(object)
    finished = Signal(list, list, list)
    error = Signal(str)


class ScanWorker(QRunnable):
    def __init__(
        self,
        scanner: FileScanner,
        roots: List[Path],
        keep_rule: KeepRule,
        min_w: int,
        min_h: int,
        min_sharpness: float,
    ) -> None:
        super().__init__()
        self.scanner = scanner
        self.roots = roots
        self.keep_rule = keep_rule
        self.min_w = min_w
        self.min_h = min_h
        self.min_sharpness = min_sharpness
        self.signals = ScanSignals()

    def run(self) -> None:
        try:
            records = self.scanner.scan(
                self.roots,
                on_progress=lambda p: self.signals.progress.emit(p),
            )
            duplicates = find_duplicates(records, keep_rule=self.keep_rule)
            quality_reports = analyze_images(
                records,
                min_width=self.min_w,
                min_height=self.min_h,
                min_sharpness=self.min_sharpness,
            )
            self.signals.finished.emit(records, duplicates, quality_reports)
        except Exception as exc:
            self.signals.error.emit(str(exc))


DARK_QSS = """
QMainWindow, QWidget { background-color: #0B1120; color: #F1F5F9; font-family: 'Segoe UI'; }
QTabWidget::pane { border: 1px solid #1E293B; background: #111827; }
QTabBar::tab { background: #1E293B; color: #94A3B8; padding: 8px 16px; border: 1px solid #1E293B; }
QTabBar::tab:selected { background: #2563EB; color: #FFFFFF; }
QPushButton { background-color: #2563EB; color: #FFFFFF; border-radius: 6px; padding: 7px 14px; font-weight: 600; }
QPushButton:disabled { background-color: #334155; color: #64748B; }
QLineEdit, QListWidget, QTableWidget, QComboBox, QSpinBox, QDoubleSpinBox {
    background-color: #0F172A; color: #F8FAFC; border: 1px solid #334155; border-radius: 4px; padding: 4px;
}
QHeaderView::section { background-color: #1E293B; color: #E2E8F0; padding: 6px; border: none; }
QProgressBar { border: 1px solid #334155; border-radius: 4px; text-align: center; background: #0F172A; }
QProgressBar::chunk { background-color: #2563EB; }
"""

LIGHT_QSS = """
QMainWindow, QWidget { background-color: #F8FAFC; color: #0F172A; font-family: 'Segoe UI'; }
QTabWidget::pane { border: 1px solid #E2E8F0; background: #FFFFFF; }
QTabBar::tab { background: #E2E8F0; color: #475569; padding: 8px 16px; border: 1px solid #CBD5E1; }
QTabBar::tab:selected { background: #2563EB; color: #FFFFFF; }
QPushButton { background-color: #2563EB; color: #FFFFFF; border-radius: 6px; padding: 7px 14px; font-weight: 600; }
QPushButton:disabled { background-color: #CBD5E1; color: #64748B; }
QLineEdit, QListWidget, QTableWidget, QComboBox, QSpinBox, QDoubleSpinBox {
    background-color: #FFFFFF; color: #0F172A; border: 1px solid #CBD5E1; border-radius: 4px; padding: 4px;
}
QHeaderView::section { background-color: #F1F5F9; color: #334155; padding: 6px; border: none; }
QProgressBar { border: 1px solid #CBD5E1; border-radius: 4px; text-align: center; background: #F1F5F9; }
QProgressBar::chunk { background-color: #2563EB; }
"""


class MainWindow(QMainWindow):
    def __init__(self) -> None:
        super().__init__()
        self.lang = "en"
        self.dark_mode = True
        self.thread_pool = QThreadPool.globalInstance()
        self.scanner: Optional[FileScanner] = None
        self.paused = False

        self.records: List[FileRecord] = []
        self.duplicates: List[DuplicateGroup] = []
        self.quality_reports: List[ImageQualityReport] = []
        self.actions: List[PlannedAction] = []
        self.executor = SafeActionExecutor(log_file=Path.home() / ".masar_organizer" / "operation_log.json")

        self.resize(1280, 820)
        self._build_ui()
        self._apply_theme()
        self._apply_language()

    def _tr(self, key: str) -> str:
        return TRANSLATIONS[self.lang].get(key, key)

    def _build_ui(self) -> None:
        central = QWidget()
        self.setCentralWidget(central)
        root_layout = QVBoxLayout(central)

        # Top control bar
        top_bar = QHBoxLayout()
        self.title_label = QLabel()
        self.title_label.setStyleSheet("font-size: 18px; font-weight: 700;")
        top_bar.addWidget(self.title_label)
        top_bar.addStretch()

        self.dry_run_checkbox = QCheckBox()
        self.dry_run_checkbox.setChecked(True)
        top_bar.addWidget(self.dry_run_checkbox)

        self.lang_btn = QPushButton()
        self.lang_btn.clicked.connect(self.toggle_language)
        top_bar.addWidget(self.lang_btn)

        self.theme_btn = QPushButton()
        self.theme_btn.clicked.connect(self.toggle_theme)
        top_bar.addWidget(self.theme_btn)
        root_layout.addLayout(top_bar)

        self.tabs = QTabWidget()
        root_layout.addWidget(self.tabs)

        # Tab 1: Scan & Drives
        scan_tab = QWidget()
        scan_layout = QVBoxLayout(scan_tab)

        drive_row = QHBoxLayout()
        self.drive_list = QListWidget()
        self.drive_list.setMaximumHeight(120)
        for drive in list_windows_drives():
            item = QListWidgetItem(drive)
            item.setCheckState(Qt.Unchecked)
            self.drive_list.addItem(item)
        drive_row.addWidget(self.drive_list)

        self.excl_input = QLineEdit(", ".join(sorted(DEFAULT_EXCLUSIONS)))
        drive_row.addWidget(self.excl_input)
        scan_layout.addLayout(drive_row)

        dest_row = QHBoxLayout()
        self.dest_label = QLabel()
        self.dest_input = QLineEdit(str(Path.home() / "Organized_Library"))
        browse_btn = QPushButton("Browse...")
        browse_btn.clicked.connect(self._pick_dest_folder)
        dest_row.addWidget(self.dest_label)
        dest_row.addWidget(self.dest_input)
        dest_row.addWidget(browse_btn)

        self.structure_combo = QComboBox()
        self.structure_combo.addItem("Category", FolderStructure.BY_CATEGORY)
        self.structure_combo.addItem("Category / Extension", FolderStructure.BY_CATEGORY_EXT)
        self.structure_combo.addItem("Category / YYYY-MM", FolderStructure.BY_CATEGORY_DATE)
        dest_row.addWidget(self.structure_combo)
        scan_layout.addLayout(dest_row)

        ctrl_row = QHBoxLayout()
        self.start_btn = QPushButton()
        self.start_btn.clicked.connect(self.start_scan)
        self.pause_btn = QPushButton()
        self.pause_btn.setEnabled(False)
        self.pause_btn.clicked.connect(self.toggle_pause)
        self.cancel_btn = QPushButton()
        self.cancel_btn.setEnabled(False)
        self.cancel_btn.clicked.connect(self.cancel_scan)
        self.plan_btn = QPushButton()
        self.plan_btn.clicked.connect(self.rebuild_plan)
        ctrl_row.addWidget(self.start_btn)
        ctrl_row.addWidget(self.pause_btn)
        ctrl_row.addWidget(self.cancel_btn)
        ctrl_row.addWidget(self.plan_btn)
        scan_layout.addLayout(ctrl_row)

        self.progress_bar = QProgressBar()
        self.progress_bar.setRange(0, 0)
        self.progress_bar.setVisible(False)
        scan_layout.addWidget(self.progress_bar)

        self.stats_label = QLabel("Ready to scan.")
        scan_layout.addWidget(self.stats_label)
        self.tabs.addTab(scan_tab, "")

        # Tab 2: Duplicates
        dup_tab = QWidget()
        dup_layout = QVBoxLayout(dup_tab)
        dup_ctrl = QHBoxLayout()
        self.keep_label = QLabel()
        self.keep_combo = QComboBox()
        self.keep_combo.addItem("Keep Oldest", KeepRule.OLDEST)
        self.keep_combo.addItem("Keep Newest", KeepRule.NEWEST)
        self.keep_combo.addItem("Keep Shortest Path", KeepRule.SHORTEST_PATH)
        dup_ctrl.addWidget(self.keep_label)
        dup_ctrl.addWidget(self.keep_combo)
        dup_ctrl.addStretch()
        dup_layout.addLayout(dup_ctrl)

        self.dup_table = QTableWidget(0, 4)
        self.dup_table.setHorizontalHeaderLabels(["SHA-256", "Size (Bytes)", "Keep", "Candidate Path"])
        dup_layout.addWidget(self.dup_table)
        self.tabs.addTab(dup_tab, "")

        # Tab 3: Image Quality
        qual_tab = QWidget()
        qual_layout = QVBoxLayout(qual_tab)
        thresh_row = QHBoxLayout()
        self.res_label = QLabel()
        self.min_w_spin = QSpinBox()
        self.min_w_spin.setRange(64, 8000)
        self.min_w_spin.setValue(640)
        self.min_h_spin = QSpinBox()
        self.min_h_spin.setRange(64, 8000)
        self.min_h_spin.setValue(480)
        self.sharp_label = QLabel()
        self.sharp_spin = QDoubleSpinBox()
        self.sharp_spin.setRange(1.0, 2000.0)
        self.sharp_spin.setValue(85.0)
        thresh_row.addWidget(self.res_label)
        thresh_row.addWidget(self.min_w_spin)
        thresh_row.addWidget(self.min_h_spin)
        thresh_row.addWidget(self.sharp_label)
        thresh_row.addWidget(self.sharp_spin)
        qual_layout.addLayout(thresh_row)

        split_row = QHBoxLayout()
        self.qual_table = QTableWidget(0, 5)
        self.qual_table.setHorizontalHeaderLabels(["Image", "Dimensions", "Sharpness", "Size", "Flag Reasons"])
        self.qual_table.itemSelectionChanged.connect(self._preview_selected_image)
        split_row.addWidget(self.qual_table, 2)

        self.preview_label = QLabel("Select a flagged image to preview")
        self.preview_label.setAlignment(Qt.AlignCenter)
        self.preview_label.setMinimumWidth(360)
        split_row.addWidget(self.preview_label, 1)
        qual_layout.addLayout(split_row)
        self.tabs.addTab(qual_tab, "")

        # Tab 4: Approval Queue & Rollback Log
        queue_tab = QWidget()
        queue_layout = QVBoxLayout(queue_tab)
        q_ctrl = QHBoxLayout()
        self.recycle_checkbox = QCheckBox()
        self.recycle_checkbox.setChecked(True)
        self.approve_all_btn = QPushButton()
        self.approve_all_btn.clicked.connect(lambda: self._set_all_approved(True))
        self.reject_all_btn = QPushButton()
        self.reject_all_btn.clicked.connect(lambda: self._set_all_approved(False))
        self.exec_btn = QPushButton()
        self.exec_btn.clicked.connect(self.execute_approved)
        self.undo_btn = QPushButton()
        self.undo_btn.clicked.connect(self.undo_selected_log)
        q_ctrl.addWidget(self.recycle_checkbox)
        q_ctrl.addWidget(self.approve_all_btn)
        q_ctrl.addWidget(self.reject_all_btn)
        q_ctrl.addWidget(self.exec_btn)
        q_ctrl.addWidget(self.undo_btn)
        queue_layout.addLayout(q_ctrl)

        self.queue_table = QTableWidget(0, 5)
        self.queue_table.setHorizontalHeaderLabels(["Approve", "Action", "Source", "Target / Mode", "Reason"])
        queue_layout.addWidget(self.queue_table, 2)

        self.log_table = QTableWidget(0, 5)
        self.log_table.setHorizontalHeaderLabels(["Time", "Action", "Source", "Target", "Status"])
        queue_layout.addWidget(self.log_table, 1)
        self.tabs.addTab(queue_tab, "")

    def _pick_dest_folder(self) -> None:
        folder = QFileDialog.getExistingDirectory(self, "Select Destination Folder")
        if folder:
            self.dest_input.setText(folder)

    def toggle_language(self) -> None:
        self.lang = "ar" if self.lang == "en" else "en"
        self.setLayoutDirection(Qt.RightToLeft if self.lang == "ar" else Qt.LeftToRight)
        self._apply_language()

    def toggle_theme(self) -> None:
        self.dark_mode = not self.dark_mode
        self._apply_theme()

    def _apply_theme(self) -> None:
        self.setStyleSheet(DARK_QSS if self.dark_mode else LIGHT_QSS)

    def _apply_language(self) -> None:
        self.setWindowTitle(self._tr("app_title"))
        self.title_label.setText(self._tr("app_title"))
        self.tabs.setTabText(0, self._tr("tab_scan"))
        self.tabs.setTabText(1, self._tr("tab_duplicates"))
        self.tabs.setTabText(2, self._tr("tab_quality"))
        self.tabs.setTabText(3, self._tr("tab_queue"))
        self.start_btn.setText(self._tr("start_scan"))
        self.pause_btn.setText(self._tr("resume_scan") if self.paused else self._tr("pause_scan"))
        self.cancel_btn.setText(self._tr("cancel_scan"))
        self.plan_btn.setText(self._tr("build_plan"))
        self.dry_run_checkbox.setText(self._tr("dry_run_mode"))
        self.recycle_checkbox.setText(self._tr("recycle_bin_default"))
        self.approve_all_btn.setText(self._tr("approve_all"))
        self.reject_all_btn.setText(self._tr("reject_all"))
        self.exec_btn.setText(self._tr("execute_approved"))
        self.undo_btn.setText(self._tr("undo_selected"))
        self.lang_btn.setText(self._tr("lang_toggle"))
        self.theme_btn.setText(self._tr("theme_toggle"))
        self.dest_label.setText(self._tr("destination_folder"))
        self.keep_label.setText(self._tr("keep_rule"))
        self.res_label.setText(self._tr("min_resolution"))
        self.sharp_label.setText(self._tr("min_sharpness"))

    def start_scan(self) -> None:
        roots: List[Path] = []
        for i in range(self.drive_list.count()):
            item = self.drive_list.item(i)
            if item.checkState() == Qt.Checked:
                roots.append(Path(item.text()))
        if not roots:
            folder = QFileDialog.getExistingDirectory(self, "Select Folder to Scan")
            if not folder:
                return
            roots.append(Path(folder))

        exclusions = [x.strip() for x in self.excl_input.text().split(",") if x.strip()]
        self.scanner = FileScanner(exclusions=exclusions)
        self.paused = False
        self.start_btn.setEnabled(False)
        self.pause_btn.setEnabled(True)
        self.cancel_btn.setEnabled(True)
        self.progress_bar.setVisible(True)

        worker = ScanWorker(
            scanner=self.scanner,
            roots=roots,
            keep_rule=self.keep_combo.currentData(),
            min_w=self.min_w_spin.value(),
            min_h=self.min_h_spin.value(),
            min_sharpness=self.sharp_spin.value(),
        )
        worker.signals.progress.connect(self._on_scan_progress)
        worker.signals.finished.connect(self._on_scan_finished)
        worker.signals.error.connect(self._on_scan_error)
        self.thread_pool.start(worker)

    def toggle_pause(self) -> None:
        if not self.scanner:
            return
        if self.paused:
            self.scanner.resume()
            self.paused = False
        else:
            self.scanner.pause()
            self.paused = True
        self.pause_btn.setText(self._tr("resume_scan") if self.paused else self._tr("pause_scan"))

    def cancel_scan(self) -> None:
        if self.scanner:
            self.scanner.cancel()

    def _on_scan_progress(self, p: ScanProgress) -> None:
        eta_str = f"{p.estimated_remaining_seconds:.1f}s" if p.estimated_remaining_seconds else "--"
        self.stats_label.setText(
            f"Scanned: {p.scanned_files} · Skipped: {p.excluded_skipped} · "
            f"Elapsed: {p.elapsed_seconds:.1f}s · ETA: {eta_str} · {p.current_path}"
        )

    def _on_scan_finished(self, records: list, duplicates: list, quality_reports: list) -> None:
        self.records = records
        self.duplicates = duplicates
        self.quality_reports = quality_reports
        self.start_btn.setEnabled(True)
        self.pause_btn.setEnabled(False)
        self.cancel_btn.setEnabled(False)
        self.progress_bar.setVisible(False)
        self.stats_label.setText(
            f"Completed: {len(records)} files · {len(duplicates)} duplicate groups · "
            f"{sum(1 for q in quality_reports if q.is_flagged)} flagged images"
        )
        self._populate_duplicates_table()
        self._populate_quality_table()
        self.rebuild_plan()

    def _on_scan_error(self, message: str) -> None:
        self.start_btn.setEnabled(True)
        self.pause_btn.setEnabled(False)
        self.cancel_btn.setEnabled(False)
        self.progress_bar.setVisible(False)
        QMessageBox.critical(self, "Scan Error", message)

    def _populate_duplicates_table(self) -> None:
        rows = sum(len(g.candidates) for g in self.duplicates)
        self.dup_table.setRowCount(rows)
        row = 0
        for grp in self.duplicates:
            for cand in grp.candidates:
                self.dup_table.setItem(row, 0, QTableWidgetItem(grp.sha256[:12]))
                self.dup_table.setItem(row, 1, QTableWidgetItem(str(grp.size_bytes)))
                self.dup_table.setItem(row, 2, QTableWidgetItem(str(grp.kept_file.path)))
                self.dup_table.setItem(row, 3, QTableWidgetItem(str(cand.path)))
                row += 1

    def _populate_quality_table(self) -> None:
        flagged = [r for r in self.quality_reports if r.is_flagged]
        self.qual_table.setRowCount(len(flagged))
        for idx, rep in enumerate(flagged):
            self.qual_table.setItem(idx, 0, QTableWidgetItem(str(rep.file.path)))
            self.qual_table.setItem(idx, 1, QTableWidgetItem(f"{rep.width}x{rep.height}"))
            self.qual_table.setItem(idx, 2, QTableWidgetItem(f"{rep.sharpness_score:.1f}"))
            self.qual_table.setItem(idx, 3, QTableWidgetItem(f"{rep.file.size_bytes // 1024} KB"))
            self.qual_table.setItem(idx, 4, QTableWidgetItem("; ".join(rep.reasons)))

    def _preview_selected_image(self) -> None:
        row = self.qual_table.currentRow()
        if row < 0:
            return
        path_item = self.qual_table.item(row, 0)
        if not path_item:
            return
        pix = QPixmap(path_item.text())
        if not pix.isNull():
            self.preview_label.setPixmap(pix.scaled(340, 340, Qt.KeepAspectRatio, Qt.SmoothTransformation))

    def rebuild_plan(self) -> None:
        deletion_mode = (
            DeletionMode.RECYCLE_BIN if self.recycle_checkbox.isChecked() else DeletionMode.PERMANENT
        )
        self.actions = build_action_plan(
            records=self.records,
            duplicates=self.duplicates,
            quality_reports=self.quality_reports,
            destination_root=Path(self.dest_input.text()),
            structure=self.structure_combo.currentData(),
            deletion_mode=deletion_mode,
        )
        self.queue_table.setRowCount(len(self.actions))
        for idx, action in enumerate(self.actions):
            chk = QTableWidgetItem()
            chk.setCheckState(Qt.Unchecked)
            self.queue_table.setItem(idx, 0, chk)
            self.queue_table.setItem(idx, 1, QTableWidgetItem(action.action_type.value))
            self.queue_table.setItem(idx, 2, QTableWidgetItem(str(action.source_path)))
            target = str(action.target_path) if action.target_path else action.deletion_mode.value
            self.queue_table.setItem(idx, 3, QTableWidgetItem(target))
            self.queue_table.setItem(idx, 4, QTableWidgetItem(action.reason))

    def _set_all_approved(self, checked: bool) -> None:
        state = Qt.Checked if checked else Qt.Unchecked
        for idx in range(self.queue_table.rowCount()):
            self.queue_table.item(idx, 0).setCheckState(state)

    def execute_approved(self) -> None:
        for idx, action in enumerate(self.actions):
            action.approved = self.queue_table.item(idx, 0).checkState() == Qt.Checked

        approved = [a for a in self.actions if a.approved]
        if not approved:
            QMessageBox.information(self, "No Actions Approved", "Select at least one action checkbox first.")
            return

        total_mb = sum(a.size_bytes for a in approved) / (1024 * 1024)
        dry_run = self.dry_run_checkbox.isChecked()
        reply = QMessageBox.question(
            self,
            self._tr("confirm_title"),
            f"Mode: {'DRY-RUN SIMULATION' if dry_run else 'LIVE EXECUTION'}\n"
            f"Approved files: {len(approved)} ({total_mb:.2f} MB)\nProceed?",
        )
        if reply != QMessageBox.Yes:
            return

        new_logs = self.executor.execute(self.actions, dry_run=dry_run)
        self._refresh_log_table()
        QMessageBox.information(self, "Complete", f"Processed {len(new_logs)} approved actions.")

    def _refresh_log_table(self) -> None:
        self.log_table.setRowCount(len(self.executor.logs))
        for idx, entry in enumerate(self.executor.logs):
            self.log_table.setItem(idx, 0, QTableWidgetItem(entry.timestamp_iso[:19]))
            self.log_table.setItem(idx, 1, QTableWidgetItem(entry.action_type))
            self.log_table.setItem(idx, 2, QTableWidgetItem(entry.source_path))
            self.log_table.setItem(idx, 3, QTableWidgetItem(entry.target_path))
            self.log_table.setItem(idx, 4, QTableWidgetItem(entry.status))

    def undo_selected_log(self) -> None:
        row = self.log_table.currentRow()
        if row < 0 or row >= len(self.executor.logs):
            return
        entry = self.executor.logs[row]
        if self.executor.rollback_entry(entry):
            self._refresh_log_table()
            QMessageBox.information(self, "Rolled Back", f"Restored {entry.source_path}")
        else:
            QMessageBox.warning(self, "Cannot Rollback", "Only live Move / Copy & Verify entries can be undone.")
