import React, { useMemo, useState } from 'react';
import { Check, CopyCheck, Film, Image as ImageIcon, Trash2 } from 'lucide-react';
import { DuplicateGroup, FileCategory, KeepRule, Language } from '../types/organizer';
import { formatBytes } from '../engine/classifier';
import { UI_COPY } from '../i18n/translations';

interface DuplicatesViewProps {
  lang: Language;
  groups: DuplicateGroup[];
  keepRule: KeepRule;
  onChangeKeepRule: (rule: KeepRule) => void;
  preferredPath: string;
  onChangePreferredPath: (prefix: string) => void;
  onOverrideMaster: (sha256: string, fileId: string) => void;
}

export const DuplicatesView: React.FC<DuplicatesViewProps> = ({
  lang,
  groups,
  keepRule,
  onChangeKeepRule,
  preferredPath,
  onChangePreferredPath,
  onOverrideMaster,
}) => {
  const t = UI_COPY[lang];
  const isAr = lang === 'ar';
  const [catFilter, setCatFilter] = useState<'all' | FileCategory>('all');
  const [sortBy, setSortBy] = useState<'savings' | 'largest' | 'copies'>('savings');

  const filteredGroups = useMemo(() => {
    const filtered = groups.filter((g) => (catFilter === 'all' ? true : g.keptFile.category === catFilter));
    return [...filtered].sort((a, b) => {
      if (sortBy === 'largest') return b.sizeBytes - a.sizeBytes;
      if (sortBy === 'copies') return b.allFiles.length - a.allFiles.length;
      return b.sizeBytes * b.candidates.length - a.sizeBytes * a.candidates.length;
    });
  }, [groups, catFilter, sortBy]);

  const reclaimableBytes = filteredGroups.reduce(
    (sum, grp) => sum + grp.sizeBytes * grp.candidates.length,
    0,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            {t.duplicates.title}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
            {t.duplicates.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
              {t.duplicates.keepRuleSelector}
            </label>
            <select
              value={keepRule}
              onChange={(e) => onChangeKeepRule(e.target.value as KeepRule)}
              className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="oldest">{t.keepRules.oldest}</option>
              <option value="newest">{t.keepRules.newest}</option>
              <option value="preferred_path">{t.keepRules.preferred_path}</option>
              <option value="shortest_path">{t.keepRules.shortest_path}</option>
            </select>
          </div>
          {keepRule === 'preferred_path' && (
            <input
              type="text"
              dir="ltr"
              value={preferredPath}
              onChange={(e) => onChangePreferredPath(e.target.value)}
              placeholder="/storage/emulated/0/DCIM"
              className="w-36 px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          )}
        </div>
      </div>

      {/* Filter & Sort Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'Images', 'Videos', 'Documents'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                catFilter === cat
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
              }`}
            >
              {cat === 'all' ? (isAr ? 'الكل' : 'All') : t.categoryNames[cat]}
            </button>
          ))}
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'savings' | 'largest' | 'copies')}
          className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
        >
          <option value="savings">{isAr ? 'الأكثر توفيراً للمساحة' : 'Sort: Most Savings'}</option>
          <option value="largest">{isAr ? 'الأكبر حجماً' : 'Sort: Largest File'}</option>
          <option value="copies">{isAr ? 'الأكثر نسخاً' : 'Sort: Most Copies'}</option>
        </select>
      </div>

      {/* Two-Stage Detection Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">{t.duplicates.groupsFound}</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {filteredGroups.length}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">{t.duplicates.reclaimableSpace}</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-blue-600 dark:text-blue-400">
            {formatBytes(reclaimableBytes)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-center text-xs text-slate-600 dark:text-slate-400 space-y-1">
          <div>{t.duplicates.stage1}</div>
          <div>{t.duplicates.stage2}</div>
        </div>
      </div>

      {/* Duplicate Groups with Thumbnails */}
      {filteredGroups.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          {t.duplicates.noDuplicates}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredGroups.map((grp) => (
            <div
              key={grp.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
            >
              <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 font-mono text-slate-700 dark:text-slate-300">
                  <CopyCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>SHA-256: {grp.sha256.slice(0, 20)}...</span>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="tabular-nums">{formatBytes(grp.sizeBytes)}</span>
                </div>
                <div className="text-slate-500 dark:text-slate-400 tabular-nums">
                  {grp.allFiles.length} copies ({grp.candidates.length} reclaimable)
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {grp.allFiles.map((file) => {
                  const isKept = file.id === grp.keptFile.id;
                  const thumbUrl = file.imageProfile?.sourceImageUrl;
                  return (
                    <div
                      key={file.id}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-12 h-10 rounded-md overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 flex items-center justify-center border border-slate-200 dark:border-slate-700">
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={file.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : file.category === 'Videos' ? (
                            <Film className="w-4 h-4 text-blue-500" />
                          ) : file.category === 'Images' ? (
                            <ImageIcon className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <CopyCheck className="w-4 h-4 text-slate-400" />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-slate-100">
                            {isKept ? (
                              <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            ) : (
                              <Trash2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                            )}
                            <span className="truncate">{file.name}</span>
                            <span className="text-slate-300 dark:text-slate-700">·</span>
                            <span
                              className={`text-xs font-medium shrink-0 ${
                                isKept
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {isKept ? t.duplicates.masterCopy : t.duplicates.duplicateCandidate}
                            </span>
                          </div>
                          <div className="mt-0.5 text-xs font-mono text-slate-500 dark:text-slate-400 truncate" dir="ltr">
                            {file.path} · {new Date(file.modifiedAt).toISOString().slice(0, 16).replace('T', ' ')}
                          </div>
                        </div>
                      </div>

                      {!isKept && (
                        <button
                          type="button"
                          onClick={() => onOverrideMaster(grp.sha256, file.id)}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {t.duplicates.makeMaster}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
