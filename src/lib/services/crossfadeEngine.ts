// src/lib/services/crossfadeEngine.ts
export interface EngineCallbacks {
  onTimeUpdate: (currentTime: number, duration: number) => void;
  onPlayStateChange: (isPlaying: boolean) => void;
  onNeedCrossfadeNext: () => void;
  onEnded: () => void;
}

interface AudioDeck {
  id: 'A' | 'B';
  audio: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  gain: GainNode;
  fadeTimer: ReturnType<typeof setInterval> | null;
}

export class CrossfadeAudioEngine {
  private ctx: AudioContext | null = null;
  private deckA: AudioDeck | null = null;
  private deckB: AudioDeck | null = null;
  private activeDeckId: 'A' | 'B' = 'A';

  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private eqFilters: BiquadFilterNode[] = [];
  private vocalSplitter: ChannelSplitterNode | null = null;
  private vocalMerger: ChannelMergerNode | null = null;
  private vocalInvertGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private wetVocalGain: GainNode | null = null;

  private callbacks: EngineCallbacks;
  private crossfadeDuration = 3;
  private crossfadeTriggeredForSrc = '';
  private playbackRate = 1;
  private preservesPitch = true;
  private vocalRemoverEnabled = false;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
  }

  private ensureContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    const eqInput = ctx.createGain();
    const freqs = [60, 230, 910, 3600, 14000];
    this.eqFilters = freqs.map((freq, idx) => {
      const filter = ctx.createBiquadFilter();
      filter.type = idx === 0 ? 'lowshelf' : idx === freqs.length - 1 ? 'highshelf' : 'peaking';
      filter.frequency.value = freq;
      filter.Q.value = 1.0;
      filter.gain.value = 0;
      return filter;
    });

    let chainNode: AudioNode = eqInput;
    for (const filter of this.eqFilters) {
      chainNode.connect(filter);
      chainNode = filter;
    }

    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 1;

    this.wetVocalGain = ctx.createGain();
    this.wetVocalGain.gain.value = 0;

    this.vocalSplitter = ctx.createChannelSplitter(2);
    this.vocalMerger = ctx.createChannelMerger(2);
    this.vocalInvertGain = ctx.createGain();
    this.vocalInvertGain.gain.value = -1;

    chainNode.connect(this.dryGain);
    chainNode.connect(this.vocalSplitter);

    this.vocalSplitter.connect(this.vocalMerger, 0, 0);
    this.vocalSplitter.connect(this.vocalInvertGain, 1);
    this.vocalInvertGain.connect(this.vocalMerger, 0, 0);
    this.vocalSplitter.connect(this.vocalMerger, 0, 1);
    this.vocalInvertGain.connect(this.vocalMerger, 0, 1);
    this.vocalMerger.connect(this.wetVocalGain);

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 1;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.82;

    this.dryGain.connect(this.masterGain);
    this.wetVocalGain.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(ctx.destination);

    this.deckA = this.createDeck('A', ctx, eqInput);
    this.deckB = this.createDeck('B', ctx, eqInput);
    this.applyVocalRemoverState();
  }

  private createDeck(id: 'A' | 'B', ctx: AudioContext, destination: AudioNode): AudioDeck {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';

    const source = ctx.createMediaElementSource(audio);
    const gain = ctx.createGain();
    gain.gain.value = id === 'A' ? 1 : 0;

    source.connect(gain);
    gain.connect(destination);

    const deck: AudioDeck = { id, audio, source, gain, fadeTimer: null };

    audio.addEventListener('timeupdate', () => {
      if (this.activeDeckId !== deck.id) return;
      const cur = audio.currentTime || 0;
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      this.callbacks.onTimeUpdate(cur, dur);

      if (
        this.crossfadeDuration > 0 &&
        dur > this.crossfadeDuration * 2.2 &&
        dur - cur <= this.crossfadeDuration &&
        this.crossfadeTriggeredForSrc !== audio.src &&
        !audio.paused
      ) {
        this.crossfadeTriggeredForSrc = audio.src;
        this.callbacks.onNeedCrossfadeNext();
      }
    });

    audio.addEventListener('play', () => {
      if (this.activeDeckId === deck.id) {
        this.callbacks.onPlayStateChange(true);
      }
    });

    audio.addEventListener('pause', () => {
      if (this.activeDeckId === deck.id) {
        this.callbacks.onPlayStateChange(false);
      }
    });

    audio.addEventListener('ended', () => {
      if (this.activeDeckId === deck.id && this.crossfadeTriggeredForSrc !== audio.src) {
        this.callbacks.onEnded();
      }
    });

    return deck;
  }

  private getActiveDeck(): AudioDeck {
    this.ensureContext();
    return this.activeDeckId === 'A' ? this.deckA! : this.deckB!;
  }

  private getInactiveDeck(): AudioDeck {
    this.ensureContext();
    return this.activeDeckId === 'A' ? this.deckB! : this.deckA!;
  }

  private clearDeckFade(deck: AudioDeck) {
    if (deck.fadeTimer) {
      clearInterval(deck.fadeTimer);
      deck.fadeTimer = null;
    }
  }

  private rampDeckGain(deck: AudioDeck, from: number, to: number, durationSec: number, onComplete?: () => void) {
    this.clearDeckFade(deck);

    if (!this.ctx || durationSec <= 0.05) {
      deck.gain.gain.value = to;
      onComplete?.();
      return;
    }

    const now = this.ctx.currentTime;
    try {
      deck.gain.gain.cancelScheduledValues(now);
      deck.gain.gain.setValueAtTime(Math.max(0.0001, from), now);
      deck.gain.gain.linearRampToValueAtTime(Math.max(0, to), now + durationSec);
    } catch {
      deck.gain.gain.value = to;
    }

    deck.fadeTimer = setInterval(() => {
      if (!this.ctx) return;
      if (this.ctx.currentTime >= now + durationSec) {
        this.clearDeckFade(deck);
        deck.gain.gain.value = to;
        onComplete?.();
      }
    }, 60);
  }

  public async loadAndPlay(url: string, options: { crossfade?: boolean; customFadeSec?: number; autoPlay?: boolean } = {}) {
    this.ensureContext();
    const shouldFade = Boolean(options.crossfade);
    const fadeSec = options.customFadeSec ?? this.crossfadeDuration;
    const autoPlay = options.autoPlay ?? true;

    const outgoing = this.getActiveDeck();
    const incoming = this.getInactiveDeck();

    this.clearDeckFade(outgoing);
    this.clearDeckFade(incoming);
    incoming.audio.pause();

    this.activeDeckId = incoming.id;
    this.crossfadeTriggeredForSrc = '';

    incoming.audio.src = url;
    incoming.audio.currentTime = 0;
    this.applyPlaybackRateToAudio(incoming.audio);

    const hasOutgoingPlaying = !outgoing.audio.paused && Boolean(outgoing.audio.src);

    if (shouldFade && hasOutgoingPlaying && fadeSec > 0) {
      const startOutGain = outgoing.gain.gain.value || 1;
      this.rampDeckGain(outgoing, startOutGain, 0, fadeSec, () => {
        outgoing.audio.pause();
        outgoing.audio.removeAttribute('src');
        outgoing.audio.load();
      });

      incoming.gain.gain.value = 0.001;
      if (autoPlay) {
        await incoming.audio.play();
        this.rampDeckGain(incoming, 0.001, 1, fadeSec);
      }
    } else {
      outgoing.gain.gain.value = 0;
      outgoing.audio.pause();
      outgoing.audio.removeAttribute('src');
      outgoing.audio.load();

      incoming.gain.gain.value = 1;
      if (autoPlay) {
        await incoming.audio.play();
      }
    }
  }

  public async play() {
    const deck = this.getActiveDeck();
    if (!deck.audio.src) return;
    await deck.audio.play();
  }

  public pause() {
    const deck = this.getActiveDeck();
    deck.audio.pause();
    const other = this.getInactiveDeck();
    this.clearDeckFade(other);
    other.audio.pause();
  }

  public seek(seconds: number) {
    const deck = this.getActiveDeck();
    if (!deck.audio.src) return;
    const dur = Number.isFinite(deck.audio.duration) ? deck.audio.duration : 0;
    const target = Math.max(0, Math.min(seconds, dur || seconds));
    deck.audio.currentTime = target;
    if (dur - target > this.crossfadeDuration + 0.5) {
      this.crossfadeTriggeredForSrc = '';
    }
    this.callbacks.onTimeUpdate(target, dur);
  }

  public setCrossfadeDuration(seconds: number) {
    this.crossfadeDuration = Math.max(0, Math.min(12, seconds));
  }

  public setMasterVolume(volume: number) {
    if (this.masterGain) {
      this.masterGain.gain.value = Math.max(0, Math.min(1, volume));
    }
  }

  public setPlaybackRate(rate: number, preservePitch = this.preservesPitch) {
    this.playbackRate = rate;
    this.preservesPitch = preservePitch;
    if (this.deckA) this.applyPlaybackRateToAudio(this.deckA.audio);
    if (this.deckB) this.applyPlaybackRateToAudio(this.deckB.audio);
  }

  private applyPlaybackRateToAudio(audio: HTMLAudioElement) {
    audio.playbackRate = this.playbackRate;
    const anyAudio = audio as HTMLAudioElement & {
      preservesPitch?: boolean;
      mozPreservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    anyAudio.preservesPitch = this.preservesPitch;
    anyAudio.mozPreservesPitch = this.preservesPitch;
    anyAudio.webkitPreservesPitch = this.preservesPitch;
  }

  public setEqGain(bandIndex: number, gainDb: number) {
    this.ensureContext();
    if (this.eqFilters[bandIndex]) {
      this.eqFilters[bandIndex].gain.value = gainDb;
    }
  }

  public setVocalRemover(enabled: boolean) {
    this.vocalRemoverEnabled = enabled;
    this.ensureContext();
    this.applyVocalRemoverState();
  }

  private applyVocalRemoverState() {
    if (!this.dryGain || !this.wetVocalGain) return;
    this.dryGain.gain.value = this.vocalRemoverEnabled ? 0 : 1;
    this.wetVocalGain.gain.value = this.vocalRemoverEnabled ? 1.15 : 0;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }
}