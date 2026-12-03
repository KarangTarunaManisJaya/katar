/**
 * GitHub Database & Repo Sync Service
 * Database 2 (Backup & Sinkronisasi Real-Time) untuk Karang Taruna Manis Jaya
 * Terhubung ke Turso Utama melalui Vercel Serverless API (/api/github/* & /api/system/status)
 * Repository: KarangTarunaManisJaya/katar · Branch DB: turso-backup · File: database/turso_backup.json
 */

import {
  collectLocalTursoState,
  isTursoSyncedKey,
  pushFullStateToTurso,
  saveNewsToTurso,
  saveMemberToTurso,
  saveAssetToTurso,
  saveAgendaToTurso,
  saveLetterToTurso,
  saveKasToTurso,
  saveVotingToTurso,
  withTursoSyncSuppressed,
  TursoSyncStatus,
} from './tursoService';

export const GITHUB_REPO_SLUG = 'KarangTarunaManisJaya/katar';
export const GITHUB_DB_BRANCH = 'turso-backup';
export const GITHUB_DB_FILE = 'database/turso_backup.json';
const GITHUB_SYNC_META_KEY = 'kt_github_db_meta_v1';

const isJsonResponse = (res: Response): boolean =>
  (res.headers.get('content-type') || '').toLowerCase().includes('application/json');

export interface GitHubDbMeta {
  repo: string;
  branch: string;
  filePath: string;
  lastSyncedAt: string | null;
  lastCommitSha: string | null;
  lastCommitUrl: string | null;
  lastError: string | null;
}

export interface GitHubTestResult {
  success: boolean;
  connected: boolean;
  hasToken: boolean;
  canWrite: boolean;
  repo: string;
  defaultBranch?: string;
  branch: string;
  filePath: string;
  backupBranchExists?: boolean;
  backupFileExists?: boolean;
  backupFileSize?: number;
  backupFileSha?: string;
  mainCommitSha?: string;
  mainCommitDate?: string;
  mainCommitMessage?: string;
  htmlUrl?: string;
  runtime?: string;
  message: string;
}

export interface SystemConnectivityStatus {
  success: boolean;
  timestamp: string;
  databases: string[];
  turso: {
    connected: boolean;
    configured: boolean;
    url: string;
    tableCount: number;
    lastUpdatedAt: string | null;
    message: string;
  };
  github: {
    connected: boolean;
    hasToken: boolean;
    canWrite: boolean;
    repo: string;
    defaultBranch?: string;
    branch: string;
    filePath: string;
    backupBranchExists: boolean;
    backupFileExists: boolean;
    mainCommitSha: string;
    mainCommitDate: string;
    message: string;
  };
  vercel: {
    connected: boolean;
    isVercel: boolean;
    environment: string;
    region: string;
    url: string;
    runtime: string;
  };
}

export const getGitHubDbMeta = (): GitHubDbMeta => {
  try {
    const raw = localStorage.getItem(GITHUB_SYNC_META_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        repo: parsed.repo || GITHUB_REPO_SLUG,
        branch: parsed.branch || GITHUB_DB_BRANCH,
        filePath: parsed.filePath || GITHUB_DB_FILE,
        lastSyncedAt: parsed.lastSyncedAt || null,
        lastCommitSha: parsed.lastCommitSha || null,
        lastCommitUrl: parsed.lastCommitUrl || null,
        lastError: parsed.lastError || null,
      };
    }
  } catch {}
  return {
    repo: GITHUB_REPO_SLUG,
    branch: GITHUB_DB_BRANCH,
    filePath: GITHUB_DB_FILE,
    lastSyncedAt: null,
    lastCommitSha: null,
    lastCommitUrl: null,
    lastError: null,
  };
};

const saveGitHubDbMeta = (patch: Partial<GitHubDbMeta>): GitHubDbMeta => {
  const next: GitHubDbMeta = {
    ...getGitHubDbMeta(),
    ...patch,
  };
  try {
    localStorage.setItem(GITHUB_SYNC_META_KEY, JSON.stringify(next));
  } catch {}
  return next;
};

function hashString(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return hash.toString();
}

let lastPushedGitHubHash = '';
let pendingGitHubSyncPromise: Promise<{ success: boolean; message: string; commitSha?: string }> | null = null;

export const collectSafeBackupPayload = (reason = 'Snapshot Karang Taruna', updatedBy = 'Pengurus') => {
  const data = collectLocalTursoState();
  const counts = {
    news: Array.isArray(data.kt_news_v1) ? data.kt_news_v1.length : 0,
    members: Array.isArray(data.kt_members_v3) ? data.kt_members_v3.length : 0,
    assets: Array.isArray(data.kt_assets_v1) ? data.kt_assets_v1.length : 0,
    agenda: Array.isArray(data.kt_agendas_v1)
      ? data.kt_agendas_v1.length
      : Array.isArray(data.kt_agenda_v1)
      ? data.kt_agenda_v1.length
      : 0,
    letters: Array.isArray(data.kt_surat_items_v2) ? data.kt_surat_items_v2.length : 0,
    kas: Array.isArray(data.kt_kas_entries_v2) ? data.kt_kas_entries_v2.length : 0,
    votings: Array.isArray(data.kt_votings_v1) ? data.kt_votings_v1.length : 0,
  };

  return {
    schemaVersion: '2.0',
    source: 'turso-primary-plus-github-backup',
    exportedAt: new Date().toISOString(),
    exportedBy: updatedBy,
    syncReason: reason,
    counts,
    data,
  };
};

export const restoreStateFromBackupPayload = (payload: any): string[] => {
  const dataObj = payload?.data && typeof payload.data === 'object' ? payload.data : payload;
  if (!dataObj || typeof dataObj !== 'object') {
    throw new Error('Format cadangan JSON tidak valid.');
  }

  const modifiedKeys: string[] = [];
  withTursoSyncSuppressed(() => {
    Object.entries(dataObj).forEach(([key, val]) => {
      if (val === undefined || val === null) return;
      if (!isTursoSyncedKey(key)) return;
      const serialized = typeof val === 'string' ? val : JSON.stringify(val);
      if (localStorage.getItem(key) !== serialized) {
        localStorage.setItem(key, serialized);
        modifiedKeys.push(key);
      }
    });
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('kt_database_restored'));
    window.dispatchEvent(
      new CustomEvent('kt_cloud_sync_update', { detail: { modifiedKeys, source: 'github' } })
    );
    if (Array.isArray(dataObj.kt_news_v1)) {
      window.dispatchEvent(
        new CustomEvent('kt_news_updated', { detail: { news: dataObj.kt_news_v1 } })
      );
    }
  }

  return modifiedKeys;
};

export const downloadBackupJsonFile = (filename: string, payload: unknown): void => {
  const jsonStr = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};

export const testGitHubConnection = async (): Promise<GitHubTestResult> => {
  try {
    const res = await fetch('/api/github/test');
    if (res.status === 404 || res.status === 405 || !isJsonResponse(res)) {
      // Fallback cek langsung ke GitHub API publik (mode statis tanpa Vercel API)
      const ghRes = await fetch(`https://api.github.com/repos/${GITHUB_REPO_SLUG}`);
      if (ghRes.ok) {
        const repoJson: any = await ghRes.json();
        return {
          success: true,
          connected: true,
          hasToken: false,
          canWrite: false,
          repo: GITHUB_REPO_SLUG,
          defaultBranch: repoJson?.default_branch || 'main',
          branch: GITHUB_DB_BRANCH,
          filePath: GITHUB_DB_FILE,
          htmlUrl: repoJson?.html_url || `https://github.com/${GITHUB_REPO_SLUG}`,
          message: `Repository GitHub (${GITHUB_REPO_SLUG}) aktif & terbaca (mode statis; untuk auto-tulis jalankan lewat Vercel API).`,
        };
      }
      return {
        success: false,
        connected: false,
        hasToken: false,
        canWrite: false,
        repo: GITHUB_REPO_SLUG,
        branch: GITHUB_DB_BRANCH,
        filePath: GITHUB_DB_FILE,
        message: 'Server API Vercel (/api/github/test) tidak tersedia pada hosting statis.',
      };
    }

    const data = await res.json();
    return data as GitHubTestResult;
  } catch (err: any) {
    return {
      success: false,
      connected: false,
      hasToken: false,
      canWrite: false,
      repo: GITHUB_REPO_SLUG,
      branch: GITHUB_DB_BRANCH,
      filePath: GITHUB_DB_FILE,
      message: err?.message || 'Gagal menguji koneksi GitHub.',
    };
  }
};

export const fetchSystemConnectivityStatus = async (): Promise<SystemConnectivityStatus | null> => {
  try {
    const res = await fetch('/api/system/status');
    if (!res.ok || !isJsonResponse(res)) return null;
    return (await res.json()) as SystemConnectivityStatus;
  } catch {
    return null;
  }
};

export const pushBackupToGitHub = async (
  reason = 'Sinkronisasi real-time Turso -> GitHub',
  updatedBy = 'Pengurus',
  options?: { fromTursoServer?: boolean; force?: boolean }
): Promise<{ success: boolean; skipped?: boolean; configured?: boolean; commitSha?: string; message: string }> => {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { success: false, message: 'Perangkat offline. Sinkronisasi ke GitHub ditunda.' };
  }

  if (pendingGitHubSyncPromise && !options?.force) {
    return pendingGitHubSyncPromise;
  }

  const payload = options?.fromTursoServer ? undefined : collectSafeBackupPayload(reason, updatedBy);
  if (payload && !options?.force) {
    const hash = hashString(JSON.stringify(payload.data));
    if (hash === lastPushedGitHubHash) {
      return { success: true, skipped: true, message: 'Data GitHub sudah mutakhir.' };
    }
  }

  const run = async () => {
    try {
      const res = await fetch('/api/github/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason,
          updatedBy,
          fromTursoServer: Boolean(options?.fromTursoServer),
          ...(payload ? { payload } : {}),
        }),
      });

      if (res.status === 404 || res.status === 405 || !isJsonResponse(res)) {
        return {
          success: false,
          configured: false,
          message: 'API Vercel (/api/github/sync) tidak tersedia di mode statis.',
        };
      }

      const data = await res.json();
      if (res.ok && data.success) {
        if (payload) {
          lastPushedGitHubHash = hashString(JSON.stringify(payload.data));
        }
        saveGitHubDbMeta({
          repo: data.repo || GITHUB_REPO_SLUG,
          branch: data.branch || GITHUB_DB_BRANCH,
          filePath: data.filePath || GITHUB_DB_FILE,
          lastSyncedAt: data.syncedAt || new Date().toISOString(),
          lastCommitSha: data.commitSha || null,
          lastCommitUrl: data.commitUrl || null,
          lastError: null,
        });
        return {
          success: true,
          configured: true,
          commitSha: data.commitSha,
          message: data.message || 'Sinkronisasi ke GitHub berhasil!',
        };
      }

      saveGitHubDbMeta({ lastError: data.message || 'Sinkronisasi GitHub tertunda.' });
      return {
        success: false,
        configured: Boolean(data.configured),
        message: data.message || 'Sinkronisasi ke GitHub belum dikonfigurasi.',
      };
    } catch (err: any) {
      const msg = err?.message || 'Gagal sinkronisasi ke GitHub.';
      saveGitHubDbMeta({ lastError: msg });
      return { success: false, message: msg };
    } finally {
      pendingGitHubSyncPromise = null;
    }
  };

  pendingGitHubSyncPromise = run();
  return pendingGitHubSyncPromise;
};

export const pullBackupFromGitHub = async (): Promise<{
  success: boolean;
  payload?: any;
  message: string;
}> => {
  try {
    const res = await fetch('/api/github/restore');
    if (res.ok && isJsonResponse(res)) {
      const data = await res.json();
      if (data.success && data.payload) {
        return {
          success: true,
          payload: data.payload,
          message: data.message || 'Cadangan database berhasil diambil dari GitHub.',
        };
      }
      return {
        success: false,
        message: data.message || 'Belum ada cadangan database di branch turso-backup GitHub.',
      };
    }
  } catch {}

  // Fallback baca langsung dari raw.githubusercontent.com jika API proxy tidak tersedia
  try {
    const rawUrl = `https://raw.githubusercontent.com/${GITHUB_REPO_SLUG}/${GITHUB_DB_BRANCH}/${GITHUB_DB_FILE}?t=${Date.now()}`;
    const rawRes = await fetch(rawUrl);
    if (rawRes.ok) {
      const payload = await rawRes.json();
      return {
        success: true,
        payload,
        message: `Cadangan database diambil langsung dari GitHub (${GITHUB_REPO_SLUG}/${GITHUB_DB_BRANCH}).`,
      };
    }
  } catch {}

  return {
    success: false,
    message: `Belum ada cadangan tersimpan di GitHub (${GITHUB_REPO_SLUG} branch ${GITHUB_DB_BRANCH}).`,
  };
};

export const restoreGitHubBackupToTurso = async (
  updatedBy = 'Administrator'
): Promise<{ success: boolean; modifiedKeys: string[]; message: string }> => {
  const pulled = await pullBackupFromGitHub();
  if (!pulled.success || !pulled.payload) {
    return {
      success: false,
      modifiedKeys: [],
      message: pulled.message,
    };
  }

  const modifiedKeys = restoreStateFromBackupPayload(pulled.payload);
  const dataObj = pulled.payload?.data && typeof pulled.payload.data === 'object' ? pulled.payload.data : pulled.payload;

  try {
    if (Array.isArray(dataObj.kt_news_v1)) {
      for (const item of dataObj.kt_news_v1) {
        if (item?.id) await saveNewsToTurso(item).catch(() => {});
      }
    }
    if (Array.isArray(dataObj.kt_members_v3)) {
      for (const m of dataObj.kt_members_v3) {
        if (m?.id || m?.username) await saveMemberToTurso(m).catch(() => {});
      }
    }
    if (Array.isArray(dataObj.kt_assets_v1)) {
      for (const a of dataObj.kt_assets_v1) {
        if (a?.id) await saveAssetToTurso(a).catch(() => {});
      }
    }
    const agendaList = dataObj.kt_agendas_v1 || dataObj.kt_agenda_v1;
    if (Array.isArray(agendaList)) {
      for (const ag of agendaList) {
        if (ag?.id) await saveAgendaToTurso(ag).catch(() => {});
      }
    }
    if (Array.isArray(dataObj.kt_surat_items_v2)) {
      for (const l of dataObj.kt_surat_items_v2) {
        if (l?.id) await saveLetterToTurso(l).catch(() => {});
      }
    }
    if (Array.isArray(dataObj.kt_kas_entries_v2)) {
      for (const k of dataObj.kt_kas_entries_v2) {
        if (k?.id) await saveKasToTurso(k).catch(() => {});
      }
    }
    if (Array.isArray(dataObj.kt_votings_v1)) {
      for (const v of dataObj.kt_votings_v1) {
        if (v?.id) await saveVotingToTurso(v).catch(() => {});
      }
    }
    await pushFullStateToTurso('Pemulihan database dari GitHub ke Turso Utama', updatedBy);
  } catch {}

  return {
    success: true,
    modifiedKeys,
    message: 'Database berhasil dipulihkan dari GitHub (turso-backup) dan disinkronkan ke Turso Utama!',
  };
};

export const fetchNewsFromGitHubBackup = async (): Promise<any[]> => {
  const res = await pullBackupFromGitHub();
  if (!res.success || !res.payload) return [];
  const dataObj = res.payload?.data || res.payload;
  const news = dataObj?.kt_news_v1 || dataObj?.kt_activities_v1;
  return Array.isArray(news) ? news : [];
};

export const startGitHubBackupPolling = (
  onStatusChange?: (status: TursoSyncStatus) => void,
  onRemoteUpdateReceived?: (updatedKeys: string[]) => void,
  pollIntervalMs = 15000
): (() => void) => {
  let isMounted = true;
  let lastTimestamp = '';

  const poll = async () => {
    if (!isMounted) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      onStatusChange?.({
        state: 'offline',
        lastSyncedAt: null,
        message: 'Mode Offline: Perubahan tersimpan lokal.',
        isOnline: false,
        pendingOfflineCount: 0,
      });
      return;
    }

    const res = await pullBackupFromGitHub();
    if (!isMounted) return;

    if (res.success && res.payload) {
      const ts = String(res.payload.syncedToGitHubAt || res.payload.exportedAt || new Date().toISOString());
      onStatusChange?.({
        state: 'connected',
        lastSyncedAt: ts,
        message: 'Database GitHub Aktif (Mode Cadangan)',
        isOnline: true,
        pendingOfflineCount: 0,
      });
      if (ts && ts !== lastTimestamp) {
        lastTimestamp = ts;
        const modifiedKeys = restoreStateFromBackupPayload(res.payload);
        if (modifiedKeys.length > 0) {
          onRemoteUpdateReceived?.(modifiedKeys);
        }
      }
    } else {
      onStatusChange?.({
        state: 'connected',
        lastSyncedAt: null,
        message: 'Database Lokal & GitHub Siap (Jalankan API Vercel untuk Turso Real-Time)',
        isOnline: true,
        pendingOfflineCount: 0,
      });
    }
  };

  poll();
  const timer = setInterval(poll, pollIntervalMs);
  return () => {
    isMounted = false;
    clearInterval(timer);
  };
};
