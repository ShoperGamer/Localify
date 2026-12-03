<script lang="ts">
  import { playerStore } from '../stores/playerStore.svelte';
  import type { LyricLine } from '../types/music';

  let containerEl = $state<HTMLDivElement | null>(null);

  function parseLrc(raw: string | null | undefined): LyricLine[] {
    if (!raw) return [];
    const lines = raw.split(/\r?\n/);
    const parsed: LyricLine[] = [];
    const timeRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

    for (const line of lines) {
      const matches = [...line.matchAll(timeRegex)];
      if (matches.length === 0) continue;
      const text = line.replace(timeRegex, '').trim();
      for (const m of matches) {
        const min = parseInt(m[1], 10);
        const sec = parseInt(m[2], 10);
        const frac = m[3] ? parseInt(m[3].padEnd(3, '0'), 10) / 1000 : 0;
        parsed.push({
          time: min * 60 + sec + frac,
          text: text || '♪'
        });
      }
    }
    return parsed.sort((a, b) => a.time - b.time);
  }

  let parsedLyrics = $derived(parseLrc(playerStore.currentTrack?.lrcContent));

  let activeLineIndex = $derived.by(() => {
    const t = playerStore.currentTime;
    let active = -1;
    for (let i = 0; i < parsedLyrics.length; i++) {
      if (t >= parsedLyrics[i].time) {
        active = i;
      } else {
        break;
      }
    }
    return active;
  });

  $effect(() => {
    if (activeLineIndex >= 0 && containerEl) {
      const target = containerEl.querySelector(`[data-lyric-idx="${activeLineIndex}"]`) as HTMLElement | null;
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  });
</script>

<div
  bind:this={containerEl}
  class="h-full w-full overflow-y-auto rounded-2xl bg-[#181818]/95 px-6 py-8 text-center"
>
  {#if parsedLyrics.length === 0}
    <div class="flex h-full flex-col items-center justify-center gap-3 text-neutral-400">
      <p class="text-base font-medium text-white">ยังไม่มีเนื้อเพลงซิงก์ (.lrc) สำหรับเพลงนี้</p>
      <p class="max-w-xs text-xs text-neutral-400">
        คุณสามารถนำเข้าไฟล์ <code class="text-[#1DB954]">.lrc</code> ที่มีชื่อตรงกับไฟล์เพลงผ่านปุ่มนำเข้าเพลง ระบบจะจับคู่เนื้อเพลงให้อัตโนมัติ
      </p>
    </div>
  {:else}
    <div class="space-y-5 py-16">
      {#each parsedLyrics as line, idx}
        <button
          type="button"
          data-lyric-idx={idx}
          onclick={() => playerStore.seek(line.time)}
          class="block w-full transition-all duration-200 {idx === activeLineIndex
            ? 'scale-105 text-xl font-bold text-[#1DB954]'
            : 'text-base font-medium text-neutral-400 hover:text-white'}"
        >
          {line.text}
        </button>
      {/each}
    </div>
  {/if}
</div>
