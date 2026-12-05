import type { PathId } from '../../shared/types.js';

const DB_NAME = 'oyster-career-videos-v5';
const DB_VERSION = 1;
const STORE_NAME = 'videos';

interface RawStoredVideoRecord {
  pathId: PathId;
  forInput: string;
  buffer?: ArrayBuffer;
  blob?: Blob;
  mimeType: string;
  savedAt: number;
}

export interface StoredVideoRecord {
  pathId: PathId;
  forInput: string;
  blob: Blob;
  mimeType: string;
  savedAt: number;
}

function openVideoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'pathId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Could not open IndexedDB'));
  });
}

async function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () =>
      reject(reader.error ?? new Error('Could not read video blob'));
    reader.readAsArrayBuffer(blob);
  });
}

export async function saveVideoBlob(
  pathId: PathId,
  blob: Blob,
  forInput: string,
): Promise<void> {
  try {
    const buffer = await blobToArrayBuffer(blob);
    const db = await openVideoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: RawStoredVideoRecord = {
        pathId,
        forInput,
        buffer,
        mimeType: blob.type || 'video/mp4',
        savedAt: Date.now(),
      };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save video'));
    });
    db.close();
  } catch {
    // Fail gracefully if IndexedDB is blocked in private mode
  }
}

export async function getVideoBlob(
  pathId: PathId,
): Promise<StoredVideoRecord | null> {
  try {
    const db = await openVideoDb();
    const raw = await new Promise<RawStoredVideoRecord | null>(
      (resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(pathId);
        req.onsuccess = () =>
          resolve((req.result as RawStoredVideoRecord | undefined) ?? null);
        req.onerror = () =>
          reject(req.error ?? new Error('Failed to read video'));
      },
    );
    db.close();
    if (!raw) return null;

    const mimeType = raw.mimeType || 'video/mp4';
    let blob: Blob | null = null;
    if (
      raw.buffer &&
      typeof (raw.buffer as ArrayBuffer).byteLength === 'number'
    ) {
      blob = new Blob([raw.buffer], { type: mimeType });
    } else if (raw.blob && typeof raw.blob.size === 'number') {
      blob = raw.blob;
    }

    if (!blob) return null;

    return {
      pathId: raw.pathId,
      forInput: typeof raw.forInput === 'string' ? raw.forInput : '',
      blob,
      mimeType,
      savedAt: raw.savedAt,
    };
  } catch {
    return null;
  }
}

export async function deleteVideoBlob(pathId: PathId): Promise<void> {
  try {
    const db = await openVideoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(pathId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanly
  }
}

export async function clearAllVideoBlobs(): Promise<void> {
  try {
    const db = await openVideoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanly
  }
}
