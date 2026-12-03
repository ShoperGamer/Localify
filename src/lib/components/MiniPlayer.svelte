<script lang="ts">
  import { playerStore } from '../stores/playerStore.svelte';
  import { libraryStore } from '../stores/libraryStore.svelte';
  import Icons from './Icons.svelte';

  let track = $derived(playerStore.currentTrack);
  let coverUrl = $derived(libraryStore.getCoverUrl(track));
  let progressPercent = $derived(
    playerStore.duration > 0 ? Math.min(100, (playerStore.currentTime / playerStore.duration) * 100) : 0
  );
</script>

{#if track}
  <div class="mx-2 mb-1.5 overflow-hidden rounded-xl bg-[#282828] shadow-xl">
    <div class="flex items-center gap-3 px-3 py-2">
      <!-- Clickable Area to Expand Full Now Playing -->
      <button
        type="button"
        onclick={() => (playerStore.isNowPlayingOpen = true)}
        class="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <div class="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-[#181818] flex items-center justify-center">
          {#if coverUrl}
            <img src={coverUrl} alt={track.title} class="h-full w-full object-cover" />
          {:else}
            <Icons name="music" size={20} className="text-neutral-400" />
          {/if}
        </div>
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-semibold text-white">{track.title}</p>
          <p class="truncate text-xs text-neutral-400">{track.artist}</p>
        </div>
      </button>

      <!-- Like Button -->
      <button
        type="button"
        aria-label="ถูกใจเพลง"
        onclick={() => libraryStore.toggleLike(track.id)}
        class="p-2 {track.isLiked ? 'text-[#1DB954]' : 'text-neutral-300'}"
      >
        <Icons name={track.isLiked ? 'heart' : 'heart-outline'} size={20} />
      </button>

      <!-- Play / Pause -->
      <button
        type="button"
        aria-label="เล่นหรือหยุดชั่วคราว"
        onclick={() => playerStore.togglePlay()}
        class="p-2 text-white"
      >
        <Icons name={playerStore.isPlaying ? 'pause' : 'play'} size={24} />
      </button>
    </div>

    <!-- Thin Spotify Progress Bar -->
    <div class="h-0.5 w-full bg-neutral-700">
      <div class="h-full bg-[#1DB954] transition-all duration-150" style="width: {progressPercent}%"></div>
    </div>
  </div>
{/if}
