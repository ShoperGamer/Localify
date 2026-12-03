export type RepeatMode = 'off' | 'all' | 'one';

export type SortKey = 'title' | 'artist' | 'dateAdded' | 'duration' | 'playCount';

export type NavTab = 'home' | 'search' | 'library';

export type LibrarySection = 'songs' | 'smart' | 'liked' | 'playlists' | 'artists' | 'albums';

export type VisualizerMode = 'off' | 'bars' | 'wave';

export interface LyricLine {
  time: number; // seconds
  text: string;
}

export interface Track {
  id: string;
  fileName: string;
  title: string;
  artist: string;
  album: string;
  duration: number; // seconds
  trackNumber: number | null;
  audioBlob: Blob;
  coverBlob: Blob | null;
  lrcContent: string | null;
  isLiked: boolean;
  dateAdded: number;
  playCount?: number;
  lastPlayed?: number | null;
}

export interface Playlist {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface EQPreset {
  name: string;
  gains: [number, number, number, number, number]; // 60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz
}

export interface PersistedPlayerState {
  id: 'singleton';
  queueIds: string[];
  originalQueueIds: string[];
  currentIndex: number;
  currentTime: number;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  volume: number;
  crossfadeSeconds: number;
  eqPresetName: string;
  eqGains: [number, number, number, number, number];
  playbackSpeed: number;
  pitchSemitones: number;
  preservePitch: boolean;
  karaokeMode: boolean;
  visualizerMode: VisualizerMode;
}
