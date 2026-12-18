import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Image as ImageIcon, RefreshCw } from 'lucide-react';
import {
  ImageQualityReport,
  Language,
  QualityThresholds,
} from '../types/organizer';
import { formatBytes } from '../engine/classifier';
import { UI_COPY } from '../i18n/translations';

interface ImageQualityViewProps {
  lang: Language;
  reports: ImageQualityReport[];
  thresholds: QualityThresholds;
  onChangeThresholds: (next: QualityThresholds) => void;
  onReanalyze: () => void;
  analyzing: boolean;
}

export const ImageQualityView: React.FC<ImageQualityViewProps> = ({
  lang,
  reports,
  thresholds,
  onChangeThresholds,
  onReanalyze,
  analyzing,
}) => {
  const t = UI_COPY[lang];
  const isAr = lang === 'ar';
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'all' | 'flagged'>('all');
  const [sortOrder, setSortOrder] = useState<'weakest' | 'lowest_res' | 'smallest' | 'largest'>('weakest');

  const flaggedReports = reports.filter((r) => r.isFlagged);
  const healthyReports = reports.filter((r) => !r.isFlagged);
  const baseList = filterMode === 'flagged' ? flaggedReports : reports;
  const visibleReports = [...baseList].sort((a, b) => {
    if (sortOrder === 'lowest_res') return a.width * a.height - b.width * b.height;
    if (sortOrder === 'smallest') return a.file.sizeBytes - b.file.sizeBytes;
    if (sortOrder === 'largest') return b.file.sizeBytes - a.file.sizeBytes;
    return a.sharpnessScore - b.sharpnessScore;
  });

  useEffect(() => {
    if (!selectedId && reports.length > 0) {
      const firstFlagged = flaggedReports[0] ?? reports[0];
      setSelectedId(firstFlagged.file.id);
    }
  }, [reports, flaggedReports, selectedId]);

  const selected = reports.find((r) => r.file.id === selectedId) ?? reports[0] ?? null;

  // Find sharpest healthy reference image (preferring same original photo if virtual pair)
  const referenceReport =
    healthyReports.find(
      (r) =>
        selected?.file.imageProfile?.sourceImageUrl &&
        r.file.imageProfile?.sourceImageUrl === selected.file.imageProfile.sourceImageUrl &&
        r.file.id !== selected.file.id,
    ) ??
    healthyReports[0] ??
    null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            {t.quality.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
            {t.quality.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={onReanalyze}
          disabled={analyzing}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${analyzing ? 'animate-spin' : ''}`} />
          <span>{t.quality.reanalyze}</span>
        </button>
      </div>

      {/* Threshold Controls */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t.quality.minWidth}
            </label>
            <input
              type="number"
              min={64}
              max={8000}
              value={thresholds.minWidth}
              onChange={(e) =>
                onChangeThresholds({ ...thresholds, minWidth: Number(e.target.value) || 640 })
              }
              className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t.quality.minHeight}
            </label>
            <input
              type="number"
              min={64}
              max={8000}
              value={thresholds.minHeight}
              onChange={(e) =>
                onChangeThresholds({ ...thresholds, minHeight: Number(e.target.value) || 480 })
              }
              className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t.quality.minSharpness}
            </label>
            <input
              type="number"
              min={1}
              max={2000}
              value={thresholds.minSharpness}
              onChange={(e) =>
                onChangeThresholds({ ...thresholds, minSharpness: Number(e.target.value) || 85 })
              }
              className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t.quality.minSizeKb}
            </label>
            <input
              type="number"
              min={1}
              max={10000}
              value={thresholds.minSizeKb}
              onChange={(e) =>
                onChangeThresholds({ ...thresholds, minSizeKb: Number(e.target.value) || 40 })
              }
              className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      </section>

      {/* Filter & Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              filterMode === 'all'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.categories.all} ({reports.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('flagged')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              filterMode === 'flagged'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.quality.flaggedCount} ({flaggedReports.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
          <select
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'weakest' | 'lowest_res' | 'smallest' | 'largest')}
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
          >
            <option value="weakest">{isAr ? 'الأضعف جودة أولاً' : 'Sort: Weakest Quality'}</option>
            <option value="lowest_res">{isAr ? 'الأقل دقة أولاً' : 'Sort: Lowest Resolution'}</option>
            <option value="smallest">{isAr ? 'الأصغر حجماً' : 'Sort: Smallest'}</option>
            <option value="largest">{isAr ? 'الأكبر حجماً' : 'Sort: Largest'}</option>
          </select>
          <span>
            {t.quality.flaggedCount}: <strong className="text-amber-600 dark:text-amber-400">{flaggedReports.length}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {t.quality.passedCount}: <strong className="text-emerald-600 dark:text-emerald-400">{healthyReports.length}</strong>
          </span>
        </div>
      </div>

      {/* Main Split: Image List + Side-by-Side Visual Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
            {visibleReports.map((rep) => {
              const isSelected = selected?.file.id === rep.file.id;
              return (
                <button
                  key={rep.file.id}
                  type="button"
                  onClick={() => setSelectedId(rep.file.id)}
                  className={`w-full text-start px-4 py-3 flex items-center gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50/70 dark:bg-blue-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="w-14 h-11 rounded-md overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 flex items-center justify-center">
                    {rep.previewDataUrl ? (
                      <img
                        src={rep.previewDataUrl}
                        alt={rep.file.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-slate-400" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {rep.file.name}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${
                          rep.isFlagged
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {rep.isFlagged ? (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>{rep.isFlagged ? t.quality.verdictFlagged : t.quality.verdictHealthy}</span>
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {rep.width}×{rep.height} · {formatBytes(rep.file.sizeBytes)} · {t.quality.sharpnessScore}: {rep.sharpnessScore}
                    </div>
                  </div>
                </button>
              );
            })}
            {visibleReports.length === 0 && (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {t.quality.selectPrompt}
              </div>
            )}
          </div>
        </div>

        {/* Side-by-Side Visual Inspector */}
        <section className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.quality.sideBySideTitle}
          </h2>

          {selected ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.quality.flaggedPreview}
                  </div>
                  <div className="aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                    {selected.previewDataUrl ? (
                      <img
                        src={selected.previewDataUrl}
                        alt={selected.file.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-slate-400 p-4 text-center">
                        <ImageIcon className="w-8 h-8" />
                        <span className="text-xs">{selected.file.name}</span>
                      </div>
                    )}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {selected.width}×{selected.height} · {selected.sharpnessScore} Laplacian
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {t.quality.referencePreview}
                  </div>
                  <div className="aspect-[4/3] rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                    {referenceReport?.previewDataUrl ? (
                      <img
                        src={referenceReport.previewDataUrl}
                        alt={referenceReport.file.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-slate-400 p-4 text-center">
                        <ImageIcon className="w-8 h-8" />
                        <span className="text-xs">No sharp reference available</span>
                      </div>
                    )}
                  </div>
                  {referenceReport && (
                    <div className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {referenceReport.width}×{referenceReport.height} · {referenceReport.sharpnessScore} Laplacian
                    </div>
                  )}
                </div>
              </div>

              {/* Detailed Metrics */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">{t.quality.dimensions}</div>
                  <div className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {selected.width} × {selected.height}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">{t.quality.fileSize}</div>
                  <div className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {formatBytes(selected.file.sizeBytes)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">{t.quality.sharpnessScore}</div>
                  <div
                    className={`mt-0.5 font-mono tabular-nums font-semibold ${
                      selected.isBlurry
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {selected.sharpnessScore}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">{t.quality.aspectRatio}</div>
                  <div className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {selected.aspectRatio}
                  </div>
                </div>
              </div>

              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 break-all" dir="ltr">
                {selected.file.path}
              </div>

              {selected.reasons.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
                  {selected.reasons.join(' · ')}
                </div>
              )}
            </>
          ) : (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.quality.selectPrompt}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
