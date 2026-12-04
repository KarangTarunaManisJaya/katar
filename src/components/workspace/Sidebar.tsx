import React, { useState, useEffect } from 'react';
import {
  Home,
  Users,
  Mail,
  FileText,
  BarChart3,
  Package,
  Calendar,
  ShieldCheck,
  Settings,
  Briefcase,
  ChevronRight,
  Megaphone,
  Lock,
  PlusSquare,
  Database,
  X,
  User,
  Cloud,
  KeyRound,
  LogOut,
  ChevronDown,
  Palette,
  Smartphone,
  Archive,
  Vote,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useTheme } from '../../context/ThemeContext';
import { UserAccount, isOwnerAdminAccount } from '../../types/auth';
import { loadPendingRegistrations } from '../../data/membersData';

export type WorkspaceTab =
  | 'beranda'
  | 'ringkasan'
  | 'arsip_kegiatan'
  | 'anggota'
  | 'surat'
  | 'proposal'
  | 'laporan'
  | 'aset'
  | 'jadwal'
  | 'berita'
  | 'tambah_berita'
  | 'kategori'
  | 'galeri'
  | 'database'
  | 'akses'
  | 'pengaturan'
  | 'voting';

interface SidebarProps {
  currentTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  unreadLettersCount?: number;
  archivedCount?: number;
  allowedMenus?: WorkspaceTab[];
  onClose?: () => void;
  currentUser?: UserAccount;
  onOpenDatabaseCenter?: () => void;
  onOpenLoginModal?: () => void;
  onLogout?: () => void;
  onDownloadApk?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  unreadLettersCount = 3,
  archivedCount = 0,
  allowedMenus,
  onClose,
  currentUser: propCurrentUser,
  onOpenDatabaseCenter,
  onOpenLoginModal,
  onLogout,
  onDownloadApk,
}) => {
  const { theme } = useTheme();
  const [showCollapsedMenu, setShowCollapsedMenu] = useState(false);
  const [showProfileDetail, setShowProfileDetail] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [pendingMembersCount, setPendingMembersCount] = useState<number>(() =>
    loadPendingRegistrations().filter((p) => p.status === 'Menunggu Persetujuan').length
  );

  useEffect(() => {
    setAvatarError(false);
  }, [propCurrentUser?.avatar]);

  useEffect(() => {
    const refreshPendingCount = () => {
      setPendingMembersCount(
        loadPendingRegistrations().filter((p) => p.status === 'Menunggu Persetujuan').length
      );
    };
    window.addEventListener('kt_pending_members_updated', refreshPendingCount);
    window.addEventListener('kt_database_restored', refreshPendingCount);
    window.addEventListener('kt_cloud_sync_update', refreshPendingCount);
    return () => {
      window.removeEventListener('kt_pending_members_updated', refreshPendingCount);
      window.removeEventListener('kt_database_restored', refreshPendingCount);
      window.removeEventListener('kt_cloud_sync_update', refreshPendingCount);
    };
  }, []);

  // Active user matching top header (di atas)
  const currentUser = propCurrentUser !== undefined ? propCurrentUser : (() => {
    try {
      const raw = localStorage.getItem('kt_auth_user_v3');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  })();

  const isLoggedIn = Boolean(
    currentUser &&
    currentUser.id &&
    currentUser.id !== 'guest' &&
    typeof window !== 'undefined' &&
    localStorage.getItem('kt_auth_user_v3')
  );

  const isCollapsed = theme?.sidebarState === 'collapsed';
  const showIcon = theme ? theme.showMenuIcon : true;
  const showText = theme ? (!isCollapsed && theme.showMenuText) : true;

  // Determine width based on settings
  const widthClass = isCollapsed
    ? 'w-16'
    : theme?.sidebarWidth === 'kecil'
    ? 'w-52'
    : theme?.sidebarWidth === 'lebar'
    ? 'w-72'
    : 'w-64';

  // Determine sidebar color theme
  const isLight = theme?.sidebarColor === 'light_white';
  const colorClass =
    theme?.sidebarColor === 'black_slate'
      ? 'bg-[#090d16] text-white border-slate-800/80'
      : theme?.sidebarColor === 'karang_taruna_blue'
      ? 'bg-[#1e40af] text-white border-blue-900'
      : theme?.sidebarColor === 'light_white'
      ? 'bg-white text-slate-800 border-r border-slate-200'
      : theme?.sidebarColor === 'deep_indigo'
      ? 'bg-[#1e1b4b] text-white border-indigo-950'
      : 'bg-[#0d1b2a] text-white border-slate-800/80';

  const isOwnerAdmin = isLoggedIn && isOwnerAdminAccount(currentUser);

  const isMenuAllowed = (id: WorkspaceTab) => {
    if (!isLoggedIn) {
      // Saat pertama kali masuk belum login, tamu bisa melihat berita, voling, beranda, dan jadwal kegiatan
      return id === 'berita' || id === 'voting' || id === 'beranda' || id === 'jadwal';
    }
    if (id === 'akses' || id === 'database' || id === 'pengaturan') {
      return isOwnerAdmin;
    }
    if (isOwnerAdmin) return true;
    if (id === 'beranda' || id === 'berita' || id === 'voting' || id === 'jadwal') return true;
    if (!allowedMenus || !Array.isArray(allowedMenus)) return false;
    if (id === 'tambah_berita' || id === 'kategori' || id === 'galeri') {
      return allowedMenus.includes('berita') || allowedMenus.includes(id);
    }
    if (id === 'arsip_kegiatan') {
      return allowedMenus.includes('ringkasan') || allowedMenus.includes('arsip_kegiatan');
    }
    return allowedMenus.includes(id);
  };

  const kegiatanItems = [
    { id: 'ringkasan' as WorkspaceTab, label: 'Kegiatan', icon: Briefcase },
    {
      id: 'arsip_kegiatan' as WorkspaceTab,
      label: 'Arsip Kegiatan',
      icon: Archive,
      badge: archivedCount > 0 ? archivedCount : undefined,
    },
    { id: 'proposal' as WorkspaceTab, label: 'Proposal', icon: FileText },
    { id: 'laporan' as WorkspaceTab, label: 'Laporan', icon: BarChart3 },
  ];

  const administrasiItems = [
    { id: 'surat' as WorkspaceTab, label: 'Surat Menyurat', icon: Mail, badge: unreadLettersCount },
    {
      id: 'anggota' as WorkspaceTab,
      label: 'Anggota',
      icon: Users,
      badge: isMenuAllowed('anggota') && pendingMembersCount > 0 ? pendingMembersCount : undefined,
    },
    { id: 'aset' as WorkspaceTab, label: 'Aset Organisasi', icon: Package },
    { id: 'jadwal' as WorkspaceTab, label: 'Jadwal Kegiatan', icon: Calendar },
    { id: 'berita' as WorkspaceTab, label: 'Berita Kegiatan', icon: Megaphone },
    { id: 'voting' as WorkspaceTab, label: 'Voling Anggota', icon: Vote },
  ];

  const pengaturanItems = [
    { id: 'database' as WorkspaceTab, label: 'Database Turso & GitHub', icon: Database },
    { id: 'pengaturan' as WorkspaceTab, label: 'Pengaturan Umum', icon: Settings },
    { id: 'akses' as WorkspaceTab, label: 'Akses Pengguna', icon: ShieldCheck },
  ];

  // Sembunyikan menu jika user tidak memiliki hak akses, dan untuk tamu hanya yang diperlukan (Berita & Voling)
  const visibleKegiatanItems = kegiatanItems.filter((item) => isMenuAllowed(item.id));
  const visibleAdministrasiItems = administrasiItems.filter((item) => isMenuAllowed(item.id));
  const visiblePengaturanItems = pengaturanItems.filter((item) => isMenuAllowed(item.id));

  // Helper for active menu styling
  const getActiveStyle = (isActive: boolean) => {
    if (!isActive) return {};
    const highlight = theme?.activeMenuHighlight || 'pill_blue';

    if (highlight === 'pill_blue') {
      return { backgroundColor: theme?.primaryColor || '#2563eb', color: '#ffffff' };
    }
    if (highlight === 'border_left') {
      return {
        borderLeft: `4px solid ${theme?.accentColor || '#38bdf8'}`,
        backgroundColor: isLight ? '#f1f5f9' : 'rgba(255, 255, 255, 0.1)',
        color: isLight ? '#0f172a' : '#ffffff',
      };
    }
    if (highlight === 'glow_indigo') {
      return {
        backgroundColor: '#4f46e5',
        boxShadow: '0 0 16px rgba(99, 102, 241, 0.5)',
        color: '#ffffff',
      };
    }
    if (highlight === 'soft_badge') {
      return {
        backgroundColor: 'rgba(37, 99, 235, 0.18)',
        color: theme?.primaryColor || '#2563eb',
        border: '1px solid rgba(37, 99, 235, 0.3)',
      };
    }
    if (highlight === 'gradient_karang_taruna') {
      return {
        background: `linear-gradient(to right, ${theme?.primaryColor || '#2563eb'}, #4f46e5)`,
        color: '#ffffff',
      };
    }
    return { backgroundColor: '#2563eb', color: '#ffffff' };
  };

  const getInactiveClass = (allowed: boolean) => {
    if (!allowed) {
      return isLight
        ? 'text-slate-400 hover:text-slate-500 hover:bg-slate-100 opacity-60'
        : 'text-slate-500 hover:text-slate-400 hover:bg-white/5 opacity-60';
    }
    return isLight
      ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
      : 'text-slate-300 hover:text-white hover:bg-white/10';
  };

  return (
    <aside
      className={`${widthClass} shrink-0 ${colorClass} min-h-[calc(100vh-4.5rem)] h-full overflow-y-auto p-3 sm:p-4 flex flex-col justify-between select-none transition-all duration-300`}
    >
      <div className="space-y-4">
        {/* Brand Logo in Sidebar Header */}
        <div
          className={`flex items-center justify-between px-2 pt-1 pb-3 ${
            isLight ? 'border-b border-slate-200' : 'border-b border-slate-800/80'
          }`}
        >
          <div className="flex items-center gap-3">
            <BrandLogo size={isCollapsed ? 'sm' : 'md'} />
            {!isCollapsed && (
              <div className="flex flex-col min-w-0">
                <span
                  className={`text-base font-extrabold tracking-tight truncate leading-tight ${
                    isLight ? 'text-slate-900' : 'text-white'
                  }`}
                >
                  Manis Jaya
                </span>
                <span
                  className={`text-[10px] font-bold uppercase tracking-[0.2em] mt-0.5 ${
                    isLight ? 'text-slate-500' : 'text-slate-400'
                  }`}
                >
                  Karang Taruna
                </span>
              </div>
            )}
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                isLight
                  ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                  : 'text-slate-400 hover:bg-white/10 hover:text-white'
              }`}
              title="Tutup Menu Navigasi"
              aria-label="Tutup Menu"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Top Button: Beranda */}
        <div>
          <button
            onClick={() => onSelectTab('beranda')}
            style={getActiveStyle(currentTab === 'beranda')}
            className={`w-full flex items-center ${
              isCollapsed ? 'justify-center p-2.5' : 'justify-between px-3.5 py-2.5'
            } rounded-xl text-xs sm:text-sm font-semibold transition-all ${
              currentTab !== 'beranda' ? getInactiveClass(true) : 'shadow-md font-bold'
            }`}
            title="Beranda"
          >
            <div className="flex items-center gap-3">
              {showIcon && (
                <Home
                  className={`w-4 h-4 ${
                    currentTab === 'beranda'
                      ? 'text-white'
                      : isLight
                      ? 'text-slate-500'
                      : 'text-slate-400'
                  }`}
                />
              )}
              {showText && <span>Beranda</span>}
            </div>
            {!isCollapsed && currentTab === 'beranda' && <ChevronRight className="w-4 h-4 opacity-80" />}
          </button>
        </div>

        {/* SECTION: KEGIATAN */}
        {visibleKegiatanItems.length > 0 && (
          <div>
            {!isCollapsed && (
              <div
                className={`px-3 text-[10px] font-bold uppercase tracking-[0.16em] mb-1.5 ${
                  isLight ? 'text-slate-400' : 'text-slate-400'
                }`}
              >
                KEGIATAN
              </div>
            )}
            <nav className="space-y-1">
              {visibleKegiatanItems.map((item) => {
                const Icon = item.icon;
                const isActive = currentTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => onSelectTab(item.id)}
                    style={getActiveStyle(isActive)}
                    className={`w-full flex items-center ${
                      isCollapsed ? 'justify-center p-2.5' : 'justify-between px-3.5 py-2'
                    } rounded-xl text-xs sm:text-sm transition-all ${
                      !isActive ? getInactiveClass(true) : 'shadow-md font-bold'
                    }`}
                    title={item.label}
                  >
                    <div className="flex items-center gap-3">
                      {showIcon && (
                        <Icon
                          className={`w-4 h-4 ${
                            isActive
                              ? 'text-white'
                              : isLight
                              ? 'text-slate-500'
                              : 'text-slate-400'
                          }`}
                        />
                      )}
                      {showText && <span>{item.label}</span>}
                    </div>
                    {!isCollapsed && (
                      <>
                        {isActive ? (
                          <ChevronRight className="w-4 h-4 opacity-80 shrink-0" />
                        ) : (
                          item.badge !== undefined &&
                          item.badge > 0 && (
                            <span className="w-5 h-5 rounded-full bg-blue-500 text-white font-bold text-[10px] flex items-center justify-center">
                              {item.badge}
                            </span>
                          )
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        )}

        {/* SECTION: ADMINISTRASI */}
        {visibleAdministrasiItems.length > 0 && (
          <div>
            {!isCollapsed && (
              <div
                className={`px-3 text-[10px] font-bold uppercase tracking-[0.16em] mb-1.5 ${
                  isLight ? 'text-slate-400' : 'text-slate-400'
                }`}
              >
                ADMINISTRASI
              </div>
            )}
            <nav className="space-y-1">
              {visibleAdministrasiItems.map((item) => {
                const Icon = item.icon;
                const isBeritaGroup = item.id === 'berita';
                const isActive = currentTab === item.id || (isBeritaGroup && currentTab === 'tambah_berita');
                const canAddNews = Boolean(
                  isLoggedIn &&
                    (isOwnerAdminAccount(currentUser) ||
                      (allowedMenus && (allowedMenus.includes('berita') || allowedMenus.includes('tambah_berita'))))
                );

                return (
                  <div key={item.id} className="space-y-0.5">
                    <button
                      onClick={() => onSelectTab(item.id)}
                      style={getActiveStyle(isActive)}
                      className={`w-full flex items-center ${
                        isCollapsed ? 'justify-center p-2.5' : 'justify-between px-3.5 py-2'
                      } rounded-xl text-xs sm:text-sm transition-all ${
                        !isActive ? getInactiveClass(true) : 'shadow-md font-bold'
                      }`}
                      title={item.label}
                    >
                      <div className="flex items-center gap-3">
                        {showIcon && (
                          <Icon
                            className={`w-4 h-4 ${
                              isActive
                                ? 'text-white'
                                : isLight
                                ? 'text-slate-500'
                                : 'text-slate-400'
                            }`}
                          />
                        )}
                        {showText && <span>{item.label}</span>}
                      </div>

                      {!isCollapsed && (
                        <>
                          {isActive ? (
                            <ChevronRight className="w-4 h-4 opacity-80 shrink-0" />
                          ) : (
                            item.badge !== undefined &&
                            item.badge > 0 &&
                            item.id !== 'surat' && (
                              <span className="w-5 h-5 rounded-full bg-orange-500 text-white font-bold text-[10px] flex items-center justify-center">
                                {item.badge}
                              </span>
                            )
                          )}
                        </>
                      )}
                    </button>

                    {/* Sub-item: Tambah Berita Baru when on berita group and allowed */}
                    {!isCollapsed && isBeritaGroup && (currentTab === 'berita' || currentTab === 'tambah_berita') && canAddNews && (
                      <div className="pl-7 pr-1 pt-1 pb-0.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectTab('tambah_berita');
                          }}
                          className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                            currentTab === 'tambah_berita'
                              ? 'bg-blue-500/25 text-blue-300 font-bold border border-blue-400/30'
                              : isLight
                              ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100 font-medium'
                              : 'text-slate-400 hover:text-white hover:bg-white/5 font-medium'
                          }`}
                        >
                          <PlusSquare className="w-3.5 h-3.5 text-blue-400" />
                          <span>+ Tambah Berita</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>
        )}

        {/* SECTION: PENGATURAN */}
        {visiblePengaturanItems.length > 0 && (
          <div>
            {!isCollapsed && (
              <div
                className={`px-3 text-[10px] font-bold uppercase tracking-[0.16em] mb-1.5 ${
                  isLight ? 'text-slate-400' : 'text-slate-400'
                }`}
              >
                PENGATURAN
              </div>
            )}
            <nav className="space-y-1">
              {visiblePengaturanItems.map((item) => {
                const Icon = item.icon;
                const isActive = currentTab === item.id;
                return (
                  <div key={item.id}>
                    <button
                      onClick={() => onSelectTab(item.id)}
                      style={getActiveStyle(isActive)}
                      className={`w-full flex items-center ${
                        isCollapsed ? 'justify-center p-2.5' : 'justify-between px-3.5 py-2'
                      } rounded-xl text-xs sm:text-sm transition-all ${
                        !isActive ? getInactiveClass(true) : 'shadow-md font-bold'
                      }`}
                      title={item.label}
                    >
                      <div className="flex items-center gap-3">
                        {showIcon && (
                          <Icon
                            className={`w-4 h-4 ${
                              isActive
                                ? 'text-white'
                                : isLight
                                ? 'text-slate-500'
                                : 'text-slate-400'
                            }`}
                          />
                        )}
                        {showText && <span>{item.label}</span>}
                      </div>
                      {!isCollapsed && (
                        <>
                          {isActive && <ChevronRight className="w-4 h-4 opacity-80 shrink-0" />}
                        </>
                      )}
                    </button>

                    {/* Sub-item under Pengaturan: Kustomisasi Tampilan */}
                    {!isCollapsed && item.id === 'pengaturan' && currentTab === 'pengaturan' && (
                      <div className="pl-7 pr-1 pt-1 pb-0.5 space-y-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            try {
                              localStorage.setItem('kt_active_pengaturan_tab', 'tampilan');
                              window.dispatchEvent(new CustomEvent('kt_switch_pengaturan_tab', { detail: 'tampilan' }));
                            } catch {}
                            onSelectTab('pengaturan');
                          }}
                          className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                            isLight
                              ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 font-medium'
                              : 'text-slate-300 hover:text-white hover:bg-white/5 font-medium'
                          }`}
                        >
                          <Palette className="w-3.5 h-3.5 text-blue-400" />
                          <span>Kustomisasi Tampilan</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          </div>
        )}
      </div>

      {/* User Profile Card & Detail List matching propil user di atas */}
      <div
        className={`pt-3 mt-auto ${
          isLight ? 'border-t border-slate-200' : 'border-t border-slate-800/80'
        }`}
      >
        {isCollapsed ? (
          <div className="relative flex justify-center">
            <button
              onClick={() => setShowCollapsedMenu(!showCollapsedMenu)}
              className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              title={`${currentUser?.name || 'Administrator'} (${currentUser?.role || 'Admin'})`}
            >
              {currentUser?.avatar && !avatarError ? (
                <img
                  src={currentUser.avatar}
                  alt={currentUser.name}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-8 h-8 rounded-full object-cover border border-slate-300 dark:border-slate-700 shrink-0 shadow-xs"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                  {currentUser?.avatarInitials || (
                    <User className="w-4 h-4 text-white" />
                  )}
                </div>
              )}
            </button>

            {showCollapsedMenu && (
              <div className="absolute bottom-full left-2 mb-2 w-64 bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-2 z-50 animate-fadeIn text-left">
                <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 mb-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {currentUser?.name || 'Administrator'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
                    @{currentUser?.username || 'admin'} · {currentUser?.rw || 'Kelurahan Manis Jaya'}
                  </p>
                  <div className="mt-1 flex items-center gap-1.5">
                    <span className="inline-block text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-400 px-2 py-0.5 rounded">
                      {currentUser?.role || 'Administrator'}
                    </span>
                  </div>
                </div>

                <div className="space-y-0.5">
                  {isOwnerAdmin && (
                    <button
                      onClick={() => {
                        setShowCollapsedMenu(false);
                        if (onOpenDatabaseCenter) onOpenDatabaseCenter();
                        else onSelectTab('database');
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Cloud className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Database Turso &amp; GitHub</span>
                    </button>
                  )}

                  {isOwnerAdmin && (
                    <button
                      onClick={() => {
                        setShowCollapsedMenu(false);
                        onSelectTab('akses');
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>Pengaturan Hak Akses Menu</span>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setShowCollapsedMenu(false);
                      if (onOpenLoginModal) onOpenLoginModal();
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <User className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Ganti Akun</span>
                  </button>

                  {onDownloadApk && (
                    <button
                      onClick={() => {
                        setShowCollapsedMenu(false);
                        onDownloadApk();
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Download APK Android</span>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setShowCollapsedMenu(false);
                      if (onLogout) onLogout();
                      else window.location.reload();
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-xl flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 text-red-500 shrink-0" />
                    <span>Keluar Akun</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="w-full flex flex-col gap-2">
            {/* APK Android Download Button */}
            {onDownloadApk && (
              <button
                type="button"
                onClick={onDownloadApk}
                className="w-full px-3 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 flex items-center justify-between transition-all group cursor-pointer"
                title="Download File Installer APK Android Karang Taruna"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Smartphone className="w-4 h-4 text-white group-hover:scale-110 transition-transform shrink-0" />
                  <span className="truncate">Download APK Android</span>
                </div>
                <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded font-mono shrink-0">v1.2.0</span>
              </button>
            )}

            {/* Mode Pengunjung (Tamu) vs Profil Pengurus */}
            {!isLoggedIn ? (
              <div className="p-3 rounded-2xl bg-gradient-to-br from-blue-950/70 to-slate-900 border border-blue-500/30 text-white space-y-2 shadow-sm">
                {!isCollapsed ? (
                  <>
                    <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
                      <span className="text-xs font-bold text-blue-200 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-amber-400" />
                        <span>Pengunjung (Default)</span>
                      </span>
                      <span className="text-[10px] font-semibold bg-blue-500/30 text-blue-300 px-2 py-0.5 rounded-full">
                        Belum Login
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-snug">
                      Status sebelum daftar/login. Akses: <strong>Berita</strong>, <strong>Jadwal</strong> &amp; <strong>Voling</strong>.
                    </p>
                    <button
                      type="button"
                      onClick={onOpenLoginModal}
                      className="w-full py-2 px-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-600/30 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Daftar / Masuk Akun</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenLoginModal}
                    title="Daftar / Masuk Akun"
                    className="w-full py-2.5 flex items-center justify-center bg-blue-600 hover:bg-blue-500 text-white rounded-xl shadow-md cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Header info profil sama seperti propil user di atas - klik untuk buka/tutup detail */}
                <div
                  onClick={() => setShowProfileDetail(!showProfileDetail)}
                  className={`p-2.5 rounded-xl border transition-all cursor-pointer select-none ${
                    isLight
                      ? 'bg-slate-50/90 border-slate-200/80 hover:bg-slate-100/90 shadow-xs'
                      : 'bg-slate-900/60 border-slate-800/80 hover:bg-slate-800/80 shadow-xs'
                  }`}
                  title="Klik untuk melihat/menyembunyikan detail profil"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {currentUser?.avatar && !avatarError ? (
                        <img
                          src={currentUser.avatar}
                          alt={currentUser.name}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarError(true)}
                          className="w-8 h-8 rounded-full object-cover border border-slate-300 dark:border-slate-700 shrink-0 shadow-xs"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                          {currentUser?.avatarInitials || (
                            <User className="w-4 h-4 text-white" />
                          )}
                        </div>
                      )}
                      <div className="flex flex-col text-left min-w-0">
                        <p
                          className={`text-xs font-bold leading-tight truncate ${
                            isLight ? 'text-slate-900' : 'text-white'
                          }`}
                        >
                          {currentUser?.name || 'Administrator'}
                        </p>
                        <p
                          className={`text-[10px] font-mono leading-tight truncate mt-0.5 ${
                            isLight ? 'text-slate-500' : 'text-slate-400'
                          }`}
                        >
                          @{currentUser?.username || 'admin'} · {currentUser?.rw || 'Kelurahan Manis Jaya'}
                        </p>
                      </div>
                    </div>

                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-200 shrink-0 ${
                        showProfileDetail
                          ? 'rotate-180 text-blue-600'
                          : isLight
                          ? 'text-slate-400'
                          : 'text-slate-500'
                      }`}
                    />
                  </div>

                  <div className="mt-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between">
                    <span
                      className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded ${
                        isLight
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-emerald-950/80 text-emerald-300 border border-emerald-800/50'
                      }`}
                    >
                      {currentUser?.role || 'Administrator'}
                    </span>
                    <span className={`text-[10px] font-medium flex items-center gap-1 ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Aktif
                    </span>
                  </div>
                </div>

                {/* Detail List: Sembunyikan, ada ketika di klik saja */}
                {showProfileDetail && (
                  <div className="space-y-1 animate-fadeIn pt-0.5">
                    {isOwnerAdmin && (
                      <button
                        onClick={() => {
                          if (onOpenDatabaseCenter) onOpenDatabaseCenter();
                          else onSelectTab('database');
                        }}
                        className={`w-full text-left px-2.5 py-1.5 text-xs font-medium rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                          isLight
                            ? 'text-emerald-800 hover:bg-emerald-50'
                            : 'text-emerald-400 hover:bg-emerald-950/40'
                        }`}
                        title="Database Turso & GitHub"
                      >
                        <Cloud className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="truncate">Database Turso &amp; GitHub</span>
                      </button>
                    )}

                    {isOwnerAdmin && (
                      <button
                        onClick={() => onSelectTab('akses')}
                        className={`w-full text-left px-2.5 py-1.5 text-xs font-medium rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                          currentTab === 'akses'
                            ? isLight
                              ? 'bg-amber-100 text-amber-900 font-bold'
                              : 'bg-amber-950/60 text-amber-300 font-bold'
                            : isLight
                            ? 'text-slate-700 hover:bg-slate-100'
                            : 'text-slate-300 hover:bg-white/5'
                        }`}
                        title="Pengaturan Hak Akses Menu"
                      >
                        <KeyRound className="w-4 h-4 text-amber-500 shrink-0" />
                        <span className="truncate">Pengaturan Hak Akses Menu</span>
                      </button>
                    )}

                    <button
                      onClick={() => {
                        if (onOpenLoginModal) onOpenLoginModal();
                      }}
                      className={`w-full text-left px-2.5 py-1.5 text-xs font-medium rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                        isLight
                          ? 'text-slate-700 hover:bg-slate-100'
                          : 'text-slate-300 hover:bg-white/5'
                      }`}
                      title="Ganti Akun"
                    >
                      <User className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                      <span className="truncate">Ganti Akun</span>
                    </button>

                    <button
                      onClick={() => {
                        if (onLogout) onLogout();
                        else window.location.reload();
                      }}
                      className={`w-full text-left px-2.5 py-1.5 text-xs font-medium rounded-xl flex items-center gap-2.5 transition-colors cursor-pointer ${
                        isLight
                          ? 'text-red-600 hover:bg-red-50'
                          : 'text-red-400 hover:bg-red-950/40'
                      }`}
                      title="Keluar Akun"
                    >
                      <LogOut className="w-4 h-4 text-red-500 shrink-0" />
                      <span className="truncate">Keluar Akun</span>
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
