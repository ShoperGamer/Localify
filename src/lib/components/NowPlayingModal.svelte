<script lang="ts">
  import { playerStore } from '../stores/playerStore.svelte';
  import { libraryStore } from '../stores/libraryStore.svelte';
  import { EQ_LABELS, EQ_PRESETS } from '../audio/audioEngine';
  import Icons from './Icons.svelte';
  import LyricsView from './LyricsView.svelte';
  import AudioVisualizer from './AudioVisualizer.svelte';

  let track = $derived(playerStore.currentTrack);
  let coverUrl = $derived(libraryStore.getCoverUrl(track));
  let theme = $derived(playerStore.albumColors);
  let progressPercent = $derived(
    playerStore.duration > 0
      ? Math.min(100, Math.max(0, (playerStore.currentTime / playerStore.duration) * 100))
      : 0
  );

  $effect(() => {
    if (track) {
      playerStore.refreshAlbumColors(track);
    }
  });

  function formatTime(sec: number): string {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  async function handleToggleLike() {
    if (!track) return;
    const nextLiked = !track.isLiked;
    await libraryStore.toggleLike(track.id);
    await playerStore.syncCurrentTrackMetadata({
      id: track.id,
      isLiked: nextLiked
    });
  }
</script>

{#if playerStore.isNowPlayingOpen && track}
  <div
    style="background-color: #121212; background-image: {theme.modalGradient};"
    class="fixed inset-0 z-40 flex flex-col justify-between px-6 pt-[calc(var(--safe-top)+0.75rem)] pb-[calc(var(--safe-bottom)+1.25rem)]"
  >
    <!-- Top Header -->
    <div class="flex items-center justify-between">
      <button
        type="button"
        onclick={() => (playerStore.isNowPlayingOpen = false)}
        class="rounded-full p-2 text-white hover:bg-white/10"
      >
        <Icons name="chevron-down" size={26} />
      </button>

      <div class="text-center">
        <p class="text-[11px] uppercase tracking-widest text-neutral-300/80">
          Localify • ฟังไปแล้ว {track.playCount ?? 0} ครั้ง
        </p>
        <p class="max-w-[165px] truncate text-xs font-semibold text-white">{track.album}</p>
      </div>

      <div class="flex items-center gap-0.5">
        <button
          type="button"
          title="แก้ไขข้อมูลเพลงและปก"
          onclick={() => libraryStore.openMetadataEditor(track)}
          class="rounded-full p-2 text-neutral-200 hover:bg-white/10 hover:text-white"
        >
          <Icons name="edit" size={19} />
        </button>
        <button
          type="button"
          title="ลบเพลงนี้ออกจากคลัง"
          onclick={() => libraryStore.requestDeleteTrack(track)}
          class="rounded-full p-2 text-neutral-200 hover:bg-red-500/20 hover:text-red-400"
        >
          <Icons name="trash" size={19} />
        </button>
        <button
          type="button"
          title="Equalizer, Speed & Pitch"
          onclick={() => (playerStore.isEQModalOpen = !playerStore.isEQModalOpen)}
          style={playerStore.isEQModalOpen
            ? `background-color: ${theme.accentHex}; color: #000000;`
            : ''}
          class="rounded-full p-2 transition {playerStore.isEQModalOpen
            ? ''
            : 'text-white hover:bg-white/10'}"
        >
          <Icons name="sliders" size={20} />
        </button>
      </div>
    </div>

    <!-- Center Artwork / Lyrics / Audio FX Panel -->
    <div class="my-3 flex flex-1 flex-col items-center justify-center overflow-hidden">
      {#if playerStore.isEQModalOpen}
        <div class="w-full max-h-full overflow-y-auto rounded-2xl bg-[#181818]/95 p-4 space-y-5 border border-neutral-800">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-bold text-white">DSP Audio FX, Speed & Pitch</h3>
            <button
              type="button"
              onclick={() => (playerStore.isEQModalOpen = false)}
              style="color: {theme.accentHex};"
              class="text-xs font-semibold"
            >
              เสร็จสิ้น
            </button>
          </div>

          <div class="rounded-xl bg-[#121212] p-3 space-y-3 border border-neutral-800/80">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-white">ความเร็ว & คีย์เสียง (Speed & Pitch)</span>
              <button
                type="button"
                onclick={() => playerStore.resetSpeedAndPitch()}
                style="color: {theme.accentHex};"
                class="text-[11px] font-semibold"
              >
                รีเซ็ตค่าปกติ
              </button>
            </div>

            <div>
              <div class="flex justify-between text-xs mb-1">
                <span class="text-neutral-300">ความเร็ว (Speed)</span>
                <span style="color: {theme.accentHex};" class="font-mono font-bold">
                  {playerStore.playbackSpeed.toFixed(2)}x
                </span>
              </div>
              <input
                type="range"
                min="0.5"
                max="2.0"
                step="0.05"
                value={playerStore.playbackSpeed}
                oninput={(e) =>
                  playerStore.setPlaybackSpeed(Number((e.currentTarget as HTMLInputElement).value))}
                style="accent-color: {theme.accentHex};"
                class="w-full"
              />
            </div>

            <div>
              <div class="flex justify-between text-xs mb-1">
                <span class="text-neutral-300">คีย์เสียง (Pitch Semitones)</span>
                <span style="color: {theme.accentHex};" class="font-mono font-bold">
                  {playerStore.pitchSemitones > 0
                    ? `+${playerStore.pitchSemitones}`
                    : playerStore.pitchSemitones} คีย์
                </span>
              </div>
              <input
                type="range"
                min="-6"
                max="6"
                step="1"
                value={playerStore.pitchSemitones}
                oninput={(e) =>
                  playerStore.setPitchSemitones(Number((e.currentTarget as HTMLInputElement).value))}
                style="accent-color: {theme.accentHex};"
                class="w-full"
              />
            </div>

            <div class="flex items-center justify-between pt-1">
              <span class="text-[11px] text-neutral-400">
                ล็อกคีย์คงที่เมื่อเร่งความเร็ว (Preserve Pitch)
              </span>
              <button
                type="button"
                onclick={() => playerStore.togglePreservePitch()}
                style={playerStore.preservePitch
                  ? `background-color: ${theme.accentHex}; color: #000000;`
                  : ''}
                class="rounded-full px-3 py-1 text-[11px] font-bold transition {playerStore.preservePitch
                  ? ''
                  : 'bg-[#282828] text-neutral-300'}"
              >
                {playerStore.preservePitch ? 'เปิดอยู่' : 'ปิด (สไตล์แผ่นเสียง)'}
              </button>
            </div>
          </div>

          <div class="space-y-2.5">
            <p class="text-xs font-bold text-white">5-Band Equalizer</p>
            <div class="flex flex-wrap gap-2">
              {#each EQ_PRESETS as preset}
                <button
                  type="button"
                  onclick={() => playerStore.selectEQPreset(preset.name)}
                  style={playerStore.eqPresetName === preset.name
                    ? `background-color: ${theme.accentHex}; color: #000000;`
                    : ''}
                  class="rounded-full px-3 py-1 text-xs font-semibold transition {playerStore.eqPresetName === preset.name
                    ? ''
                    : 'bg-[#282828] text-neutral-300'}"
                >
                  {preset.name}
                </button>
              {/each}
            </div>

            <div class="space-y-2 pt-1">
              {#each EQ_LABELS as label, i}
                <div class="flex items-center gap-3">
                  <span class="w-12 text-xs font-mono text-neutral-300">{label}</span>
                  <input
                    type="range"
                    min="-12"
                    max="12"
                    step="1"
                    value={playerStore.eqGains[i]}
                    oninput={(e) =>
                      playerStore.updateEQBand(i, Number((e.currentTarget as HTMLInputElement).value))}
                    style="accent-color: {theme.accentHex};"
                    class="flex-1"
                  />
                  <span
                    style="color: {theme.accentHex};"
                    class="w-10 text-right text-xs font-mono"
                  >
                    {playerStore.eqGains[i] > 0 ? `+${playerStore.eqGains[i]}` : playerStore.eqGains[i]}dB
                  </span>
                </div>
              {/each}
            </div>
          </div>

          <div class="pt-2 border-t border-neutral-800">
            <div class="flex justify-between text-xs mb-1">
              <span class="text-neutral-300 font-medium">Crossfade (เล่นต่อเนื่องไร้รอยต่อ)</span>
              <span style="color: {theme.accentHex};" class="font-semibold">
                {playerStore.crossfadeSeconds === 0 ? 'ปิด' : `${playerStore.crossfadeSeconds} วินาที`}
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="12"
              step="1"
              value={playerStore.crossfadeSeconds}
              oninput={(e) =>
                playerStore.setCrossfade(Number((e.currentTarget as HTMLInputElement).value))}
              style="accent-color: {theme.accentHex};"
              class="w-full"
            />
          </div>

          <div class="pt-2 border-t border-neutral-800">
            <div class="flex items-center justify-between text-xs mb-2">
              <span class="text-neutral-300 font-medium flex items-center gap-1.5">
                <Icons name="clock" size={15} /> ตั้งเวลาปิดเพลง (Sleep Timer)
              </span>
              {#if playerStore.sleepRemainingSec > 0}
                <span style="color: {theme.accentHex};" class="font-mono">
                  {formatTime(playerStore.sleepRemainingSec)}
                </span>
              {/if}
            </div>
            <div class="grid grid-cols-3 gap-1.5">
              {#each [
                { id: 'off', label: 'ปิด' },
                { id: '15m', label: '15 นาที' },
                { id: '30m', label: '30 นาที' },
                { id: '45m', label: '45 นาที' },
                { id: '60m', label: '60 นาที' },
                { id: 'eot', label: 'จบเพลงนี้' }
              ] as opt}
                <button
                  type="button"
                  onclick={() =>
                    playerStore.setSleepTimer(
                      opt.id as 'off' | '15m' | '30m' | '45m' | '60m' | 'eot'
                    )}
                  style={playerStore.sleepTimerMode === opt.id
                    ? `background-color: ${theme.accentHex}; color: #000000;`
                    : ''}
                  class="rounded-lg py-1.5 text-xs font-medium transition {playerStore.sleepTimerMode === opt.id
                    ? 'font-bold'
                    : 'bg-[#282828] text-neutral-300'}"
                >
                  {opt.label}
                </button>
              {/each}
            </div>
          </div>
        </div>
      {:else if playerStore.isLyricsVisible}
        <div class="flex h-full w-full flex-col gap-2">
          <div class="flex-1 overflow-hidden">
            <LyricsView />
          </div>
          <AudioVisualizer />
        </div>
      {:else}
        <div class="flex w-full max-w-[310px] flex-col items-center gap-3">
          <div
            style="box-shadow: 0 20px 50px -12px {theme.glowRgba};"
            class="relative aspect-square w-full overflow-hidden rounded-2xl bg-[#181818] shadow-2xl flex items-center justify-center transition-shadow duration-500"
          >
            {#if coverUrl}
              <img src={coverUrl} alt={track.title} class="h-full w-full object-cover" />
            {:else}
              <Icons name="music" size={88} className="text-neutral-600" />
            {/if}

            {#if playerStore.karaokeMode || playerStore.playbackSpeed !== 1 || playerStore.pitchSemitones !== 0}
              <div class="absolute bottom-2.5 left-2.5 flex flex-wrap gap-1.5">
                {#if playerStore.karaokeMode}
                  <span
                    style="background-color: {theme.accentHex};"
                    class="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-black shadow"
                  >
                    KARAOKE
                  </span>
                {/if}
                {#if playerStore.playbackSpeed !== 1 || playerStore.pitchSemitones !== 0}
                  <span
                    style="color: {theme.accentHex}; border-color: rgba({theme.r}, {theme.g}, {theme.b}, 0.45);"
                    class="rounded-full bg-black/80 px-2.5 py-0.5 text-[10px] font-mono font-bold border"
                  >
                    {playerStore.playbackSpeed}x • {playerStore.pitchSemitones >= 0
                      ? `+${playerStore.pitchSemitones}`
                      : playerStore.pitchSemitones}st
                  </span>
                {/if}
              </div>
            {/if}
          </div>

          <AudioVisualizer />
        </div>
      {/if}
    </div>

    <!-- Track Info & Controls -->
    <div class="space-y-3.5">
      <div class="flex items-center justify-between gap-4">
        <div class="min-w-0 flex-1">
          <h1 class="truncate text-xl font-bold text-white">{track.title}</h1>
          <p class="truncate text-sm text-neutral-400">{track.artist}</p>
        </div>
        <button
          type="button"
          onclick={handleToggleLike}
          style={track.isLiked ? `color: ${theme.accentHex};` : ''}
          class="p-2 transition active:scale-90 {track.isLiked ? '' : 'text-neutral-300'}"
        >
          <Icons name={track.isLiked ? 'heart' : 'heart-outline'} size={26} />
        </button>
      </div>

      <div>
        <input
          type="range"
          min="0"
          max={playerStore.duration || 1}
          step="0.1"
          value={playerStore.currentTime}
          oninput={(e) => playerStore.seek(Number((e.currentTarget as HTMLInputElement).value))}
          style="accent-color: {theme.accentHex}; background: linear-gradient(to right, {theme.accentHex} {progressPercent}%, rgba(255, 255, 255, 0.2) {progressPercent}%);"
          class="h-1.5 w-full cursor-pointer appearance-none rounded-lg"
        />
        <div class="mt-1 flex justify-between text-xs font-mono text-neutral-400">
          <span>{formatTime(playerStore.currentTime)}</span>
          <span>{formatTime(playerStore.duration)}</span>
        </div>
      </div>

      <div class="flex items-center justify-between">
        <button
          type="button"
          onclick={() => playerStore.toggleShuffle()}
          style={playerStore.isShuffle ? `color: ${theme.accentHex};` : ''}
          class="p-2 transition {playerStore.isShuffle ? '' : 'text-neutral-400'}"
        >
          <Icons name="shuffle" size={22} />
        </button>

        <button type="button" onclick={() => playerStore.previous()} class="p-2 text-white">
          <Icons name="prev" size={30} />
        </button>

        <button
          type="button"
          onclick={() => playerStore.togglePlay()}
          style="background-color: {theme.accentHex}; box-shadow: 0 8px 24px {theme.glowRgba};"
          class="flex h-16 w-16 items-center justify-center rounded-full text-black shadow-lg active:scale-95 transition"
        >
          <Icons name={playerStore.isPlaying ? 'pause' : 'play'} size={32} />
        </button>

        <button type="button" onclick={() => playerStore.next()} class="p-2 text-white">
          <Icons name="next" size={30} />
        </button>

        <button
          type="button"
          onclick={() => playerStore.cycleRepeatMode()}
          style={playerStore.repeatMode !== 'off' ? `color: ${theme.accentHex};` : ''}
          class="relative p-2 transition {playerStore.repeatMode !== 'off' ? '' : 'text-neutral-400'}"
        >
          <Icons name="repeat" size={22} />
          {#if playerStore.repeatMode === 'one'}
            <span
              style="background-color: {theme.accentHex};"
              class="absolute right-1 top-1 rounded-full px-1 text-[9px] font-bold text-black"
            >
              1
            </span>
          {/if}
        </button>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-1.5 pt-1">
        <button
          type="button"
          onclick={() => {
            playerStore.isEQModalOpen = false;
            playerStore.isLyricsVisible = !playerStore.isLyricsVisible;
          }}
          style={playerStore.isLyricsVisible
            ? `background-color: ${theme.accentHex}; color: #000000;`
            : ''}
          class="flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition {playerStore.isLyricsVisible
            ? ''
            : 'bg-[#282828] text-neutral-300'}"
        >
          <Icons name="lyrics" size={15} /> เนื้อเพลง
        </button>

        <button
          type="button"
          onclick={() => playerStore.toggleKaraokeMode()}
          style={playerStore.karaokeMode
            ? `background-color: ${theme.accentHex}; color: #000000;`
            : ''}
          class="flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition {playerStore.karaokeMode
            ? ''
            : 'bg-[#282828] text-neutral-300'}"
        >
          <Icons name="mic-off" size={15} /> ตัดเสียงร้อง
        </button>

        <button
          type="button"
          onclick={() => playerStore.cycleVisualizerMode()}
          style={playerStore.visualizerMode !== 'off'
            ? `background-color: rgba(${theme.r}, ${theme.g}, ${theme.b}, 0.2); color: ${theme.accentHex}; border: 1px solid rgba(${theme.r}, ${theme.g}, ${theme.b}, 0.45);`
            : ''}
          class="flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition {playerStore.visualizerMode !== 'off'
            ? ''
            : 'bg-[#282828] text-neutral-400'}"
        >
          <Icons name="wave" size={15} />
          {playerStore.visualizerMode === 'bars'
            ? 'คลื่นแท่ง'
            : playerStore.visualizerMode === 'wave'
              ? 'เส้นคลื่น'
              : 'ปิดคลื่น'}
        </button>

        <button
          type="button"
          onclick={() => (playerStore.isQueueOpen = true)}
          class="flex items-center gap-1 rounded-full bg-[#282828] px-3 py-1.5 text-xs font-semibold text-neutral-300"
        >
          <Icons name="queue" size={15} /> คิว
        </button>
      </div>
    </div>
  </div>
{/if}