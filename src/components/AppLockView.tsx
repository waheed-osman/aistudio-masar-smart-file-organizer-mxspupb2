import React, { useState } from 'react';
import { Lock, LockOpen, ShieldCheck, Trash2 } from 'lucide-react';
import { Language, ScannedFile } from '../types/organizer';
import { formatBytes } from '../engine/classifier';

interface AppLockViewProps {
  lang: Language;
  hasPin: boolean;
  lockOnLaunch: boolean;
  lockOnDelete: boolean;
  vaultFiles: ScannedFile[];
  onSavePin: (pin: string) => Promise<void>;
  onRemovePin: () => void;
  onToggleLockOnLaunch: (enabled: boolean) => void;
  onToggleLockOnDelete: (enabled: boolean) => void;
  onLockNow: () => void;
  onRestoreFromVault: (fileId: string) => void;
}

export const AppLockView: React.FC<AppLockViewProps> = ({
  lang,
  hasPin,
  lockOnLaunch,
  lockOnDelete,
  vaultFiles,
  onSavePin,
  onRemovePin,
  onToggleLockOnLaunch,
  onToggleLockOnDelete,
  onLockNow,
  onRestoreFromVault,
}) => {
  const isAr = lang === 'ar';
  const [pinInput, setPinInput] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim().length < 4) return;
    await onSavePin(pinInput.trim());
    setPinInput('');
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {isAr ? 'قفل التطبيق والخزنة الخاصة (PIN)' : 'App PIN Lock & Private Vault'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {isAr
            ? 'احمِ التطبيق برمز سري SHA-256، واطلب الرمز عند الفتح أو قبل أي حذف، وأخفِ الملفات الحساسة في الخزنة.'
            : 'Protect workspace access with a SHA-256 PIN, gate deletions behind PIN verification, and lock sensitive files.'}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isAr ? 'إعداد الرمز السري (PIN)' : 'PIN Security Settings'}
            </h2>
            <span className={`text-xs font-medium ${hasPin ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}`}>
              {hasPin ? (isAr ? 'القفل مُفعّل' : 'PIN Active') : (isAr ? 'غير مُفعّل' : 'No PIN Set')}
            </span>
          </div>

          <form onSubmit={(e) => void handleSave(e)} className="flex items-center gap-2">
            <input
              type="password"
              inputMode="numeric"
              maxLength={8}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder={isAr ? 'أدخل 4 إلى 8 أرقام' : 'Enter 4–8 digits'}
              className="flex-1 px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={pinInput.length < 4}
              className="px-4 py-2 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              {isAr ? 'حفظ الرمز' : 'Save PIN'}
            </button>
          </form>

          {savedNotice && (
            <div className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              {isAr ? 'تم حفظ الرمز السري بنجاح.' : 'PIN saved securely.'}
            </div>
          )}

          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="flex items-center justify-between gap-3 text-sm cursor-pointer">
              <span className="text-slate-700 dark:text-slate-300">
                {isAr ? 'قفل التطبيق تلقائياً عند الفتح' : 'Lock app automatically on launch'}
              </span>
              <input
                type="checkbox"
                checked={lockOnLaunch}
                disabled={!hasPin}
                onChange={(e) => onToggleLockOnLaunch(e.target.checked)}
                className="w-4 h-4 accent-blue-600"
              />
            </label>

            <label className="flex items-center justify-between gap-3 text-sm cursor-pointer">
              <span className="text-slate-700 dark:text-slate-300">
                {isAr ? 'طلب الرمز السري قبل تنفيذ الحذف أو النقل' : 'Require PIN before live execution'}
              </span>
              <input
                type="checkbox"
                checked={lockOnDelete}
                disabled={!hasPin}
                onChange={(e) => onToggleLockOnDelete(e.target.checked)}
                className="w-4 h-4 accent-blue-600"
              />
            </label>
          </div>

          {hasPin && (
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                onClick={onLockNow}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isAr ? 'قفل التطبيق الآن' : 'Lock App Now'}</span>
              </button>
              <button
                type="button"
                onClick={onRemovePin}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isAr ? 'إلغاء القفل' : 'Remove PIN'}</span>
              </button>
            </div>
          )}
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isAr ? 'الخزنة الخاصة المخفية' : 'Private Locked Vault'} ({vaultFiles.length})
            </h2>
          </div>

          {vaultFiles.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {isAr
                ? 'في نسخة أندرويد APK يتم نقل الملفات فعلياً إلى مجلد .MasarVault المخفي بملف .nomedia ولا تُفتح إلا بالرمز السري.'
                : 'No files locked in the vault yet.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {vaultFiles.map((vf) => (
                <div key={vf.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-slate-100 truncate">{vf.name}</div>
                    <div className="font-mono text-slate-500 dark:text-slate-400 truncate">
                      {formatBytes(vf.sizeBytes)} · {vf.path}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRestoreFromVault(vf.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
                  >
                    <LockOpen className="w-3 h-3" />
                    <span>{isAr ? 'استعادة' : 'Restore'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
