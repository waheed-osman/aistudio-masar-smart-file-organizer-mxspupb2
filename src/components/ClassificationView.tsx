import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import {
  FileCategory,
  FolderStructure,
  Language,
  ScannedFile,
} from '../types/organizer';
import {
  ALL_CATEGORIES,
  buildDestinationPath,
  formatBytes,
} from '../engine/classifier';
import { UI_COPY } from '../i18n/translations';

interface ClassificationViewProps {
  lang: Language;
  files: ScannedFile[];
  destinationRoot: string;
  folderStructure: FolderStructure;
}

export const ClassificationView: React.FC<ClassificationViewProps> = ({
  lang,
  files,
  destinationRoot,
  folderStructure,
}) => {
  const t = UI_COPY[lang];
  const [selectedCategory, setSelectedCategory] = useState<FileCategory | 'All'>('All');
  const [query, setQuery] = useState('');

  const categorySummary = useMemo(() => {
    const map = new Map<FileCategory, { count: number; bytes: number }>();
    for (const cat of ALL_CATEGORIES) {
      map.set(cat, { count: 0, bytes: 0 });
    }
    for (const f of files) {
      const entry = map.get(f.category)!;
      entry.count += 1;
      entry.bytes += f.sizeBytes;
    }
    return map;
  }, [files]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return files.filter((f) => {
      if (selectedCategory !== 'All' && f.category !== selectedCategory) return false;
      if (q && !f.name.toLowerCase().includes(q) && !f.path.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [files, selectedCategory, query]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
          {t.categories.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {t.categories.subtitle}
        </p>
      </div>

      {/* Category Totals Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {ALL_CATEGORIES.map((cat) => {
          const stat = categorySummary.get(cat) ?? { count: 0, bytes: 0 };
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(active ? 'All' : cat)}
              className={`text-start p-3.5 rounded-xl border transition-colors cursor-pointer ${
                active
                  ? 'border-blue-600 bg-blue-50/50 dark:border-blue-500 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                {t.categoryNames[cat]}
              </div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {stat.count}
              </div>
              <div className="mt-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {formatBytes(stat.bytes)}
              </div>
            </button>
          );
        })}
      </div>

      {/* Filter Segmented Bar + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === 'All'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {t.categories.all}
          </button>
          {ALL_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.categoryNames[cat]}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.categories.searchPlaceholder}
            className="w-full ps-9 pe-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
      </div>

      {/* Classification Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 text-start">{t.categories.colName}</th>
                <th className="py-3 px-4 text-start">{t.categories.colCategory}</th>
                <th className="py-3 px-4 text-end">{t.categories.colSize}</th>
                <th className="py-3 px-4 text-start">{t.categories.colSourcePath}</th>
                <th className="py-3 px-4 text-start">{t.categories.colTargetPreview}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filtered.map((file) => {
                const target = buildDestinationPath(
                  destinationRoot,
                  file.name,
                  file.extension,
                  file.modifiedAt,
                  folderStructure,
                );
                return (
                  <tr
                    key={file.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {file.name}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {t.categoryNames[file.category]}
                      <span className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                      <span className="font-mono">{file.extension || 'none'}</span>
                    </td>
                    <td className="py-2.5 px-4 text-end font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatBytes(file.sizeBytes)}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-500 dark:text-slate-400 max-w-xs truncate" dir="ltr">
                      {file.path}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs text-blue-700 dark:text-blue-400 max-w-xs truncate" dir="ltr">
                      {target}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No files match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
