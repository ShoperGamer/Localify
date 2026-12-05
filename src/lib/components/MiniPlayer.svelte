<!-- src/lib/components/MiniPlayer.svelte -->
<script lang="ts">
  import { playerStore } from '../stores/playerStore.svelte';
  import { libraryStore } from '../stores/libraryStore.svelte';
  import { horizontalSwipe } from '../actions/horizontalSwipe';
  import Icons from './Icons.svelte';

  let dragOffsetX = $state(0);

  const track = $derived(playerStore.currentTrack);
  const coverUrl = $derived(track ? libraryStore.getCoverUrl(track) : null);
  const progressPercent = $derived(
    playerStore.duration > 0 ? Math.min(100, (playerStore.currentTime / playerStore.duration) * 100) : 0
  );
</script>

{#if track}
  <div class="relative mx-2.5 mb-2 overflow-hidden rounded-2xl border border-white/10 shadow-xl">
    <!-- สัญลักษณ์พื้นหลังเมื่อปัดนิ้วซ้าย/ขวา -->
    {#if Math.abs(dragOffsetX) > 10}
      <div class="pointer-events-none absolute inset-0 flex items-center justify-between px-5 text-xs font-bold text-white/80">
        <span class="flex items-center gap-1 {dragOffsetX > 25 ? 'opacity-100 scale-105' : 'opacity-40'} transition">
          <svg viewBox="0 0 24 24" class="h-4 w-4 fill-current"><path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" /></svg>
          เพลงก่อนหน้า
        </span>
        <span class="flex items-center gap-1 {dragOffsetX < -25 ? 'opacity-100 scale-105' : 'opacity-40'} transition">
          เพลงถัดไป
          <svg viewBox="0 0 24 24" class="h-4 w-4 fill-current"><path d="m6 18 8.5-6L6 6v12zM16 6v12h2V6h-2z" /></svg>
        </span>
      </div>
    {/if}

    <div
      role="button"
      tabindex="0"
      use:horizontalSwipe={{
        threshold: 60,
        onDrag: (offset) => (dragOffsetX = offset),
        onSwipeLeft: () => playerStore.next(),
        onSwipeRight: () => playerStore.prev()
      }}
      onclick={() => (playerStore.isNowPlayingOpen = true)}
      onkeydown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') playerStore.isNowPlayingOpen = true;
      }}
      style="background: {playerStore.albumColors.miniPlayerBg}; transform: translateX({dragOffsetX}px);"
      class="relative flex touch-pan-y select-none items-center gap-3 px-3 py-2.5 {dragOffsetX === 0 ? 'transition-transform duration-200 ease-out' : ''}"
    >
      <div class="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-[#282828] flex items-center justify-center shadow-md">
        {#if coverUrl}
          <img src={coverUrl} alt={track.title} class="h-full w-full object-cover pointer-events-none" />
        {:else}
          <Icons name="music" size={20} className="text-neutral-400" />
        {/if}
      </div>

      <div class="min-w-0 flex-1">
        <p class="truncate text-xs font-extrabold text-white">{track.title}</p>
        <p class="truncate text-[11px] text-neutral-300/80">{track.artist || 'ไม่ทราบศิลปิน'}</p>
      </div>

      <div class="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          data-no-swipe="true"
          aria-label={playerStore.isPlaying ? 'หยุดชั่วคราว' : 'เล่นเพลง'}
          onclick={(e) => {
            e.stopPropagation();
            playerStore.togglePlay();
          }}
          class="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black active:scale-90 transition"
        >
          {#if playerStore.isPlaying}
            <svg viewBox="0 0 24 24" class="h-4 w-4 fill-current"><path d="M6 5h4v14H6zm8 0h4v14h-4z" /></svg>
          {:else}
            <svg viewBox="0 0 24 24" class="h-4 w-4 fill-current translate-x-[1px]"><path d="M8 5v14l11-7z" /></svg>
          {/if}
        </button>
      </div>

      <!-- แถบ Progress ด้านล่างสุดของ MiniPlayer -->
      <div class="pointer-events-none absolute right-2 bottom-0 left-2 h-[2.5px] overflow-hidden rounded-full bg-white/15">
        <div
          class="h-full rounded-full transition-[width] duration-200"
          style="width: {progressPercent}%; background-color: {playerStore.albumColors.accentHex};"
        ></div>
      </div>
    </div>
  </div>
{/if}