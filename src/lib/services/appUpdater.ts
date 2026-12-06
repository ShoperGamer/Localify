export interface AppUpdateInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseNotes: string;
  downloadUrl: string;
}

const GITHUB_REPO = 'ShoperGamer/Localify';

function extractSemver(raw?: string | null): string {
  if (!raw) return '0.0.0';
  const match = String(raw).match(/(\d+\.\d+(?:\.\d+)*)/);
  return match ? match[1] : '0.0.0';
}

export const CURRENT_APP_VERSION = extractSemver(import.meta.env.VITE_APP_VERSION || '1.0.0');

function compareSemver(a: string, b: string): number {
  const pa = extractSemver(a)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = extractSemver(b)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export async function checkGitTagUpdate(): Promise<AppUpdateInfo | null> {
  try {
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=10`,
      {
        cache: 'no-store',
        headers: { Accept: 'application/vnd.github+json' }
      }
    );

    if (res.ok) {
      const releases = await res.json();
      if (Array.isArray(releases)) {
        const validReleases = releases
          .filter((r: any) => !r.draft && extractSemver(r.tag_name || r.name) !== '0.0.0')
          .sort((a: any, b: any) =>
            compareSemver(
              extractSemver(b.tag_name || b.name),
              extractSemver(a.tag_name || a.name)
            )
          );

        if (validReleases.length > 0) {
          const latest = validReleases[0];
          const latestVersion = extractSemver(latest.tag_name || latest.name);
          const apkAsset = Array.isArray(latest.assets)
            ? latest.assets.find(
                (a: any) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk')
              )
            : null;

          return {
            hasUpdate: compareSemver(latestVersion, CURRENT_APP_VERSION) > 0,
            currentVersion: CURRENT_APP_VERSION,
            latestVersion,
            releaseNotes: latest.body || 'อัปเดตประสิทธิภาพและฟีเจอร์ใหม่สำหรับ Localify',
            downloadUrl: apkAsset?.browser_download_url || latest.html_url
          };
        }
      }
    }

    const tagRes = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/tags?per_page=20`,
      {
        cache: 'no-store',
        headers: { Accept: 'application/vnd.github+json' }
      }
    );
    if (!tagRes.ok) return null;
    const tags = await tagRes.json();
    if (!Array.isArray(tags) || tags.length === 0) return null;

    const sortedTags = tags
      .filter((t: any) => extractSemver(t.name) !== '0.0.0')
      .sort((a: any, b: any) => compareSemver(extractSemver(b.name), extractSemver(a.name)));

    if (sortedTags.length === 0) return null;

    const rawTag = String(sortedTags[0].name || '');
    const latestVersion = extractSemver(rawTag);

    return {
      hasUpdate: compareSemver(latestVersion, CURRENT_APP_VERSION) > 0,
      currentVersion: CURRENT_APP_VERSION,
      latestVersion,
      releaseNotes: `พบเวอร์ชันใหม่ ${rawTag} บน GitHub`,
      downloadUrl: `https://github.com/${GITHUB_REPO}/releases/tag/${rawTag}`
    };
  } catch {
    return null;
  }
}