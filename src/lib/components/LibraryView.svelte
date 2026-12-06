<!-- src/lib/components/LibraryView.svelte -->
<script lang="ts">
  import { libraryStore } from '../stores/libraryStore.svelte';
  import { playerStore } from '../stores/playerStore.svelte';
  import type { LibrarySection, Playlist, SortKey, Track } from '../types/music';
  import Icons from './Icons.svelte';
  import PlaylistDetail from './PlaylistDetail.svelte';

  let activeSection = $state<LibrarySection>('songs');
  let selectedPlaylist = $state<Playlist | null>(null);
  let activeSmartKey = $state<'mostPlayed' | 'recentlyPlayed' | 'addedThisWeek'>('mostPlayed');
  let newPlaylistName = $state('');
  let actionTrackMenuId = $state<string | null>(null);

  let isSelectMode = $state(false);
  let selectedTrackIds = $state<string[]>([]);

  function formatDuration(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  async function handleCreatePlaylist() {
    const created = await libraryStore.createPlaylist(
      newPlaylistName || `เพลย์ลิสต์ #${libraryStore.playlists.length + 1}`
    );
    newPlaylistName = '';
    selectedPlaylist = created;
  }

  function handleShufflePlayPlaylist(e: MouseEvent, playlistId: string) {
    e.stopPropagation();
    const shuffled = libraryStore.getShuffledPlaylistTracks(playlistId);
    if (shuffled.length === 0) return;
    if (!playerStore.isShuffle) {
      playerStore.toggleShuffle();
    }
    playerStore.playFromList(shuffled, 0);
  }

  function handleShufflePlayList(list: Track[]) {
    if (list.length === 0) return;
    const shuffled = [...list];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    if (!playerStore.isShuffle) {
      playerStore.toggleShuffle();
    }
    playerStore.playFromList(shuffled, 0);
  }

  function toggleTrackSelection(trackId: string) {
    if (selectedTrackIds.includes(trackId)) {
      selectedTrackIds = selectedTrackIds.filter((id) => id !== trackId);
    } else {
      selectedTrackIds = [...selectedTrackIds, trackId];
    }
  }

  function toggleSelectAll(list: Track[]) {
    if (selectedTrackIds.length === list.length) {
      selectedTrackIds = [];
    } else {
      selectedTrackIds = list.map((t) => t.id);
    }
  }

  function exitSelectMode() {
    isSelectMode = false;
    selectedTrackIds = [];
  }

  function deleteSelectedTracks() {
    if (selectedTrackIds.length === 0) return;
    libraryStore.requestDeleteMultiple(selectedTrackIds);
    exitSelectMode();
  }

  let smartTracks = $derived.by(() => {
    if (activeSmartKey === 'mostPlayed') return libraryStore.mostPlayedTracks;
    if (activeSmartKey === 'recentlyPlayed') return libraryStore.recentlyPlayedTracks;
    return libraryStore.addedThisWeekTracks;
  });
</script>

{#if selectedPlaylist}
  <PlaylistDetail playlist={selectedPlaylist} onBack={() => (selectedPlaylist = null)} />
{:else}
  <div class="space-y-4 pb-8">
    <!-- Filter Pills -->
    <div class="flex gap-2 overflow-x-auto pb-1">
      {#each [
        { id: 'songs', label: `เพลง (${libraryStore.tracks.length})` },
        { id: 'smart', label: '✨ อัจฉริยะ' },
        { id: 'liked', label: `ถูกใจ (${libraryStore.likedTracks.length})` },
        { id: 'playlists', label: `เพลย์ลิสต์ (${libraryStore.playlists.length})` },
        { id: 'artists', label: 'ศิลปิน' },
        { id: 'albums', label: 'อัลบั้ม' }
      ] as tab}
        <button
          type="button"
          onclick={() => {
            activeSection = tab.id as LibrarySection;
            exitSelectMode();
          }}
          class="shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition {activeSection === tab.id
            ? 'bg-[#1DB954] text-black'
            : 'bg-[#282828] text-neutral-200'}"
        >
          {tab.label}
        </button>
      {/each}
    </div>

    {#if activeSection === 'smart'}
      <div class="grid grid-cols-3 gap-2">
        {#each [
          {
            key: 'mostPlayed',
            title: 'ฟังบ่อยที่สุด',
            sub: `${libraryStore.mostPlayedTracks.length} เพลง`
          },
          {
            key: 'recentlyPlayed',
            title: 'เพิ่งเล่นล่าสุด',
            sub: `${libraryStore.recentlyPlayedTracks.length} เพลง`
          },
          {
            key: 'addedThisWeek',
            title: 'เพิ่มสัปดาห์นี้',
            sub: `${libraryStore.addedThisWeekTracks.length} เพลง`
          }
        ] as card}
          <button
            type="button"
            onclick={() => (activeSmartKey = card.key as 'mostPlayed' | 'recentlyPlayed' | 'addedThisWeek')}
            class="rounded-2xl p-3 text-left transition border {activeSmartKey === card.key
              ? 'bg-[#1DB954]/15 border-[#1DB954] text-white'
              : 'bg-[#181818] border-neutral-800 text-neutral-300'}"
          >
            <Icons name="sparkles" size={18} className="text-[#1DB954] mb-1.5" />
            <p class="truncate text-xs font-extrabold">{card.title}</p>
            <p class="text-[11px] text-neutral-400">{card.sub}</p>
          </button>
        {/each}
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        <p class="text-xs font-semibold text-neutral-400">
          {activeSmartKey === 'mostPlayed'
            ? 'จัดอันดับจากจำนวนครั้งที่เปิดฟังจริง'
            : activeSmartKey === 'recentlyPlayed'
              ? 'เรียงจากเพลงที่เพิ่งเปิดฟังล่าสุด'
              : 'เพลงที่นำเข้าภายใน 7 วันที่ผ่านมา'}
        </p>
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            disabled={smartTracks.length === 0}
            onclick={() => handleShufflePlayList(smartTracks)}
            class="flex items-center gap-1 rounded-full bg-[#282828] px-3 py-1.5 text-xs font-bold text-[#1DB954] hover:bg-neutral-700 disabled:opacity-40"
          >
            <Icons name="shuffle" size={14} />
            <span>สุ่มเล่น</span>
          </button>
          <button
            type="button"
            disabled={smartTracks.length === 0}
            onclick={() => playerStore.playFromList(smartTracks, 0)}
            class="rounded-full bg-[#1DB954] px-4 py-1.5 text-xs font-bold text-black disabled:opacity-40"
          >
            เล่นทั้งหมด
          </button>
        </div>
      </div>

      {#if smartTracks.length === 0}
        <p class="py-12 text-center text-sm text-neutral-400">
          ยังไม่มีข้อมูลในหมวดนี้ ลองเปิดฟังเพลงเพื่อให้ระบบจัดอันดับอัตโนมัติได้เลย
        </p>
      {:else}
        <div class="space-y-2">
          {#each smartTracks as track, idx}
            {@const cover = libraryStore.getCoverUrl(track)}
            <div class="flex items-center gap-2 rounded-xl bg-[#181818] p-2.5 hover:bg-[#282828]">
              <button
                type="button"
                onclick={() => playerStore.playFromList(smartTracks, idx)}
                class="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                <span class="w-5 text-center text-xs font-bold text-[#1DB954]">{idx + 1}</span>
                <div class="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-[#282828] flex items-center justify-center">
                  {#if cover}
                    <img src={cover} alt={track.title} class="h-full w-full object-cover" />
                  {:else}
                    <Icons name="music" size={18} className="text-neutral-500" />
                  {/if}
                </div>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-semibold text-white">{track.title}</p>
                  <p class="truncate text-xs text-neutral-400">
                    {track.artist} • ฟังแล้ว {track.playCount ?? 0} ครั้ง
                  </p>
                </div>
              </button>
              <button
                type="button"
                title="ลบเพลงนี้"
                onclick={() => libraryStore.requestDeleteTrack(track)}
                class="rounded-lg p-2 text-neutral-400 hover:bg-red-500/15 hover:text-red-400"
              >
                <Icons name="trash" size={17} />
              </button>
            </div>
          {/each}
        </div>
      {/if}
    {:else if activeSection === 'songs' || activeSection === 'liked'}
      {@const displayList = activeSection === 'liked' ? libraryStore.likedTracks : libraryStore.sortedTracks}

      <!-- Sort & Bulk Delete Toolbar -->
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="text-xs text-neutral-400">เรียงตาม:</span>
          <select
            value={libraryStore.sortKey}
            onchange={(e) => (libraryStore.sortKey = (e.currentTarget as HTMLSelectElement).value as SortKey)}
            class="rounded-lg bg-[#282828] px-2.5 py-1.5 text-xs font-semibold text-white outline-none"
          >
            <option value="dateAdded">วันที่เพิ่มล่าสุด</option>
            <option value="playCount">ฟังบ่อยที่สุด</option>
            <option value="title">ชื่อเพลง (ก-ฮ, A-Z)</option>
            <option value="artist">ศิลปิน</option>
            <option value="duration">ความยาวเพลง</option>
          </select>
        </div>

        {#if displayList.length > 0}
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              onclick={() => {
                if (isSelectMode) exitSelectMode();
                else isSelectMode = true;
              }}
              class="rounded-lg px-3 py-1.5 text-xs font-bold transition {isSelectMode
                ? 'bg-[#1DB954] text-black'
                : 'bg-[#282828] text-neutral-200 hover:bg-neutral-700'}"
            >
              {isSelectMode ? 'ยกเลิกการเลือก' : 'เลือกหลายเพลง'}
            </button>

            {#if activeSection === 'songs' && !isSelectMode}
              <button
                type="button"
                onclick={() => libraryStore.requestClearAllTracks()}
                class="flex items-center gap-1 rounded-lg bg-red-950/60 px-3 py-1.5 text-xs font-bold text-red-300 hover:bg-red-900/70"
              >
                <Icons name="trash" size={14} /> ล้างทั้งหมด
              </button>
            {/if}
          </div>
        {/if}
      </div>

      <!-- Multi-Select Action Bar -->
      {#if isSelectMode && displayList.length > 0}
        <div class="sticky top-0 z-10 flex items-center justify-between rounded-xl bg-[#242424] px-3.5 py-2.5 border border-neutral-700 shadow-lg">
          <button
            type="button"
            onclick={() => toggleSelectAll(displayList)}
            class="text-xs font-bold text-[#1DB954]"
          >
            {selectedTrackIds.length === displayList.length ? 'ยกเลิกทั้งหมด' : `เลือกทั้งหมด (${displayList.length})`}
          </button>

          <button
            type="button"
            disabled={selectedTrackIds.length === 0}
            onclick={deleteSelectedTracks}
            class="flex items-center gap-1.5 rounded-full bg-red-500 px-4 py-1.5 text-xs font-bold text-white disabled:opacity-40"
          >
            <Icons name="trash" size={14} /> ลบที่เลือก ({selectedTrackIds.length})
          </button>
        </div>
      {/if}

      {#if displayList.length === 0}
        <p class="py-14 text-center text-sm text-neutral-400">ยังไม่มีรายการเพลงในหมวดหมู่นี้</p>
      {:else}
        <div class="space-y-2">
          {#each displayList as track, idx}
            {@const cover = libraryStore.getCoverUrl(track)}
            {@const isCurrent = playerStore.currentTrack?.id === track.id}
            {@const isChecked = selectedTrackIds.includes(track.id)}
            <div
              class="rounded-xl p-2.5 transition {isSelectMode && isChecked
                ? 'bg-[#282828] border border-red-400/50'
                : 'bg-[#181818] hover:bg-[#282828]/80'}"
            >
              <div class="flex items-center gap-2.5">
                {#if isSelectMode}
                  <button
                    type="button"
                    onclick={() => toggleTrackSelection(track.id)}
                    class="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <div
                      class="flex h-5 w-5 shrink-0 items-center justify-center rounded border text-xs font-black {isChecked
                        ? 'bg-red-500 border-red-500 text-white'
                        : 'border-neutral-500 bg-transparent text-transparent'}"
                    >
                      ✓
                    </div>
                    <div class="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-[#282828] flex items-center justify-center">
                      {#if cover}
                        <img src={cover} alt={track.title} class="h-full w-full object-cover" />
                      {:else}
                        <Icons name="music" size={18} className="text-neutral-500" />
                      {/if}
                    </div>
                    <div class="min-w-0 flex-1">
                      <p class="truncate text-sm font-semibold text-white">{track.title}</p>
                      <p class="truncate text-xs text-neutral-400">
                        {track.artist} • {formatDuration(track.duration)}
                      </p>
                    </div>
                  </button>
                {:else}
                  <button
                    type="button"
                    onclick={() => playerStore.playFromList(displayList, idx)}
                    class="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <div class="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#282828] flex items-center justify-center">
                      {#if cover}
                        <img src={cover} alt={track.title} class="h-full w-full object-cover" />
                      {:else}
                        <Icons name="music" size={20} className="text-neutral-500" />
                      {/if}
                    </div>
                    <div class="min-w-0 flex-1">
                      <p class="truncate text-sm font-semibold {isCurrent ? 'text-[#1DB954]' : 'text-white'}">
                        {track.title}
                      </p>
                      <p class="flex items-center gap-1 truncate text-xs text-neutral-400">
                        <span class="truncate">{track.artist} • {formatDuration(track.duration)}</span>
                        {#if (track.playCount ?? 0) > 0}
                          <span class="inline-flex shrink-0 items-center gap-0.5 text-[#1DB954]">
                            • <Icons name="play" size={11} /> {track.playCount}
                          </span>
                        {/if}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    title="ถูกใจ"
                    onclick={() => libraryStore.toggleLike(track.id)}
                    class="p-1.5 {track.isLiked ? 'text-[#1DB954]' : 'text-neutral-400'}"
                  >
                    <Icons name={track.isLiked ? 'heart' : 'heart-outline'} size={18} />
                  </button>

                  <button
                    type="button"
                    title="ลบเพลงนี้ออก"
                    onclick={() => libraryStore.requestDeleteTrack(track)}
                    class="rounded-lg p-1.5 text-neutral-400 hover:bg-red-500/15 hover:text-red-400"
                  >
                    <Icons name="trash" size={17} />
                  </button>

                  <button
                    type="button"
                    title="ตัวเลือกเพิ่มเติม"
                    onclick={() => (actionTrackMenuId = actionTrackMenuId === track.id ? null : track.id)}
                    class="rounded-lg bg-[#282828] px-2 py-1 text-xs font-bold text-neutral-300"
                  >
                    •••
                  </button>
                {/if}
              </div>

              {#if !isSelectMode && actionTrackMenuId === track.id}
                <div class="mt-2.5 flex flex-wrap gap-2 border-t border-neutral-800 pt-2.5">
                  <button
                    type="button"
                    onclick={() => {
                      playerStore.playNextInQueue(track);
                      actionTrackMenuId = null;
                    }}
                    class="rounded-lg bg-[#282828] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    เล่นเป็นเพลงถัดไป
                  </button>
                  <button
                    type="button"
                    onclick={() => {
                      playerStore.addToQueue(track);
                      actionTrackMenuId = null;
                    }}
                    class="rounded-lg bg-[#282828] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    เพิ่มลงท้ายคิว
                  </button>
                  <button
                    type="button"
                    onclick={() => {
                      libraryStore.openMetadataEditor(track);
                      actionTrackMenuId = null;
                    }}
                    class="rounded-lg bg-[#1DB954]/20 px-3 py-1.5 text-xs font-semibold text-[#1DB954]"
                  >
                    แก้ไขข้อมูล / ปก
                  </button>
                  <button
                    type="button"
                    onclick={() => {
                      libraryStore.requestDeleteTrack(track);
                      actionTrackMenuId = null;
                    }}
                    class="rounded-lg bg-red-950/60 px-3 py-1.5 text-xs font-semibold text-red-300"
                  >
                    ลบเพลงออก
                  </button>
                </div>
              {/if}
            </div>
          {/each}
        </div>
      {/if}
    {:else if activeSection === 'playlists'}
      <div class="flex gap-2">
        <input
          type="text"
          placeholder="ตั้งชื่อเพลย์ลิสต์ใหม่..."
          bind:value={newPlaylistName}
          class="flex-1 rounded-xl bg-[#181818] px-3.5 py-2.5 text-sm text-white outline-none border border-neutral-800 focus:border-[#1DB954]"
        />
        <button
          type="button"
          onclick={handleCreatePlaylist}
          class="rounded-xl bg-[#1DB954] px-4 py-2.5 text-xs font-bold text-black"
        >
          + สร้าง
        </button>
      </div>

      <div class="grid grid-cols-2 gap-3 pt-2">
        {#each libraryStore.playlists as pl}
          {@const plTracks = libraryStore.getPlaylistTracks(pl.id)}
          <div
            role="button"
            tabindex="0"
            onclick={() => (selectedPlaylist = pl)}
            onkeydown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                selectedPlaylist = pl;
              }
            }}
            class="cursor-pointer rounded-2xl bg-[#181818] p-4 text-left hover:bg-[#282828] transition"
          >
            <div class="mb-3 flex items-center justify-between gap-2">
              <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-[#282828] text-[#1DB954]">
                <Icons name="music" size={24} />
              </div>
              {#if plTracks.length > 0}
                <button
                  type="button"
                  title="สุ่มเล่นเพลย์ลิสต์นี้"
                  aria-label="สุ่มเล่นเพลย์ลิสต์ {pl.name}"
                  onclick={(e) => handleShufflePlayPlaylist(e, pl.id)}
                  class="flex h-9 w-9 items-center justify-center rounded-full bg-[#1DB954] text-black shadow hover:scale-105 active:scale-95 transition"
                >
                  <Icons name="shuffle" size={16} />
                </button>
              {/if}
            </div>
            <p class="truncate text-sm font-bold text-white">{pl.name}</p>
            <p class="text-xs text-neutral-400">{plTracks.length} เพลง</p>
          </div>
        {/each}
      </div>
    {:else if activeSection === 'artists'}
      <div class="space-y-2">
        {#each libraryStore.artistsGroup as group}
          <button
            type="button"
            onclick={() => playerStore.playFromList(group.tracks, 0)}
            class="flex w-full items-center justify-between rounded-xl bg-[#181818] px-4 py-3 text-left hover:bg-[#282828]"
          >
            <div>
              <p class="text-sm font-bold text-white">{group.name}</p>
              <p class="text-xs text-neutral-400">{group.tracks.length} เพลง</p>
            </div>
            <Icons name="play" size={20} className="text-[#1DB954]" />
          </button>
        {/each}
      </div>
    {:else if activeSection === 'albums'}
      <div class="grid grid-cols-2 gap-3">
        {#each libraryStore.albumsGroup as album}
          {@const cover = libraryStore.getCoverUrl(album.tracks[0])}
          <button
            type="button"
            onclick={() => playerStore.playFromList(album.tracks, 0)}
            class="rounded-2xl bg-[#181818] p-3 text-left hover:bg-[#282828]"
          >
            <div class="aspect-square w-full overflow-hidden rounded-xl bg-[#282828] mb-2.5 flex items-center justify-center">
              {#if cover}
                <img src={cover} alt={album.name} class="h-full w-full object-cover" />
              {:else}
                <Icons name="music" size={32} className="text-neutral-500" />
              {/if}
            </div>
            <p class="truncate text-sm font-bold text-white">{album.name}</p>
            <p class="truncate text-xs text-neutral-400">{album.artist} • {album.tracks.length} เพลง</p>
          </button>
        {/each}
      </div>
    {/if}
  </div>
{/if}