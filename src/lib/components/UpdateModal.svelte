<!-- src/lib/components/UpdateModal.svelte -->
<script lang="ts">
  import type { AppUpdateInfo } from '../services/appUpdater';

  let {
    info,
    onClose
  }: {
    info: AppUpdateInfo;
    onClose: () => void;
  } = $props();

  function startDownload() {
    window.open(info.downloadUrl, '_system');
  }
</script>

<div class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
  <div class="w-full max-w-sm rounded-3xl border border-neutral-800 bg-[#181818] p-6 text-white shadow-2xl">
    <div class="mb-3 flex items-center justify-between">
      <span class="rounded-full bg-[#1DB954]/20 px-3 py-1 text-xs font-extrabold text-[#1DB954]">
        มีอัปเดตใหม่พร้อมใช้งาน
      </span>
      <span class="text-xs text-neutral-400">v{info.currentVersion} → v{info.latestVersion}</span>
    </div>

    <h3 class="text-lg font-extrabold">Localify v{info.latestVersion}</h3>
    <p class="mt-2 max-h-36 overflow-y-auto whitespace-pre-line rounded-xl bg-[#121212] p-3 text-xs leading-relaxed text-neutral-300">
      {info.releaseNotes}
    </p>

    <div class="mt-5 flex gap-2.5">
      <button
        type="button"
        onclick={onClose}
        class="flex-1 rounded-full bg-[#282828] py-2.5 text-xs font-bold text-neutral-300 hover:bg-neutral-700"
      >
        ไว้ภายหลัง
      </button>
      <button
        type="button"
        onclick={startDownload}
        class="flex-1 rounded-full bg-[#1DB954] py-2.5 text-xs font-extrabold text-black active:scale-95 transition"
      >
        ดาวน์โหลด .APK
      </button>
    </div>
  </div>
</div>