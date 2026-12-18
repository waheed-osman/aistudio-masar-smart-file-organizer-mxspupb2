import { DriveVolume, ScannedFile } from '../types/organizer';
import { classifyExtension } from '../engine/classifier';

const IMG_MOUNTAIN = '/src/assets/images/sample_landscape_mountain_1797372137731.jpg';
const IMG_CAMERA = '/src/assets/images/sample_studio_camera_1797372138162.jpg';
const IMG_ATRIUM = '/src/assets/images/sample_city_architecture_1797372137834.jpg';
const IMG_BLUEPRINT = '/src/assets/images/sample_document_receipt_1797372137241.jpg';

export const DEFAULT_EXCLUSIONS: string[] = [
  'Android/data',
  'Android/obb',
  '.thumbnails',
  '.MasarTrash',
  '.MasarVault',
];

export const INITIAL_DRIVES: DriveVolume[] = [
  {
    id: 'phone-dcim',
    label: 'DCIM & Camera',
    rootPath: '/storage/emulated/0/DCIM',
    totalBytes: 128 * 1024 ** 3,
    usedBytes: 64 * 1024 ** 3,
    fileSystem: 'Internal Storage',
    selected: true,
  },
  {
    id: 'phone-movies',
    label: 'Movies & Clips',
    rootPath: '/storage/emulated/0/Movies',
    totalBytes: 128 * 1024 ** 3,
    usedBytes: 32 * 1024 ** 3,
    fileSystem: 'Internal Storage',
    selected: true,
  },
  {
    id: 'phone-pictures',
    label: 'Pictures & WhatsApp',
    rootPath: '/storage/emulated/0/Pictures',
    totalBytes: 128 * 1024 ** 3,
    usedBytes: 18 * 1024 ** 3,
    fileSystem: 'Internal Storage',
    selected: true,
  },
  {
    id: 'phone-download',
    label: 'Downloads',
    rootPath: '/storage/emulated/0/Download',
    totalBytes: 128 * 1024 ** 3,
    usedBytes: 14 * 1024 ** 3,
    fileSystem: 'Internal Storage',
    selected: true,
  },
];

function makeVirtualFile(
  id: string,
  path: string,
  sizeBytes: number,
  modifiedIso: string,
  contentSeed?: string,
  imageProfile?: ScannedFile['imageProfile'],
): ScannedFile {
  const parts = path.split('/');
  const name = parts[parts.length - 1];
  const dotIdx = name.lastIndexOf('.');
  const extension = dotIdx >= 0 ? name.slice(dotIdx).toLowerCase() : '';
  const drive = '/storage/emulated/0';
  const ts = new Date(modifiedIso).getTime();

  return {
    id,
    name,
    extension,
    path,
    drive,
    sizeBytes,
    modifiedAt: ts,
    createdAt: ts - 86_400_000,
    category: classifyExtension(extension),
    contentSeed: contentSeed ?? `${id}-${name}-${sizeBytes}`,
    imageProfile,
    previewUrl: imageProfile?.sourceImageUrl,
  };
}

export function createVirtualDriveSnapshot(): ScannedFile[] {
  return [
    // Excluded Android system/cache paths
    makeVirtualFile('sys-1', '/storage/emulated/0/Android/data/com.whatsapp/cache_912.tmp', 5_242_880, '2026-11-29T17:45:00Z'),
    makeVirtualFile('sys-2', '/storage/emulated/0/DCIM/.thumbnails/thumb_old.jpg', 180_000, '2025-12-01T14:00:00Z'),

    // Phone Videos (including duplicate)
    makeVirtualFile('vid-1', '/storage/emulated/0/DCIM/Camera/VID_20260614_4K.mp4', 412_876_800, '2026-06-14T10:15:00Z', 'ALPINE_4K_STREAM_V1'),
    makeVirtualFile('vid-2', '/storage/emulated/0/Download/VID_0882_copy.mp4', 412_876_800, '2026-09-21T16:40:00Z', 'ALPINE_4K_STREAM_V1'),
    makeVirtualFile('vid-3', '/storage/emulated/0/Movies/Walkthrough_Clip.mkv', 289_406_976, '2026-08-03T13:20:00Z', 'ATRIUM_MKV_MASTER'),
    makeVirtualFile('vid-4', '/storage/emulated/0/Movies/ScreenRecording_Tutorial.mp4', 64_225_280, '2026-10-11T19:05:00Z', 'TUTORIAL_MP4_01'),

    // Phone Photos + duplicates + blurry / low-res variants
    makeVirtualFile('img-1', '/storage/emulated/0/DCIM/Camera/IMG_0412_Alps.jpg', 4_820_480, '2026-07-04T07:45:00Z', 'ALPS_RAW_PHOTO_BYTE_STREAM', {
      sourceImageUrl: IMG_MOUNTAIN,
      targetWidth: 1600,
      targetHeight: 1200,
      blurPx: 0,
    }),
    makeVirtualFile('img-2', '/storage/emulated/0/Pictures/WhatsApp/Mountain_Shared.jpg', 4_820_480, '2026-10-18T11:30:00Z', 'ALPS_RAW_PHOTO_BYTE_STREAM', {
      sourceImageUrl: IMG_MOUNTAIN,
      targetWidth: 1600,
      targetHeight: 1200,
      blurPx: 0,
    }),
    makeVirtualFile('img-3', '/storage/emulated/0/DCIM/Camera/IMG_0413_OutOfFocus.jpg', 214_400, '2026-07-04T07:46:00Z', 'ALPS_BLURRY_SHOT', {
      sourceImageUrl: IMG_MOUNTAIN,
      targetWidth: 1200,
      targetHeight: 900,
      blurPx: 7,
    }),
    makeVirtualFile('img-4', '/storage/emulated/0/Pictures/Camera_Studio.png', 6_340_000, '2026-08-19T14:22:00Z', 'CAMERA_STUDIO_PNG', {
      sourceImageUrl: IMG_CAMERA,
      targetWidth: 1600,
      targetHeight: 1200,
      blurPx: 0,
    }),
    makeVirtualFile('img-5', '/storage/emulated/0/Pictures/WhatsApp/thumb_camera_wa.jpg', 26_400, '2026-09-02T08:15:00Z', 'CAMERA_TINY_THUMB', {
      sourceImageUrl: IMG_CAMERA,
      targetWidth: 320,
      targetHeight: 240,
      blurPx: 3,
    }),
    makeVirtualFile('img-6', '/storage/emulated/0/DCIM/Camera/Atrium_Daylight.jpg', 5_190_000, '2026-09-12T10:50:00Z', 'ATRIUM_CRISP_JPG', {
      sourceImageUrl: IMG_ATRIUM,
      targetWidth: 1600,
      targetHeight: 1200,
      blurPx: 0,
    }),
    makeVirtualFile('img-7', '/storage/emulated/0/Pictures/IMG_MotionBlur.jpg', 184_320, '2026-09-12T10:52:00Z', 'ATRIUM_MOTION_BLUR', {
      sourceImageUrl: IMG_ATRIUM,
      targetWidth: 800,
      targetHeight: 600,
      blurPx: 8,
    }),
    makeVirtualFile('img-8', '/storage/emulated/0/Download/Blueprint_Scan.jpg', 3_410_000, '2026-10-01T13:15:00Z', 'BLUEPRINT_SCAN_CRISP', {
      sourceImageUrl: IMG_BLUEPRINT,
      targetWidth: 1200,
      targetHeight: 1600,
      blurPx: 0,
    }),
  ];
}
