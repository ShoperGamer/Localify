// src/lib/services/metadataImporter.ts
import { parseBlob, type IAudioMetadata } from 'music-metadata';
import { db, dbHelpers } from '../db/database';
import type { Track } from '../types/music';

const SUPPORTED_AUDIO_EXTENSIONS = ['.mp3', '.flac', '.m4a', '.wav', '.ogg', '.aac', '.opus'];

export interface ImportProgress {
  processed: number;
  total: number;
  imported: number;
  skipped: number;
  duplicatesSkipped: number;
  currentFile: string;
}

function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx !== -1 ? fileName.slice(idx).toLowerCase() : '';
}

function getBaseName(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '');
}

function formatEmbeddedTime(sec: number): string {
  const totalMs = Math.round(Math.max(0, sec) * 1000);
  const m = Math.floor(totalMs / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const cs = Math.floor((totalMs % 1000) / 10);
  return `[${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${cs.toString().padStart(2, '0')}]`;
}

/**
 * ดึงเนื้อเพลงที่ฝังมากับไฟล์เสียง (ID3 USLT/SYLT, FLAC LYRICS, M4A ©lyr) อัตโนมัติ
 */
function extractEmbeddedLyrics(metadata: IAudioMetadata, duration: number): string | null {
  try {
    const lyricsList = metadata.common.lyrics;
    if (lyricsList && lyricsList.length > 0) {
      for (const item of lyricsList) {
        // แก้ไข: แปลงไทป์เป็น any หลบข้อจำกัด Strict Type Narrowing ใน TS
        const anyItem = item as any;
        if (typeof anyItem === 'string' && anyItem.trim()) {
          return normalizePlainOrLrcText(anyItem.trim(), duration);
        }
        
        const objItem = item as {
          text?: string;
          syncText?: Array<{ text: string; timestamp?: number }>;
        };
        if (objItem.syncText && objItem.syncText.length > 0) {
          const syncedLines = objItem.syncText
            .map((st) => {
              const sec = st.timestamp ? st.timestamp / 1000 : 0;
              return `${formatEmbeddedTime(sec)} ${st.text.trim()}`;
            })
            .filter((l) => l.trim().length > 0);
          if (syncedLines.length > 0) return syncedLines.join('\n');
        }
        if (objItem.text && objItem.text.trim()) {
          return normalizePlainOrLrcText(objItem.text.trim(), duration);
        }
      }
    }

    // ตรวจสอบใน Native Tags เพิ่มเติม
    for (const formatTags of Object.values(metadata.native || {})) {
      for (const tag of formatTags) {
        const tagId = tag.id.toUpperCase();
        if (tagId === 'LYRICS' || tagId === 'UNSYNCEDLYRICS' || tagId === 'USLT' || tagId === '©LYR') {
          if (typeof tag.value === 'string' && tag.value.trim()) {
            return normalizePlainOrLrcText(tag.value.trim(), duration);
          }
          if (tag.value && typeof (tag.value as { text?: string }).text === 'string') {
            return normalizePlainOrLrcText((tag.value as { text: string }).text.trim(), duration);
          }
        }
      }
    }
  } catch {
    // Ignore tag quirks
  }
  return null;
}

/**
 * หากเนื้อเพลงที่ฝังมามีแต่ข้อความแต่ไม่มี [mm:ss.xx] ระบบจะคำนวณกระจายเวลาเริ่มต้นให้อัตโนมัติ
 */
function normalizePlainOrLrcText(raw: string, duration: number): string {
  if (/\[\d{1,2}:\d{2}/.test(raw)) {
    return raw;
  }
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return raw;

  const usableDuration = Math.max(20, (duration || 180) * 0.88);
  const step = usableDuration / lines.length;
  return lines.map((line, idx) => `${formatEmbeddedTime(idx * step + 2)} ${line}`).join('\n');
}

async function probeDurationFallback(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const tempUrl = URL.createObjectURL(blob);
    const audio = new Audio();
    audio.preload = 'metadata';

    const cleanup = (dur: number) => {
      audio.src = '';
      URL.revokeObjectURL(tempUrl);
      resolve(Number.isFinite(dur) ? dur : 0);
    };

    audio.onloadedmetadata = () => cleanup(audio.duration);
    audio.onerror = () => cleanup(0);
    audio.src = tempUrl;
  });
}

export async function compressImageBlobToWebP(rawBlob: Blob, maxSize = 300): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(rawBlob);
    const scale = Math.min(maxSize / bitmap.width, maxSize / bitmap.height, 1);
    const targetW = Math.max(1, Math.round(bitmap.width * scale));
    const targetH = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return null;
    }

    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    bitmap.close();

    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((webpBlob) => resolve(webpBlob), 'image/webp', 0.85);
    });
  } catch {
    return null;
  }
}

async function compressCoverArtToWebP(data: Uint8Array, mimeType: string): Promise<Blob | null> {
  const rawBlob = new Blob([data as unknown as BlobPart], { type: mimeType || 'image/jpeg' });
  return compressImageBlobToWebP(rawBlob, 300);
}

export async function importAudioAndLyricsFiles(
  fileList: FileList | File[],
  onProgress?: (progress: ImportProgress) => void
): Promise<{ imported: number; skipped: number; duplicatesSkipped: number; lyricsMatched: number }> {
  const files = Array.from(fileList);

  const lrcMap = new Map<string, string>();
  const audioFiles: File[] = [];

  const existingKeys = new Set(await db.tracks.toCollection().primaryKeys());

  for (const file of files) {
    const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    if (relPath.toLowerCase().includes('.nomedia')) {
      continue;
    }

    const ext = getExtension(file.name);
    if (ext === '.lrc') {
      const text = await file.text();
      lrcMap.set(getBaseName(file.name).toLowerCase().trim(), text);
    } else if (SUPPORTED_AUDIO_EXTENSIONS.includes(ext) || file.type.startsWith('audio/')) {
      audioFiles.push(file);
    }
  }

  let imported = 0;
  let skipped = 0;
  let duplicatesSkipped = 0;
  let lyricsMatched = 0;
  const batch: Track[] = [];
  const BATCH_SIZE = 10;

  for (let i = 0; i < audioFiles.length; i++) {
    const file = audioFiles[i];
    onProgress?.({
      processed: i + 1,
      total: audioFiles.length,
      imported,
      skipped,
      duplicatesSkipped,
      currentFile: file.name
    });

    try {
      const deterministicId = `${file.name}-${file.size}-${file.lastModified}`;
      if (existingKeys.has(deterministicId)) {
        duplicatesSkipped++;
        continue;
      }

      let title = getBaseName(file.name);
      let artist = 'ไม่ทราบศิลปิน';
      let album = 'อัลบั้มไม่ระบุ';
      let duration = 0;
      let trackNumber: number | null = null;
      let coverBlob: Blob | null = null;
      let embeddedLrc: string | null = null;

      try {
        const metadata = await parseBlob(file, { duration: true });
        if (metadata.common.title?.trim()) title = metadata.common.title.trim();
        if (metadata.common.artist?.trim()) artist = metadata.common.artist.trim();
        if (metadata.common.album?.trim()) album = metadata.common.album.trim();
        if (metadata.format.duration) duration = metadata.format.duration;
        if (metadata.common.track?.no) trackNumber = metadata.common.track.no;

        const pic = metadata.common.picture?.[0];
        if (pic && pic.data) {
          coverBlob = await compressCoverArtToWebP(pic.data, pic.format);
        }

        embeddedLrc = extractEmbeddedLyrics(metadata, duration);
      } catch {
        // Fallback
      }

      if (!duration || duration <= 0) {
        duration = await probeDurationFallback(file);
      }

      if (duration < 20) {
        skipped++;
        continue;
      }

      const baseKey = getBaseName(file.name).toLowerCase().trim();
      const matchedLrc = lrcMap.get(baseKey) ?? embeddedLrc ?? null;
      if (matchedLrc) lyricsMatched++;

      batch.push({
        id: deterministicId,
        fileName: file.name,
        title,
        artist,
        album,
        duration,
        trackNumber,
        audioBlob: file.slice(0, file.size, file.type || 'audio/mpeg'),
        coverBlob,
        lrcContent: matchedLrc,
        isLiked: false,
        dateAdded: Date.now() + i,
        playCount: 0,
        lastPlayed: null
      });

      existingKeys.add(deterministicId);
      imported++;

      if (batch.length >= BATCH_SIZE) {
        await dbHelpers.bulkSaveTracks(batch.splice(0, batch.length));
        await new Promise((r) => setTimeout(r, 0));
      }
    } catch {
      skipped++;
    }
  }

  if (batch.length > 0) {
    await dbHelpers.bulkSaveTracks(batch);
  }

  for (const [baseKey, lrcText] of lrcMap.entries()) {
    const count = await dbHelpers.attachLyricsByBaseName(baseKey, lrcText);
    lyricsMatched += count;
  }

  return { imported, skipped, duplicatesSkipped, lyricsMatched };
}
