import React, { useRef, useState } from 'react';
import { Download, Film, FolderOpen, Play, Square, Trash2, Upload } from 'lucide-react';
import { Language } from '../types/organizer';
import { formatBytes } from '../engine/classifier';

interface VideoCompressorViewProps {
  lang: Language;
}

interface PresetOption {
  id: '720p' | '480p' | '360p';
  maxHeight: number;
  bitrate: number;
  labelEn: string;
  labelAr: string;
}

interface BatchVideoItem {
  id: string;
  file: File;
  sourceUrl: string;
  folderName: string | null;
  thumbnailUrl: string | null;
  durationSec: number;
  width: number;
  height: number;
  status: 'queued' | 'compressing' | 'completed' | 'failed' | 'cancelled';
  progressPct: number;
  outputUrl: string | null;
  outputName: string | null;
  outputSize: number;
  savedPct: number;
  errorMsg: string | null;
}

const PRESETS: PresetOption[] = [
  { id: '720p', maxHeight: 720, bitrate: 1_500_000, labelEn: 'Balanced · 720p (1.5 Mbps)', labelAr: 'متوازن · 720p (1.5 ميجابت)' },
  { id: '480p', maxHeight: 480, bitrate: 800_000, labelEn: 'Compact · 480p (800 Kbps)', labelAr: 'مضغوط · 480p (800 كيلوبت)' },
  { id: '360p', maxHeight: 360, bitrate: 420_000, labelEn: 'Maximum Save · 360p (420 Kbps)', labelAr: 'أقصى توفير · 360p (420 كيلوبت)' },
];

const VIDEO_EXT_RE = /\.(mp4|mkv|avi|mov|wmv|flv|webm|m4v|3gp)$/i;

function formatDur(sec: number): string {
  if (!sec || !Number.isFinite(sec)) return '--:--';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

async function probeVideoAndThumbnail(
  file: File,
  sourceUrl: string,
): Promise<{ thumbnailUrl: string | null; durationSec: number; width: number; height: number }> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = sourceUrl;

    const cleanup = () => {
      video.onloadedmetadata = null;
      video.onseeked = null;
      video.onerror = null;
    };

    video.onerror = () => {
      cleanup();
      resolve({ thumbnailUrl: null, durationSec: 0, width: 0, height: 0 });
    };

    video.onloadedmetadata = () => {
      const targetSeek = video.duration > 1.2 ? 0.8 : Math.min(0.2, video.duration / 2);
      video.currentTime = Number.isFinite(targetSeek) ? targetSeek : 0;
    };

    video.onseeked = () => {
      let thumb: string | null = null;
      try {
        const w = video.videoWidth || 320;
        const h = video.videoHeight || 180;
        const scale = Math.min(1, 240 / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(2, Math.round(w * scale));
        canvas.height = Math.max(2, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          thumb = canvas.toDataURL('image/jpeg', 0.72);
        }
      } catch {
        thumb = null;
      }
      const res = {
        thumbnailUrl: thumb,
        durationSec: video.duration || 0,
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
      };
      cleanup();
      resolve(res);
    };
  });
}

export const VideoCompressorView: React.FC<VideoCompressorViewProps> = ({ lang }) => {
  const isAr = lang === 'ar';
  const filesInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const cancelledRef = useRef(false);
  const activeControllersRef = useRef<Map<string, () => void>>(new Map());

  const [queue, setQueue] = useState<BatchVideoItem[]>([]);
  const [preset, setPreset] = useState<PresetOption>(PRESETS[0]);
  const [keepOriginalAudio, setKeepOriginalAudio] = useState(true);
  const [maxConcurrent, setMaxConcurrent] = useState<1 | 2 | 3>(2);
  const [isCompressing, setIsCompressing] = useState(false);

  const enqueueFileList = async (list: FileList, isFolder: boolean) => {
    const picked: File[] = [];
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      if (f.type.startsWith('video/') || VIDEO_EXT_RE.test(f.name)) {
        picked.push(f);
      }
    }
    if (picked.length === 0) return;

    const newItems: BatchVideoItem[] = await Promise.all(
      picked.map(async (file, idx) => {
        const sourceUrl = URL.createObjectURL(file);
        const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || '';
        const folderName = isFolder && rel.includes('/') ? rel.split('/')[0] : null;
        const meta = await probeVideoAndThumbnail(file, sourceUrl);
        return {
          id: `${Date.now()}-${idx}-${file.name}`,
          file,
          sourceUrl,
          folderName,
          thumbnailUrl: meta.thumbnailUrl,
          durationSec: meta.durationSec,
          width: meta.width,
          height: meta.height,
          status: 'queued',
          progressPct: 0,
          outputUrl: null,
          outputName: null,
          outputSize: 0,
          savedPct: 0,
          errorMsg: null,
        };
      }),
    );

    setQueue((prev) => [...prev, ...newItems]);
  };

  const compressSingleItem = async (item: BatchVideoItem): Promise<void> => {
    setQueue((prev) =>
      prev.map((q) => (q.id === item.id ? { ...q, status: 'compressing', progressPct: 0, errorMsg: null } : q)),
    );

    const video = document.createElement('video');
    video.src = item.sourceUrl;
    video.playsInline = true;
    video.muted = !keepOriginalAudio;
    video.volume = 0.001; // Keeps audio graph active without loud playback during batch compression

    let animId = 0;
    let recorder: MediaRecorder | null = null;
    let stoppedByCancel = false;

    activeControllersRef.current.set(item.id, () => {
      stoppedByCancel = true;
      cancelAnimationFrame(animId);
      video.pause();
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      }
    });

    try {
      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => resolve();
        video.onerror = () =>
          reject(new Error(isAr ? 'تعذر فك تشفير هذا الفيديو' : 'Could not decode video file'));
      });

      if (stoppedByCancel || cancelledRef.current) {
        setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: 'cancelled' } : q)));
        return;
      }

      const origW = video.videoWidth || 1280;
      const origH = video.videoHeight || 720;
      const scale = origH > preset.maxHeight ? preset.maxHeight / origH : 1;
      const outW = Math.max(2, Math.round((origW * scale) / 2) * 2);
      const outH = Math.max(2, Math.round((origH * scale) / 2) * 2);

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D unavailable');

      const canvasStream = canvas.captureStream(30);
      if (keepOriginalAudio) {
        const videoAny = video as HTMLVideoElement & {
          captureStream?: () => MediaStream;
          mozCaptureStream?: () => MediaStream;
        };
        const mediaStream = videoAny.captureStream?.() ?? videoAny.mozCaptureStream?.();
        if (mediaStream) {
          for (const track of mediaStream.getAudioTracks()) {
            canvasStream.addTrack(track);
          }
        }
      }

      const mimeCandidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
      recorder = new MediaRecorder(canvasStream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: preset.bitrate,
      });

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder!.onstop = () => resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
      });

      recorder.start(250);
      await video.play();

      const drawTick = () => {
        if (stoppedByCancel || cancelledRef.current || video.paused || video.ended) return;
        ctx.drawImage(video, 0, 0, outW, outH);
        if (video.duration > 0) {
          const pct = Math.min(99, Math.round((video.currentTime / video.duration) * 100));
          setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, progressPct: pct } : q)));
        }
        animId = requestAnimationFrame(drawTick);
      };
      animId = requestAnimationFrame(drawTick);

      await new Promise<void>((resolve) => {
        video.onended = () => resolve();
        video.onpause = () => {
          if (stoppedByCancel || cancelledRef.current) resolve();
        };
      });
      cancelAnimationFrame(animId);

      if (recorder.state !== 'inactive') recorder.stop();
      const blob = await donePromise;

      if (stoppedByCancel || cancelledRef.current) {
        setQueue((prev) => prev.map((q) => (q.id === item.id ? { ...q, status: 'cancelled' } : q)));
        return;
      }

      const outUrl = URL.createObjectURL(blob);
      const savedPct =
        item.file.size > 0 ? Math.max(0, Math.round(((item.file.size - blob.size) / item.file.size) * 100)) : 0;
      const stem = item.file.name.replace(/\.[^.]+$/, '');

      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? {
                ...q,
                status: 'completed',
                progressPct: 100,
                outputUrl: outUrl,
                outputName: `${stem}_compressed_${preset.id}.webm`,
                outputSize: blob.size,
                savedPct,
              }
            : q,
        ),
      );
    } catch (err) {
      setQueue((prev) =>
        prev.map((q) =>
          q.id === item.id
            ? { ...q, status: 'failed', errorMsg: err instanceof Error ? err.message : String(err) }
            : q,
        ),
      );
    } finally {
      activeControllersRef.current.delete(item.id);
    }
  };

  const handleStartBatch = async () => {
    const pending = queue.filter((q) => q.status === 'queued' || q.status === 'failed' || q.status === 'cancelled');
    if (pending.length === 0) return;

    cancelledRef.current = false;
    setIsCompressing(true);

    let cursor = 0;
    const worker = async () => {
      while (!cancelledRef.current) {
        const idx = cursor++;
        if (idx >= pending.length) break;
        await compressSingleItem(pending[idx]);
      }
    };

    const workersCount = Math.min(maxConcurrent, pending.length);
    await Promise.all(Array.from({ length: workersCount }, () => worker()));
    setIsCompressing(false);
  };

  const handleStopAll = () => {
    cancelledRef.current = true;
    for (const stopFn of activeControllersRef.current.values()) {
      stopFn();
    }
    activeControllersRef.current.clear();
    setIsCompressing(false);
  };

  const handleRemoveItem = (id: string) => {
    activeControllersRef.current.get(id)?.();
    setQueue((prev) => {
      const target = prev.find((q) => q.id === id);
      if (target?.sourceUrl) URL.revokeObjectURL(target.sourceUrl);
      if (target?.outputUrl) URL.revokeObjectURL(target.outputUrl);
      return prev.filter((q) => q.id !== id);
    });
  };

  const completedCount = queue.filter((q) => q.status === 'completed').length;
  const totalOrig = queue.reduce((a, b) => a + b.file.size, 0);
  const totalOut = queue.reduce((a, b) => a + (b.outputSize || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {isAr ? 'ضغط عدة فيديوهات ومجلدات معاً' : 'Batch Video & Folder Compressor'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {isAr
              ? 'اختر عدة فيديوهات أو مجلداً كاملاً لضغطها في وقت واحد مع عرض الصور المصغرة والاحتفاظ بالصوت الأصلي.'
              : 'Pick multiple videos or an entire folder to compress simultaneously with thumbnail previews and original audio preserved.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => filesInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{isAr ? 'اختيار عدة فيديوهات' : 'Pick Multiple Videos'}</span>
          </button>
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <FolderOpen className="w-4 h-4" />
            <span>{isAr ? 'اختيار مجلد كامل' : 'Pick Entire Folder'}</span>
          </button>
          <input
            ref={filesInputRef}
            type="file"
            accept="video/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void enqueueFileList(e.target.files, false);
              e.target.value = '';
            }}
          />
          <input
            ref={folderInputRef}
            type="file"
            multiple
            webkitdirectory=""
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void enqueueFileList(e.target.files, true);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Controls: Presets, Keep Original Audio (ON), Simultaneous Count */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={isCompressing}
              onClick={() => setPreset(p)}
              className={`px-3 py-2 text-xs font-medium rounded-lg border text-start cursor-pointer ${
                preset.id === p.id
                  ? 'border-blue-600 bg-blue-50/50 dark:border-blue-500 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {isAr ? p.labelAr : p.labelEn}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={keepOriginalAudio}
              disabled={isCompressing}
              onChange={(e) => setKeepOriginalAudio(e.target.checked)}
              className="w-4 h-4 accent-blue-600"
            />
            <span>
              {isAr ? 'الاحتفاظ بالصوت الأصلي للفيديو (مفعّل افتراضياً)' : 'Keep Original Audio Track (Default ON)'}
            </span>
          </label>

          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-600 dark:text-slate-400">
              {isAr ? 'الضغط المتزامن:' : 'Parallel Videos:'}
            </span>
            {([1, 2, 3] as const).map((n) => (
              <button
                key={n}
                type="button"
                disabled={isCompressing}
                onClick={() => setMaxConcurrent(n)}
                className={`px-2.5 py-1 rounded-md border font-mono cursor-pointer ${
                  maxConcurrent === n
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        {queue.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400">
              {completedCount}/{queue.length} · {formatBytes(totalOrig)}
              {totalOut > 0 ? ` → ${formatBytes(totalOut)}` : ''}
            </div>
            <div className="flex items-center gap-2">
              {isCompressing ? (
                <button
                  type="button"
                  onClick={handleStopAll}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إيقاف الكل' : 'Stop All'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleStartBatch()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{isAr ? 'ضغط الكل في وقت واحد' : 'Compress All in Parallel'}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Queue List with Video Thumbnails */}
      {queue.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-12 text-center space-y-2">
          <Film className="w-10 h-10 mx-auto text-slate-400" />
          <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {isAr
              ? 'اختر عدة فيديوهات أو مجلداً كاملاً بالأعلى لعرض الصور المصغرة وضغطها معاً'
              : 'Pick multiple videos or an entire folder above to preview thumbnails and compress in parallel'}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {queue.map((item) => (
            <div
              key={item.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
            >
              <div className="flex items-start gap-3">
                <div className="w-24 h-16 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 relative flex items-center justify-center">
                  {item.thumbnailUrl ? (
                    <img
                      src={item.thumbnailUrl}
                      alt={item.file.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Film className="w-6 h-6 text-slate-400" />
                  )}
                  <span className="absolute bottom-1 end-1 px-1 py-0.5 text-[10px] font-mono bg-black/70 text-white rounded">
                    {formatDur(item.durationSec)}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {item.file.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(item.id)}
                      className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      aria-label="Remove"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {formatBytes(item.file.size)}
                    {item.width > 0 ? ` · ${item.width}×${item.height}` : ''}
                    {item.folderName ? ` · 📁 ${item.folderName}` : ''}
                  </div>
                  <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {item.status === 'queued' && (isAr ? 'في الانتظار' : 'Queued')}
                    {item.status === 'compressing' && `${isAr ? 'جارٍ الضغط...' : 'Compressing...'} ${item.progressPct}%`}
                    {item.status === 'completed' &&
                      `${isAr ? 'تم الضغط · توفير' : 'Done · Saved'} ${item.savedPct}% (${formatBytes(item.outputSize)})`}
                    {item.status === 'failed' && `${isAr ? 'فشل:' : 'Failed:'} ${item.errorMsg}`}
                    {item.status === 'cancelled' && (isAr ? 'أُلغي' : 'Cancelled')}
                  </div>
                </div>
              </div>

              {item.status === 'compressing' && (
                <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-blue-600 transition-all" style={{ width: `${item.progressPct}%` }} />
                </div>
              )}

              {item.outputUrl && item.outputName && (
                <a
                  href={item.outputUrl}
                  download={item.outputName}
                  className="inline-flex items-center justify-center gap-2 w-full px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تحميل المضغوط' : 'Download Compressed'}</span>
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
