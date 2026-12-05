<!-- src/lib/components/TrackActionMenu.svelte -->
<script lang="ts">
  import { libraryStore } from '../stores/libraryStore.svelte';
  import Icons from './Icons.svelte';

  let {
    track,
    isExporting = false,
    onEdit,
    onEditLyrics,
    onDownload,
    onDelete,
    onClose
  }: {
    track: any;
    isExporting?: boolean;
    onEdit: (track: any) => void;
    onEditLyrics: (track: any) => void;
    onDownload: (track: any) => void;
    onDelete: (track: any) => void;
    onClose: () => void;
  } = $props();

  const cover = $derived(libraryStore.getCoverUrl(track));

  function triggerAction(e: MouseEvent, fn: (t: any) => void) {
    e.stopPropagation();
    const selected = track;
    onClose();
    fn(selected);
  }
</script>

<div
  class="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-xs"
  role="dialog"
  aria-modal="true"
  aria-label="ตัวเลือกจัดการเพลง"
>
  <button
    type="button"
    aria-label="ปิดเมนู"
    onclick={onClose}
    class="fixed inset-0 cursor-default"
  ></button>

  <div class="relative z-10 w-full max-w-md rounded-t-3xl sm:rounded-3xl border-t sm:border border-neutral-800 bg-[#181818] p-5 pb-[calc(1.25rem+var(--safe-bottom))] text-white shadow-2xl">
    <div class="mx-auto mb-4 h-1 w-10 rounded-full bg-neutral-700 sm:hidden"></div>

    <div class="mb-4 flex items-center gap-3 border-b border-neutral-800 pb-4">
      <div class="h-13 w-13 shrink-0 overflow-hidden rounded-xl bg-[#282828] flex items-center justify-center">
        {#if cover}
          <img src={cover} alt={track.title} class="h-full w-full object-cover" />
        {:else}
          <Icons name="music" size={22} className="text-neutral-400" />
        {/if}
      </div>
      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-extrabold text-white">{track.title}</p>
        <p class="truncate text-xs text-neutral-400">{track.artist} • {track.album}</p>
      </div>
    </div>

    <div class="space-y-1.5">
      <button
        type="button"
        onclick={(e) => triggerAction(e, onEdit)}
        class="flex w-full items-center gap-3.5 rounded-2xl px-3.5 py-3 text-left text-sm font-semibold text-white hover:bg-[#282828] active:bg-[#282828] transition"
      >
        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#282828] text-[#1DB954]">
          <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
          </svg>
        </span>
        <div>
          <p class="font-bold">แก้ไขข้อมูลเพลง</p>
          <p class="text-[11px] text-neutral-400">เปลี่ยนชื่อเพลง, ศิลปิน, อัลบั้ม หรือรูปปก</p>
        </div>
      </button>

      <button
        type="button"
        onclick={(e) => triggerAction(e, onEditLyrics)}
        class="flex w-full items-center gap-3.5 rounded-2xl px-3.5 py-3 text-left text-sm font-semibold text-white hover:bg-[#282828] active:bg-[#282828] transition"
      >
        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#282828] text-sky-400">
          <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M4 7h16" />
            <path d="M4 12h10" />
            <path d="M4 17h7" />
            <circle cx="18" cy="16" r="3" />
          </svg>
        </span>
        <div>
          <p class="font-bold">ซิงก์ / แก้ไขเนื้อเพลง (.lrc)</p>
          <p class="text-[11px] text-neutral-400">ตั้งเวลาเนื้อเพลงวิ่งตามจังหวะร้อง</p>
        </div>
      </button>

      <button
        type="button"
        disabled={isExporting}
        onclick={(e) => triggerAction(e, onDownload)}
        class="flex w-full items-center gap-3.5 rounded-2xl px-3.5 py-3 text-left text-sm font-semibold text-white hover:bg-[#282828] active:bg-[#282828] disabled:opacity-40 transition"
      >
        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#282828] text-amber-400">
          <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
        </span>
        <div>
          <p class="font-bold">ดาวน์โหลดกลับเข้าเครื่อง</p>
          <p class="text-[11px] text-neutral-400">บันทึกไฟล์ต้นฉบับลงโฟลเดอร์ Download/Localify</p>
        </div>
      </button>

      <button
        type="button"
        onclick={(e) => triggerAction(e, onDelete)}
        class="flex w-full items-center gap-3.5 rounded-2xl px-3.5 py-3 text-left text-sm font-semibold text-red-400 hover:bg-red-500/10 active:bg-red-500/10 transition"
      >
        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-500/15 text-red-400">
          <Icons name="trash" size={18} />
        </span>
        <div>
          <p class="font-bold">ลบเพลงออกจากคลัง</p>
          <p class="text-[11px] text-red-400/75">ลบเพลงนี้ออกจากฐานข้อมูลของแอป</p>
        </div>
      </button>
    </div>

    <button
      type="button"
      onclick={onClose}
      class="mt-4 w-full rounded-full bg-[#282828] py-3 text-xs font-bold text-neutral-300 hover:bg-neutral-700 active:scale-98 transition"
    >
      ยกเลิก
    </button>
  </div>
</div>