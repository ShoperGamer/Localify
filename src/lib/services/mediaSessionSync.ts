// src/lib/services/mediaSessionSync.ts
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

let lastSentTrackId = '';

async function blobUrlToBase64(url: string | null | undefined): Promise<string> {
  if (!url) return '';
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });
  } catch {
    return '';
  }
}

export async function pushRealtimeMediaState() {
  const store = playerStore as any;
  const track = store.currentTrack;

  if (!track) {
    lastSentTrackId = '';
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

  const isTrackChanged = trackId !== lastSentTrackId;
  let coverBase64ToSend = '';

  if (isTrackChanged) {
    lastSentTrackId = trackId;
    if (Capacitor.isNativePlatform()) {
      const coverUrl = libraryStore.getCoverUrl(track);
      coverBase64ToSend = await blobUrlToBase64(coverUrl);
    }
  }

  if (Capacitor.isNativePlatform()) {
    await LocalifyMedia.updatePlayback({
      trackId,
      title: track.title || 'Localify',
      artist: track.artist || 'Unknown Artist',
      album: track.album || 'Localify',
      coverBase64: coverBase64ToSend,
      isPlaying,
      positionMs: Math.round(currentTimeSec * 1000),
      durationMs: Math.round(durationSec * 1000),
      playbackRate
    }).catch(() => {});
  }

  if ('mediaSession' in navigator) {
    if (isTrackChanged) {
      const coverUrl = libraryStore.getCoverUrl(track);
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title || 'Localify',
        artist: track.artist || 'Unknown Artist',
        album: track.album || 'Localify',
        artwork: coverUrl ? [{ src: coverUrl, sizes: '512x512', type: 'image/png' }] : []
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
        handleAction(new CustomEvent('', { detail: { action: 'seek', positionMs: details.seekTime * 1000 } }));
      }
    });
  }

  return () => window.removeEventListener('localify:media-action', handleAction);
}