import { App } from '@capacitor/app';
import { PluginListenerHandle, registerPlugin } from '@capacitor/core';

type ReleaseAsset = {
  name: string;
  browser_download_url: string;
  size?: number;
};

type GitHubRelease = {
  tag_name: string;
  name: string;
  body: string;
  assets: ReleaseAsset[];
};

type PackageJson = {
  version?: string;
};

type RemoteRelease = {
  latestVersion: string;
  assetName: string;
  assetUrl: string;
  assetSize: number;
  releaseNotes: string;
};

export type AppUpdateInfo = {
  currentVersion: string;
  latestVersion: string;
  assetName: string;
  assetUrl: string;
  assetSize: number;
  releaseNotes: string;
  hasUpdate: boolean;
};

export type AppUpdateProgress = {
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  stage: 'downloading' | 'installing' | string;
  indeterminate?: boolean;
};

type AndroidUpdaterPlugin = {
  installApk(options: { apkUrl: string; fileName: string }): Promise<void>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (progress: AppUpdateProgress) => void,
  ): Promise<PluginListenerHandle>;
};

const AndroidUpdater = registerPlugin<AndroidUpdaterPlugin>('AndroidUpdater');

const REPO = 'boomoodxf/wahaha-socks';

// api.github.com is the freshest source, but unauthenticated requests are
// limited to 60/hour per IP and shared carrier NATs hit 403 quickly. The raw
// package.json and the jsDelivr mirrors have no such quota, so they act as
// fallbacks when the API refuses the request.
const RELEASE_API_URL = `https://api.github.com/repos/${REPO}/releases/latest`;
const PACKAGE_RAW_URL = `https://raw.githubusercontent.com/${REPO}/main/package.json`;
const PACKAGE_CDN_URLS = [
  `https://cdn.jsdelivr.net/gh/${REPO}@main/package.json`,
  `https://fastly.jsdelivr.net/gh/${REPO}@main/package.json`,
];

const API_TIMEOUT_MS = 4500;
const RAW_TIMEOUT_MS = 5000;
const CDN_TIMEOUT_MS = 6000;

const normalizeVersion = (version: string) => version.replace(/^v/i, '').trim();

const compareVersions = (a: string, b: string) => {
  const left = normalizeVersion(a).split('.').map((part) => Number.parseInt(part, 10) || 0);
  const right = normalizeVersion(b).split('.').map((part) => Number.parseInt(part, 10) || 0);
  const length = Math.max(left.length, right.length);

  for (let i = 0; i < length; i += 1) {
    const diff = (left[i] || 0) - (right[i] || 0);
    if (diff !== 0) return diff;
  }

  return 0;
};

const fetchJson = async <T>(url: string, signal: AbortSignal): Promise<T> => {
  const response = await fetch(url, {
    signal,
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return (await response.json()) as T;
};

const withTimeout = <T>(task: (signal: AbortSignal) => Promise<T>, timeoutMs: number): Promise<T> => {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  return task(controller.signal).finally(() => window.clearTimeout(timer));
};

const firstSuccess = <T>(tasks: Promise<T>[]): Promise<T> =>
  new Promise((resolve, reject) => {
    let remaining = tasks.length;
    let settled = false;

    tasks.forEach((task) => {
      task.then(
        (value) => {
          if (settled) return;
          settled = true;
          resolve(value);
        },
        () => {
          remaining -= 1;
          if (remaining === 0 && !settled) {
            reject(new Error('all update sources failed'));
          }
        },
      );
    });
  });

const buildRelease = (version: string, assetSize = 0, releaseNotes = ''): RemoteRelease => {
  const latestVersion = normalizeVersion(version);

  if (!/^\d+(\.\d+)*$/.test(latestVersion)) {
    throw new Error('invalid version');
  }

  const assetName = `wahaha-release-${latestVersion}.apk`;

  return {
    latestVersion,
    assetName,
    assetUrl: `https://github.com/${REPO}/releases/download/v${latestVersion}/${assetName}`,
    assetSize,
    releaseNotes,
  };
};

const fetchFromApi = (signal: AbortSignal): Promise<RemoteRelease> =>
  fetchJson<GitHubRelease>(RELEASE_API_URL, signal).then((release) => {
    const asset = release.assets?.find((item) => /^wahaha-release-.*\.apk$/i.test(item.name));

    if (!asset) {
      throw new Error('latest release has no apk asset');
    }

    return buildRelease(
      release.tag_name || release.name || '',
      asset.size || 0,
      release.body || '',
    );
  });

const fetchFromPackage = (url: string) => (signal: AbortSignal): Promise<RemoteRelease> =>
  fetchJson<PackageJson>(url, signal).then((pkg) => buildRelease(pkg.version || ''));

const resolveLatestRelease = async (): Promise<RemoteRelease> => {
  // The API and raw file are both fresh; take whichever answers first.
  try {
    return await firstSuccess([
      withTimeout(fetchFromApi, API_TIMEOUT_MS),
      withTimeout(fetchFromPackage(PACKAGE_RAW_URL), RAW_TIMEOUT_MS),
    ]);
  } catch {
    // Both failed (offline, blocked, or 403 rate limit); try CDN mirrors.
  }

  for (const url of PACKAGE_CDN_URLS) {
    try {
      return await withTimeout(fetchFromPackage(url), CDN_TIMEOUT_MS);
    } catch {
      // Try the next mirror.
    }
  }

  throw new Error('无法连接更新服务，请检查网络后重试');
};

const readCurrentVersion = async (): Promise<string> => {
  try {
    const appInfo = await App.getInfo();
    if (appInfo?.version) return normalizeVersion(appInfo.version);
  } catch {
    // Not running inside the native shell (browser preview).
  }

  return typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
};

export const checkForAppUpdate = async (): Promise<AppUpdateInfo> => {
  const [currentVersion, release] = await Promise.all([readCurrentVersion(), resolveLatestRelease()]);

  return {
    currentVersion,
    latestVersion: release.latestVersion,
    assetName: release.assetName,
    assetUrl: release.assetUrl,
    assetSize: release.assetSize,
    releaseNotes: release.releaseNotes,
    hasUpdate: compareVersions(release.latestVersion, currentVersion) > 0,
  };
};

export const installLatestApk = async (
  apkUrl: string,
  fileName: string,
  onProgress?: (progress: AppUpdateProgress) => void,
) => {
  let listener: PluginListenerHandle | undefined;

  try {
    if (onProgress) {
      listener = await AndroidUpdater.addListener('downloadProgress', onProgress);
    }

    await AndroidUpdater.installApk({ apkUrl, fileName });
  } finally {
    await listener?.remove();
  }
};
