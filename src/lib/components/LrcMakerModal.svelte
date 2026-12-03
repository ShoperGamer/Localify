<!-- src/lib/components/LrcMakerModal.svelte -->
<script lang="ts">
  import { libraryStore } from '../stores/libraryStore.svelte';
  import { playerStore } from '../stores/playerStore.svelte';
  import {
    autoAlignPlainLyricsWithAudio,
    detectVocalSegmentsDSP,
    buildExternalAiLyricsPrompt,
    type AutoLyricsProgress
  } from '../services/autoLyricsGenerator';
  import Icons from './Icons.svelte';

  interface LrcLineDraft {
    text: string;
    time: number | null;
  }

  let step = $state<'input' | 'sync' | 'review'>('input');
  let rawInputText = $state('');
  let lines = $state<LrcLineDraft[]>([]);
  let activeSyncIdx = $state(0);
  let isSaving = $state(false);

  let isProcessing = $state(false);
  let progressInfo = $state<AutoLyricsProgress | null>(null);
  let statusErrorMsg = $state<string | null>(null);
  let copiedPrompt = $state(false);

  let track = $derived(libraryStore.lrcMakerTrack);

  $effect(() => {
    const current = track;
    if (current) {
      rawInputText = current.lrcContent ? decompileLrc(current.lrcContent) : '';
      step = 'input';
      lines = [];
      activeSyncIdx = 0;
      statusErrorMsg = null;
      copiedPrompt = false;
    }
  });

  function decompileLrc(lrc: string): string {
    return lrc
      .split(/\r?\n/)
      .map((line) => line.replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/g, '').trim())
      .filter((line) => line.length > 0)
      .join('\n');
  }

  function parseCompiledLrcToLines(lrcText: string): LrcLineDraft[] {
    const rows = lrcText.split(/\r?\n/).filter((r) => r.trim().length > 0);
    const result: LrcLineDraft[] = [];
    const regex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/;

    for (const row of rows) {
      const m = row.match(regex);
      const cleanText = row.replace(regex, '').trim() || '♪';
      if (m) {
        const min = parseInt(m[1], 10);
        const sec = parseInt(m[2], 10);
        const msStr = m[3] ? m[3].padEnd(3, '0') : '000';
        const ms = parseInt(msStr, 10) / 1000;
        result.push({
          text: cleanText,
          time: min * 60 + sec + ms
        });
      } else {
        result.push({ text: cleanText, time: null });
      }
    }
    return result;
  }

  async function handleCopyPrompt() {
    if (!track) return;
    const prompt = buildExternalAiLyricsPrompt(track.title, track.artist);
    await navigator.clipboard.writeText(prompt);
    copiedPrompt = true;
    setTimeout(() => {
      copiedPrompt = false;
    }, 2500);
  }

  function handleImportLrcFile(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (!content.trim()) {
        statusErrorMsg = 'ไฟล์ .lrc ที่เลือกว่างเปล่า';
        return;
      }
      statusErrorMsg = null;
      lines = parseCompiledLrcToLines(content);
      rawInputText = decompileLrc(content);
      step = 'review';
    };
    reader.readAsText(file, 'utf-8');
    input.value = '';
  }

  async function handleAutoAlignWithDSP() {
    if (!track || isProcessing) return;
    if (!rawInputText.trim()) {
      statusErrorMsg = 'กรุณาวางเนื้อร้องลงในกล่องด้านล่างก่อน หรือกดปุ่มสแกนช่วงเวลาท่อนร้อง';
      return;
    }
    isProcessing = true;
    statusErrorMsg = null;
    try {
      const alignedLrc = await autoAlignPlainLyricsWithAudio(track.audioBlob, rawInputText, (prog) => {
        progressInfo = prog;
      });
      lines = parseCompiledLrcToLines(alignedLrc);
      step = 'review';
    } catch (err: any) {
      console.error(err);
      statusErrorMsg = `วิเคราะห์เสียงล้มเหลว: ${err?.message || 'สัญญาณเสียงไม่สมบูรณ์'}`;
    } finally {
      isProcessing = false;
      progressInfo = null;
    }
  }

  async function handleDetectVocalTimestampsOnly() {
    if (!track || isProcessing) return;
    isProcessing = true;
    statusErrorMsg = null;
    try {
      const segments = await detectVocalSegmentsDSP(track.audioBlob, (prog) => {
        progressInfo = prog;
      });
      if (segments.length === 0) {
        statusErrorMsg = 'ไม่พบช่วงความถี่เสียงร้องที่ชัดเจนในเพลงนี้';
        return;
      }
      lines = segments.map((seg, idx) => ({
        text: `ท่อนร้องที่ ${idx + 1}`,
        time: seg.start
      }));
      rawInputText = lines.map((l) => l.text).join('\n');
      step = 'review';
    } catch (err: any) {
      console.error(err);
      statusErrorMsg = `วิเคราะห์คลื่นเสียงล้มเหลว: ${err?.message || 'ไฟล์เสียงไม่รองรับ'}`;
    } finally {
      isProcessing = false;
      progressInfo = null;
    }
  }

  function startManualSyncStep() {
    const rawLines = rawInputText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    if (rawLines.length === 0) {
      statusErrorMsg = 'กรุณาใส่เนื้อเพลงอย่างน้อย 1 บรรทัด หรือกดปุ่มสแกนช่วงเวลาท่อนร้อง';
      return;
    }

    lines = rawLines.map((text) => ({ text, time: null }));
    activeSyncIdx = 0;
    step = 'sync';

    if (track) {
      playerStore.playFromList([track], 0);
    }
  }

  function stampCurrentTime() {
    if (activeSyncIdx >= lines.length) return;
    lines[activeSyncIdx].time = playerStore.currentTime;

    if (activeSyncIdx < lines.length - 1) {
      activeSyncIdx++;
      const el = document.getElementById(`lrc-draft-${activeSyncIdx}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      step = 'review';
    }
  }

  function adjustTime(index: number, diff: number) {
    const line = lines[index];
    if (line.time === null) return;
    line.time = Math.max(0, line.time + diff);
  }

  function clearTime(index: number) {
    lines[index].time = null;
    if (activeSyncIdx > index) {
      activeSyncIdx = index;
    }
  }

  function compileLrc(): string {
    return lines
      .map((line) => {
        if (line.time === null) return line.text;
        const totalMs = Math.round(line.time * 1000);
        const minutes = Math.floor(totalMs / 60000);
        const seconds = Math.floor((totalMs % 60000) / 1000);
        const hundredths = Math.floor((totalMs % 1000) / 10);

        const mStr = minutes.toString().padStart(2, '0');
        const sStr = seconds.toString().padStart(2, '0');
        const hStr = hundredths.toString().padStart(2, '0');

        return `[${mStr}:${sStr}.${hStr}] ${line.text}`;
      })
      .join('\n');
  }

  async function handleSave() {
    if (!track || isSaving) return;

    isSaving = true;
    try {
      const lrcString = compileLrc();
      const isPlayingThis = playerStore.currentTrack?.id === track.id;

      await libraryStore.saveTrackMetadata(
        track.id,
        {
          title: track.title,
          artist: track.artist,
          album: track.album,
          lrcContent: lrcString
        },
        isPlayingThis
      );

      if (isPlayingThis && playerStore.currentTrack) {
        playerStore.currentTrack.lrcContent = lrcString;
      }
      libraryStore.closeLrcMaker();
    } finally {
      isSaving = false;
    }
  }

  function downloadLrcFile() {
    if (!track) return;
    const lrcString = compileLrc();
    const blob = new Blob([lrcString], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = track.fileName.replace(/\.[^/.]+$/, '') + '.lrc';
    a.click();
    URL.revokeObjectURL(url);
  }

  function formatTimeCode(sec: number | null): string {
    if (sec === null) return '--:--.--';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const ms = Math.floor((sec % 1) * 100);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (step === 'sync') {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        stampCurrentTime();
      }
    }
  }
</script>

<svelte:window onkeydown={handleKeyDown} />

{#if track}
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/90 px-4 py-6 backdrop-blur-md">
    <div class="flex h-full max-h-[650px] w-full max-w-lg flex-col rounded-3xl bg-[#181818] border border-neutral-800 shadow-2xl overflow-hidden">
      <div class="flex items-center justify-between border-b border-neutral-800 px-5 py-3.5">
        <div>
          <h2 class="text-sm font-extrabold text-[#1DB954]">LRC Sync Studio • จัดการเนื้อเพลงและซิงก์เวลา</h2>
          <p class="max-w-[280px] truncate text-xs text-neutral-400">{track.title} - {track.artist}</p>
        </div>
        <button
          type="button"
          onclick={() => libraryStore.closeLrcMaker()}
          class="rounded-full bg-[#282828] p-1.5 text-neutral-400 hover:text-white"
        >
          <Icons name="chevron-down" size={20} />
        </button>
      </div>

      <div class="flex-1 overflow-y-auto px-5 py-4">
        {#if step === 'input'}
          <div class="h-full flex flex-col space-y-3">
            <div class="rounded-2xl bg-[#121212] border border-neutral-800 p-4 space-y-3">
              <div class="flex items-center justify-between">
                <span class="text-xs font-extrabold text-[#1DB954] flex items-center gap-1.5">
                  <Icons name="sparkles" size={16} /> ตัวช่วยจับเวลาแบบเบาเครื่อง (0 MB AI)
                </span>
                <span class="rounded-full bg-[#1DB954]/10 border border-[#1DB954]/30 px-2.5 py-0.5 text-[9px] font-extrabold text-[#1DB954]">
                  Mobile Ready
                </span>
              </div>

              {#if isProcessing && progressInfo}
                <div class="space-y-2 py-1">
                  <div class="flex items-center justify-between gap-2 text-[11px] font-semibold text-white">
                    <span class="truncate">{progressInfo.stage}</span>
                    <span class="font-mono text-[#1DB954]">{progressInfo.percent}%</span>
                  </div>
                  <div class="h-2 w-full overflow-hidden rounded-full bg-neutral-800">
                    <div
                      class="h-full bg-[#1DB954] transition-all duration-300"
                      style="width: {progressInfo.percent}%"
                    ></div>
                  </div>
                </div>
              {/if}

              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isProcessing}
                  onclick={handleAutoAlignWithDSP}
                  class="rounded-xl bg-[#1DB954] px-3 py-2.5 text-[11px] font-extrabold text-black hover:bg-[#1ed760] transition disabled:opacity-40"
                >
                  ⚡ จัดเวลาให้เนื้อเพลงอัตโนมัติ
                </button>
                <button
                  type="button"
                  disabled={isProcessing}
                  onclick={handleDetectVocalTimestampsOnly}
                  class="rounded-xl bg-[#282828] px-3 py-2.5 text-[11px] font-bold text-[#1DB954] hover:bg-neutral-700 border border-[#1DB954]/30 disabled:opacity-40"
                >
                  🎯 สแกนแต่ช่วงเวลาท่อนร้อง
                </button>
              </div>

              <div class="flex items-center justify-between gap-2 pt-1 border-t border-neutral-800/80">

                <label class="flex-1 cursor-pointer rounded-xl bg-[#282828] px-3 py-2 text-center text-[11px] font-bold text-neutral-200 hover:bg-neutral-700 border border-neutral-700">
                  📂 นำเข้าไฟล์ .lrc
                  <input
                    type="file"
                    accept=".lrc,text/plain"
                    onchange={handleImportLrcFile}
                    class="hidden"
                  />
                </label>
              </div>

              {#if statusErrorMsg}
                <p class="text-[11px] font-medium text-amber-400 mt-1.5 leading-normal">{statusErrorMsg}</p>
              {/if}
            </div>

            <div class="flex items-center justify-between pt-1">
              <span class="text-xs font-bold text-white">วางเนื้อเพลงลงในกล่อง</span>
              <span class="text-[10px] text-neutral-500">1 บรรทัดต่อ 1 ประโยค</span>
            </div>
            <textarea
              bind:value={rawInputText}
              placeholder="วางเนื้อร้องเพลง (เช่น เนื้อเพลงที่ได้จาก AI หรือเนื้อเพลงที่คัดลอกมา) จากนั้นกดจัดเวลาอัตโนมัติ หรือเคาะจังหวะด้วยตนเองด้านล่าง"
              class="flex-1 w-full rounded-2xl bg-[#121212] p-3.5 text-xs font-medium text-white outline-none border border-neutral-800 focus:border-[#1DB954] resize-none"
            ></textarea>
          </div>
        {:else if step === 'sync'}
          <div class="h-full flex flex-col space-y-4">
            <div class="rounded-xl bg-neutral-900 p-3 text-center text-xs">
              <p class="font-bold text-[#1DB954]">เปิดเพลงฟัง แล้วแตะปุ่มสีเขียวด้านล่างตามจังหวะคำร้อง</p>
              <p class="text-neutral-400 mt-1">
                หรือกดปุ่ม <code class="text-white bg-[#282828] px-1.5 py-0.5 rounded">Spacebar</code> /
                <code class="text-white bg-[#282828] px-1.5 py-0.5 rounded">Enter</code>
              </p>
            </div>

            <div class="flex-1 overflow-y-auto space-y-2 rounded-2xl bg-[#121212] p-4 max-h-56">
              {#each lines as line, i}
                <div
                  id="lrc-draft-{i}"
                  class="flex items-center justify-between rounded-lg p-2 transition-all {i === activeSyncIdx
                    ? 'bg-[#1DB954]/15 border border-[#1DB954]/50 scale-102 font-bold text-[#1DB954]'
                    : 'text-neutral-400 opacity-60'}"
                >
                  <span class="text-xs truncate max-w-[260px]">{line.text}</span>
                  <span class="font-mono text-[10px]">{formatTimeCode(line.time)}</span>
                </div>
              {/each}
            </div>

            <button
              type="button"
              onclick={stampCurrentTime}
              class="w-full rounded-2xl bg-[#1DB954] py-4 text-center text-sm font-extrabold text-black shadow-lg active:scale-98 transition"
            >
              🎤 เคาะจับจังหวะบรรทัดนี้ ({activeSyncIdx + 1}/{lines.length})
            </button>
          </div>
        {:else if step === 'review'}
          <div class="h-full flex flex-col space-y-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-white">ตรวจสอบและแก้ไขคำร้อง / เวลา ({lines.length} ท่อน)</span>
              <button
                type="button"
                onclick={() => (step = 'input')}
                class="text-xs text-[#1DB954] font-bold"
              >
                ← กลับหน้าแรกสตูดิโอ
              </button>
            </div>

            <div class="flex-1 overflow-y-auto space-y-2 rounded-2xl bg-[#121212] p-3.5 max-h-80">
              {#each lines as line, i}
                <div class="rounded-xl bg-[#282828]/50 p-2.5 space-y-2 border border-neutral-800">
                  <input
                    type="text"
                    bind:value={line.text}
                    class="w-full rounded-lg bg-[#181818] px-2.5 py-1 text-xs font-medium text-white outline-none border border-neutral-700 focus:border-[#1DB954]"
                  />
                  <div class="flex items-center justify-between">
                    <button
                      type="button"
                      onclick={() => {
                        if (line.time !== null) playerStore.seek(line.time);
                      }}
                      class="font-mono text-xs font-bold text-[#1DB954] hover:underline"
                    >
                      ▶ {formatTimeCode(line.time)}
                    </button>
                    <div class="flex gap-1.5">
                      <button
                        type="button"
                        onclick={() => adjustTime(i, -0.2)}
                        class="rounded bg-[#282828] px-2 py-1 text-[10px] font-mono text-neutral-200 hover:bg-neutral-700"
                      >
                        -0.2s
                      </button>
                      <button
                        type="button"
                        onclick={() => adjustTime(i, 0.2)}
                        class="rounded bg-[#282828] px-2 py-1 text-[10px] font-mono text-neutral-200 hover:bg-neutral-700"
                      >
                        +0.2s
                      </button>
                      <button
                        type="button"
                        onclick={() => clearTime(i)}
                        class="rounded bg-red-950/60 px-2 py-1 text-[10px] font-bold text-red-300"
                      >
                        ล้างเวลา
                      </button>
                    </div>
                  </div>
                </div>
              {/each}
            </div>
          </div>
        {/if}
      </div>

      <div class="border-t border-neutral-800 bg-[#222222]/50 px-5 py-3.5 flex items-center justify-between">
        <div class="flex gap-2">
          {#if step === 'input'}
            <button
              type="button"
              disabled={isProcessing}
              onclick={startManualSyncStep}
              class="rounded-full bg-[#282828] border border-neutral-700 px-4 py-2 text-xs font-bold text-white hover:bg-neutral-700 disabled:opacity-40"
            >
              🎤 เคาะจังหวะด้วยตัวเอง ➔
            </button>
          {:else if step === 'sync'}
            <button
              type="button"
              onclick={() => (step = 'input')}
              class="rounded-full bg-[#282828] px-4 py-2 text-xs font-bold text-neutral-200"
            >
              ย้อนกลับ
            </button>
            <button
              type="button"
              onclick={() => (step = 'review')}
              class="rounded-full bg-[#1DB954]/20 px-4 py-2 text-xs font-bold text-[#1DB954]"
            >
              ตรวจสอบเวลา
            </button>
          {:else if step === 'review'}
            <button
              type="button"
              onclick={downloadLrcFile}
              class="rounded-full bg-[#282828] px-4 py-2 text-xs font-bold text-white hover:bg-neutral-700"
            >
              💾 ดาวน์โหลด .lrc
            </button>
          {/if}
        </div>

        {#if step === 'review'}
          <button
            type="button"
            disabled={isSaving}
            onclick={handleSave}
            class="rounded-full bg-[#1DB954] px-6 py-2 text-xs font-extrabold text-black disabled:opacity-50"
          >
            {isSaving ? 'กำลังบันทึก...' : 'บันทึกลงเพลง'}
          </button>
        {/if}
      </div>
    </div>
  </div>
{/if}