// src/lib/services/appUpdater.ts
export interface AppUpdateInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseNotes: string;
  downloadUrl: string;
}

const GITHUB_REPO = 'ShoperGamer/Localify';
export const CURRENT_APP_VERSION = (import.meta.env.VITE_APP_VERSION || '1.0.0').replace(/^v/i, '');

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export async function checkGitTagUpdate(): Promise<AppUpdateInfo | null> {
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' }
    });

    if (res.ok) {
      const data = await res.json();
      const latestTag = String(data.tag_name || '').replace(/^v/i, '');
      if (!latestTag) return null;

      const apkAsset = Array.isArray(data.assets)
        ? data.assets.find((a: any) => typeof a.name === 'string' && a.name.endsWith('.apk'))
        : null;

      return {
        hasUpdate: compareSemver(latestTag, CURRENT_APP_VERSION) > 0,
        currentVersion: CURRENT_APP_VERSION,
        latestVersion: latestTag,
        releaseNotes: data.body || 'อัปเดตประสิทธิภาพและฟีเจอร์ใหม่สำหรับ Localify',
        downloadUrl: apkAsset?.browser_download_url || data.html_url
      };
    }

    const tagRes = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/tags`);
    if (!tagRes.ok) return null;
    const tags = await tagRes.json();
    if (!Array.isArray(tags) || tags.length === 0) return null;

    const latestTag = String(tags[0].name || '').replace(/^v/i, '');
    return {
      hasUpdate: compareSemver(latestTag, CURRENT_APP_VERSION) > 0,
      currentVersion: CURRENT_APP_VERSION,
      latestVersion: latestTag,
      releaseNotes: `พบเวอร์ชันใหม่ v${latestTag} บน GitHub`,
      downloadUrl: `https://github.com/${GITHUB_REPO}/releases/tag/v${latestTag}`
    };
  } catch {
    return null;
  }
}