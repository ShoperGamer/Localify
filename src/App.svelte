<!-- src/App.svelte -->
<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { App as CapApp } from '@capacitor/app';
  import { libraryStore } from './lib/stores/libraryStore.svelte';
  import { playerStore } from './lib/stores/playerStore.svelte';
  import type { NavTab } from './lib/types/music';

  import Icons from './lib/components/Icons.svelte';
  import MiniPlayer from './lib/components/MiniPlayer.svelte';
  import NowPlayingModal from './lib/components/NowPlayingModal.svelte';
  import QueueDrawer from './lib/components/QueueDrawer.svelte';
  import LibraryView from './lib/components/LibraryView.svelte';
  import MetadataEditorModal from './lib/components/MetadataEditorModal.svelte';
  import ConfirmDeleteModal from './lib/components/ConfirmDeleteModal.svelte';
  import LrcMakerModal from './lib/components/LrcMakerModal.svelte';
  import UpdateModal from './lib/components/UpdateModal.svelte';
  import TrackActionMenu from './lib/components/TrackActionMenu.svelte';

  import { longpress } from './lib/actions/longpress';
  import { processExternalAudioFiles } from './lib/services/externalAudioHandler';
  import { bindLockScreenControls, pushRealtimeMediaState } from './lib/services/mediaSessionSync';
  import { checkGitTagUpdate, CURRENT_APP_VERSION, type AppUpdateInfo } from './lib/services/appUpdater';
  import { exportTrackToDevice } from './lib/services/trackExporter';

  let activeTab = $state<NavTab>('home');
  let toastMessage = $state<string | null>(null);
  let logoError = $state(false);
  let updateInfo = $state<AppUpdateInfo | null>(null);
  let exportingTrackId = $state<string | null>(null);
  let actionMenuTrack = $state<any | null>(null);

  let searchInput = $state(libraryStore.searchQuery);
  let searchDisplayLimit = $state(50);
  let searchDebounceTimer: ReturnType<typeof setTimeout> | null = null;

  let fileInputEl: HTMLInputElement | null = null;
  let folderInputEl: HTMLInputElement | null = null;

  function showToast(msg: string) {
    toastMessage = msg;
    setTimeout(() => {
      if (toastMessage === msg) toastMessage = null;
    }, 3500);
  }

  function handleSearchInput(value: string) {
    searchInput = value;
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      libraryStore.searchQuery = value;
      searchDisplayLimit = 50;
    }, 150);
  }

  function invokeStoreOpener(
    track: any,
    methodCandidates: string[],
    pattern: RegExp,
    propName: 'editingTrack' | 'lrcMakerTrack'
  ) {
    const store = libraryStore as any;
    const proto = Object.getPrototypeOf(store) || {};
    const allKeys = new Set<string>([...Object.keys(store), ...Object.getOwnPropertyNames(proto)]);

    for (const name of methodCandidates) {
      if (typeof store[name] === 'function') {
        store[name](track);
        if (store[propName]) return;
      }
    }

    for (const key of allKeys) {
      if (
        typeof store[key] === 'function' &&
        pattern.test(key) &&
        !/close|save|update|delete|remove|sync|match/i.test(key)
      ) {
        try {
          store[key](track);
          if (store[propName]) return;
        } catch {}
      }
    }

    try {
      store[propName] = track;
    } catch {}
  }

  function handleEditTrack(track: any) {
    invokeStoreOpener(
      track,
      ['openMetadataEditor', 'startMetadataEditor', 'editMetadata', 'openEditor', 'editTrack', 'setEditingTrack'],
      /(meta|edit)/i,
      'editingTrack'
    );
  }

  function handleEditLyrics(track: any) {
    invokeStoreOpener(
      track,
      ['openLrcMaker', 'startLrcMaker', 'editLyrics', 'openLyricsEditor', 'openLrcEditor', 'setLrcMakerTrack'],
      /(lrc|lyric)/i,
      'lrcMakerTrack'
    );
  }

  async function handleDownloadTrack(track: any) {
    if (exportingTrackId) return;
    exportingTrackId = track.id ?? track.title;
    showToast(`กำลังเตรียมไฟล์ "${track.title}"...`);
    const result = await exportTrackToDevice(track);
    exportingTrackId = null;
    showToast(result.message);
  }

  async function manualCheckUpdate() {
    showToast(`กำลังตรวจสอบอัปเดต (v${CURRENT_APP_VERSION})...`);
    const info = await checkGitTagUpdate();
    if (info?.hasUpdate) {
      updateInfo = info;
    } else {
      showToast(`Localify v${CURRENT_APP_VERSION} เป็นเวอร์ชันล่าสุดแล้ว`);
    }
  }

  async function onFilesSelected(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const summary = await libraryStore.importFiles(input.files);
    input.value = '';

    let statusParts = [];
    if (summary.imported > 0) statusParts.push(`นำเข้าสำเร็จ ${summary.imported} เพลง`);
    if (summary.duplicatesSkipped > 0) statusParts.push(`ข้ามไฟล์ซ้ำ ${summary.duplicatesSkipped} เพลง`);
    if (summary.skipped > 0) statusParts.push(`ข้ามไฟล์สั้น ${summary.skipped} ไฟล์`);
    if (summary.lyricsMatched > 0) statusParts.push(`ซิงก์เนื้อเพลง ${summary.lyricsMatched} เพลง`);

    showToast(statusParts.length ? statusParts.join(' • ') : 'ไม่มีไฟล์เพลงใหม่ที่สามารถนำเข้าได้');
  }

  // ซิงก์สถานะเพลงไปยังหน้าจอล็อกเฉพาะตอนเปลี่ยนเพลง, เล่น/หยุด หรือเปลี่ยนความเร็ว (ไม่ยิงซ้ำทุกวินาที)
  $effect(() => {
    const store = playerStore as any;
    const _trackId = store.currentTrack?.id;
    const _playing = Boolean(store.isPlaying);
    const _rate = Number(store.playbackRate ?? store.speed ?? 1);
    if (_trackId !== undefined || !_playing || _rate) {
      pushRealtimeMediaState();
    }
  });

  onMount(() => {
    const unbindMedia = bindLockScreenControls();
    const onExternalAudio = () => processExternalAudioFiles(showToast);
    const onAudioSeeked = () => pushRealtimeMediaState();

    window.addEventListener('localify:external-audio', onExternalAudio);
    document.addEventListener('seeked', onAudioSeeked, true);

    (async () => {
      await libraryStore.init();
      await playerStore.init();

      await processExternalAudioFiles(showToast);

      const info = await checkGitTagUpdate();
      if (info?.hasUpdate) {
        updateInfo = info;
      }

      CapApp.addListener('backButton', ({ canGoBack }) => {
        if (actionMenuTrack) {
          actionMenuTrack = null;
        } else if (updateInfo) {
          updateInfo = null;
        } else if (libraryStore.lrcMakerTrack) {
          libraryStore.closeLrcMaker();
        } else if (libraryStore.pendingDelete) {
          libraryStore.cancelPendingDelete();
        } else if (libraryStore.editingTrack) {
          libraryStore.closeMetadataEditor();
        } else if (playerStore.isQueueOpen) {
          playerStore.isQueueOpen = false;
        } else if (playerStore.isEQModalOpen) {
          playerStore.isEQModalOpen = false;
        } else if (playerStore.isNowPlayingOpen) {
          playerStore.isNowPlayingOpen = false;
        } else if (activeTab !== 'home') {
          activeTab = 'home';
        } else if (!canGoBack) {
          CapApp.exitApp();
        }
      });
    })();

    return () => {
      unbindMedia();
      window.removeEventListener('localify:external-audio', onExternalAudio);
      document.removeEventListener('seeked', onAudioSeeked, true);
    };
  });

  onDestroy(() => {
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    libraryStore.revokeAllCovers();
  });
</script>

<input
  bind:this={fileInputEl}
  type="file"
  multiple
  accept="audio/*,.mp3,.flac,.m4a,.wav,.ogg,.lrc"
  onchange={onFilesSelected}
  class="hidden"
/>
<input
  bind:this={folderInputEl}
  type="file"
  multiple
  webkitdirectory
  onchange={onFilesSelected}
  class="hidden"
/>

<div class="flex h-dvh w-full flex-col overflow-hidden bg-[#121212] pt-[var(--safe-top)] pb-[var(--safe-bottom)]">
  <header class="flex shrink-0 items-center justify-between gap-2 px-4 py-3.5">
    <div class="flex min-w-0 items-center gap-2.5">
      {#if !logoError}
        <img
          src="/Localify.png"
          alt="Localify Logo"
          width="36"
          height="36"
          loading="eager"
          decoding="async"
          onerror={() => {
            logoError = true;
          }}
          class="h-9 w-9 shrink-0 rounded-full object-cover bg-[#181818] border border-neutral-800/80"
        />
      {:else}
        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1DB954] text-black">
          <Icons name="music" size={18} />
        </div>
      {/if}
      <div class="min-w-0">
        <div class="flex items-center gap-1.5">
          <h1 class="text-base font-extrabold tracking-tight text-white">Localify</h1>
          <button
            type="button"
            onclick={manualCheckUpdate}
            title="แตะเพื่อตรวจสอบอัปเดตเวอร์ชัน"
            class="shrink-0 rounded-md bg-[#282828] px-1.5 py-0.5 text-[10px] font-semibold text-neutral-300 hover:text-[#1DB954]"
          >
            v{CURRENT_APP_VERSION}
          </button>
        </div>
        <p class="truncate text-[11px] text-neutral-400">100% Offline • {libraryStore.tracks.length} เพลงในเครื่อง</p>
      </div>
    </div>

    <div class="flex shrink-0 items-center gap-2">
      <button
        type="button"
        onclick={() => fileInputEl?.click()}
        aria-label="เพิ่มไฟล์เพลง"
        title="เพิ่มไฟล์เพลง"
        class="flex items-center justify-center gap-1.5 rounded-full bg-[#1DB954] p-2 sm:px-3.5 sm:py-1.5 text-xs font-bold text-black active:scale-95 transition"
      >
        <Icons name="plus" size={18} />
        <span class="hidden sm:inline">เพิ่มไฟล์เพลง</span>
      </button>
      <button
        type="button"
        onclick={() => folderInputEl?.click()}
        aria-label="นำเข้าทั้งโฟลเดอร์"
        title="นำเข้าทั้งโฟลเดอร์"
        class="rounded-full bg-[#282828] p-2 text-neutral-200 hover:bg-neutral-700 active:scale-95 transition"
      >
        <Icons name="folder" size={18} />
      </button>
    </div>
  </header>

  {#if libraryStore.isImporting && libraryStore.importProgress}
    <div class="mx-4 mb-2 shrink-0 rounded-xl bg-[#282828] px-4 py-2.5 text-xs">
      <div class="flex justify-between font-semibold text-[#1DB954]">
        <span>กำลังสแกนไฟล์เพลงและปกอัลบั้ม...</span>
        <span>{libraryStore.importProgress.processed}/{libraryStore.importProgress.total}</span>
      </div>
      <p class="truncate text-neutral-400 mt-0.5">{libraryStore.importProgress.currentFile}</p>
    </div>
  {/if}

  <main class="min-h-0 flex-1 overflow-y-auto px-4 pt-2">
    {#if activeTab === 'home'}
      {#if libraryStore.tracks.length === 0}
        <div class="mt-12 rounded-3xl bg-[#181818] p-8 text-center space-y-4 border border-neutral-800">
          <div class="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#282828] text-[#1DB954]">
            <Icons name="music" size={32} />
          </div>
          <h2 class="text-xl font-extrabold text-white">ฟังเพลงโปรดแบบไม่ง้ออินเทอร์เน็ต</h2>
          <p class="text-xs leading-relaxed text-neutral-400 max-w-sm mx-auto">
            รองรับไฟล์ <span class="text-white">.mp3, .flac, .m4a, .wav, .ogg</span> พร้อม Audio Visualizer, ปรับคีย์ & ความเร็ว, ตัดเสียงร้อง และแสดงเนื้อเพลง <span class="text-[#1DB954]">.lrc</span>
          </p>
          <div class="flex flex-col sm:flex-row justify-center gap-3 pt-2">
            <button
              type="button"
              onclick={() => fileInputEl?.click()}
              class="rounded-full bg-[#1DB954] px-6 py-3 text-sm font-bold text-black"
            >
              เลือกไฟล์เพลง / .lrc
            </button>
            <button
              type="button"
              onclick={() => folderInputEl?.click()}
              class="rounded-full bg-[#282828] px-6 py-3 text-sm font-bold text-white"
            >
              สแกนทั้งโฟลเดอร์
            </button>
          </div>
        </div>
      {:else}
        <div class="space-y-6 pb-8">
          <section>
            <div class="mb-3 flex items-center justify-between">
              <h2 class="text-lg font-extrabold text-white">เลือกฟังด่วน (Quick Picks)</h2>
              <button
                type="button"
                onclick={() => {
                  if (!playerStore.isShuffle) playerStore.toggleShuffle();
                  playerStore.playFromList(libraryStore.sortedTracks, 0);
                }}
                class="text-xs font-bold text-[#1DB954]"
              >
                สุ่มเล่นทั้งหมด
              </button>
            </div>
            <div class="grid grid-cols-2 gap-2.5">
              {#each libraryStore.sortedTracks.slice(0, 6) as item, idx}
                {@const cover = libraryStore.getCoverUrl(item)}
                <button
                  type="button"
                  use:longpress={() => (actionMenuTrack = item)}
                  onclick={() => playerStore.playFromList(libraryStore.sortedTracks, idx)}
                  class="flex select-none items-center gap-2.5 overflow-hidden rounded-lg bg-[#282828]/80 hover:bg-[#282828] active:scale-[0.98] text-left transition"
                >
                  <div class="h-13 w-13 shrink-0 bg-[#181818] flex items-center justify-center overflow-hidden">
                    {#if cover}
                      <img src={cover} alt={item.title} class="h-full w-full object-cover" />
                    {:else}
                      <Icons name="music" size={20} className="text-neutral-400" />
                    {/if}
                  </div>
                  <span class="pr-2 text-xs font-bold text-white line-clamp-2">{item.title}</span>
                </button>
              {/each}
            </div>
          </section>

          {#if libraryStore.mostPlayedTracks.length > 0}
            <section>
              <h2 class="mb-3 text-lg font-extrabold text-white">เพลงที่คุณฟังบ่อยที่สุด</h2>
              <div class="grid grid-cols-3 gap-2.5">
                {#each libraryStore.mostPlayedTracks.slice(0, 3) as fav, idx}
                  {@const cover = libraryStore.getCoverUrl(fav)}
                  <button
                    type="button"
                    use:longpress={() => (actionMenuTrack = fav)}
                    onclick={() => playerStore.playFromList(libraryStore.mostPlayedTracks, idx)}
                    class="select-none rounded-2xl bg-[#181818] p-2.5 text-left hover:bg-[#282828] active:scale-[0.98] transition"
                  >
                    <div class="aspect-square w-full overflow-hidden rounded-xl bg-[#282828] mb-2 flex items-center justify-center">
                      {#if cover}
                        <img src={cover} alt={fav.title} class="h-full w-full object-cover" />
                      {:else}
                        <Icons name="music" size={24} className="text-neutral-500" />
                      {/if}
                    </div>
                    <p class="truncate text-xs font-bold text-white">{fav.title}</p>
                    <p class="mt-0.5 flex items-center gap-1 text-[10px] font-medium text-[#1DB954]">
                      <Icons name="play" size={11} />
                      <span>{fav.playCount ?? 0} ครั้ง</span>
                    </p>
                  </button>
                {/each}
              </div>
            </section>
          {/if}

          <section>
            <div class="mb-3 flex items-center justify-between">
              <div>
                <h2 class="text-lg font-extrabold text-white">เพิ่งเพิ่มเข้ามาล่าสุด</h2>
                <p class="text-[11px] text-neutral-500">กดค้างที่เพลงเพื่อแก้ไข, ดาวน์โหลด หรือลบ</p>
              </div>
              <button
                type="button"
                onclick={() => libraryStore.requestClearAllTracks()}
                class="flex items-center gap-1 text-xs font-semibold text-neutral-400 hover:text-red-400"
              >
                <Icons name="trash" size={14} /> ล้างคลังเพลง
              </button>
            </div>
            <div class="space-y-2">
              {#each libraryStore.sortedTracks.slice(0, 12) as item, idx}
                {@const cover = libraryStore.getCoverUrl(item)}
                <button
                  type="button"
                  use:longpress={() => (actionMenuTrack = item)}
                  onclick={() => playerStore.playFromList(libraryStore.sortedTracks, idx)}
                  class="flex w-full select-none items-center gap-3 rounded-xl bg-[#181818] p-2.5 text-left hover:bg-[#282828] active:scale-[0.99] transition"
                >
                  <div class="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#282828] flex items-center justify-center">
                    {#if cover}
                      <img src={cover} alt={item.title} class="h-full w-full object-cover" />
                    {:else}
                      <Icons name="music" size={20} className="text-neutral-500" />
                    {/if}
                  </div>
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-sm font-semibold text-white">{item.title}</p>
                    <p class="truncate text-xs text-neutral-400">{item.artist} • {item.album}</p>
                  </div>
                </button>
              {/each}
            </div>
          </section>
        </div>
      {/if}
    {:else if activeTab === 'search'}
      <div class="space-y-4 pb-8">
        <div class="sticky top-0 z-10 bg-[#121212] pb-2">
          <div class="flex items-center gap-2.5 rounded-xl bg-[#282828] px-3.5 py-2.5">
            <Icons name="search" size={18} className="text-neutral-400" />
            <input
              type="text"
              placeholder="ค้นหาชื่อเพลง, ศิลปิน หรืออัลบั้ม..."
              value={searchInput}
              oninput={(e) => handleSearchInput((e.currentTarget as HTMLInputElement).value)}
              class="w-full bg-transparent text-sm text-white outline-none placeholder:text-neutral-400"
            />
          </div>
        </div>

        {#if libraryStore.filteredTracks.length === 0}
          <p class="py-12 text-center text-sm text-neutral-400">ไม่พบเพลงที่ตรงกับคำค้นหา</p>
        {:else}
          {@const visibleSearchTracks = libraryStore.filteredTracks.slice(0, searchDisplayLimit)}
          <div class="space-y-2">
            {#each visibleSearchTracks as track, idx}
              {@const cover = libraryStore.getCoverUrl(track)}
              <button
                type="button"
                use:longpress={() => (actionMenuTrack = track)}
                onclick={() => playerStore.playFromList(libraryStore.filteredTracks, idx)}
                class="flex w-full select-none items-center gap-3 rounded-xl bg-[#181818] p-2.5 text-left hover:bg-[#282828] active:scale-[0.99] transition"
              >
                <div class="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-[#282828] flex items-center justify-center">
                  {#if cover}
                    <img src={cover} alt={track.title} class="h-full w-full object-cover" />
                  {:else}
                    <Icons name="music" size={18} className="text-neutral-500" />
                  {/if}
                </div>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-semibold text-white">{track.title}</p>
                  <p class="truncate text-xs text-neutral-400">{track.artist} • {track.album}</p>
                </div>
              </button>
            {/each}
          </div>

          {#if libraryStore.filteredTracks.length > searchDisplayLimit}
            <button
              type="button"
              onclick={() => (searchDisplayLimit += 50)}
              class="mt-3 w-full rounded-xl bg-[#282828] py-2.5 text-xs font-bold text-neutral-200 hover:bg-neutral-700 transition"
            >
              โหลดเพิ่มเติม (แสดง {visibleSearchTracks.length} จาก {libraryStore.filteredTracks.length} เพลง)
            </button>
          {/if}
        {/if}
      </div>
    {:else if activeTab === 'library'}
      <LibraryView />
    {/if}
  </main>

  <MiniPlayer />

  <nav class="grid shrink-0 grid-cols-3 border-t border-neutral-800/80 bg-[#121212] py-2">
    {#each [
      { id: 'home', label: 'หน้าแรก', icon: 'home' },
      { id: 'search', label: 'ค้นหา', icon: 'search' },
      { id: 'library', label: 'คลังเพลง', icon: 'library' }
    ] as nav}
      <button
        type="button"
        onclick={() => (activeTab = nav.id as NavTab)}
        class="flex flex-col items-center gap-1 py-1 {activeTab === nav.id ? 'text-white' : 'text-neutral-500'}"
      >
        <Icons name={nav.icon as 'home' | 'search' | 'library'} size={22} />
        <span class="text-[11px] font-semibold">{nav.label}</span>
      </button>
    {/each}
  </nav>
</div>

{#if toastMessage}
  <div class="pointer-events-none fixed bottom-24 left-1/2 z-[60] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-xl bg-[#1DB954] px-4 py-2.5 text-center text-xs font-bold text-black shadow-xl">
    {toastMessage}
  </div>
{/if}

{#if playerStore.isNowPlayingOpen}
  <NowPlayingModal />
{/if}

{#if playerStore.isQueueOpen}
  <QueueDrawer />
{/if}

{#if libraryStore.editingTrack}
  <MetadataEditorModal />
{/if}

{#if libraryStore.lrcMakerTrack}
  <LrcMakerModal />
{/if}

{#if libraryStore.pendingDelete}
  <ConfirmDeleteModal onDeleted={(count) => showToast(`ลบเพลงออกจากคลังเรียบร้อย ${count} เพลง`)} />
{/if}

{#if actionMenuTrack}
  <TrackActionMenu
    track={actionMenuTrack}
    isExporting={exportingTrackId === (actionMenuTrack.id ?? actionMenuTrack.title)}
    onEdit={handleEditTrack}
    onEditLyrics={handleEditLyrics}
    onDownload={handleDownloadTrack}
    onDelete={(t) => libraryStore.requestDeleteTrack(t)}
    onClose={() => (actionMenuTrack = null)}
  />
{/if}

{#if updateInfo}
  <UpdateModal info={updateInfo} onClose={() => (updateInfo = null)} />
{/if}