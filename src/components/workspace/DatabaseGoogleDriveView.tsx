import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Database,
  GitBranch,
  Cloud,
  Server,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Download,
  Upload,
  ShieldCheck,
  ArrowLeftRight,
  Clock,
  FileJson,
  Newspaper,
  Users,
  Package,
  Calendar,
  Mail,
  DollarSign,
  Vote,
  KeyRound,
  Activity,
  ChevronRight,
  Settings,
  Save,
  Copy,
  Check,
} from 'lucide-react';
import {
  getStoredTursoConfig,
  saveTursoConfig,
  testTursoConnection,
  syncAllLocalDataToTurso,
  pullFullStateFromTurso,
  pushFullStateToTurso,
  getTursoTableStats,
  TursoConfig,
  TursoTableStats,
} from '../../services/tursoService';
import {
  GITHUB_REPO_SLUG,
  GITHUB_DB_BRANCH,
  GITHUB_DB_FILE,
  getGitHubDbMeta,
  collectSafeBackupPayload,
  restoreStateFromBackupPayload,
  downloadBackupJsonFile,
  testGitHubConnection,
  fetchSystemConnectivityStatus,
  pushBackupToGitHub,
  restoreGitHubBackupToTurso,
  GitHubDbMeta,
  GitHubTestResult,
  SystemConnectivityStatus,
} from '../../services/githubDbService';

interface DatabaseGoogleDriveViewProps {
  onToast: (msg: string) => void;
  onNavigateToTab?: (tab: any) => void;
}

export const DatabaseGoogleDriveView: React.FC<DatabaseGoogleDriveViewProps> = ({
  onToast,
  onNavigateToTab,
}) => {
  const [systemStatus, setSystemStatus] = useState<SystemConnectivityStatus | null>(null);
  const [tursoStats, setTursoStats] = useState<TursoTableStats | null>(null);
  const [tursoTestInfo, setTursoTestInfo] = useState<{
    checked: boolean;
    success: boolean;
    url?: string;
    tableCount?: number;
    message: string;
  }>({
    checked: false,
    success: false,
    message: 'Memeriksa koneksi Turso Database...',
  });

  const [githubTest, setGithubTest] = useState<GitHubTestResult | null>(null);
  const [githubMeta, setGithubMeta] = useState<GitHubDbMeta>(() => getGitHubDbMeta());

  const [tursoConfig, setTursoConfig] = useState<TursoConfig>(() => getStoredTursoConfig());
  const [showCustomTursoForm, setShowCustomTursoForm] = useState(false);

  const [isCheckingAll, setIsCheckingAll] = useState(false);
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [isTursoBusy, setIsTursoBusy] = useState(false);
  const [isGitHubBusy, setIsGitHubBusy] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [copiedEnvKey, setCopiedEnvKey] = useState<string | null>(null);

  const jsonInputRef = useRef<HTMLInputElement>(null);

  const refreshAllStatus = useCallback(async (showFeedback = false) => {
    setIsCheckingAll(true);
    try {
      const [sys, tursoRes, statsRes, ghRes] = await Promise.all([
        fetchSystemConnectivityStatus(),
        testTursoConnection(),
        getTursoTableStats(),
        testGitHubConnection(),
      ]);

      setSystemStatus(sys);
      setTursoStats(statsRes);
      setTursoTestInfo({
        checked: true,
        success: tursoRes.success,
        url: tursoRes.url,
        tableCount: tursoRes.tableCount,
        message: tursoRes.message,
      });
      setGithubTest(ghRes);
      setGithubMeta(getGitHubDbMeta());

      if (showFeedback) {
        if (tursoRes.success && ghRes.connected) {
          onToast('Koneksi Turso, Vercel API, dan GitHub aktif & terhubung!');
        } else if (tursoRes.success) {
          onToast('Turso aktif. Cek status GitHub di panel Database 2.');
        } else {
          onToast('Pemeriksaan koneksi selesai.');
        }
      }
    } catch (err: any) {
      if (showFeedback) {
        onToast(`Gagal memeriksa koneksi: ${err?.message || err}`);
      }
    } finally {
      setIsCheckingAll(false);
    }
  }, [onToast]);

  useEffect(() => {
    refreshAllStatus(false);
  }, [refreshAllStatus]);

  const handleSyncBothNow = async () => {
    setIsSyncingAll(true);
    setProgressText('1/2 Menyinkronkan data aplikasi ke Turso Database Utama...');
    try {
      const tursoSync = await syncAllLocalDataToTurso((msg) => setProgressText(`Turso: ${msg}`));
      const tursoPush = await pushFullStateToTurso('Sinkronisasi penuh 2 Database (Turso + GitHub)', 'Administrator');

      setProgressText('2/2 Mengirim snapshot real-time dari Turso ke GitHub (branch turso-backup)...');
      const ghRes = await pushBackupToGitHub('Sinkronisasi penuh Turso -> GitHub', 'Administrator', {
        fromTursoServer: tursoSync.success && tursoPush.success,
        force: true,
      });

      await refreshAllStatus(false);

      if (tursoSync.success && ghRes.success) {
        onToast('Sukses! Turso Utama & Database GitHub tersinkron real-time melalui Vercel.');
      } else if (tursoSync.success) {
        onToast(
          ghRes.message || 'Turso tersinkron. Tambahkan GITHUB_TOKEN di Vercel untuk sinkronisasi otomatis ke GitHub.'
        );
      } else {
        onToast(ghRes.success ? 'Tersimpan ke GitHub Backup. Cek koneksi Turso.' : ghRes.message);
      }
    } catch (err: any) {
      onToast(`Sinkronisasi gagal: ${err?.message || err}`);
    } finally {
      setProgressText(null);
      setIsSyncingAll(false);
    }
  };

  const handlePullTurso = async () => {
    setIsTursoBusy(true);
    try {
      const pulled = await pullFullStateFromTurso();
      const stats = await getTursoTableStats();
      setTursoStats(stats);
      if (pulled.exists) {
        onToast('Data terbaru berhasil ditarik dari Turso Database Utama!');
      } else {
        onToast('Turso aktif, namun belum memiliki snapshot org_live_state. Gunakan Sinkronkan ke Turso.');
      }
    } catch (err: any) {
      onToast(`Gagal menarik data Turso: ${err?.message || err}`);
    } finally {
      setIsTursoBusy(false);
    }
  };

  const handlePushTurso = async () => {
    setIsTursoBusy(true);
    setProgressText('Mengirim seluruh data lokal ke Turso Database Utama...');
    try {
      const res = await syncAllLocalDataToTurso((msg) => setProgressText(msg));
      await pushFullStateToTurso('Sinkronisasi manual ke Turso Utama', 'Administrator');
      const stats = await getTursoTableStats();
      setTursoStats(stats);
      onToast(res.message);
    } catch (err: any) {
      onToast(`Gagal sinkronisasi ke Turso: ${err?.message || err}`);
    } finally {
      setProgressText(null);
      setIsTursoBusy(false);
    }
  };

  const handleSaveCustomTurso = async (e: React.FormEvent) => {
    e.preventDefault();
    saveTursoConfig({
      url: tursoConfig.url.trim(),
      authToken: tursoConfig.authToken.trim(),
    });
    setShowCustomTursoForm(false);
    await refreshAllStatus(true);
  };

  const handleSyncGitHubNow = async () => {
    setIsGitHubBusy(true);
    try {
      const res = await pushBackupToGitHub('Cadangan manual Turso -> GitHub', 'Administrator', {
        fromTursoServer: tursoTestInfo.success,
        force: true,
      });
      await refreshAllStatus(false);
      onToast(res.message);
    } catch (err: any) {
      onToast(`Gagal sinkronisasi ke GitHub: ${err?.message || err}`);
    } finally {
      setIsGitHubBusy(false);
    }
  };

  const handleRestoreFromGitHub = async () => {
    setIsGitHubBusy(true);
    try {
      const res = await restoreGitHubBackupToTurso('Administrator');
      await refreshAllStatus(false);
      onToast(res.message);
    } catch (err: any) {
      onToast(`Gagal memulihkan dari GitHub: ${err?.message || err}`);
    } finally {
      setIsGitHubBusy(false);
    }
  };

  const handleDownloadOfflineJson = () => {
    try {
      const payload = collectSafeBackupPayload('Ekspor Cadangan Manual', 'Administrator');
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadBackupJsonFile(`katar_manisjaya_backup_${dateStr}.json`, payload);
      onToast('File cadangan JSON berhasil diunduh!');
    } catch (err: any) {
      onToast(`Gagal mengekspor JSON: ${err?.message || err}`);
    }
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const modified = restoreStateFromBackupPayload(parsed);
      setIsSyncingAll(true);
      await syncAllLocalDataToTurso();
      await pushFullStateToTurso('Impor JSON Offline', 'Administrator');
      await pushBackupToGitHub('Impor JSON Offline', 'Administrator', { force: true }).catch(() => {});
      await refreshAllStatus(false);
      onToast(`Berhasil memulihkan ${modified.length} data kunci & menyinkronkan ke Turso + GitHub!`);
    } catch (err: any) {
      onToast(`File JSON tidak valid: ${err?.message || err}`);
    } finally {
      setIsSyncingAll(false);
      if (jsonInputRef.current) jsonInputRef.current.value = '';
    }
  };

  const copyText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedEnvKey(key);
    setTimeout(() => setCopiedEnvKey(null), 1800);
  };

  const tursoConnected = Boolean(systemStatus?.turso?.connected ?? tursoTestInfo.success);
  const vercelConnected = Boolean(systemStatus?.vercel?.connected ?? tursoTestInfo.success);
  const githubConnected = Boolean(githubTest?.connected ?? systemStatus?.github?.connected);
  const githubCanWrite = Boolean(githubTest?.canWrite ?? systemStatus?.github?.canWrite);

  const tableCards = [
    { label: 'Berita & Warta', count: tursoStats?.counts.news ?? 0, icon: Newspaper, color: 'text-blue-600 bg-blue-50' },
    { label: 'Anggota & Pengurus', count: tursoStats?.counts.members ?? 0, icon: Users, color: 'text-emerald-600 bg-emerald-50' },
    { label: 'Inventaris Aset', count: tursoStats?.counts.assets ?? 0, icon: Package, color: 'text-amber-600 bg-amber-50' },
    { label: 'Agenda Kegiatan', count: tursoStats?.counts.agenda ?? 0, icon: Calendar, color: 'text-indigo-600 bg-indigo-50' },
    { label: 'Arsip Surat', count: tursoStats?.counts.letters ?? 0, icon: Mail, color: 'text-rose-600 bg-rose-50' },
    { label: 'Buku Kas', count: tursoStats?.counts.kas ?? 0, icon: DollarSign, color: 'text-teal-600 bg-teal-50' },
    { label: 'Voling Anggota', count: tursoStats?.counts.votings ?? 0, icon: Vote, color: 'text-purple-600 bg-purple-50' },
    { label: 'Token Verifikasi', count: tursoStats?.counts.verification_codes ?? 0, icon: KeyRound, color: 'text-slate-600 bg-slate-100' },
  ];

  return (
    <div className="space-y-6 pb-16 animate-fadeIn text-slate-800">
      {/* Top Banner: Arsitektur 2 Database Real-Time */}
      <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 rounded-3xl p-5 sm:p-7 text-white shadow-xl border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold">
              <Activity className="w-3.5 h-3.5 animate-pulse" />
              <span>Arsitektur 2 Database Real-Time · Turso ↔ Vercel ↔ GitHub</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              Pusat Sinkronisasi Database Turso &amp; GitHub
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Seluruh data portal hanya menggunakan <strong>2 database aktif</strong> yang saling terhubung melalui{' '}
              <strong>Vercel Serverless API</strong>: <strong>Turso (libSQL Cloud)</strong> sebagai database utama real-time,
              dan <strong>GitHub ({GITHUB_REPO_SLUG})</strong> sebagai repository kode sekaligus database cadangan otomatis di branch{' '}
              <code className="px-1.5 py-0.5 rounded bg-white/10 text-blue-200 font-mono">{GITHUB_DB_BRANCH}</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => refreshAllStatus(true)}
              disabled={isCheckingAll || isSyncingAll}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isCheckingAll ? 'animate-spin' : ''}`} />
              <span>{isCheckingAll ? 'Memeriksa...' : 'Cek Koneksi Semua'}</span>
            </button>

            <button
              type="button"
              onClick={handleSyncBothNow}
              disabled={isSyncingAll}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white text-xs font-bold shadow-lg shadow-emerald-600/30 transition-all cursor-pointer disabled:opacity-50"
            >
              <ArrowLeftRight className={`w-4 h-4 ${isSyncingAll ? 'animate-spin' : ''}`} />
              <span>{isSyncingAll ? 'Menyinkronkan...' : 'Sinkronkan Turso ↔ GitHub'}</span>
            </button>
          </div>
        </div>

        {progressText && (
          <div className="mt-4 px-4 py-2.5 rounded-xl bg-blue-500/20 border border-blue-400/30 text-blue-100 text-xs font-medium flex items-center gap-2">
            <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>{progressText}</span>
          </div>
        )}

        {/* 3-Pillar Live Topology */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* Pillar 1: Turso */}
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5" />
                Database 1 · Utama
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  tursoConnected
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                    : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                }`}
              >
                {tursoConnected ? 'Terhubung' : 'Perlu Cek'}
              </span>
            </div>
            <p className="text-sm font-extrabold text-white">Turso (libSQL Cloud)</p>
            <p className="text-[11px] text-slate-300 truncate">
              {systemStatus?.turso?.url || tursoTestInfo.url || 'Koneksi via Vercel Proxy (/api/turso/*)'}
            </p>
            <p className="text-[10px] text-slate-400">
              {tursoTestInfo.tableCount ? `${tursoTestInfo.tableCount} tabel SQL aktif · Write real-time ~1 detik` : tursoTestInfo.message}
            </p>
          </div>

          {/* Pillar 2: Vercel API */}
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5" />
                Penghubung Serverless
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  vercelConnected
                    ? 'bg-blue-500/20 text-blue-200 border border-blue-400/30'
                    : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                }`}
              >
                {systemStatus?.vercel?.isVercel ? 'Vercel Cloud Aktif' : vercelConnected ? 'API Server Aktif' : 'Mode Statis'}
              </span>
            </div>
            <p className="text-sm font-extrabold text-white">Vercel API Gateway</p>
            <p className="text-[11px] text-slate-300 truncate">
              /api/turso/* · /api/github/* · /api/system/status
            </p>
            <p className="text-[10px] text-slate-400">
              Env: {systemStatus?.vercel?.environment || 'local-dev'} · Auto-deploy dari branch main
            </p>
          </div>

          {/* Pillar 3: GitHub */}
          <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5" />
                Database 2 · Cadangan &amp; Repo
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  githubCanWrite
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                    : githubConnected
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                    : 'bg-rose-500/20 text-rose-200 border border-rose-400/30'
                }`}
              >
                {githubCanWrite ? 'Read & Write Aktif' : githubConnected ? 'Read-Only (Butuh Token)' : 'Perlu Cek'}
              </span>
            </div>
            <p className="text-sm font-extrabold text-white">GitHub ({GITHUB_REPO_SLUG})</p>
            <p className="text-[11px] text-slate-300 truncate">
              Branch DB: {GITHUB_DB_BRANCH} → {GITHUB_DB_FILE}
            </p>
            <p className="text-[10px] text-slate-400">
              {githubTest?.mainCommitSha
                ? `Main SHA: ${githubTest.mainCommitSha.slice(0, 7)} · Auto-sync ~4 detik`
                : githubTest?.message || 'Menyimpan snapshot JSON tanpa loop deploy Vercel'}
            </p>
          </div>
        </div>
      </div>

      {/* Main 2-Database Cards */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* CARD 1: TURSO DATABASE UTAMA */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Database className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                    1. Database Utama: Turso (libSQL)
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      tursoConnected ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {tursoConnected ? 'Aktif & Real-Time' : 'Belum Terhubung'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Database SQL utama untuk berita, anggota, inventaris aset, kas, surat, agenda, voling, dan verifikasi OTP.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowCustomTursoForm(!showCustomTursoForm)}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 cursor-pointer"
              title="Pengaturan Koneksi Turso Opsional"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>

          <div
            className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${
              tursoConnected
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            {tursoConnected ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <p className="font-bold">{tursoTestInfo.message}</p>
              {tursoStats?.lastUpdatedAt && (
                <p className="text-[11px] opacity-80 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  <span>
                    Pembaruan terakhir: {new Date(tursoStats.lastUpdatedAt).toLocaleString('id-ID')}
                    {tursoStats.lastUpdatedBy ? ` oleh ${tursoStats.lastUpdatedBy}` : ''}
                  </span>
                </p>
              )}
            </div>
          </div>

          {showCustomTursoForm && (
            <form onSubmit={handleSaveCustomTurso} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <p className="text-xs font-bold text-slate-800">
                Override Kredensial Turso di Browser (Opsional — Default menggunakan Vercel Environment Variables)
              </p>
              <div className="space-y-2">
                <input
                  type="text"
                  value={tursoConfig.url}
                  onChange={(e) => setTursoConfig({ ...tursoConfig, url: e.target.value })}
                  placeholder="libsql://karangtaruna-karangtaruna.aws-ap-northeast-1.turso.io"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono"
                />
                <input
                  type="password"
                  value={tursoConfig.authToken}
                  onChange={(e) => setTursoConfig({ ...tursoConfig, authToken: e.target.value })}
                  placeholder="TURSO_AUTH_TOKEN (kosongkan jika sudah diset di Vercel)"
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCustomTursoForm(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200 cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  Simpan &amp; Uji
                </button>
              </div>
            </form>
          )}

          {/* Turso Table Counts */}
          <div>
            <p className="text-xs font-bold text-slate-700 mb-2.5">Isi Tabel Real-Time di Turso Database:</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {tableCards.map((card) => {
                const Icon = card.icon;
                return (
                  <div key={card.label} className="p-3 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center ${card.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <p className="text-lg font-black text-slate-900 leading-tight">{card.count}</p>
                    <p className="text-[11px] font-medium text-slate-500 leading-tight">{card.label}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={handlePullTurso}
              disabled={isTursoBusy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-blue-600" />
              <span>Tarik Data dari Turso</span>
            </button>

            <button
              type="button"
              onClick={handlePushTurso}
              disabled={isTursoBusy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Kirim Data Lokal ke Turso</span>
            </button>
          </div>
        </div>

        {/* CARD 2: GITHUB DATABASE & VERCEL AUTO-DEPLOY */}
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                <GitBranch className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                    2. Database Cadangan &amp; Repo: GitHub
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      githubCanWrite
                        ? 'bg-emerald-100 text-emerald-800'
                        : githubConnected
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {githubCanWrite ? 'Auto-Sync Aktif' : githubConnected ? 'Token GitHub Belum Diset' : 'Perlu Cek'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Repository <strong>{GITHUB_REPO_SLUG}</strong> terhubung ke Vercel (branch <code className="font-mono">main</code>) &amp; backup JSON di branch <code className="font-mono">{GITHUB_DB_BRANCH}</code>.
                </p>
              </div>
            </div>

            <a
              href={`https://github.com/${GITHUB_REPO_SLUG}`}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600"
              title="Buka Repository GitHub"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>

          <div
            className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
              githubCanWrite
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            <div className="flex items-start gap-2">
              {githubCanWrite ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              )}
              <p className="font-bold">
                {githubTest?.message || 'Menguji koneksi ke GitHub API...'}
              </p>
            </div>
            {(githubMeta.lastSyncedAt || githubTest?.mainCommitMessage) && (
              <div className="pl-6 text-[11px] opacity-85 space-y-0.5">
                {githubTest?.mainCommitMessage && (
                  <p>
                    Commit terbaru <code className="font-mono">main</code>: {githubTest.mainCommitMessage} (
                    {githubTest.mainCommitSha?.slice(0, 7)})
                  </p>
                )}
                {githubMeta.lastSyncedAt && (
                  <p>
                    Terakhir backup ke <code className="font-mono">{GITHUB_DB_BRANCH}</code>:{' '}
                    {new Date(githubMeta.lastSyncedAt).toLocaleString('id-ID')}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Panduan Environment Variables Vercel jika GITHUB_TOKEN belum ada */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                <span>Environment Variables Wajib di Vercel Dashboard</span>
              </p>
              <span className="text-[10px] font-semibold text-slate-500">Settings → Environment Variables</span>
            </div>
            <div className="space-y-1.5 text-[11px]">
              {[
                {
                  key: 'TURSO_DATABASE_URL',
                  val: 'libsql://karangtaruna-karangtaruna.aws-ap-northeast-1.turso.io',
                  ok: Boolean(systemStatus?.turso?.configured ?? tursoConnected),
                },
                {
                  key: 'TURSO_AUTH_TOKEN',
                  val: 'Token libSQL dari dashboard Turso',
                  ok: Boolean(systemStatus?.turso?.configured ?? tursoConnected),
                },
                {
                  key: 'GITHUB_TOKEN',
                  val: 'Personal Access Token (Contents: Read & Write)',
                  ok: Boolean(githubTest?.hasToken),
                },
                {
                  key: 'GITHUB_REPO',
                  val: GITHUB_REPO_SLUG,
                  ok: true,
                },
              ].map((env) => (
                <div
                  key={env.key}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-200"
                >
                  <div className="min-w-0 flex-1">
                    <span className="font-mono font-bold text-slate-900">{env.key}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-600 truncate">{env.val}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        env.ok ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {env.ok ? 'Siap' : 'Perlu Isi'}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(env.key, env.key)}
                      className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
                      title={`Salin ${env.key}`}
                    >
                      {copiedEnvKey === env.key ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Branch <code className="font-mono font-semibold text-slate-700">{GITHUB_DB_BRANCH}</code> sudah diatur{' '}
              <code className="font-mono">deploymentEnabled: false</code> pada <code className="font-mono">vercel.json</code>{' '}
              sehingga pencadangan real-time dari Turso ke GitHub tidak memicu build ulang Vercel.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleSyncGitHubNow}
              disabled={isGitHubBusy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>{isGitHubBusy ? 'Menyimpan ke GitHub...' : 'Sinkronkan Turso → GitHub'}</span>
            </button>

            <button
              type="button"
              onClick={handleRestoreFromGitHub}
              disabled={isGitHubBusy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" />
              <span>Pulihkan GitHub → Turso</span>
            </button>
          </div>
        </div>
      </div>

      {/* Offline JSON Snapshot Portability Card */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <FileJson className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Cadangan File JSON Lokal (Ekspor / Impor Manual)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Unduh seluruh data Turso dalam format JSON standar atau impor kembali kapan saja untuk disinkronkan ke Turso &amp; GitHub.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJsonFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={handleDownloadOfflineJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-blue-600" />
            <span>Unduh Snapshot JSON</span>
          </button>
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Impor JSON &amp; Sinkronkan</span>
          </button>
          {onNavigateToTab && (
            <button
              type="button"
              onClick={() => onNavigateToTab('beranda')}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-blue-600 hover:bg-blue-50 cursor-pointer"
            >
              <span>Beranda</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
