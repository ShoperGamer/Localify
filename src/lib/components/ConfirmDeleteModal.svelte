<script lang="ts">
  import { libraryStore } from '../stores/libraryStore.svelte';
  import Icons from './Icons.svelte';

  interface Props {
    onDeleted?: (deletedCount: number) => void;
  }

  let { onDeleted }: Props = $props();
  let isDeleting = $state(false);

  async function handleConfirm() {
    if (isDeleting) return;
    isDeleting = true;
    try {
      const count = await libraryStore.confirmPendingDelete();
      if (count > 0) {
        onDeleted?.(count);
      }
    } finally {
      isDeleting = false;
    }
  }
</script>

{#if libraryStore.pendingDelete}
  <div class="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 px-5 backdrop-blur-sm">
    <div class="w-full max-w-sm rounded-3xl bg-[#181818] p-6 border border-neutral-800 shadow-2xl space-y-4">
      <div class="flex items-center gap-3">
        <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-500/15 text-red-400">
          <Icons name="trash" size={22} />
        </div>
        <h3 class="text-base font-extrabold text-white">
          {libraryStore.pendingDelete.titleText}
        </h3>
      </div>

      <p class="text-xs leading-relaxed text-neutral-300">
        {libraryStore.pendingDelete.detailText}
      </p>

      <div class="flex justify-end gap-2.5 pt-2">
        <button
          type="button"
          disabled={isDeleting}
          onclick={() => libraryStore.cancelPendingDelete()}
          class="rounded-full bg-[#282828] px-5 py-2 text-xs font-bold text-neutral-200 hover:bg-neutral-700"
        >
          ยกเลิก
        </button>
        <button
          type="button"
          disabled={isDeleting}
          onclick={handleConfirm}
          class="rounded-full bg-red-500 px-5 py-2 text-xs font-bold text-white hover:bg-red-400 disabled:opacity-50"
        >
          {isDeleting ? 'กำลังลบ...' : 'ยืนยันการลบ'}
        </button>
      </div>
    </div>
  </div>
{/if}
