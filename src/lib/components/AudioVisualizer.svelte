<script lang="ts">
  import { audioEngine } from '../audio/audioEngine';
  import { playerStore } from '../stores/playerStore.svelte';

  let canvasEl = $state<HTMLCanvasElement | null>(null);

  $effect(() => {
    const mode = playerStore.visualizerMode;
    const playing = playerStore.isPlaying;
    const theme = playerStore.albumColors;
    const canvas = canvasEl;

    if (!canvas || mode === 'off') return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let cachedFreqBuf: Uint8Array<ArrayBuffer> | null = null;
    let cachedWaveBuf: Uint8Array<ArrayBuffer> | null = null;

    const renderFrame = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      const analyser = playerStore.analyser;

      if (mode === 'bars') {
        const barCount = 40;
        const gap = 3;
        const barWidth = (width - gap * (barCount - 1)) / barCount;

        let dataBuffer: Uint8Array<ArrayBuffer> | null = null;
        let binCount = 0;

        if (playing && analyser) {
          binCount = analyser.frequencyBinCount;
          if (!cachedFreqBuf || cachedFreqBuf.length !== binCount) {
            cachedFreqBuf = new Uint8Array(new ArrayBuffer(binCount));
          }
          analyser.getByteFrequencyData(cachedFreqBuf);
          dataBuffer = cachedFreqBuf;
        } else if (playing) {
          binCount = audioEngine.getFrequencyBinCount();
          if (!cachedFreqBuf || cachedFreqBuf.length !== binCount) {
            cachedFreqBuf = new Uint8Array(new ArrayBuffer(binCount));
          }
          if (audioEngine.getFrequencyData(cachedFreqBuf)) {
            dataBuffer = cachedFreqBuf;
          }
        }

        const lightR = Math.min(255, theme.r + 75);
        const lightG = Math.min(255, theme.g + 75);
        const lightB = Math.min(255, theme.b + 75);

        const grad = ctx.createLinearGradient(0, height, 0, 0);
        grad.addColorStop(0, `rgba(${theme.r}, ${theme.g}, ${theme.b}, 0.85)`);
        grad.addColorStop(1, `rgba(${lightR}, ${lightG}, ${lightB}, 0.95)`);
        ctx.fillStyle = grad;

        for (let i = 0; i < barCount; i++) {
          const val =
            dataBuffer && binCount > 0
              ? dataBuffer[Math.floor((i * binCount * 0.72) / barCount)]
              : 8;
          const barHeight = Math.max(4, (val / 255) * (height - 6));
          const x = i * (barWidth + gap);
          const y = height - barHeight;

          ctx.beginPath();
          ctx.roundRect(x, y, barWidth, barHeight, 3);
          ctx.fill();
        }
      } else if (mode === 'wave') {
        let waveBuffer: Uint8Array<ArrayBuffer> | null = null;

        if (playing && analyser) {
          const size = analyser.fftSize;
          if (!cachedWaveBuf || cachedWaveBuf.length !== size) {
            cachedWaveBuf = new Uint8Array(new ArrayBuffer(size));
          }
          analyser.getByteTimeDomainData(cachedWaveBuf);
          waveBuffer = cachedWaveBuf;
        } else if (playing) {
          const binCount = audioEngine.getFrequencyBinCount();
          if (!cachedWaveBuf || cachedWaveBuf.length !== binCount) {
            cachedWaveBuf = new Uint8Array(new ArrayBuffer(binCount));
          }
          if (audioEngine.getWaveformData(cachedWaveBuf)) {
            waveBuffer = cachedWaveBuf;
          }
        }

        ctx.lineWidth = 2.5;
        ctx.strokeStyle = theme.accentHex;
        ctx.beginPath();

        const len = waveBuffer ? waveBuffer.length : 64;
        const sliceWidth = width / len;
        let x = 0;

        for (let i = 0; i < len; i++) {
          const v = waveBuffer ? waveBuffer[i] / 128.0 : 1.0;
          const y = (v * height) / 2;
          if (i === 0) {
            ctx.moveTo(x, y);
          } else {
            ctx.lineTo(x, y);
          }
          x += sliceWidth;
        }
        ctx.stroke();
      }

      if (playing) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  });
</script>

{#if playerStore.visualizerMode !== 'off'}
  <canvas
    bind:this={canvasEl}
    width={320}
    height={76}
    class="h-16 w-full pointer-events-none select-none"
  ></canvas>
{/if}