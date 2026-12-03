import type { EQPreset, Track } from '../types/music';

export const EQ_FREQUENCIES = [60, 230, 910, 3600, 14000] as const;
export const EQ_LABELS = ['60Hz', '230Hz', '910Hz', '3.6kHz', '14kHz'] as const;

export const EQ_PRESETS: EQPreset[] = [
  { name: 'Flat', gains: [0, 0, 0, 0, 0] },
  { name: 'Bass Boost', gains: [7, 5, 0, 1, 2] },
  { name: 'Vocal', gains: [-2, -1, 4, 5, 1] },
  { name: 'Pop', gains: [-1, 3, 5, 2, -1] },
  { name: 'Rock', gains: [5, 3, -2, 3, 5] }
];

const PITCH_SHIFTER_WORKLET_CODE = `
class GranularPitchProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'pitchRatio', defaultValue: 1.0, minValue: 0.5, maxValue: 2.0 }];
  }
  constructor() {
    super();
    this.bufSize = 4096;
    this.grainSize = 2048;
    this.buffers = [new Float32Array(this.bufSize), new Float32Array(this.bufSize)];
    this.writeIndex = 0;
    this.phase = 0;
  }
  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || !output || input.length === 0) return true;

    const ratioArr = parameters.pitchRatio;
    const ratio = ratioArr.length > 0 ? ratioArr[0] : 1.0;
    const numChannels = output.length;
    const blockLen = output[0].length;
    const step = (1.0 - ratio) / this.grainSize;

    for (let i = 0; i < blockLen; i++) {
      this.phase += step;
      this.phase -= Math.floor(this.phase);
      const phaseB = (this.phase + 0.5) - Math.floor(this.phase + 0.5);

      const delayA = this.phase * this.grainSize;
      const delayB = phaseB * this.grainSize;

      const winA = 0.5 - 0.5 * Math.cos(2.0 * Math.PI * this.phase);
      const winB = 0.5 - 0.5 * Math.cos(2.0 * Math.PI * phaseB);

      for (let ch = 0; ch < numChannels; ch++) {
        const inChan = input[ch] || input[0];
        const buf = this.buffers[ch % 2];
        buf[this.writeIndex] = inChan ? inChan[i] : 0;

        const readA = (this.writeIndex - delayA + this.bufSize) % this.bufSize;
        const idxA0 = Math.floor(readA);
        const fracA = readA - idxA0;
        const idxA1 = (idxA0 + 1) % this.bufSize;
        const sampleA = buf[idxA0] * (1 - fracA) + buf[idxA1] * fracA;

        const readB = (this.writeIndex - delayB + this.bufSize) % this.bufSize;
        const idxB0 = Math.floor(readB);
        const fracB = readB - idxB0;
        const idxB1 = (idxB0 + 1) % this.bufSize;
        const sampleB = buf[idxB0] * (1 - fracB) + buf[idxB1] * fracB;

        output[ch][i] = sampleA * winA + sampleB * winB;
      }

      this.writeIndex = (this.writeIndex + 1) % this.bufSize;
    }
    return true;
  }
}
registerProcessor('localify-pitch-shifter', GranularPitchProcessor);
`;

interface AudioCallbacks {
  onTimeUpdate: (currentTime: number, duration: number) => void;
  onTrackEnded: () => void;
  onPlayStateChange: (isPlaying: boolean) => void;
  onNextAction: () => void;
  onPrevAction: () => void;
}

class OfflineAudioEngine {
  private ctx: AudioContext | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;

  private dryRouteGain: GainNode | null = null;
  private karaokeRouteGain: GainNode | null = null;
  private vocalStageOut: GainNode | null = null;

  private pitchBypassGain: GainNode | null = null;
  private pitchWetGain: GainNode | null = null;
  private pitchWorkletNode: AudioWorkletNode | null = null;
  private workletReady = false;

  private primaryAudio: HTMLAudioElement;
  private fadingAudio: HTMLAudioElement | null = null;
  private primarySource: MediaElementAudioSourceNode | null = null;
  private primaryGain: GainNode | null = null;

  private activeAudioUrl: string | null = null;
  private activeMediaArtworkUrl: string | null = null;
  private crossfadeTriggeredForCurrent = false;
  private crossfadeSeconds = 0;
  private masterVolume = 1;
  private eqGains: [number, number, number, number, number] = [0, 0, 0, 0, 0];

  private playbackSpeed = 1.0;
  private pitchSemitones = 0;
  private preservePitch = true;
  private karaokeMode = false;

  private callbacks: AudioCallbacks | null = null;

  constructor() {
    this.primaryAudio = new Audio();
    this.primaryAudio.preload = 'auto';
    this.bindAudioEvents(this.primaryAudio);
  }

  public initCallbacks(cb: AudioCallbacks): void {
    this.callbacks = cb;
    this.setupMediaSessionHandlers();
  }

  private async ensureAudioGraph(): Promise<void> {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      return;
    }

    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioContextClass();

    this.primarySource = this.ctx.createMediaElementSource(this.primaryAudio);
    this.primaryGain = this.ctx.createGain();
    this.primaryGain.gain.value = 1;
    this.primarySource.connect(this.primaryGain);

    this.dryRouteGain = this.ctx.createGain();
    this.karaokeRouteGain = this.ctx.createGain();
    this.vocalStageOut = this.ctx.createGain();

    this.dryRouteGain.gain.value = this.karaokeMode ? 0 : 1;
    this.karaokeRouteGain.gain.value = this.karaokeMode ? 1 : 0;

    this.primaryGain.connect(this.dryRouteGain);
    this.dryRouteGain.connect(this.vocalStageOut);

    const splitter = this.ctx.createChannelSplitter(2);
    const merger = this.ctx.createChannelMerger(2);
    const leftDiff = this.ctx.createGain();
    const rightInvert = this.ctx.createGain();
    const diffSum = this.ctx.createGain();
    const bassMono = this.ctx.createGain();
    const bassFilter = this.ctx.createBiquadFilter();

    leftDiff.gain.value = 0.85;
    rightInvert.gain.value = -0.85;
    bassMono.gain.value = 0.55;
    bassFilter.type = 'lowpass';
    bassFilter.frequency.value = 140;
    bassFilter.Q.value = 0.7;

    this.primaryGain.connect(splitter);
    splitter.connect(leftDiff, 0);
    splitter.connect(rightInvert, 1);
    leftDiff.connect(diffSum);
    rightInvert.connect(diffSum);

    splitter.connect(bassMono, 0);
    splitter.connect(bassMono, 1);
    bassMono.connect(bassFilter);

    diffSum.connect(merger, 0, 0);
    diffSum.connect(merger, 0, 1);
    bassFilter.connect(merger, 0, 0);
    bassFilter.connect(merger, 0, 1);

    merger.connect(this.karaokeRouteGain);
    this.karaokeRouteGain.connect(this.vocalStageOut);

    this.pitchBypassGain = this.ctx.createGain();
    this.pitchWetGain = this.ctx.createGain();
    this.pitchBypassGain.gain.value = 1;
    this.pitchWetGain.gain.value = 0;

    this.eqNodes = EQ_FREQUENCIES.map((freq, index) => {
      const filter = this.ctx!.createBiquadFilter();
      if (index === 0) {
        filter.type = 'lowshelf';
      } else if (index === EQ_FREQUENCIES.length - 1) {
        filter.type = 'highshelf';
      } else {
        filter.type = 'peaking';
        filter.Q.value = 1.1;
      }
      filter.frequency.value = freq;
      filter.gain.value = this.eqGains[index];
      return filter;
    });

    this.vocalStageOut.connect(this.pitchBypassGain);
    this.pitchBypassGain.connect(this.eqNodes[0]);
    this.pitchWetGain.connect(this.eqNodes[0]);

    for (let i = 0; i < this.eqNodes.length - 1; i++) {
      this.eqNodes[i].connect(this.eqNodes[i + 1]);
    }

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.8;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.masterVolume;

    this.eqNodes[this.eqNodes.length - 1].connect(this.analyser);
    this.analyser.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    await this.initPitchWorklet();
    this.applyRateAndPitch();
  }

  private async initPitchWorklet(): Promise<void> {
    if (!this.ctx || !('audioWorklet' in this.ctx) || this.workletReady) return;
    try {
      const blob = new Blob([PITCH_SHIFTER_WORKLET_CODE], { type: 'application/javascript' });
      const workletUrl = URL.createObjectURL(blob);
      await this.ctx.audioWorklet.addModule(workletUrl);
      URL.revokeObjectURL(workletUrl);

      this.pitchWorkletNode = new AudioWorkletNode(this.ctx, 'localify-pitch-shifter', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2]
      });

      if (this.vocalStageOut && this.pitchWetGain) {
        this.vocalStageOut.connect(this.pitchWorkletNode);
        this.pitchWorkletNode.connect(this.pitchWetGain);
      }
      this.workletReady = true;
    } catch {
      this.workletReady = false;
    }
  }

  private applyRateAndPitch(): void {
    const pitchRatio = Math.pow(2, this.pitchSemitones / 12);

    if (this.workletReady && this.pitchWorkletNode && this.ctx && this.pitchBypassGain && this.pitchWetGain) {
      if ('preservesPitch' in this.primaryAudio) {
        this.primaryAudio.preservesPitch = this.preservePitch;
      }
      this.primaryAudio.playbackRate = this.playbackSpeed;

      const param = this.pitchWorkletNode.parameters.get('pitchRatio');
      const now = this.ctx.currentTime;
      if (param) {
        param.setValueAtTime(pitchRatio, now);
      }

      if (this.pitchSemitones === 0) {
        this.pitchBypassGain.gain.setTargetAtTime(1, now, 0.015);
        this.pitchWetGain.gain.setTargetAtTime(0, now, 0.015);
      } else {
        this.pitchBypassGain.gain.setTargetAtTime(0, now, 0.015);
        this.pitchWetGain.gain.setTargetAtTime(1, now, 0.015);
      }
    } else {
      if (this.pitchSemitones !== 0) {
        if ('preservesPitch' in this.primaryAudio) {
          this.primaryAudio.preservesPitch = false;
        }
        this.primaryAudio.playbackRate = Math.max(0.25, Math.min(3.0, this.playbackSpeed * pitchRatio));
      } else {
        if ('preservesPitch' in this.primaryAudio) {
          this.primaryAudio.preservesPitch = this.preservePitch;
        }
        this.primaryAudio.playbackRate = this.playbackSpeed;
      }
    }
  }

  private bindAudioEvents(audio: HTMLAudioElement): void {
    audio.addEventListener('timeupdate', () => {
      if (audio !== this.primaryAudio) return;
      const cur = audio.currentTime || 0;
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      this.callbacks?.onTimeUpdate(cur, dur);

      if ('mediaSession' in navigator && dur > 0 && cur <= dur) {
        try {
          navigator.mediaSession.setPositionState({
            duration: dur,
            playbackRate: audio.playbackRate,
            position: cur
          });
        } catch {
          // Ignore unsupported browser quirks
        }
      }

      if (
        this.crossfadeSeconds > 0 &&
        dur > this.crossfadeSeconds + 3 &&
        dur - cur <= this.crossfadeSeconds &&
        !this.crossfadeTriggeredForCurrent &&
        !audio.paused
      ) {
        this.crossfadeTriggeredForCurrent = true;
        this.callbacks?.onTrackEnded();
      }
    });

    audio.addEventListener('ended', () => {
      if (audio !== this.primaryAudio) return;
      if (!this.crossfadeTriggeredForCurrent) {
        this.callbacks?.onTrackEnded();
      }
    });

    audio.addEventListener('play', () => {
      if (audio === this.primaryAudio) {
        this.callbacks?.onPlayStateChange(true);
        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
      }
    });

    audio.addEventListener('pause', () => {
      if (audio === this.primaryAudio) {
        this.callbacks?.onPlayStateChange(false);
        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
      }
    });
  }

  public async loadTrack(track: Track, autoPlay = true, startTime = 0): Promise<void> {
    await this.ensureAudioGraph();
    this.crossfadeTriggeredForCurrent = false;

    if (this.crossfadeSeconds > 0 && !this.primaryAudio.paused && this.activeAudioUrl && autoPlay) {
      this.fadeOutOldUrl(this.activeAudioUrl, this.primaryAudio.currentTime);
      this.activeAudioUrl = null;
    } else if (this.activeAudioUrl) {
      URL.revokeObjectURL(this.activeAudioUrl);
      this.activeAudioUrl = null;
    }

    const nextUrl = URL.createObjectURL(track.audioBlob);
    this.activeAudioUrl = nextUrl;
    this.primaryAudio.src = nextUrl;
    this.primaryAudio.currentTime = startTime;
    this.applyRateAndPitch();

    this.updateMediaSessionMetadata(track);

    if (autoPlay) {
      if (this.ctx && this.primaryGain && this.crossfadeSeconds > 0) {
        const now = this.ctx.currentTime;
        this.primaryGain.gain.cancelScheduledValues(now);
        this.primaryGain.gain.setValueAtTime(0.05, now);
        this.primaryGain.gain.linearRampToValueAtTime(1, now + this.crossfadeSeconds);
      } else if (this.primaryGain && this.ctx) {
        this.primaryGain.gain.setValueAtTime(1, this.ctx.currentTime);
      }

      try {
        await this.primaryAudio.play();
      } catch {
        this.callbacks?.onPlayStateChange(false);
      }
    }
  }

  private fadeOutOldUrl(oldUrl: string, fromTime: number): void {
    if (this.fadingAudio) {
      this.fadingAudio.pause();
      this.fadingAudio.src = '';
      this.fadingAudio = null;
    }

    const ghost = new Audio(oldUrl);
    ghost.currentTime = fromTime;
    ghost.volume = this.masterVolume;
    ghost.playbackRate = this.primaryAudio.playbackRate;
    this.fadingAudio = ghost;

    ghost.play().catch(() => {
      URL.revokeObjectURL(oldUrl);
    });

    const steps = 20;
    const stepMs = (this.crossfadeSeconds * 1000) / steps;
    let currentStep = 0;

    const timer = window.setInterval(() => {
      currentStep++;
      const ratio = Math.max(0, 1 - currentStep / steps);
      ghost.volume = ratio * this.masterVolume;
      if (currentStep >= steps) {
        window.clearInterval(timer);
        ghost.pause();
        ghost.src = '';
        URL.revokeObjectURL(oldUrl);
        if (this.fadingAudio === ghost) {
          this.fadingAudio = null;
        }
      }
    }, stepMs);
  }

  public async play(): Promise<void> {
    await this.ensureAudioGraph();
    if (!this.primaryAudio.src) return;
    this.applyRateAndPitch();
    await this.primaryAudio.play();
  }

  public pause(): void {
    this.primaryAudio.pause();
  }

  public stopAndUnload(): void {
    this.crossfadeTriggeredForCurrent = false;
    this.primaryAudio.pause();
    this.primaryAudio.removeAttribute('src');
    this.primaryAudio.load();

    if (this.fadingAudio) {
      this.fadingAudio.pause();
      this.fadingAudio.src = '';
      this.fadingAudio = null;
    }
    if (this.activeAudioUrl) {
      URL.revokeObjectURL(this.activeAudioUrl);
      this.activeAudioUrl = null;
    }
    if (this.activeMediaArtworkUrl) {
      URL.revokeObjectURL(this.activeMediaArtworkUrl);
      this.activeMediaArtworkUrl = null;
    }
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
    }
    this.callbacks?.onPlayStateChange(false);
  }

  public seek(seconds: number): void {
    if (!Number.isFinite(seconds)) return;
    const dur = Number.isFinite(this.primaryAudio.duration) ? this.primaryAudio.duration : seconds;
    this.primaryAudio.currentTime = Math.max(0, Math.min(seconds, dur));
  }

  public setVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.masterVolume, this.ctx.currentTime);
    } else {
      this.primaryAudio.volume = this.masterVolume;
    }
  }

  public setEQGains(gains: [number, number, number, number, number]): void {
    this.eqGains = [...gains];
    if (this.ctx && this.eqNodes.length === 5) {
      gains.forEach((gainDb, i) => {
        const clamped = Math.max(-12, Math.min(12, gainDb));
        this.eqNodes[i].gain.setValueAtTime(clamped, this.ctx!.currentTime);
      });
    }
  }

  public setCrossfade(seconds: number): void {
    this.crossfadeSeconds = Math.max(0, Math.min(12, seconds));
  }

  public setPlaybackSpeed(speed: number): void {
    this.playbackSpeed = Math.max(0.5, Math.min(2.0, Number(speed.toFixed(2))));
    this.applyRateAndPitch();
  }

  public setPitchSemitones(semitones: number): void {
    this.pitchSemitones = Math.max(-6, Math.min(6, Math.round(semitones)));
    this.applyRateAndPitch();
  }

  public setPreservePitch(preserve: boolean): void {
    this.preservePitch = preserve;
    this.applyRateAndPitch();
  }

  public setKaraokeMode(enabled: boolean): void {
    this.karaokeMode = enabled;
    if (this.ctx && this.dryRouteGain && this.karaokeRouteGain) {
      const now = this.ctx.currentTime;
      this.dryRouteGain.gain.setTargetAtTime(enabled ? 0 : 1, now, 0.02);
      this.karaokeRouteGain.gain.setTargetAtTime(enabled ? 1 : 0, now, 0.02);
    }
  }

  public getFrequencyBinCount(): number {
    return this.analyser ? this.analyser.frequencyBinCount : 128;
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  public getWaveformData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteTimeDomainData(target);
    return true;
  }

  public updateMediaSessionMetadata(track: Track): void {
    if (!('mediaSession' in navigator)) return;

    if (this.activeMediaArtworkUrl) {
      URL.revokeObjectURL(this.activeMediaArtworkUrl);
      this.activeMediaArtworkUrl = null;
    }

    const artwork: MediaImage[] = [];
    if (track.coverBlob) {
      this.activeMediaArtworkUrl = URL.createObjectURL(track.coverBlob);
      artwork.push({
        src: this.activeMediaArtworkUrl,
        sizes: '300x300',
        type: 'image/webp'
      });
    }

    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album,
      artwork
    });
  }

  private setupMediaSessionHandlers(): void {
    if (!('mediaSession' in navigator)) return;

    navigator.mediaSession.setActionHandler('play', () => this.play());
    navigator.mediaSession.setActionHandler('pause', () => this.pause());
    navigator.mediaSession.setActionHandler('previoustrack', () => this.callbacks?.onPrevAction());
    navigator.mediaSession.setActionHandler('nexttrack', () => this.callbacks?.onNextAction());
    navigator.mediaSession.setActionHandler('seekto', (details) => {
      if (details.seekTime !== undefined) {
        this.seek(details.seekTime);
      }
    });
  }

  public destroy(): void {
    this.stopAndUnload();
    if (this.ctx) this.ctx.close();
  }
}

export const audioEngine = new OfflineAudioEngine();
