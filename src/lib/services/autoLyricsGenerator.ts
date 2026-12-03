// src/lib/services/autoLyricsGenerator.ts

export interface VocalSegment {
  start: number;
  end: number;
}

export interface AutoLyricsProgress {
  stage: string;
  percent: number;
}

function formatLrcTimestamp(seconds: number): string {
  const safeSec = Math.max(0, seconds);
  const totalMs = Math.round(safeSec * 1000);

  const m = Math.floor(totalMs / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const cs = Math.floor((totalMs % 1000) / 10);
  return `[${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${cs.toString().padStart(2, '0')}]`;
}

/**
 * สร้างคำสั่งสำหรับคัดลอกไปให้ AI ภายนอกช่วยหาเนื้อเพลงไทยที่สะกดถูกต้อง 100%
 */
export function buildExternalAiLyricsPrompt(title: string, artist: string): string {
  const cleanArtist =
    artist && artist !== 'Unknown Artist' && artist !== 'ไม่ทราบศิลปิน' ? ` ของศิลปิน ${artist}` : '';
  return `ช่วยหาเนื้อเพลง "${title}"${cleanArtist} แบบเต็มเพลง แบ่งท่อนร้องทีละบรรทัดให้ชัดเจน โดยสะกดภาษาไทยให้ถูกต้อง (ไม่ต้องใส่คำอธิบายเพิ่มเติม)`;
}

/**
 * 1. ระบบ DSP Vocal Activity Detection (100% Offline, ไม่ใช้โมเดล AI)
 */
export async function detectVocalSegmentsDSP(
  audioBlob: Blob,
  onProgress?: (prog: AutoLyricsProgress) => void
): Promise<VocalSegment[]> {
  onProgress?.({ stage: 'กำลังถอดรหัสคลื่นเสียงในเครื่อง...', percent: 15 });

  const arrayBuffer = await audioBlob.arrayBuffer();
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const tempCtx = new AudioCtx();
  const decodedBuffer = await tempCtx.decodeAudioData(arrayBuffer.slice(0));
  await tempCtx.close();

  onProgress?.({ stage: 'กำลังแยกย่านความถี่เสียงร้อง (300Hz-3.4kHz)...', percent: 45 });

  const targetSampleRate = 16000;
  const offlineLength = Math.ceil(decodedBuffer.duration * targetSampleRate);
  const offlineCtx = new OfflineAudioContext(1, offlineLength, targetSampleRate);

  const source = offlineCtx.createBufferSource();
  source.buffer = decodedBuffer;

  const highpass = offlineCtx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 300;

  const lowpass = offlineCtx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 3400;

  source.connect(highpass);
  highpass.connect(lowpass);
  lowpass.connect(offlineCtx.destination);
  source.start(0);

  const renderedBuffer = await offlineCtx.startRendering();
  const channelData = renderedBuffer.getChannelData(0);

  onProgress?.({ stage: 'กำลังคำนวณจังหวะท่อนร้อง...', percent: 75 });

  const windowSize = Math.floor(targetSampleRate * 0.1);
  const energies: number[] = [];
  for (let i = 0; i < channelData.length; i += windowSize) {
    let sum = 0;
    const end = Math.min(i + windowSize, channelData.length);
    for (let j = i; j < end; j++) {
      sum += channelData[j] * channelData[j];
    }
    energies.push(Math.sqrt(sum / (end - i)));
  }

  const sortedEnergies = [...energies].sort((a, b) => a - b);
  const medianEnergy = sortedEnergies[Math.floor(sortedEnergies.length * 0.55)] || 0.01;
  const threshold = Math.max(0.008, medianEnergy * 1.15);

  const segments: VocalSegment[] = [];
  let inVocal = false;
  let segStart = 0;
  let silenceFrames = 0;

  for (let i = 0; i < energies.length; i++) {
    const timeSec = i * 0.1;
    if (energies[i] >= threshold) {
      if (!inVocal) {
        inVocal = true;
        segStart = timeSec;
      }
      silenceFrames = 0;
    } else if (inVocal) {
      silenceFrames++;
      if (silenceFrames >= 4 || timeSec - segStart >= 4.5) {
        const segEnd = timeSec - silenceFrames * 0.1;
        if (segEnd - segStart >= 0.6) {
          segments.push({ start: Number(segStart.toFixed(2)), end: Number(segEnd.toFixed(2)) });
        }
        inVocal = false;
        silenceFrames = 0;
      }
    }
  }

  if (inVocal) {
    segments.push({
      start: Number(segStart.toFixed(2)),
      end: Number(decodedBuffer.duration.toFixed(2))
    });
  }

  onProgress?.({ stage: 'สแกนช่วงเวลาเสร็จสมบูรณ์!', percent: 100 });
  return segments;
}

/**
 * 2. จับคู่เนื้อเพลงธรรมดาเข้ากับช่วงเวลาเสียงร้อง (Auto-Align)
 */
export async function autoAlignPlainLyricsWithAudio(
  audioBlob: Blob,
  plainText: string,
  onProgress?: (prog: AutoLyricsProgress) => void
): Promise<string> {
  const cleanLines = plainText
    .split(/\r?\n/)
    .map((l) => l.replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/g, '').trim())
    .filter((l) => l.length > 0);

  if (cleanLines.length === 0) return '';

  const segments = await detectVocalSegmentsDSP(audioBlob, onProgress);

  if (segments.length === 0) {
    return cleanLines.map((line, i) => `${formatLrcTimestamp(i * 3.5)} ${line}`).join('\n');
  }

  const resultLines: string[] = [];
  const totalLines = cleanLines.length;
  const firstVocalStart = segments[0].start;
  const lastVocalEnd = segments[segments.length - 1].end;
  const activeSpan = Math.max(10, lastVocalEnd - firstVocalStart);

  for (let i = 0; i < totalLines; i++) {
    let mappedTime = 0;
    if (i < segments.length && Math.abs(segments.length - totalLines) <= Math.ceil(totalLines * 0.35)) {
      mappedTime = segments[i].start;
    } else {
      const segIdx = Math.min(segments.length - 1, Math.floor((i / totalLines) * segments.length));
      const baseSeg = segments[segIdx];
      const interp = firstVocalStart + (i / totalLines) * activeSpan;
      mappedTime = baseSeg ? baseSeg.start * 0.65 + interp * 0.35 : interp;
    }
    resultLines.push(`${formatLrcTimestamp(mappedTime)} ${cleanLines[i]}`);
  }

  return resultLines.join('\n');
}