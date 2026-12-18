import {
  buildDestinationPath,
  classifyExtension,
  isPathExcluded,
} from './classifier';
import { detectDuplicates } from './deduplicator';
import { computeLaplacianVarianceFromImageData, evaluateQualityMetrics } from './imageQuality';
import { buildActionPlan, executeApprovedActions, rollbackLogEntry } from './actionPlanner';
import { ScannedFile } from '../types/organizer';

export interface TestCaseResult {
  id: string;
  name: string;
  passed: boolean;
  durationMs: number;
  detail: string;
}

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(message);
  }
}

export async function runVerificationSuite(): Promise<TestCaseResult[]> {
  const results: TestCaseResult[] = [];

  const runTest = async (id: string, name: string, fn: () => Promise<string> | string) => {
    const start = performance.now();
    try {
      const detail = await fn();
      results.push({
        id,
        name,
        passed: true,
        durationMs: Math.round((performance.now() - start) * 100) / 100,
        detail,
      });
    } catch (err) {
      results.push({
        id,
        name,
        passed: false,
        durationMs: Math.round((performance.now() - start) * 100) / 100,
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  };

  await runTest('t1', 'Extension Classification & Destination Templates', () => {
    assert(classifyExtension('.MKV') === 'Videos', 'Expected .MKV -> Videos');
    assert(classifyExtension('.flac') === 'Audio', 'Expected .flac -> Audio');
    assert(classifyExtension('.heic') === 'Images', 'Expected .heic -> Images');
    assert(classifyExtension('.xlsx') === 'Documents', 'Expected .xlsx -> Documents');
    assert(classifyExtension('.7z') === 'Archives & Executables', 'Expected .7z -> Archives & Executables');
    assert(classifyExtension('.blend') === 'Others', 'Expected .blend -> Others');

    const path = buildDestinationPath(
      'H:\\Organized',
      'clip.mp4',
      '.mp4',
      Date.UTC(2026, 6, 15),
      'category_ext',
    );
    assert(path === 'H:\\Organized\\Videos\\MP4\\clip.mp4', `Unexpected path: ${path}`);
    return 'Verified 6 extension groups and Category/EXT destination builder';
  });

  await runTest('t2', 'Protected System Folder Exclusion Guard', () => {
    const rules = ['Windows', 'Program Files', 'AppData', '$RECYCLE.BIN'];
    assert(isPathExcluded('C:\\Windows\\System32\\ntoskrnl.exe', rules), 'Should exclude Windows');
    assert(isPathExcluded('C:\\Users\\Ali\\AppData\\Local\\cache.tmp', rules), 'Should exclude AppData');
    assert(!isPathExcluded('G:\\Camera_Imports\\DSC_001.jpg', rules), 'Should not exclude user photos');
    return 'Verified Windows, AppData, and $RECYCLE.BIN exclusions';
  });

  await runTest('t3', 'Two-Stage Size + SHA-256 Duplicate Detection & Keep Rules', async () => {
    const files: ScannedFile[] = [
      {
        id: 'f1',
        name: 'holiday.jpg',
        extension: '.jpg',
        path: 'G:\\Photos\\holiday.jpg',
        drive: 'G:\\',
        sizeBytes: 2_400_000,
        modifiedAt: 1000,
        createdAt: 1000,
        category: 'Images',
        contentSeed: 'IDENTICAL_BYTES_PAYLOAD',
      },
      {
        id: 'f2',
        name: 'IMG_COPY_99.jpg',
        extension: '.jpg',
        path: 'H:\\Backups\\IMG_COPY_99.jpg',
        drive: 'H:\\',
        sizeBytes: 2_400_000,
        modifiedAt: 2000,
        createdAt: 2000,
        category: 'Images',
        contentSeed: 'IDENTICAL_BYTES_PAYLOAD',
      },
      {
        id: 'f3',
        name: 'unique.jpg',
        extension: '.jpg',
        path: 'D:\\unique.jpg',
        drive: 'D:\\',
        sizeBytes: 2_400_000,
        modifiedAt: 1500,
        createdAt: 1500,
        category: 'Images',
        contentSeed: 'DIFFERENT_BYTES_PAYLOAD',
      },
    ];

    const oldest = await detectDuplicates(files, 'oldest');
    assert(oldest.length === 1, 'Expected 1 duplicate group');
    assert(oldest[0].keptFile.id === 'f1', 'Keep Oldest should retain f1');
    assert(oldest[0].candidates.length === 1 && oldest[0].candidates[0].id === 'f2', 'f2 must be candidate');

    const newest = await detectDuplicates(files, 'newest');
    assert(newest[0].keptFile.id === 'f2', 'Keep Newest should retain f2');
    return `Verified SHA-256 hash match (${oldest[0].sha256.slice(0, 12)}...) and Oldest/Newest rules`;
  });

  await runTest('t4', 'Laplacian Variance Sharpness & Resolution Thresholds', () => {
    // High-contrast alternating checkerboard -> high Laplacian variance
    const w = 16;
    const h = 16;
    const sharpPx = new Uint8ClampedArray(w * h * 4);
    const flatPx = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const val = (x + y) % 2 === 0 ? 255 : 0;
        sharpPx[idx] = sharpPx[idx + 1] = sharpPx[idx + 2] = val;
        sharpPx[idx + 3] = 255;

        flatPx[idx] = flatPx[idx + 1] = flatPx[idx + 2] = 128;
        flatPx[idx + 3] = 255;
      }
    }

    const sharpScore = computeLaplacianVarianceFromImageData(sharpPx, w, h);
    const flatScore = computeLaplacianVarianceFromImageData(flatPx, w, h);
    assert(sharpScore > 1000 && flatScore === 0, `Unexpected scores: sharp=${sharpScore}, flat=${flatScore}`);

    const dummyFile: ScannedFile = {
      id: 'q1',
      name: 'blur.jpg',
      extension: '.jpg',
      path: 'G:\\blur.jpg',
      drive: 'G:\\',
      sizeBytes: 18_000,
      modifiedAt: 1000,
      createdAt: 1000,
      category: 'Images',
    };
    const report = evaluateQualityMetrics(dummyFile, 320, 240, flatScore, '', {
      minWidth: 640,
      minHeight: 480,
      minSharpness: 85,
      minSizeKb: 40,
    });
    assert(report.isFlagged && report.isLowResolution && report.isBlurry && report.isTinyFile, 'Expected all 3 flags');
    return `Sharp Laplacian=${sharpScore.toFixed(0)} vs Uniform=${flatScore}; threshold flagging verified`;
  });

  await runTest('t5', 'Approval Gate, Dry-Run Safety & Move Rollback', () => {
    const file: ScannedFile = {
      id: 'm1',
      name: 'spec.pdf',
      extension: '.pdf',
      path: 'G:\\Inbox\\spec.pdf',
      drive: 'G:\\',
      sizeBytes: 512_000,
      modifiedAt: Date.UTC(2026, 4, 10),
      createdAt: Date.UTC(2026, 4, 10),
      category: 'Documents',
    };
    const plan = buildActionPlan([file], [], [], 'H:\\Organized', 'category', 'recycle_bin');
    assert(plan.length === 1 && plan[0].approved === false, 'Planned actions must start unapproved');
    assert(plan[0].actionType === 'Copy & Verify', 'Cross-drive G: -> H: must use Copy & Verify');

    // Unapproved execution touches nothing
    const unapprovedRun = executeApprovedActions(plan, [file], false);
    assert(unapprovedRun.logs.length === 0, 'Unapproved plan must execute 0 actions');

    // Approved Dry-Run touches nothing
    plan[0].approved = true;
    const dryRunRes = executeApprovedActions(plan, [file], true);
    assert(dryRunRes.logs.length === 1 && dryRunRes.logs[0].dryRun === true, 'Dry-Run must log simulation');
    assert(dryRunRes.updatedFiles[0].path === 'G:\\Inbox\\spec.pdf', 'Dry-Run must not mutate file path');

    // Approved Live Execution + Rollback
    const liveRes = executeApprovedActions(plan, [file], false);
    assert(liveRes.updatedFiles[0].path === 'H:\\Organized\\Documents\\spec.pdf', 'Live run should move path');

    const rolled = rollbackLogEntry(liveRes.logs[0], liveRes.updatedFiles, liveRes.logs);
    assert(rolled.success && rolled.updatedFiles[0].path === 'G:\\Inbox\\spec.pdf', 'Rollback must restore original path');
    return 'Verified unapproved block, dry-run immutability, cross-drive Copy & Verify, and rollback';
  });

  return results;
}
