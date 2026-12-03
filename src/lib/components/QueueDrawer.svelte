<script lang="ts">
  import { playerStore } from '../stores/playerStore.svelte';
  import { libraryStore } from '../stores/libraryStore.svelte';
  import Icons from './Icons.svelte';
</script>

{#if playerStore.isQueueOpen}
  <div class="fixed inset-0 z-50 flex flex-col bg-[#121212] pt-[var(--safe-top)] pb-[var(--safe-bottom)]">
    <div class="flex items-center justify-between border-b border-neutral-800 px-4 py-4">
      <button
        type="button"
        onclick={() => (playerStore.isQueueOpen = false)}
        class="rounded-full p-2 text-neutral-300 hover:bg-[#282828]"
      >
        <Icons name="chevron-down" size={24} />
      </button>
      <h2 class="text-base font-bold">คิวเพลงกำลังเล่น ({playerStore.queueTracks.length})</h2>
      <div class="w-8"></div>
    </div>

    <div class="flex-1 overflow-y-auto px-4 py-3 space-y-2">
      {#if playerStore.queueTracks.length === 0}
        <p class="py-16 text-center text-sm text-neutral-400">ยังไม่มีเพลงในคิว</p>
      {:else}
        {#each playerStore.queueTracks as qTrack, idx}
          {@const isCurrent = idx === playerStore.currentIndex}
          <div
            class="flex items-center gap-3 rounded-xl px-3 py-2.5 {isCurrent
              ? 'bg-[#282828] border border-[#1DB954]/50'
              : 'bg-[#181818]'}"
          >
            <button
              type="button"
              onclick={() => playerStore.jumpToQueueIndex(idx)}
              class="min-w-0 flex-1 text-left"
            >
              <p class="truncate text-sm font-medium {isCurrent ? 'text-[#1DB954]' : 'text-white'}">
                {idx + 1}. {qTrack.title}
              </p>
              <p class="truncate text-xs text-neutral-400">{qTrack.artist}</p>
            </button>

            <div class="flex items-center gap-1">
              <button
                type="button"
                onclick={() => playerStore.moveQueueItem(idx, -1)}
                disabled={idx === 0}
                class="p-1.5 text-neutral-400 disabled:opacity-30 hover:text-white"
              >
                <Icons name="up" size={18} />
              </button>
              <button
                type="button"
                onclick={() => playerStore.moveQueueItem(idx, 1)}
                disabled={idx === playerStore.queueTracks.length - 1}
                class="p-1.5 text-neutral-400 disabled:opacity-30 hover:text-white"
              >
                <Icons name="down" size={18} />
              </button>
              <button
                type="button"
                onclick={() => playerStore.removeFromQueue(idx)}
                class="p-1.5 text-neutral-400 hover:text-red-400"
              >
                <Icons name="trash" size={17} />
              </button>
            </div>
          </div>
        {/each}
      {/if}
    </div>
  </div>
{/if}
