<script lang="ts">
  import { libraryStore } from '../stores/libraryStore.svelte';
  import { playerStore } from '../stores/playerStore.svelte';
  import type { Playlist, Track } from '../types/music';
  import Icons from './Icons.svelte';

  interface Props {
    playlist: Playlist;
    onBack: () => void;
  }

  let { playlist, onBack }: Props = $props();
  let isEditingName = $state(false);
  let draftName = $state('');
  let showAddPicker = $state(false);

  let currentPlaylist = $derived(libraryStore.playlists.find((p) => p.id === playlist.id) ?? playlist);

  let playlistTracks = $derived.by(() => {
    const map = new Map(libraryStore.tracks.map((t) => [t.id, t]));
    return currentPlaylist.trackIds.map((id) => map.get(id)).filter((t): t is Track => Boolean(t));
  });

  async function saveRename() {
    if (draftName.trim()) {
      await libraryStore.renamePlaylist(currentPlaylist.id, draftName);
    }
    isEditingName = false;
  }

  async function handleDeletePlaylist() {
    await libraryStore.deletePlaylist(currentPlaylist.id);
    onBack();
  }
</script>

<div class="space-y-4 pb-8">
  <div class="flex items-center justify-between">
    <button type="button" onclick={onBack} class="text-sm font-semibold text-neutral-300 hover:text-white">
      ← กลับสู่คลังเพลง
    </button>
    <button type="button" onclick={handleDeletePlaylist} class="text-xs font-semibold text-red-400">
      ลบเพลย์ลิสต์
    </button>
  </div>

  <!-- Header Banner -->
  <div class="rounded-2xl bg-gradient-to-br from-[#282828] to-[#181818] p-5 space-y-3">
    {#if isEditingName}
      <div class="flex gap-2">
        <input
          type="text"
          bind:value={draftName}
          class="flex-1 rounded-lg bg-[#121212] px-3 py-1.5 text-base font-bold text-white outline-none border border-[#1DB954]"
        />
        <button
          type="button"
          onclick={saveRename}
          class="rounded-lg bg-[#1DB954] px-3 py-1.5 text-xs font-bold text-black"
        >
          บันทึก
        </button>
      </div>
    {:else}
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-2xl font-extrabold text-white">{currentPlaylist.name}</h2>
          <p class="text-xs text-neutral-400">{playlistTracks.length} เพลงในเพลย์ลิสต์</p>
        </div>
        <button
          type="button"
          onclick={() => {
            draftName = currentPlaylist.name;
            isEditingName = true;
          }}
          class="rounded-lg bg-[#282828] px-3 py-1.5 text-xs text-neutral-200"
        >
          เปลี่ยนชื่อ
        </button>
      </div>
    {/if}

    <div class="flex gap-3 pt-2">
      <button
        type="button"
        disabled={playlistTracks.length === 0}
        onclick={() => playerStore.playFromList(playlistTracks, 0)}
        class="flex items-center gap-2 rounded-full bg-[#1DB954] px-5 py-2.5 text-sm font-bold text-black disabled:opacity-40"
      >
        <Icons name="play" size={18} /> เล่นทั้งหมด
      </button>
      <button
        type="button"
        onclick={() => (showAddPicker = !showAddPicker)}
        class="flex items-center gap-1.5 rounded-full bg-[#282828] px-4 py-2.5 text-xs font-semibold text-white"
      >
        <Icons name="plus" size={16} /> {showAddPicker ? 'ปิดหน้าเลือกเพลง' : 'เพิ่มเพลง'}
      </button>
    </div>
  </div>

  <!-- Picker to Add Songs -->
  {#if showAddPicker}
    <div class="rounded-xl bg-[#181818] p-3 border border-neutral-800 space-y-2 max-h-60 overflow-y-auto">
      <p class="text-xs font-bold text-[#1DB954]">แตะเพื่อเพิ่มเพลงลงใน "{currentPlaylist.name}"</p>
      {#each libraryStore.sortedTracks as candidate}
        {@const alreadyIn = currentPlaylist.trackIds.includes(candidate.id)}
        <div class="flex items-center justify-between rounded-lg bg-[#282828]/60 px-3 py-2">
          <div class="min-w-0 flex-1">
            <p class="truncate text-xs font-semibold text-white">{candidate.title}</p>
            <p class="truncate text-[11px] text-neutral-400">{candidate.artist}</p>
          </div>
          <button
            type="button"
            disabled={alreadyIn}
            onclick={() => libraryStore.addTrackToPlaylist(currentPlaylist.id, candidate.id)}
            class="rounded-full px-3 py-1 text-xs font-bold {alreadyIn
              ? 'bg-neutral-700 text-neutral-400'
              : 'bg-[#1DB954] text-black'}"
          >
            {alreadyIn ? 'อยู่ในลิสต์แล้ว' : '+ เพิ่ม'}
          </button>
        </div>
      {/each}
    </div>
  {/if}

  <!-- Playlist Track Items -->
  <div class="space-y-1.5">
    {#if playlistTracks.length === 0}
      <p class="py-10 text-center text-sm text-neutral-400">ยังไม่มีเพลงในเพลย์ลิสต์นี้ กดปุ่ม "เพิ่มเพลง" ด้านบนได้เลย</p>
    {:else}
      {#each playlistTracks as t, idx}
        <div class="flex items-center gap-3 rounded-xl bg-[#181818] px-3 py-2.5">
          <button
            type="button"
            onclick={() => playerStore.playFromList(playlistTracks, idx)}
            class="min-w-0 flex-1 text-left"
          >
            <p class="truncate text-sm font-semibold text-white">{t.title}</p>
            <p class="truncate text-xs text-neutral-400">{t.artist} • {t.album}</p>
          </button>
          <button
            type="button"
            onclick={() => libraryStore.removeTrackFromPlaylist(currentPlaylist.id, t.id)}
            class="p-2 text-neutral-400 hover:text-red-400"
          >
            <Icons name="trash" size={17} />
          </button>
        </div>
      {/each}
    {/if}
  </div>
</div>
