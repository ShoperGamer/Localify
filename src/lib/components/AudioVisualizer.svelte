<!-- src/lib/components/AudioVisualizer.svelte -->
<script lang="ts">
  import { audioEngine } from '../audio/audioEngine';
  import { playerStore } from '../stores/playerStore.svelte';

  // ไม่ใช้ $state กับ element references
  let canvasEl: HTMLCanvasElement | null = null;

  $effect(() => {
    const mode = playerStore.visualizerMode;
    const playing = playerStore.isPlaying;
    const canvas = canvasEl;

    if (!canvas || mode === 'off') return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const binCount = audioEngine.getFrequencyBinCount();
    const dataBuffer = new Uint8Array(new ArrayBuffer(binCount));
    let rafId = 0;

    const renderFrame = () => {
      const width = canvas.width;
      const height = canvas.height;
      ctx.clearRect(0, 0, width, height);

      if (mode === 'bars') {
        const hasAudio = playing && audioEngine.getFrequencyData(dataBuffer);
        const barCount = 40;
        const gap = 3;
        const barWidth = (width - gap * (barCount - 1)) / barCount;

        const grad = ctx.createLinearGradient(0, height, 0, 0);
        grad.addColorStop(0, 'rgba(29, 185, 84, 0.85)');
        grad.addColorStop(1, 'rgba(110, 255, 160, 0.95)');
        ctx.fillStyle = grad;

        for (let i = 0; i < barCount; i++) {
          const val = hasAudio ? dataBuffer[Math.floor((i * binCount * 0.72) / barCount)] : 8;
          const barHeight = Math.max(4, (val / 255) * (height - 6));
          const x = i * (barWidth + gap);
          const y = height - barHeight;

          ctx.beginPath();
          ctx.roundRect(x, y, barWidth, barHeight, 3);
          ctx.fill();
        }
      } else if (mode === 'wave') {
        const hasAudio = playing && audioEngine.getWaveformData(dataBuffer);
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#1DB954';
        ctx.beginPath();

        const sliceWidth = width / dataBuffer.length;
        let x = 0;

        for (let i = 0; i < dataBuffer.length; i++) {
          const v = hasAudio ? dataBuffer[i] / 128.0 : 1.0;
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
