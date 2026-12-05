// src/lib/services/trackExporter.ts
import { libraryStore } from '../stores/libraryStore.svelte';
import type { LocalifyAndroidBridge } from './externalAudioHandler';

const MIME_TO_EXT: Record<string, string> = {
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/flac': '.flac',
  'audio/x-flac': '.flac',
  'audio/mp4': '.m4a',
  'audio/x-m4a': '.m4a',
  'audio/aac': '.m4a',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/ogg': '.ogg'
};

const AUDIO_FIELD_CANDIDATES = [
  'audioBlob',
  'file',
  'blob',
  'audio',
  'audioData',
  'mediaBlob',
  'data',
  'buffer'
];

const KNOWN_DB_NAMES = ['LocalifyDB', 'localify', 'localify-db', 'localify_db'];

function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_').trim();
}

function buildOutputFileName(track: any, blob: Blob): string {
  const rawName: string = track.fileName || track.originalName || track.name || '';
  const extMatch = rawName.match(/\.(mp3|flac|m4a|wav|ogg|aac)$/i);
  const ext = extMatch ? extMatch[0].toLowerCase() : MIME_TO_EXT[blob.type] || '.mp3';

  const artist = track.artist && track.artist !== 'Unknown Artist' ? `${track.artist} - ` : '';
  const baseTitle = track.title || rawName.replace(/\.[^/.]+$/, '') || 'Localify_Track';
  return sanitizeFileName(`${artist}${baseTitle}${ext}`);
}

function extractBlobFromRecord(record: any): Blob | null {
  if (!record) return null;
  if (record instanceof Blob && !record.type.startsWith('image/')) return record;
  if (record instanceof ArrayBuffer || ArrayBuffer.isView(record)) {
    return new Blob([record as ArrayBuffer], { type: 'audio/mpeg' });
  }
  if (typeof record !== 'object') return null;

  for (const key of AUDIO_FIELD_CANDIDATES) {
    const val = record[key];
    if (val instanceof Blob && val.size > 0 && !val.type.startsWith('image/')) return val;
    if (val instanceof ArrayBuffer && val.byteLength > 0) {
      return new Blob([val], { type: record.mimeType || record.type || 'audio/mpeg' });
    }
    if (ArrayBuffer.isView(val) && val.byteLength > 0) {
      return new Blob([val.buffer as ArrayBuffer], { type: record.mimeType || record.type || 'audio/mpeg' });
    }
  }
  return null;
}

async function openExistingDatabase(dbName: string): Promise<IDBDatabase | null> {
  return await new Promise<IDBDatabase | null>((resolve) => {
    let abortedNewDb = false;
    try {
      const req = indexedDB.open(dbName);
      req.onupgradeneeded = (event) => {
        if (event.oldVersion === 0) {
          abortedNewDb = true;
          try {
            req.transaction?.abort();
          } catch {}
        }
      };
      req.onerror = () => {
        if (abortedNewDb) {
          try {
            indexedDB.deleteDatabase(dbName);
          } catch {}
        }
        resolve(null);
      };
      req.onsuccess = () => {
        const db = req.result;
        if (abortedNewDb || db.objectStoreNames.length === 0) {
          db.close();
          resolve(null);
          return;
        }
        resolve(db);
      };
    } catch {
      resolve(null);
    }
  });
}

async function lookupDirectByKey(db: IDBDatabase, track: any): Promise<Blob | null> {
  const keys = [track.id, track.audioId, track.fileId].filter((k) => k !== undefined && k !== null && k !== '');
  if (keys.length === 0) return null;

  const storeNames = Array.from(db.objectStoreNames);
  const tx = db.transaction(storeNames, 'readonly');

  for (const storeName of storeNames) {
    const store = tx.objectStore(storeName);
    for (const key of keys) {
      const record = await new Promise<any>((resolve) => {
        try {
          const req = store.get(key);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
      const blob = extractBlobFromRecord(record);
      if (blob) return blob;
    }
  }
  return null;
}

async function resolveTrackAudioBlob(track: any): Promise<Blob | null> {
  if (!track) return null;

  // 1. ตรวจสอบข้อมูลไฟล์บนออบเจ็กต์เพลงโดยตรง
  const direct = extractBlobFromRecord(track);
  if (direct) return direct;

  // 2. ดึงผ่านเมธอดหรือ instance ของ Dexie ใน libraryStore
  const store = libraryStore as any;
  for (const fnName of ['getAudioBlob', 'getTrackBlob', 'getAudioFile', 'getAudioUrl']) {
    if (typeof store[fnName] === 'function') {
      try {
        const res = await store[fnName](track.id ?? track);
        if (res instanceof Blob && res.size > 0) return res;
        if (typeof res === 'string' && (res.startsWith('blob:') || res.startsWith('data:'))) {
          const fetched = await fetch(res).catch(() => null);
          if (fetched?.ok) return await fetched.blob();
        }
      } catch {}
    }
  }

  const dbNames = new Set<string>(KNOWN_DB_NAMES);
  for (const val of Object.values(store)) {
    if (val && typeof val === 'object' && typeof (val as any).name === 'string') {
      dbNames.add((val as any).name);
    }
  }
  if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
    try {
      const dbs = await indexedDB.databases();
      for (const info of dbs) {
        if (info.name) dbNames.add(info.name);
      }
    } catch {}
  }

  // 3. ค้นหาแบบ O(1) ด้วย Primary Key ใน IndexedDB
  for (const dbName of dbNames) {
    const db = await openExistingDatabase(dbName);
    if (!db) continue;
    try {
      const found = await lookupDirectByKey(db, track);
      if (found) return found;
    } catch {
    } finally {
      try {
        db.close();
      } catch {}
    }
  }

  return null;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

async function saveViaAndroidBridge(blob: Blob, fileName: string, mimeType: string): Promise<string | null> {
  const bridge: LocalifyAndroidBridge | undefined = window.LocalifyAndroid;
  if (!bridge?.startExportFile || !bridge?.appendExportChunk || !bridge?.finishExportFile) {
    return null;
  }

  const sessionId = bridge.startExportFile();
  if (!sessionId) return null;

  const CHUNK_SIZE = 786432;
  for (let offset = 0; offset < blob.size; offset += CHUNK_SIZE) {
    const slice = blob.slice(offset, offset + CHUNK_SIZE);
    const buf = await slice.arrayBuffer();
    const b64 = arrayBufferToBase64(buf);
    const ok = bridge.appendExportChunk(sessionId, b64);
    if (!ok) return null;

    // คืนเฟรมให้ UI เพื่อป้องกันหน้าจอค้างระหว่างส่งออกไฟล์ขนาดใหญ่
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }

  const savedPath = bridge.finishExportFile(sessionId, fileName, mimeType);
  return savedPath || null;
}

function saveViaBrowserDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 5000);
}

export async function exportTrackToDevice(track: any): Promise<{ ok: boolean; message: string }> {
  try {
    const blob = await resolveTrackAudioBlob(track);
    if (!blob || blob.size === 0) {
      return { ok: false, message: 'ไม่พบข้อมูลไฟล์เสียงต้นฉบับของเพลงนี้' };
    }

    const fileName = buildOutputFileName(track, blob);
    const mimeType = blob.type || 'audio/mpeg';

    if (window.LocalifyAndroid?.startExportFile) {
      const savedPath = await saveViaAndroidBridge(blob, fileName, mimeType);
      if (!savedPath) {
        return { ok: false, message: 'บันทึกไฟล์ลงเครื่องไม่สำเร็จ กรุณาลองใหม่อีกครั้ง' };
      }

      if (typeof track.lrcContent === 'string' && track.lrcContent.trim()) {
        const lrcName = fileName.replace(/\.[^/.]+$/, '.lrc');
        const lrcBlob = new Blob([track.lrcContent], { type: 'text/plain;charset=utf-8' });
        await saveViaAndroidBridge(lrcBlob, lrcName, 'text/plain');
      }

      return { ok: true, message: `ดาวน์โหลดแล้ว: ${savedPath}` };
    }

    saveViaBrowserDownload(blob, fileName);
    if (typeof track.lrcContent === 'string' && track.lrcContent.trim()) {
      const lrcName = fileName.replace(/\.[^/.]+$/, '.lrc');
      const lrcBlob = new Blob([track.lrcContent], { type: 'text/plain;charset=utf-8' });
      saveViaBrowserDownload(lrcBlob, lrcName);
    }

    return { ok: true, message: `กำลังดาวน์โหลด "${fileName}"` };
  } catch (err) {
    console.error('Export track error:', err);
    return { ok: false, message: 'เกิดข้อผิดพลาดระหว่างดาวน์โหลดเพลง' };
  }
}