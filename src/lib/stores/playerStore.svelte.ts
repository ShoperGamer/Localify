import { libraryStore } from './libraryStore.svelte';
import { CrossfadeAudioEngine } from '../services/crossfadeEngine';
import {
  extractAlbumColor,
  clearAlbumColorCache,
  applyAlbumThemeCssVars,
  type AlbumThemeColors
} from '../utils/albumColor';

const CROSSFADE_STORAGE_KEY = 'localify_crossfade_sec';

const EQ_PRESET_MAP: Record<string, number[]> = {
  Flat: [0, 0, 0, 0, 0],
  ปกติ: [0, 0, 0, 0, 0],
  'Bass Boost': [6, 4, 0, 0, 1],
  เบสหนัก: [6, 4, 0, 0, 1],
  Vocal: [-2, 1, 5, 4, 1],
  เสียงร้อง: [-2, 1, 5, 4, 1],
  Pop: [-1, 2, 4, 2, -1],
  ป๊อป: [-1, 2, 4, 2, -1],
  Rock: [5, 3, -1, 3, 5],
  ร็อก: [5, 3, -1, 3, 5],
  Treble: [0, 0, 1, 4, 6],
  Jazz: [3, 2, -1, 2, 4],
  Electronic: [5, 3, 0, 2, 5]
};

function isSameTrack(a: any, b: any): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.id !== undefined && a.id !== null && b.id !== undefined && b.id !== null) {
    return String(a.id) === String(b.id);
  }
  return false;
}

function fisherYatesShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildShuffledQueue(
  tracks: any[],
  anchorTrack?: any | null,
  avoidFirstTrack?: any | null
): any[] {
  if (tracks.length <= 1) return [...tracks];

  if (anchorTrack) {
    const remaining = tracks.filter((t) => !isSameTrack(t, anchorTrack));
    return [anchorTrack, ...fisherYatesShuffle(remaining)];
  }

  const shuffled = fisherYatesShuffle(tracks);
  if (avoidFirstTrack && shuffled.length > 1 && isSameTrack(shuffled[0], avoidFirstTrack)) {
    const swapIdx = 1 + Math.floor(Math.random() * (shuffled.length - 1));
    [shuffled[0], shuffled[swapIdx]] = [shuffled[swapIdx], shuffled[0]];
  }
  return shuffled;
}

class PlayerStore {
  queueTracks = $state<any[]>([]);
  currentIndex = $state<number>(-1);
  isPlaying = $state<boolean>(false);
  currentTime = $state<number>(0);
  duration = $state<number>(0);

  isShuffle = $state<boolean>(false);
  repeatMode = $state<'off' | 'all' | 'one'>('all');
  crossfadeSeconds = $state<number>(3);

  playbackSpeed = $state<number>(1);
  pitchSemitones = $state<number>(0);
  preservePitch = $state<boolean>(true);

  karaokeMode = $state<boolean>(false);
  visualizerMode = $state<'off' | 'bars' | 'wave'>('bars');
  eqPresetName = $state<string>('Flat');
  eqGains = $state<number[]>([0, 0, 0, 0, 0]);

  sleepTimerMode = $state<'off' | '15m' | '30m' | '45m' | '60m' | 'eot'>('off');
  sleepRemainingSec = $state<number>(0);

  isNowPlayingOpen = $state<boolean>(false);
  isQueueOpen = $state<boolean>(false);
  isEQModalOpen = $state<boolean>(false);
  isLyricsVisible = $state<boolean>(false);

  albumColors = $state<AlbumThemeColors>({
    r: 29,
    g: 185,
    b: 84,
    accentHex: '#1DB954',
    modalGradient:
      'linear-gradient(180deg, rgba(29, 185, 84, 0.32) 0%, rgba(18, 18, 18, 0.96) 52%, #121212 100%)',
    miniPlayerBg: 'rgba(32, 32, 32, 0.96)',
    glowRgba: 'rgba(29, 185, 84, 0.35)'
  });

  private originalQueueTracks: any[] = [];
  private engine: CrossfadeAudioEngine;
  private activeObjectUrl: string | null = null;
  private previousObjectUrl: string | null = null;
  private sleepInterval: ReturnType<typeof setInterval> | null = null;

  currentTrack = $derived(
    this.currentIndex >= 0 && this.currentIndex < this.queueTracks.length
      ? this.queueTracks[this.currentIndex]
      : null
  );

  constructor() {
    this.engine = new CrossfadeAudioEngine({
      onTimeUpdate: (cur, dur) => {
        this.currentTime = cur;
        if (dur > 0) this.duration = dur;
        if (this.sleepTimerMode === 'eot' && dur > 0) {
          this.sleepRemainingSec = Math.max(0, Math.ceil(dur - cur));
        }
      },
      onPlayStateChange: (playing) => {
        this.isPlaying = playing;
      },
      onNeedCrossfadeNext: () => {
        if (this.repeatMode === 'one' || this.sleepTimerMode === 'eot') return;
        this.advanceTrack(true);
      },
      onEnded: () => {
        if (this.sleepTimerMode === 'eot') {
          this.pause();
          this.sleepTimerMode = 'off';
          this.sleepRemainingSec = 0;
          return;
        }
        if (this.repeatMode === 'one') {
          this.seek(0);
          this.play();
          return;
        }
        this.advanceTrack(false);
      }
    });
  }

  async init() {
    try {
      const savedCf = localStorage.getItem(CROSSFADE_STORAGE_KEY);
      if (savedCf !== null) {
        const parsed = Number(savedCf);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 12) {
          this.crossfadeSeconds = parsed;
        }
      }
    } catch {}
    this.engine.setCrossfadeDuration(this.crossfadeSeconds);
    applyAlbumThemeCssVars(this.albumColors);
  }

  // Alias getters เพื่อรองรับทุกคอมโพเนนต์
  get queue(): any[] {
    return this.queueTracks;
  }

  get playbackRate(): number {
    return this.playbackSpeed;
  }

  get vocalRemover(): boolean {
    return this.karaokeMode;
  }

  get eqBands(): number[] {
    return this.eqGains;
  }

  get analyser(): AnalyserNode | null {
    return this.engine.getAnalyser();
  }

  get analyserNode(): AnalyserNode | null {
    return this.engine.getAnalyser();
  }

  // --- Crossfade ---
  setCrossfade(sec: number) {
    const safeSec = Math.max(0, Math.min(12, sec));
    this.crossfadeSeconds = safeSec;
    this.engine.setCrossfadeDuration(safeSec);
    try {
      localStorage.setItem(CROSSFADE_STORAGE_KEY, String(safeSec));
    } catch {}
  }

  setCrossfadeSeconds(sec: number) {
    this.setCrossfade(sec);
  }

  // --- Speed & Pitch ---
  private syncAudioRate() {
    const pitchFactor = Math.pow(2, this.pitchSemitones / 12);
    const effectiveRate = this.playbackSpeed * pitchFactor;
    const shouldPreserve = this.preservePitch && this.pitchSemitones === 0;
    this.engine.setPlaybackRate(effectiveRate, shouldPreserve);
  }

  setPlaybackSpeed(speed: number) {
    this.playbackSpeed = Math.max(0.25, Math.min(2.5, speed));
    this.syncAudioRate();
  }

  setPlaybackRate(rate: number) {
    this.setPlaybackSpeed(rate);
  }

  setPitchSemitones(semitones: number) {
    this.pitchSemitones = Math.max(-12, Math.min(12, semitones));
    this.syncAudioRate();
  }

  togglePreservePitch() {
    this.preservePitch = !this.preservePitch;
    this.syncAudioRate();
  }

  resetSpeedAndPitch() {
    this.playbackSpeed = 1;
    this.pitchSemitones = 0;
    this.preservePitch = true;
    this.syncAudioRate();
  }

  // --- Equalizer ---
  selectEQPreset(presetName: string) {
    this.eqPresetName = presetName;
    const gains = EQ_PRESET_MAP[presetName] ?? [0, 0, 0, 0, 0];
    this.eqGains = [...gains];
    gains.forEach((db, idx) => this.engine.setEqGain(idx, db));
  }

  updateEQBand(index: number, gainDb: number) {
    this.eqGains[index] = gainDb;
    this.eqPresetName = 'Custom';
    this.engine.setEqGain(index, gainDb);
  }

  setEqBand(index: number, gainDb: number) {
    this.updateEQBand(index, gainDb);
  }

  // --- Karaoke & Visualizer ---
  toggleKaraokeMode() {
    this.karaokeMode = !this.karaokeMode;
    this.engine.setVocalRemover(this.karaokeMode);
  }

  toggleVocalRemover() {
    this.toggleKaraokeMode();
  }

  cycleVisualizerMode() {
    if (this.visualizerMode === 'bars') this.visualizerMode = 'wave';
    else if (this.visualizerMode === 'wave') this.visualizerMode = 'off';
    else this.visualizerMode = 'bars';
  }

  // --- Sleep Timer ---
  setSleepTimer(mode: 'off' | '15m' | '30m' | '45m' | '60m' | 'eot') {
    if (this.sleepInterval) {
      clearInterval(this.sleepInterval);
      this.sleepInterval = null;
    }
    this.engine.setMasterVolume(1);
    this.sleepTimerMode = mode;

    if (mode === 'off') {
      this.sleepRemainingSec = 0;
      return;
    }

    if (mode === 'eot') {
      this.sleepRemainingSec = Math.max(0, Math.ceil(this.duration - this.currentTime));
      return;
    }

    const minutes = parseInt(mode, 10) || 15;
    this.sleepRemainingSec = minutes * 60;

    this.sleepInterval = setInterval(() => {
      if (!this.isPlaying) return;
      this.sleepRemainingSec = Math.max(0, this.sleepRemainingSec - 1);

      if (this.sleepRemainingSec <= 10 && this.sleepRemainingSec > 0) {
        this.engine.setMasterVolume(this.sleepRemainingSec / 10);
      }

      if (this.sleepRemainingSec === 0) {
        if (this.sleepInterval) {
          clearInterval(this.sleepInterval);
          this.sleepInterval = null;
        }
        this.pause();
        this.sleepTimerMode = 'off';
        this.engine.setMasterVolume(1);
      }
    }, 1000);
  }

  // --- โหลดและเล่นเพลง ---
  private async resolveAudioUrl(track: any): Promise<string | null> {
    if (!track) return null;

    const store = libraryStore as any;
    if (typeof store.getAudioUrl === 'function') {
      const url = await store.getAudioUrl(track).catch(() => null);
      if (typeof url === 'string' && url) return url;
    }

    for (const fn of ['getAudioBlob', 'getTrackBlob', 'getAudioFile']) {
      if (typeof store[fn] === 'function') {
        const blob = await store[fn](track.id ?? track).catch(() => null);
        if (blob instanceof Blob) {
          return URL.createObjectURL(blob);
        }
      }
    }

    const rawBlob = track.audioBlob || track.file || track.blob;
    if (rawBlob instanceof Blob) {
      return URL.createObjectURL(rawBlob);
    }

    return null;
  }

  async refreshAlbumColors(track?: any) {
    const target = track ?? this.currentTrack;
    const coverUrl = target ? libraryStore.getCoverUrl(target) : null;
    const theme = await extractAlbumColor(coverUrl);
    this.albumColors = theme;
    applyAlbumThemeCssVars(theme);
  }

  async syncCurrentTrackMetadata(updatedTrack?: any) {
    if (updatedTrack) {
      this.originalQueueTracks = this.originalQueueTracks.map((t) =>
        isSameTrack(t, updatedTrack) ? { ...t, ...updatedTrack } : t
      );
      this.queueTracks = this.queueTracks.map((t) =>
        isSameTrack(t, updatedTrack) ? { ...t, ...updatedTrack } : t
      );
    }

    const active = this.currentTrack;
    if (active) {
      const coverUrl = libraryStore.getCoverUrl(active);
      clearAlbumColorCache(coverUrl);
      await this.refreshAlbumColors(active);
    }
  }

  async playFromList(list: any[], index: number) {
    if (!list || list.length === 0) return;
    this.originalQueueTracks = [...list];
    const safeIdx = Math.max(0, Math.min(index, list.length - 1));
    const selectedTrack = list[safeIdx];

    if (this.isShuffle && list.length > 1) {
      this.queueTracks = buildShuffledQueue(this.originalQueueTracks, selectedTrack);
      await this.loadTrackAtIndex(0, { crossfade: false });
    } else {
      this.queueTracks = [...this.originalQueueTracks];
      await this.loadTrackAtIndex(safeIdx, { crossfade: false });
    }
  }

  private async loadTrackAtIndex(
    index: number,
    options: { crossfade: boolean; customFadeSec?: number }
  ) {
    if (index < 0 || index >= this.queueTracks.length) return;
    this.currentIndex = index;
    const track = this.queueTracks[index];

    this.refreshAlbumColors(track);

    const url = await this.resolveAudioUrl(track);
    if (!url) return;

    if (this.previousObjectUrl && this.previousObjectUrl.startsWith('blob:')) {
      URL.revokeObjectURL(this.previousObjectUrl);
    }
    this.previousObjectUrl = this.activeObjectUrl;
    this.activeObjectUrl = url;

    this.currentTime = 0;
    this.duration = Number(track.duration ?? 0);

    await this.engine.loadAndPlay(url, {
      crossfade: options.crossfade,
      customFadeSec: options.customFadeSec,
      autoPlay: true
    });

    const store = libraryStore as any;
    if (typeof store.incrementPlayCount === 'function' && track.id !== undefined) {
      store.incrementPlayCount(track.id).catch?.(() => {});
    }
  }

  private async advanceTrack(isAutoCrossfade: boolean) {
    if (this.queueTracks.length === 0) return;

    let nextIdx = this.currentIndex + 1;

    if (nextIdx >= this.queueTracks.length) {
      if (this.repeatMode === 'all') {
        if (this.isShuffle && this.queueTracks.length > 1) {
          const lastPlayed = this.currentTrack;
          const sourceList =
            this.originalQueueTracks.length > 0 ? this.originalQueueTracks : this.queueTracks;
          this.queueTracks = buildShuffledQueue(sourceList, null, lastPlayed);
        }
        nextIdx = 0;
      } else {
        this.pause();
        return;
      }
    }

    await this.loadTrackAtIndex(nextIdx, {
      crossfade: this.crossfadeSeconds > 0,
      customFadeSec: isAutoCrossfade
        ? this.crossfadeSeconds
        : Math.min(this.crossfadeSeconds, 0.45)
    });
  }

  async next() {
    await this.advanceTrack(false);
  }

  async playNext() {
    await this.next();
  }

  async prev() {
    if (this.queueTracks.length === 0) return;
    if (this.currentTime > 4) {
      this.seek(0);
      return;
    }

    let prevIdx = this.currentIndex - 1;
    if (prevIdx < 0) {
      prevIdx = this.repeatMode === 'all' ? this.queueTracks.length - 1 : 0;
    }

    await this.loadTrackAtIndex(prevIdx, {
      crossfade: this.crossfadeSeconds > 0,
      customFadeSec: Math.min(this.crossfadeSeconds, 0.45)
    });
  }

  async previous() {
    await this.prev();
  }

  async playPrevious() {
    await this.prev();
  }

  async play() {
    await this.engine.play();
  }

  pause() {
    this.engine.pause();
  }

  async togglePlay() {
    if (this.isPlaying) {
      this.pause();
    } else {
      await this.play();
    }
  }

  seek(seconds: number) {
    this.engine.seek(seconds);
  }

  seekTo(seconds: number) {
    this.seek(seconds);
  }

  toggleShuffle() {
    const activeTrack = this.currentTrack;
    this.isShuffle = !this.isShuffle;

    if (this.queueTracks.length === 0) return;

    if (this.isShuffle) {
      if (this.originalQueueTracks.length === 0) {
        this.originalQueueTracks = [...this.queueTracks];
      }
      this.queueTracks = buildShuffledQueue(this.originalQueueTracks, activeTrack);
      this.currentIndex = activeTrack ? 0 : -1;
    } else {
      const restored =
        this.originalQueueTracks.length > 0 ? [...this.originalQueueTracks] : [...this.queueTracks];
      this.queueTracks = restored;
      if (activeTrack) {
        const foundIdx = this.queueTracks.findIndex((t) => isSameTrack(t, activeTrack));
        this.currentIndex = foundIdx >= 0 ? foundIdx : 0;
      }
    }
  }

  cycleRepeatMode() {
    if (this.repeatMode === 'off') this.repeatMode = 'all';
    else if (this.repeatMode === 'all') this.repeatMode = 'one';
    else this.repeatMode = 'off';
  }

  // --- จัดการคิวเพลง ---
  async jumpToQueueIndex(index: number) {
    if (index < 0 || index >= this.queueTracks.length) return;
    await this.loadTrackAtIndex(index, { crossfade: false });
  }

  moveQueueItem(index: number, direction: number) {
    const targetIdx = index + direction;
    if (
      index < 0 ||
      index >= this.queueTracks.length ||
      targetIdx < 0 ||
      targetIdx >= this.queueTracks.length
    ) {
      return;
    }

    const updated = [...this.queueTracks];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIdx, 0, moved);
    this.queueTracks = updated;

    if (!this.isShuffle) {
      this.originalQueueTracks = [...updated];
    }

    if (this.currentIndex === index) {
      this.currentIndex = targetIdx;
    } else if (index < this.currentIndex && targetIdx >= this.currentIndex) {
      this.currentIndex -= 1;
    } else if (index > this.currentIndex && targetIdx <= this.currentIndex) {
      this.currentIndex += 1;
    }
  }

  async removeFromQueue(index: number) {
    if (index < 0 || index >= this.queueTracks.length) return;
    const removedTrack = this.queueTracks[index];
    const updated = [...this.queueTracks];
    updated.splice(index, 1);
    this.queueTracks = updated;
    this.originalQueueTracks = this.originalQueueTracks.filter(
      (t) => !isSameTrack(t, removedTrack)
    );

    if (updated.length === 0) {
      this.pause();
      this.currentIndex = -1;
      return;
    }

    if (index < this.currentIndex) {
      this.currentIndex -= 1;
    } else if (index === this.currentIndex) {
      const nextIdx = Math.min(index, updated.length - 1);
      await this.loadTrackAtIndex(nextIdx, { crossfade: false });
    }
  }

  async playNextInQueue(track: any) {
    if (!track) return;
    if (this.queueTracks.length === 0 || this.currentIndex < 0) {
      await this.playFromList([track], 0);
      return;
    }
    const updated = [...this.queueTracks];
    updated.splice(this.currentIndex + 1, 0, track);
    this.queueTracks = updated;
    if (!this.originalQueueTracks.some((t) => isSameTrack(t, track))) {
      this.originalQueueTracks = [...this.originalQueueTracks, track];
    }
  }

  async addToQueue(track: any) {
    if (!track) return;
    if (this.queueTracks.length === 0 || this.currentIndex < 0) {
      await this.playFromList([track], 0);
      return;
    }
    this.queueTracks = [...this.queueTracks, track];
    if (!this.originalQueueTracks.some((t) => isSameTrack(t, track))) {
      this.originalQueueTracks = [...this.originalQueueTracks, track];
    }
  }
}

export const playerStore = new PlayerStore();