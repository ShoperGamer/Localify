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

  let activeTab = $state<NavTab>('home');
  let toastMessage = $state<string | null>(null);
  let logoError = $state(false);

  // ไม่ใช้ $state กับ element references เพื่อป้องกัน Svelte 5 วงจรรีแอคทีฟวนลูป
  let fileInputEl: HTMLInputElement | null = null;
  let folderInputEl: HTMLInputElement | null = null;

  function showToast(msg: string) {
    toastMessage = msg;
    setTimeout(() => {
      if (toastMessage === msg) toastMessage = null;
    }, 3500);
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

  onMount(async () => {
    await libraryStore.init();
    await playerStore.init();

    CapApp.addListener('backButton', ({ canGoBack }) => {
      if (libraryStore.lrcMakerTrack) {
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
  });

  onDestroy(() => {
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

<div class="flex h-full w-full flex-col bg-[#121212] pt-[var(--safe-top)] pb-[var(--safe-bottom)]">
  <header class="flex items-center justify-between px-4 py-3.5">
    <div class="flex items-center gap-2.5">
      {#if !logoError}
        <img
          src="/Localify.webp"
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
        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1DB954] text-black font-black">
          ♪
        </div>
      {/if}
      <div>
        <h1 class="text-base font-extrabold tracking-tight text-white">Localify</h1>
        <p class="text-[11px] text-neutral-400">100% Offline • {libraryStore.tracks.length} เพลงในเครื่อง</p>
      </div>
    </div>

    <div class="flex items-center gap-2">
      <button
        type="button"
        onclick={() => fileInputEl?.click()}
        class="flex items-center gap-1.5 rounded-full bg-[#1DB954] px-3.5 py-1.5 text-xs font-bold text-black active:scale-95 transition"
      >
        <Icons name="plus" size={15} /> เพิ่มไฟล์เพลง
      </button>
      <button
        type="button"
        onclick={() => folderInputEl?.click()}
        aria-label="นำเข้าทั้งโฟลเดอร์"
        class="rounded-full bg-[#282828] p-2 text-neutral-200 hover:bg-neutral-700"
      >
        <Icons name="folder" size={18} />
      </button>
    </div>
  </header>

  {#if libraryStore.isImporting && libraryStore.importProgress}
    <div class="mx-4 mb-2 rounded-xl bg-[#282828] px-4 py-2.5 text-xs">
      <div class="flex justify-between font-semibold text-[#1DB954]">
        <span>กำลังสแกนไฟล์เพลงและปกอัลบั้ม...</span>
        <span>{libraryStore.importProgress.processed}/{libraryStore.importProgress.total}</span>
      </div>
      <p class="truncate text-neutral-400 mt-0.5">{libraryStore.importProgress.currentFile}</p>
    </div>
  {/if}

  {#if toastMessage}
    <div class="mx-4 mb-2 rounded-xl bg-[#1DB954] px-4 py-2 text-xs font-bold text-black">
      {toastMessage}
    </div>
  {/if}

  <main class="flex-1 overflow-y-auto px-4 pt-2">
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
                  onclick={() => playerStore.playFromList(libraryStore.sortedTracks, idx)}
                  class="flex items-center gap-2.5 overflow-hidden rounded-lg bg-[#282828]/80 hover:bg-[#282828] text-left transition"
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
                    onclick={() => playerStore.playFromList(libraryStore.mostPlayedTracks, idx)}
                    class="rounded-2xl bg-[#181818] p-2.5 text-left hover:bg-[#282828]"
                  >
                    <div class="aspect-square w-full overflow-hidden rounded-xl bg-[#282828] mb-2 flex items-center justify-center">
                      {#if cover}
                        <img src={cover} alt={fav.title} class="h-full w-full object-cover" />
                      {:else}
                        <Icons name="music" size={24} className="text-neutral-500" />
                      {/if}
                    </div>
                    <p class="truncate text-xs font-bold text-white">{fav.title}</p>
                    <p class="text-[10px] text-[#1DB954]">▶ {fav.playCount ?? 0} ครั้ง</p>
                  </button>
                {/each}
              </div>
            </section>
          {/if}

          <section>
            <div class="mb-3 flex items-center justify-between">
              <h2 class="text-lg font-extrabold text-white">เพิ่งเพิ่มเข้ามาล่าสุด</h2>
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
                <div class="flex w-full items-center gap-2 rounded-xl bg-[#181818] p-2.5 hover:bg-[#282828]">
                  <button
                    type="button"
                    onclick={() => playerStore.playFromList(libraryStore.sortedTracks, idx)}
                    class="flex min-w-0 flex-1 items-center gap-3 text-left"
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

                  <button
                    type="button"
                    title="ลบเพลงนี้ออก"
                    onclick={() => libraryStore.requestDeleteTrack(item)}
                    class="rounded-lg p-2 text-neutral-400 hover:bg-red-500/15 hover:text-red-400"
                  >
                    <Icons name="trash" size={17} />
                  </button>
                </div>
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
              bind:value={libraryStore.searchQuery}
              class="w-full bg-transparent text-sm text-white outline-none placeholder:text-neutral-400"
            />
          </div>
        </div>

        {#if libraryStore.filteredTracks.length === 0}
          <p class="py-12 text-center text-sm text-neutral-400">ไม่พบเพลงที่ตรงกับคำค้นหา</p>
        {:else}
          <div class="space-y-2">
            {#each libraryStore.filteredTracks as track, idx}
              {@const cover = libraryStore.getCoverUrl(track)}
              <div class="flex w-full items-center gap-2 rounded-xl bg-[#181818] p-2.5 hover:bg-[#282828]">
                <button
                  type="button"
                  onclick={() => playerStore.playFromList(libraryStore.filteredTracks, idx)}
                  class="flex min-w-0 flex-1 items-center gap-3 text-left"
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

                <button
                  type="button"
                  title="ลบเพลงนี้ออก"
                  onclick={() => libraryStore.requestDeleteTrack(track)}
                  class="rounded-lg p-2 text-neutral-400 hover:bg-red-500/15 hover:text-red-400"
                >
                  <Icons name="trash" size={17} />
                </button>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    {:else if activeTab === 'library'}
      <LibraryView />
    {/if}
  </main>

  <MiniPlayer />

  <nav class="grid grid-cols-3 border-t border-neutral-800/80 bg-[#121212] py-2">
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

<!-- 🟢 สำคัญมาก: โหลดและ Mount โมดอลเฉพาะเมื่อถูกสั่งเปิดจริงเท่านั้น ไม่โหลดแช่ไว้ในหน้าแรก -->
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