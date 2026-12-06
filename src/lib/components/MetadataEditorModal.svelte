<script lang="ts">
  import { libraryStore } from '../stores/libraryStore.svelte';
  import { playerStore } from '../stores/playerStore.svelte';
  import { compressImageBlobToWebP } from '../services/metadataImporter';
  import Icons from './Icons.svelte';

  const target = libraryStore.editingTrack;

  let draftTitle = $state(target?.title ?? '');
  let draftArtist = $state(target?.artist ?? '');
  let draftAlbum = $state(target?.album ?? '');
  let draftLrc = $state(target?.lrcContent ?? '');
  let pendingCoverBlob = $state<Blob | null | undefined>(undefined);
  let previewCoverUrl = $state<string | null>(target ? libraryStore.getCoverUrl(target) : null);
  let isSaving = $state(false);
  let coverInputEl = $state<HTMLInputElement | null>(null);

  async function onCoverFilePicked(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const compressed = await compressImageBlobToWebP(file, 300);
    if (compressed) {
      if (previewCoverUrl && pendingCoverBlob) {
        URL.revokeObjectURL(previewCoverUrl);
      }
      pendingCoverBlob = compressed;
      previewCoverUrl = URL.createObjectURL(compressed);
    }
    input.value = '';
  }

  function removeCover() {
    if (previewCoverUrl && pendingCoverBlob) {
      URL.revokeObjectURL(previewCoverUrl);
    }
    pendingCoverBlob = null;
    previewCoverUrl = null;
  }

  function openLrcMakerStudio() {
    if (!target) return;
    libraryStore.closeMetadataEditor();
    libraryStore.openLrcMaker(target);
  }

  async function handleSave() {
    if (!target || isSaving) return;

    isSaving = true;
    try {
      const isPlayingThis = playerStore.currentTrack?.id === target.id;
      await libraryStore.saveTrackMetadata(
        target.id,
        {
          title: draftTitle,
          artist: draftArtist,
          album: draftAlbum,
          lrcContent: draftLrc,
          coverBlob: pendingCoverBlob
        },
        isPlayingThis
      );

      if (isPlayingThis) {
        await playerStore.syncCurrentTrackMetadata({
          id: target.id,
          title: draftTitle,
          artist: draftArtist,
          album: draftAlbum,
          lrcContent: draftLrc
        });
      }
    } finally {
      isSaving = false;
    }
  }
</script>

{#if target}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4 py-6 backdrop-blur-sm">
    <div class="max-h-full w-full max-w-md overflow-y-auto rounded-3xl bg-[#181818] p-5 border border-neutral-800 shadow-2xl space-y-4">
      <div class="flex items-center justify-between border-b border-neutral-800 pb-3">
        <h2 class="text-base font-extrabold text-white">แก้ไขข้อมูลเพลงและปก</h2>
        <button
          type="button"
          onclick={() => libraryStore.closeMetadataEditor()}
          class="text-xs font-semibold text-neutral-400 hover:text-white"
        >
          ยกเลิก
        </button>
      </div>

      <input
        bind:this={coverInputEl}
        type="file"
        accept="image/*"
        onchange={onCoverFilePicked}
        class="hidden"
      />

      <div class="flex items-center gap-4">
        <div class="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-[#282828] flex items-center justify-center border border-neutral-700">
          {#if previewCoverUrl}
            <img src={previewCoverUrl} alt="Preview" class="h-full w-full object-cover" />
          {:else}
            <Icons name="music" size={28} className="text-neutral-500" />
          {/if}
        </div>
        <div class="space-y-2">
          <button
            type="button"
            onclick={() => coverInputEl?.click()}
            class="block rounded-full bg-[#1DB954] px-4 py-1.5 text-xs font-bold text-black"
          >
            เปลี่ยนรูปปกอัลบั้ม
          </button>
          {#if previewCoverUrl}
            <button
              type="button"
              onclick={removeCover}
              class="block text-xs font-semibold text-red-400 hover:text-red-300"
            >
              ลบรูปปกออก
            </button>
          {/if}
        </div>
      </div>

      <div class="space-y-3">
        <div>
          <label for="meta-title" class="mb-1 block text-xs font-semibold text-neutral-400">
            ชื่อเพลง
          </label>
          <input
            id="meta-title"
            type="text"
            bind:value={draftTitle}
            class="w-full rounded-xl bg-[#121212] px-3.5 py-2 text-sm text-white outline-none border border-neutral-800 focus:border-[#1DB954]"
          />
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label for="meta-artist" class="mb-1 block text-xs font-semibold text-neutral-400">
              ศิลปิน
            </label>
            <input
              id="meta-artist"
              type="text"
              bind:value={draftArtist}
              class="w-full rounded-xl bg-[#121212] px-3.5 py-2 text-sm text-white outline-none border border-neutral-800 focus:border-[#1DB954]"
            />
          </div>

          <div>
            <label for="meta-album" class="mb-1 block text-xs font-semibold text-neutral-400">
              อัลบั้ม
            </label>
            <input
              id="meta-album"
              type="text"
              bind:value={draftAlbum}
              class="w-full rounded-xl bg-[#121212] px-3.5 py-2 text-sm text-white outline-none border border-neutral-800 focus:border-[#1DB954]"
            />
          </div>
        </div>

        <div class="space-y-2 pt-1">
          <div class="flex items-center justify-between">
            <label for="meta-lrc" class="block text-xs font-semibold text-neutral-400">
              เนื้อเพลงซิงก์เวลา (.lrc)
            </label>
            <button
              type="button"
              onclick={openLrcMakerStudio}
              class="flex items-center gap-1 rounded-full bg-[#1DB954] px-3 py-1 text-xs font-extrabold text-black hover:bg-[#1ed760] transition shadow"
            >
              ✨ ใช้เครื่องมือช่วยซิงก์เวลา
            </button>
          </div>
          <textarea
            id="meta-lrc"
            rows={4}
            placeholder="[00:10.00] ข้อความเนื้อเพลง หรือกดปุ่ม 'ใช้เครื่องมือช่วยซิงก์เวลา' ด้านบน..."
            bind:value={draftLrc}
            class="w-full rounded-xl bg-[#121212] px-3.5 py-2 text-xs font-mono text-white outline-none border border-neutral-800 focus:border-[#1DB954] resize-none"
          ></textarea>
        </div>
      </div>

      <div class="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onclick={() => libraryStore.closeMetadataEditor()}
          class="rounded-full bg-[#282828] px-5 py-2 text-xs font-bold text-neutral-200"
        >
          ปิด
        </button>
        <button
          type="button"
          disabled={isSaving}
          onclick={handleSave}
          class="rounded-full bg-[#1DB954] px-6 py-2 text-xs font-bold text-black disabled:opacity-50"
        >
          {isSaving ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}
        </button>
      </div>
    </div>
  </div>
{/if}