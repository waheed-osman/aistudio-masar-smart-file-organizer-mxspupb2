// Pure TypeScript ZIP builder (STORE mode + CRC-32) for exporting /desktop-app/ and /android-app/

const rawDesktopFiles = import.meta.glob('/desktop-app/**/*', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const rawDesktopDotFiles = import.meta.glob('/desktop-app/.github/**/*', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const rawAndroidFiles = import.meta.glob('/android-app/**/*', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const rawAndroidDotFiles = import.meta.glob('/android-app/.github/**/*', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

export interface ProjectSourceFile {
  path: string;
  content: string;
}

export function getDesktopProjectFiles(): ProjectSourceFile[] {
  return Object.entries({ ...rawDesktopFiles, ...rawDesktopDotFiles })
    .filter(([p]) => !p.includes('__pycache__') && !p.endsWith('.pyc'))
    .map(([p, content]) => ({
      path: p.replace(/^\/desktop-app\//, ''),
      content,
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

export function getAndroidProjectFiles(): ProjectSourceFile[] {
  return Object.entries({ ...rawAndroidFiles, ...rawAndroidDotFiles })
    .filter(([p]) => !p.includes('/build/') && !p.includes('/.gradle/'))
    .map(([p, content]) => ({
      path: p.replace(/^\/android-app\//, ''),
      content,
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipFromFiles(rootFolder: string, files: ProjectSourceFile[]): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(`${rootFolder}/${file.path}`);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32(dataBytes);

    const localHeader = new ArrayBuffer(30);
    const lv = new DataView(localHeader);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);

    const localChunk = new Uint8Array(30 + nameBytes.length + dataBytes.length);
    localChunk.set(new Uint8Array(localHeader), 0);
    localChunk.set(nameBytes, 30);
    localChunk.set(dataBytes, 30 + nameBytes.length);
    localParts.push(localChunk);

    const centralHeader = new ArrayBuffer(46);
    const cv = new DataView(centralHeader);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);

    const centralChunk = new Uint8Array(46 + nameBytes.length);
    centralChunk.set(new Uint8Array(centralHeader), 0);
    centralChunk.set(nameBytes, 46);
    centralParts.push(centralChunk);

    offset += localChunk.length;
  }

  const centralSize = centralParts.reduce((acc, part) => acc + part.length, 0);
  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localParts.map((p) => p.buffer as ArrayBuffer),
    ...centralParts.map((p) => p.buffer as ArrayBuffer),
    eocd,
  ];
  return new Blob(blobParts, { type: 'application/zip' });
}

export function buildDesktopProjectZipBlob(): Blob {
  return buildZipFromFiles('masar-desktop-app', getDesktopProjectFiles());
}

export function buildAndroidProjectZipBlob(): Blob {
  return buildZipFromFiles('masar-android-app', getAndroidProjectFiles());
}
