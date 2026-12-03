// src/lib/stores/playerStore.svelte.ts
import { audioEngine, EQ_PRESETS } from '../audio/audioEngine';
import { dbHelpers } from '../db/database';
import { libraryStore } from './libraryStore.svelte';
import type { RepeatMode, Track, VisualizerMode } from '../types/music';

function fisherYatesShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

class PlayerStore {
  queueIds = $state<string[]>([]);
  originalQueueIds = $state<string[]>([]);
  currentIndex = $state<number>(-1);

  isPlaying = $state<boolean>(false);
  currentTime = $state<number>(0);
  duration = $state<number>(0);

  isShuffle = $state<boolean>(false);
  repeatMode = $state<RepeatMode>('off');
  volume = $state<number>(1);
  crossfadeSeconds = $state<number>(0);

  eqPresetName = $state<string>('Flat');
  eqGains = $state<[number, number, number, number, number]>([0, 0, 0, 0, 0]);

  playbackSpeed = $state<number>(1.0);
  pitchSemitones = $state<number>(0);
  preservePitch = $state<boolean>(true);
  karaokeMode = $state<boolean>(false);
  visualizerMode = $state<VisualizerMode>('bars');

  sleepTimerMode = $state<'off' | '15m' | '30m' | '45m' | '60m' | 'eot'>('off');
  sleepRemainingSec = $state<number>(0);
  private sleepIntervalId: number | null = null;

  isNowPlayingOpen = $state<boolean>(false);
  isQueueOpen = $state<boolean>(false);
  isLyricsVisible = $state<boolean>(false);
  isEQModalOpen = $state<boolean>(false);

  private listenerRegistered = false;

  // ใช้ Standard ES Getters เพื่อความเสถียรสูงสุด ไม่ก่อให้เกิด Reactive Loop
  get currentTrack(): Track | null {
    if (this.currentIndex < 0 || this.currentIndex >= this.queueIds.length) return null;
    const id = this.queueIds[this.currentIndex];
    return libraryStore.tracks.find((t) => t.id === id) ?? null;
  }

  get queueTracks(): Track[] {
    const map = new Map(libraryStore.tracks.map((t) => [t.id, t]));
    return this.queueIds.map((id) => map.get(id)).filter((t): t is Track => Boolean(t));
  }

  async init(): Promise<void> {
    if (!this.listenerRegistered) {
      libraryStore.onTracksDeleted((deletedIds) => this.handleTracksDeleted(deletedIds));
      this.listenerRegistered = true;
    }

    audioEngine.initCallbacks({
      onTimeUpdate: (cur, dur) => {
        this.currentTime = cur;
        if (dur > 0) this.duration = dur;
      },
      onTrackEnded: () => this.handleTrackEnded(),
      onPlayStateChange: (playing) => {
        this.isPlaying = playing;
      },
      onNextAction: () => this.next(),
      onPrevAction: () => this.previous()
    });

    const saved = await dbHelpers.loadPlayerState();
    if (saved) {
      const validIds = new Set(libraryStore.tracks.map((t) => t.id));
      this.queueIds = saved.queueIds.filter((id) => validIds.has(id));
      this.originalQueueIds = saved.originalQueueIds.filter((id) => validIds.has(id));
      this.currentIndex =
        saved.currentIndex >= 0 && saved.currentIndex < this.queueIds.length ? saved.currentIndex : -1;
      this.isShuffle = saved.isShuffle ?? false;
      this.repeatMode = saved.repeatMode ?? 'off';
      this.volume = saved.volume ?? 1;
      this.crossfadeSeconds = saved.crossfadeSeconds ?? 0;
      this.eqPresetName = saved.eqPresetName ?? 'Flat';
      this.eqGains = saved.eqGains ?? [0, 0, 0, 0, 0];

      this.playbackSpeed = saved.playbackSpeed ?? 1.0;
      this.pitchSemitones = saved.pitchSemitones ?? 0;
      this.preservePitch = saved.preservePitch ?? true;
      this.karaokeMode = saved.karaokeMode ?? false;
      this.visualizerMode = saved.visualizerMode ?? 'bars';

      audioEngine.setVolume(this.volume);
      audioEngine.setCrossfade(this.crossfadeSeconds);
      audioEngine.setEQGains(this.eqGains);
      audioEngine.setPlaybackSpeed(this.playbackSpeed);
      audioEngine.setPitchSemitones(this.pitchSemitones);
      audioEngine.setPreservePitch(this.preservePitch);
      audioEngine.setKaraokeMode(this.karaokeMode);

      if (this.currentTrack) {
        this.duration = this.currentTrack.duration;
        await audioEngine.loadTrack(this.currentTrack, false, saved.currentTime || 0);
        this.currentTime = saved.currentTime || 0;
      }
    }
  }

  async handleTracksDeleted(deletedIds: string[]): Promise<void> {
    if (deletedIds.length === 0) return;
    const removedSet = new Set(deletedIds);
    const wasPlaying = this.isPlaying;
    const prevActiveId =
      this.currentIndex >= 0 && this.currentIndex < this.queueIds.length
        ? this.queueIds[this.currentIndex]
        : null;

    let removedBeforeCurrent = 0;
    for (let i = 0; i < this.currentIndex && i < this.queueIds.length; i++) {
      if (removedSet.has(this.queueIds[i])) {
        removedBeforeCurrent++;
      }
    }

    const nextQueue = this.queueIds.filter((id) => !removedSet.has(id));
    this.originalQueueIds = this.originalQueueIds.filter((id) => !removedSet.has(id));
    this.queueIds = nextQueue;

    if (nextQueue.length === 0) {
      this.currentIndex = -1;
      this.currentTime = 0;
      this.duration = 0;
      this.isPlaying = false;
      this.isNowPlayingOpen = false;
      this.isQueueOpen = false;
      this.isEQModalOpen = false;
      audioEngine.stopAndUnload();
      this.persist();
      return;
    }

    if (prevActiveId && removedSet.has(prevActiveId)) {
      const nextIdx = Math.min(this.currentIndex - removedBeforeCurrent, nextQueue.length - 1);
      this.currentIndex = Math.max(0, nextIdx);
      this.currentTime = 0;
      const replacement = this.currentTrack;
      if (replacement) {
        this.duration = replacement.duration;
        await audioEngine.loadTrack(replacement, wasPlaying, 0);
        if (!wasPlaying) {
          this.isPlaying = false;
        }
      } else {
        audioEngine.stopAndUnload();
      }
    } else if (prevActiveId) {
      this.currentIndex = Math.max(0, nextQueue.indexOf(prevActiveId));
    }

    this.persist();
  }

  private persist(): void {
    dbHelpers.savePlayerState({
      id: 'singleton',
      queueIds: [...this.queueIds],
      originalQueueIds: [...this.originalQueueIds],
      currentIndex: this.currentIndex,
      currentTime: this.currentTime,
      isShuffle: this.isShuffle,
      repeatMode: this.repeatMode,
      volume: this.volume,
      crossfadeSeconds: this.crossfadeSeconds,
      eqPresetName: this.eqPresetName,
      eqGains: [...this.eqGains],
      playbackSpeed: this.playbackSpeed,
      pitchSemitones: this.pitchSemitones,
      preservePitch: this.preservePitch,
      karaokeMode: this.karaokeMode,
      visualizerMode: this.visualizerMode
    });
  }

  async playFromList(tracks: Track[], startIndex: number): Promise<void> {
    if (tracks.length === 0) return;
    const ids = tracks.map((t) => t.id);
    const chosenId = tracks[startIndex]?.id ?? ids[0];

    this.originalQueueIds = [...ids];
    if (this.isShuffle) {
      const others = ids.filter((id) => id !== chosenId);
      this.queueIds = [chosenId, ...fisherYatesShuffle(others)];
      this.currentIndex = 0;
    } else {
      this.queueIds = [...ids];
      this.currentIndex = Math.max(0, ids.indexOf(chosenId));
    }

    await this.loadCurrentAndPlay();
  }

  private async loadCurrentAndPlay(): Promise<void> {
    const track = this.currentTrack;
    if (!track) return;
    this.duration = track.duration;
    this.currentTime = 0;
    await audioEngine.loadTrack(track, true, 0);
    await libraryStore.recordTrackPlay(track.id);
    this.persist();
  }

  async togglePlay(): Promise<void> {
    if (!this.currentTrack) {
      if (libraryStore.sortedTracks.length > 0) {
        await this.playFromList(libraryStore.sortedTracks, 0);
      }
      return;
    }
    if (this.isPlaying) {
      audioEngine.pause();
    } else {
      await audioEngine.play();
    }
    this.persist();
  }

  async next(): Promise<void> {
    if (this.queueIds.length === 0) return;
    if (this.currentIndex < this.queueIds.length - 1) {
      this.currentIndex++;
      await this.loadCurrentAndPlay();
    } else if (this.repeatMode === 'all') {
      this.currentIndex = 0;
      await this.loadCurrentAndPlay();
    } else {
      audioEngine.pause();
      audioEngine.seek(0);
      this.isPlaying = false;
    }
  }

  async previous(): Promise<void> {
    if (this.queueIds.length === 0) return;
    if (this.currentTime > 3) {
      this.seek(0);
      return;
    }
    if (this.currentIndex > 0) {
      this.currentIndex--;
      await this.loadCurrentAndPlay();
    } else if (this.repeatMode === 'all') {
      this.currentIndex = this.queueIds.length - 1;
      await this.loadCurrentAndPlay();
    } else {
      this.seek(0);
    }
  }

  private async handleTrackEnded(): Promise<void> {
    if (this.sleepTimerMode === 'eot') {
      this.clearSleepTimer();
      audioEngine.pause();
      this.isPlaying = false;
      return;
    }

    if (this.repeatMode === 'one') {
      await this.loadCurrentAndPlay();
      return;
    }

    await this.next();
  }

  seek(seconds: number): void {
    audioEngine.seek(seconds);
    this.currentTime = seconds;
    this.persist();
  }

  toggleShuffle(): void {
    this.isShuffle = !this.isShuffle;
    const activeId = this.currentTrack?.id;

    if (this.isShuffle) {
      if (this.originalQueueIds.length === 0) {
        this.originalQueueIds = [...this.queueIds];
      }
      if (activeId) {
        const rest = this.queueIds.filter((id) => id !== activeId);
        this.queueIds = [activeId, ...fisherYatesShuffle(rest)];
        this.currentIndex = 0;
      } else {
        this.queueIds = fisherYatesShuffle(this.queueIds);
      }
    } else if (this.originalQueueIds.length > 0) {
      this.queueIds = [...this.originalQueueIds];
      this.currentIndex = activeId ? Math.max(0, this.queueIds.indexOf(activeId)) : 0;
    }
    this.persist();
  }

  cycleRepeatMode(): void {
    const order: RepeatMode[] = ['off', 'all', 'one'];
    const nextIdx = (order.indexOf(this.repeatMode) + 1) % order.length;
    this.repeatMode = order[nextIdx];
    this.persist();
  }

  playNextInQueue(track: Track): void {
    if (this.queueIds.length === 0) {
      this.playFromList([track], 0);
      return;
    }
    const nextPos = this.currentIndex + 1;
    const copy = [...this.queueIds];
    copy.splice(nextPos, 0, track.id);
    this.queueIds = copy;
    if (!this.originalQueueIds.includes(track.id)) {
      this.originalQueueIds = [...this.originalQueueIds, track.id];
    }
    this.persist();
  }

  addToQueue(track: Track): void {
    if (this.queueIds.length === 0) {
      this.playFromList([track], 0);
      return;
    }
    this.queueIds = [...this.queueIds, track.id];
    if (!this.originalQueueIds.includes(track.id)) {
      this.originalQueueIds = [...this.originalQueueIds, track.id];
    }
    this.persist();
  }

  removeFromQueue(index: number): void {
    if (index < 0 || index >= this.queueIds.length) return;
    const copy = [...this.queueIds];
    copy.splice(index, 1);
    this.queueIds = copy;

    if (index < this.currentIndex) {
      this.currentIndex--;
    } else if (index === this.currentIndex) {
      if (this.queueIds.length === 0) {
        this.currentIndex = -1;
        audioEngine.stopAndUnload();
      } else {
        this.currentIndex = Math.min(this.currentIndex, this.queueIds.length - 1);
        this.loadCurrentAndPlay();
      }
    }
    this.persist();
  }

  moveQueueItem(index: number, direction: -1 | 1): void {
    const target = index + direction;
    if (target < 0 || target >= this.queueIds.length) return;
    const copy = [...this.queueIds];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    this.queueIds = copy;

    if (this.currentIndex === index) {
      this.currentIndex = target;
    } else if (this.currentIndex === target) {
      this.currentIndex = index;
    }
    this.persist();
  }

  async jumpToQueueIndex(index: number): Promise<void> {
    if (index < 0 || index >= this.queueIds.length) return;
    this.currentIndex = index;
    await this.loadCurrentAndPlay();
  }

  setVolume(val: number): void {
    this.volume = val;
    audioEngine.setVolume(val);
    this.persist();
  }

  setCrossfade(sec: number): void {
    this.crossfadeSeconds = sec;
    audioEngine.setCrossfade(sec);
    this.persist();
  }

  selectEQPreset(presetName: string): void {
    const found = EQ_PRESETS.find((p) => p.name === presetName);
    if (!found) return;
    this.eqPresetName = found.name;
    this.eqGains = [...found.gains];
    audioEngine.setEQGains(this.eqGains);
    this.persist();
  }

  updateEQBand(bandIndex: number, gainDb: number): void {
    const next: [number, number, number, number, number] = [...this.eqGains];
    next[bandIndex] = gainDb;
    this.eqGains = next;
    this.eqPresetName = 'Custom';
    audioEngine.setEQGains(this.eqGains);
    this.persist();
  }

  setPlaybackSpeed(speed: number): void {
    this.playbackSpeed = speed;
    audioEngine.setPlaybackSpeed(speed);
    this.persist();
  }

  setPitchSemitones(semitones: number): void {
    this.pitchSemitones = semitones;
    audioEngine.setPitchSemitones(semitones);
    this.persist();
  }

  togglePreservePitch(): void {
    this.preservePitch = !this.preservePitch;
    audioEngine.setPreservePitch(this.preservePitch);
    this.persist();
  }

  resetSpeedAndPitch(): void {
    this.playbackSpeed = 1.0;
    this.pitchSemitones = 0;
    this.preservePitch = true;
    audioEngine.setPlaybackSpeed(1.0);
    audioEngine.setPitchSemitones(0);
    audioEngine.setPreservePitch(true);
    this.persist();
  }

  toggleKaraokeMode(): void {
    this.karaokeMode = !this.karaokeMode;
    audioEngine.setKaraokeMode(this.karaokeMode);
    this.persist();
  }

  cycleVisualizerMode(): void {
    const order: VisualizerMode[] = ['bars', 'wave', 'off'];
    const nextIdx = (order.indexOf(this.visualizerMode) + 1) % order.length;
    this.visualizerMode = order[nextIdx];
    this.persist();
  }

  setSleepTimer(mode: 'off' | '15m' | '30m' | '45m' | '60m' | 'eot'): void {
    this.clearSleepTimer();
    this.sleepTimerMode = mode;
    if (mode === 'off' || mode === 'eot') return;

    const minutesMap: Record<string, number> = {
      '15m': 15,
      '30m': 30,
      '45m': 45,
      '60m': 60
    };
    this.sleepRemainingSec = minutesMap[mode] * 60;

    this.sleepIntervalId = window.setInterval(() => {
      this.sleepRemainingSec--;
      if (this.sleepRemainingSec <= 0) {
        this.clearSleepTimer();
        audioEngine.pause();
        this.isPlaying = false;
      }
    }, 1000);
  }

  clearSleepTimer(): void {
    if (this.sleepIntervalId !== null) {
      window.clearInterval(this.sleepIntervalId);
      this.sleepIntervalId = null;
    }
    this.sleepTimerMode = 'off';
    this.sleepRemainingSec = 0;
  }
}

export const playerStore = new PlayerStore();
