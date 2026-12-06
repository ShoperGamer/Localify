import { registerPlugin, Capacitor } from '@capacitor/core';
import { playerStore } from '../stores/playerStore.svelte';
import { libraryStore } from '../stores/libraryStore.svelte';

interface LocalifyMediaPlugin {
  updatePlayback(options: {
    trackId: string;
    title: string;
    artist: string;
    album: string;
    coverBase64: string;
    isPlaying: boolean;
    positionMs: number;
    durationMs: number;
    playbackRate: number;
  }): Promise<void>;
  stopPlayback(): Promise<void>;
}

const LocalifyMedia = registerPlugin<LocalifyMediaPlugin>('LocalifyMedia');

let lastSentSignature = '';
let cachedResizedBase64 = '';

async function coverUrlToNotificationJpeg(url: string | null | undefined): Promise<string> {
  if (!url) return '';
  try {
    return await new Promise<string>((resolve) => {
      const img = new Image();
      if (/^https?:\/\//i.test(url)) {
        img.crossOrigin = 'anonymous';
      }

      img.onload = () => {
        try {
          const size = 256;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve('');

          ctx.fillStyle = '#121212';
          ctx.fillRect(0, 0, size, size);
          ctx.drawImage(img, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        } catch {
          resolve('');
        }
      };

      img.onerror = () => resolve('');
      img.src = url;
    });
  } catch {
    return '';
  }
}

export async function pushRealtimeMediaState() {
  const store = playerStore as any;
  const track = store.currentTrack;

  if (!track) {
    lastSentSignature = '';
    cachedResizedBase64 = '';
    if (Capacitor.isNativePlatform()) {
      await LocalifyMedia.stopPlayback().catch(() => {});
    }
    return;
  }

  const trackId = String(track.id ?? track.title ?? '');
  const isPlaying = Boolean(store.isPlaying);
  const currentTimeSec = Number(store.currentTime ?? 0);
  const durationSec = Number(store.duration ?? track.duration ?? 0);
  const playbackRate = Number(store.playbackRate ?? store.speed ?? 1) || 1;

  const coverUrl = libraryStore.getCoverUrl(track) || '';
  const signature = `${trackId}::${coverUrl}`;
  const isMediaChanged = signature !== lastSentSignature;

  if (isMediaChanged) {
    lastSentSignature = signature;
    cachedResizedBase64 = await coverUrlToNotificationJpeg(coverUrl);
  }

  if (Capacitor.isNativePlatform()) {
    await LocalifyMedia.updatePlayback({
      trackId,
      title: track.title || 'Localify',
      artist: track.artist || 'Unknown Artist',
      album: track.album || 'Localify',
      coverBase64: cachedResizedBase64,
      isPlaying,
      positionMs: Math.round(currentTimeSec * 1000),
      durationMs: Math.round(durationSec * 1000),
      playbackRate
    }).catch(() => {});
  }

  if ('mediaSession' in navigator) {
    if (isMediaChanged) {
      const artworkSrc = cachedResizedBase64 || coverUrl;
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title || 'Localify',
        artist: track.artist || 'Unknown Artist',
        album: track.album || 'Localify',
        artwork: artworkSrc
          ? [{ src: artworkSrc, sizes: '256x256', type: 'image/jpeg' }]
          : []
      });
    }
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    if (durationSec > 0 && 'setPositionState' in navigator.mediaSession) {
      try {
        navigator.mediaSession.setPositionState({
          duration: durationSec,
          playbackRate,
          position: Math.min(currentTimeSec, durationSec)
        });
      } catch {}
    }
  }
}

export function bindLockScreenControls() {
  const store = playerStore as any;

  const handleAction = (e: Event) => {
    const detail = (e as CustomEvent<{ action: string; positionMs: number }>).detail;
    if (!detail) return;

    if (detail.action === 'play') {
      if (!store.isPlaying && typeof store.togglePlay === 'function') store.togglePlay();
      else if (typeof store.play === 'function') store.play();
    } else if (detail.action === 'pause') {
      if (store.isPlaying && typeof store.togglePlay === 'function') store.togglePlay();
      else if (typeof store.pause === 'function') store.pause();
    } else if (detail.action === 'next') {
      if (typeof store.next === 'function') store.next();
      else if (typeof store.playNext === 'function') store.playNext();
    } else if (detail.action === 'previous') {
      if (typeof store.prev === 'function') store.prev();
      else if (typeof store.previous === 'function') store.previous();
      else if (typeof store.playPrevious === 'function') store.playPrevious();
    } else if (detail.action === 'seek') {
      const sec = detail.positionMs / 1000;
      if (typeof store.seek === 'function') store.seek(sec);
      else if (typeof store.seekTo === 'function') store.seekTo(sec);
    }
    pushRealtimeMediaState();
  };

  window.addEventListener('localify:media-action', handleAction);

  if ('mediaSession' in navigator) {
    navigator.mediaSession.setActionHandler('play', () =>
      handleAction(new CustomEvent('', { detail: { action: 'play', positionMs: 0 } }))
    );
    navigator.mediaSession.setActionHandler('pause', () =>
      handleAction(new CustomEvent('', { detail: { action: 'pause', positionMs: 0 } }))
    );
    navigator.mediaSession.setActionHandler('nexttrack', () =>
      handleAction(new CustomEvent('', { detail: { action: 'next', positionMs: 0 } }))
    );
    navigator.mediaSession.setActionHandler('previoustrack', () =>
      handleAction(new CustomEvent('', { detail: { action: 'previous', positionMs: 0 } }))
    );
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (details.seekTime != null) {
        handleAction(
          new CustomEvent('', { detail: { action: 'seek', positionMs: details.seekTime * 1000 } })
        );
      }
    });
  }

  return () => window.removeEventListener('localify:media-action', handleAction);
}