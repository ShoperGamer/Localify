export interface AlbumThemeColors {
  r: number;
  g: number;
  b: number;
  accentHex: string;
  modalGradient: string;
  miniPlayerBg: string;
  glowRgba: string;
}

const DEFAULT_THEME: AlbumThemeColors = {
  r: 29,
  g: 185,
  b: 84,
  accentHex: '#1DB954',
  modalGradient:
    'linear-gradient(180deg, rgba(29, 185, 84, 0.36) 0%, rgba(18, 18, 18, 0.96) 55%, #121212 100%)',
  miniPlayerBg: 'rgba(32, 32, 32, 0.96)',
  glowRgba: 'rgba(29, 185, 84, 0.35)'
};

const colorCache = new Map<string, AlbumThemeColors>();

export function clearAlbumColorCache(coverUrl?: string | null) {
  if (coverUrl) {
    colorCache.delete(coverUrl);
  } else {
    colorCache.clear();
  }
}

export function applyAlbumThemeCssVars(theme: AlbumThemeColors) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement.style;
  root.setProperty('--theme-primary', theme.accentHex);
  root.setProperty('--theme-rgb', `${theme.r}, ${theme.g}, ${theme.b}`);
  root.setProperty('--theme-glow', theme.glowRgba);
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function buildThemeFromRgb(rawR: number, rawG: number, rawB: number): AlbumThemeColors {
  const maxChannel = Math.max(rawR, rawG, rawB, 1);
  const minChannel = Math.min(rawR, rawG, rawB);
  const saturation = (maxChannel - minChannel) / maxChannel;

  const targetPeak = saturation > 0.25 ? 200 : 145;
  const scale = targetPeak / maxChannel;

  const r = Math.max(36, Math.min(225, Math.round(rawR * scale)));
  const g = Math.max(36, Math.min(225, Math.round(rawG * scale)));
  const b = Math.max(36, Math.min(225, Math.round(rawB * scale)));

  const darkR = Math.round(r * 0.32);
  const darkG = Math.round(g * 0.32);
  const darkB = Math.round(b * 0.32);

  return {
    r,
    g,
    b,
    accentHex: rgbToHex(r, g, b),
    modalGradient: `linear-gradient(180deg, rgba(${r}, ${g}, ${b}, 0.62) 0%, rgba(${darkR}, ${darkG}, ${darkB}, 0.9) 48%, #121212 100%)`,
    miniPlayerBg: `linear-gradient(90deg, rgba(${darkR}, ${darkG}, ${darkB}, 0.96) 0%, rgba(26, 26, 26, 0.98) 100%)`,
    glowRgba: `rgba(${r}, ${g}, ${b}, 0.42)`
  };
}

export async function extractAlbumColor(
  coverUrl: string | null | undefined
): Promise<AlbumThemeColors> {
  if (!coverUrl) return DEFAULT_THEME;

  const cached = colorCache.get(coverUrl);
  if (cached) return cached;

  try {
    const img = new Image();
    if (/^https?:\/\//i.test(coverUrl)) {
      img.crossOrigin = 'anonymous';
    }

    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = coverUrl;
    });

    const SIZE = 24;
    const canvas = document.createElement('canvas');
    canvas.width = SIZE;
    canvas.height = SIZE;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return DEFAULT_THEME;

    ctx.drawImage(img, 0, 0, SIZE, SIZE);
    const { data } = ctx.getImageData(0, 0, SIZE, SIZE);

    let weightedR = 0;
    let weightedG = 0;
    let weightedB = 0;
    let totalWeight = 0;

    let avgR = 0;
    let avgG = 0;
    let avgB = 0;
    let avgCount = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];

      if (a < 128) continue;

      avgR += r;
      avgG += g;
      avgB += b;
      avgCount++;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;

      if (luma < 18 || luma > 242) continue;

      const sat = max === 0 ? 0 : (max - min) / max;
      const weight = 0.3 + sat * sat * 3.5;

      weightedR += r * weight;
      weightedG += g * weight;
      weightedB += b * weight;
      totalWeight += weight;
    }

    const theme =
      totalWeight > 0
        ? buildThemeFromRgb(
            weightedR / totalWeight,
            weightedG / totalWeight,
            weightedB / totalWeight
          )
        : avgCount > 0
          ? buildThemeFromRgb(avgR / avgCount, avgG / avgCount, avgB / avgCount)
          : DEFAULT_THEME;

    colorCache.set(coverUrl, theme);
    return theme;
  } catch {
    return DEFAULT_THEME;
  }
}