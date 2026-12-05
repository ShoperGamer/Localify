// src/lib/services/externalAudioHandler.ts
import { Capacitor } from '@capacitor/core';
import { libraryStore } from '../stores/libraryStore.svelte';
import { playerStore } from '../stores/playerStore.svelte';

interface IncomingAudioItem {
  uri: string;
  name: string;
  mimeType: string;
}

export interface LocalifyAndroidBridge {
  consumePendingFiles: () => string;
  cleanupIncomingFiles?: () => void;
  startExportFile?: () => string;
  appendExportChunk?: (sessionId: string, base64Chunk: string) => boolean;
  finishExportFile?: (sessionId: string, fileName: string, mimeType: string) => string;
}

declare global {
  interface Window {
    LocalifyAndroid?: LocalifyAndroidBridge;
  }
}

export async function processExternalAudioFiles(onNotify?: (msg: string) => void) {
  if (!window.LocalifyAndroid?.consumePendingFiles) return;

  try {
    const raw = window.LocalifyAndroid.consumePendingFiles();
    const items: IncomingAudioItem[] = JSON.parse(raw || '[]');
    if (!items.length) return;

    const filesToImport: File[] = [];
    for (const item of items) {
      const fetchUrl = Capacitor.convertFileSrc(item.uri);
      const res = await fetch(fetchUrl);
      const blob = await res.blob();
      filesToImport.push(
        new File([blob], item.name, { type: item.mimeType || blob.type || 'audio/mpeg' })
      );
    }

    if (filesToImport.length > 0) {
      const summary = await libraryStore.importFiles(filesToImport as unknown as FileList);
      if (libraryStore.sortedTracks.length > 0) {
        playerStore.playFromList(libraryStore.sortedTracks, 0);
      }
      if (onNotify) {
        onNotify(
          summary.imported > 0
            ? `กำลังเล่นและนำเข้า "${filesToImport[0].name}"`
            : `กำลังเล่น "${filesToImport[0].name}"`
        );
      }
    }
  } catch (err) {
    console.error('Failed to open external audio:', err);
  } finally {
    window.LocalifyAndroid?.cleanupIncomingFiles?.();
  }
}