import React, { useState, useMemo } from 'react';
import {
  Megaphone,
  Search,
  Filter,
  Plus,
  Calendar,
  Clock,
  MapPin,
  User,
  Image as ImageIcon,
  Eye,
  Share2,
  Download,
  Printer,
  Sparkles,
  ChevronRight,
  LayoutGrid,
  List,
  Newspaper,
  Tag,
  Quote,
  CheckCircle2,
  Award,
  Video,
  Play,
  Paperclip,
  Trash2,
  Archive,
  ArchiveRestore,
  Star,
} from 'lucide-react';
import { ActivityItem } from '../../data/workspaceData';
import { resolveAssetUrl } from '../../utils/assetUrl';

interface SemuaBeritaViewProps {
  activities: ActivityItem[];
  onSelectActivity: (activity: ActivityItem) => void;
  onAddNews: () => void;
  onToast: (msg: string) => void;
  onDeleteActivity?: (id: string) => void;
  onToggleArchive?: (activity: ActivityItem) => void;
  canManageNews?: boolean;
  isLoggedIn?: boolean;
  onOpenLoginModal?: () => void;
  externalSearchQuery?: string;
  onExternalSearchChange?: (q: string) => void;
}

export const SemuaBeritaView: React.FC<SemuaBeritaViewProps> = ({
  activities,
  onSelectActivity,
  onAddNews,
  onToast,
  onDeleteActivity,
  onToggleArchive,
  canManageNews = false,
  isLoggedIn = false,
  onOpenLoginModal,
  externalSearchQuery = '',
  onExternalSearchChange,
}) => {
  const [searchQuery, setSearchQuery] = useState(externalSearchQuery);
  const [selectedCategory, setSelectedCategory] = useState<string>('Semua');
  const [sortBy, setSortBy] = useState<'terbaru' | 'terlama' | 'foto'>('terbaru');
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'magazine'>('grid');

  React.useEffect(() => {
    setSearchQuery(externalSearchQuery);
  }, [externalSearchQuery]);

  const handleUpdateSearch = (value: string) => {
    setSearchQuery(value);
    onExternalSearchChange?.(value);
  };

  const popularNewsTags = useMemo(() => {
    const baseTags = [
      'Karang Taruna Manis Jaya',
      'Karang Taruna Tangerang',
      'Bakti Sosial',
      'Gotong Royong',
      'Futsal',
      'Lingkungan',
      'Jatiuwung',
      'UMKM',
    ];
    const dynamicTags = activities.flatMap((a) => (Array.isArray(a.tags) ? a.tags : []));
    return Array.from(new Set([...baseTags, ...dynamicTags].filter(Boolean))).slice(0, 12);
  }, [activities]);

  // Categories list
  const categories = [
    'Semua',
    'Sosial',
    'Lingkungan',
    'Olahraga',
    'Keagamaan',
    'Pendidikan',
    'Kesenian & Budaya',
    'Dokumentasi',
    'Arsip Kegiatan',
  ];

  // Filtering and sorting logic
  const filteredActivities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const isPortalIdentityQuery =
      q === 'karang taruna manis jaya' ||
      q === 'karang taruna tangerang' ||
      q === 'karang taruna' ||
      q === 'manis jaya' ||
      q === 'tangerang' ||
      q === 'katar';

    let result = activities.filter((act) => {
      const matchSearch =
        !q ||
        isPortalIdentityQuery ||
        (act.title || '').toLowerCase().includes(q) ||
        (act.description || '').toLowerCase().includes(q) ||
        (act.location || '').toLowerCase().includes(q) ||
        (act.author || '').toLowerCase().includes(q) ||
        (act.category || '').toLowerCase().includes(q) ||
        (act.badge || '').toLowerCase().includes(q) ||
        (act.subtitle && act.subtitle.toLowerCase().includes(q)) ||
        (act.tags && act.tags.some((t) => (t || '').toLowerCase().includes(q)));

      if (selectedCategory === 'Arsip Kegiatan') {
        return matchSearch && act.isArchived === true;
      }

      // If other categories or Semua, by default show active non-archived activities
      if (act.isArchived) return false;

      const matchCategory =
        selectedCategory === 'Semua' ||
        (selectedCategory === 'Dokumentasi'
          ? act.badge === 'Dokumentasi' || act.type === 'Dokumentasi'
          : (act.category && act.category.toLowerCase().includes(selectedCategory.toLowerCase())) ||
            act.description.toLowerCase().includes(selectedCategory.toLowerCase()));

      return matchSearch && matchCategory;
    });

    if (sortBy === 'terlama') {
      result = [...result].reverse();
    } else if (sortBy === 'foto') {
      result = [...result].sort((a, b) => (b.photoCount || 0) - (a.photoCount || 0));
    }

    return result;
  }, [activities, searchQuery, selectedCategory, sortBy]);

  // Statistics
  const totalPhotos = activities.reduce((acc, curr) => acc + (curr.photoCount || (curr.photos ? curr.photos.length : 1)), 0);
  const featuredItem = activities.find((a) => a.isFeatured) || activities[0];

  const handleShare = (act: ActivityItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const text = `Warta Resmi Karang Taruna Manis Jaya: "${act.title}" - Lokasi: ${act.location}. Baca liputan lengkapnya di portal organisasi!`;
    navigator.clipboard?.writeText(text);
    onToast(`Tautan dan ringkasan "${act.title}" berhasil disalin!`);
  };

  const getBadgeStyle = (category?: string, badgeColor?: string) => {
    if (category === 'Sosial' || badgeColor === 'green') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    if (category === 'Olahraga' || badgeColor === 'orange') return 'bg-amber-100 text-amber-800 border-amber-200';
    if (category === 'Lingkungan') return 'bg-teal-100 text-teal-800 border-teal-200';
    if (category === 'Keagamaan') return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    return 'bg-blue-100 text-blue-800 border-blue-200';
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-16 text-slate-800">
      {/* 1. Header Banner & Stats */}
      <div className="bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
        {/* Glow circles */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 w-60 h-60 bg-indigo-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-bold uppercase tracking-wider">
              <Megaphone className="w-3.5 h-3.5 text-blue-300" />
              <span>Portal Warta Resmi</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight leading-tight">
              Semua Berita & Dokumentasi Kegiatan
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Arsip publikasi rilis pers, liputan kegiatan lapangan, serta dokumentasi foto dan video resmi Karang Taruna Kelurahan Manis Jaya.
            </p>

            {/* Quick Stat Badges */}
            <div className="flex flex-wrap items-center gap-3 pt-2 text-xs">
              <div className="bg-white/10 backdrop-blur-xs px-3 py-1.5 rounded-xl border border-white/10 flex items-center gap-2">
                <span className="font-bold text-white font-mono">{activities.length}</span>
                <span className="text-slate-300 text-[11px]">Total Berita</span>
              </div>
              <div className="bg-white/10 backdrop-blur-xs px-3 py-1.5 rounded-xl border border-white/10 flex items-center gap-2">
                <span className="font-bold text-emerald-400 font-mono">{totalPhotos}+</span>
                <span className="text-slate-300 text-[11px]">Foto Dokumentasi</span>
              </div>
              <div className="bg-white/10 backdrop-blur-xs px-3 py-1.5 rounded-xl border border-white/10 flex items-center gap-2">
                <span className="font-bold text-amber-300 font-mono">RW 01 - RW 05</span>
                <span className="text-slate-300 text-[11px]">Cakupan Wilayah</span>
              </div>
            </div>
          </div>

          <div className="shrink-0 flex flex-col sm:flex-row gap-2.5">
            {canManageNews ? (
              <button
                onClick={onAddNews}
                className="px-5 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl text-xs font-bold shadow-lg shadow-blue-600/40 flex items-center justify-center gap-2 transition-all transform active:scale-95 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ Tambah Berita Baru</span>
              </button>
            ) : !isLoggedIn && onOpenLoginModal ? (
              <button
                onClick={onOpenLoginModal}
                className="px-5 py-3 bg-white/10 hover:bg-white/20 text-white border border-white/25 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <User className="w-4 h-4" />
                <span>Login Pengurus</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* 2. Search, Filter, Sort & View Mode Switcher */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          {/* Search Bar */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleUpdateSearch(e.target.value)}
              placeholder="Cari Karang Taruna Manis Jaya, judul berita, tempat, atau tag..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
            />
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Sort Selector */}
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="text-[11px] font-bold text-slate-400 hidden sm:inline">Urutkan:</span>
              <select
                value={sortBy}
                onChange={(e: any) => setSortBy(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:bg-white focus:ring-1 focus:ring-blue-500"
              >
                <option value="terbaru">Terbaru</option>
                <option value="terlama">Terlama</option>
                <option value="foto">Terbanyak Foto</option>
              </select>
            </div>

            {/* View Mode Toggle */}
            <div className="flex items-center bg-slate-100 p-1 rounded-xl text-slate-600">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg transition-colors ${
                  viewMode === 'grid' ? 'bg-white text-blue-600 shadow-2xs font-bold' : 'hover:text-slate-900'
                }`}
                title="Tampilan Grid Kartu"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-lg transition-colors ${
                  viewMode === 'list' ? 'bg-white text-blue-600 shadow-2xs font-bold' : 'hover:text-slate-900'
                }`}
                title="Tampilan Daftar Rinci"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('magazine')}
                className={`p-1.5 rounded-lg transition-colors ${
                  viewMode === 'magazine' ? 'bg-white text-blue-600 shadow-2xs font-bold' : 'hover:text-slate-900'
                }`}
                title="Tampilan Majalah Berita"
              >
                <Newspaper className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Category Filter Buttons */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
          {categories.map((cat) => {
            const isActive = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200/80'
                }`}
              >
                <span>{cat}</span>
              </button>
            );
          })}
        </div>

        {/* Popular Search Tags */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-bold text-slate-500 mr-1">Tag Pencarian:</span>
          {popularNewsTags.map((tag) => {
            const active = searchQuery.trim().toLowerCase() === tag.toLowerCase();
            return (
              <button
                key={tag}
                type="button"
                onClick={() => handleUpdateSearch(active ? '' : tag)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-700'
                }`}
              >
                #{tag}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. Empty State */}
      {filteredActivities.length === 0 && (
        <div className="p-12 text-center bg-white rounded-3xl border border-dashed border-slate-200 space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
            {activities.length === 0 ? <Newspaper className="w-8 h-8" /> : <Search className="w-8 h-8" />}
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {activities.length === 0 ? 'Belum Ada Berita & Dokumentasi' : 'Tidak Ada Berita Ditemukan'}
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {activities.length === 0
                ? 'Saat ini belum ada berita atau dokumentasi kegiatan yang diterbitkan di portal.'
                : (
                  <>
                    Tidak ada berita atau dokumentasi yang cocok dengan kata kunci "<strong>{searchQuery}</strong>" pada kategori {selectedCategory}.
                  </>
                )}
            </p>
          </div>
          {activities.length === 0 ? (
            canManageNews && (
              <button
                onClick={onAddNews}
                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>+ Tambah Berita Pertama</span>
              </button>
            )
          ) : (
            <button
              onClick={() => {
                handleUpdateSearch('');
                setSelectedCategory('Semua');
              }}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Reset Pencarian
            </button>
          )}
        </div>
      )}

      {/* 4. MAGAZINE VIEW: Featured Top News + Sub News */}
      {viewMode === 'magazine' && filteredActivities.length > 0 && featuredItem && (
        <div className="space-y-6">
          {/* Main Featured Banner Article */}
          <div
            onClick={() => onSelectActivity(featuredItem)}
            className="group cursor-pointer bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-xl transition-all duration-300 grid grid-cols-1 lg:grid-cols-12"
          >
            <div className="lg:col-span-7 h-64 sm:h-96 relative overflow-hidden bg-slate-100">
              <img
                src={featuredItem.image || resolveAssetUrl('/baksos_karang_taruna_1790589027203.jpg')}
                alt={`${featuredItem.title} - Karang Taruna Kelurahan Manis Jaya Tangerang`}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                onError={(e) => {
                  const target = e.currentTarget;
                  if (!target.dataset.tried) {
                    target.dataset.tried = '1';
                    target.src = resolveAssetUrl('/baksos_karang_taruna_1790589027203.jpg');
                  }
                }}
              />
              <div className="absolute top-4 left-4 flex gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-black bg-blue-600 text-white shadow-md">
                  BERITA UTAMA
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-black/60 text-white backdrop-blur-xs">
                  {featuredItem.category || featuredItem.badge}
                </span>
              </div>

              {featuredItem.videoUrl && (
                <>
                  <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/30 transition-colors pointer-events-none">
                    <div className="w-14 h-14 rounded-full bg-rose-600/90 text-white flex items-center justify-center shadow-xl group-hover:scale-110 transition-transform pl-0.5">
                      <Play className="w-6 h-6 fill-current" />
                    </div>
                  </div>
                  <div className="absolute bottom-4 left-4 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-md">
                    <Video className="w-3.5 h-3.5" />
                    <span>Video Liputan (≤60s)</span>
                  </div>
                </>
              )}
            </div>

            <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center gap-3 text-xs text-slate-400">
                  <span className="flex items-center gap-1 font-semibold text-blue-600">
                    <Calendar className="w-3.5 h-3.5" />
                    {featuredItem.date}
                  </span>
                  {featuredItem.averageRating && (
                    <>
                      <span>•</span>
                      <span className="flex items-center gap-1 font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                        <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                        <span>{featuredItem.averageRating}</span>
                      </span>
                    </>
                  )}
                  <span>•</span>
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    {featuredItem.location}
                  </span>
                </div>

                <h2 className="text-xl sm:text-2xl font-black text-slate-900 group-hover:text-blue-600 transition-colors leading-snug">
                  {featuredItem.title}
                </h2>

                {featuredItem.subtitle && (
                  <p className="text-xs font-semibold text-slate-500">
                    {featuredItem.subtitle}
                  </p>
                )}

                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-4">
                  {featuredItem.description}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  Oleh: <strong>{featuredItem.author}</strong>
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 group-hover:translate-x-1 transition-transform">
                  <span>Baca Selengkapnya</span>
                  <ChevronRight className="w-4 h-4" />
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. GRID VIEW (Modern Cards with full detail) */}
      {(viewMode === 'grid' || viewMode === 'magazine') && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredActivities.map((act) => {
            return (
              <div
                key={act.id}
                onClick={() => onSelectActivity(act)}
                className="group cursor-pointer bg-white rounded-3xl border border-slate-200/90 overflow-hidden shadow-xs hover:shadow-xl hover:border-blue-200 transition-all duration-300 flex flex-col justify-between"
              >
                <div>
                  {/* Card Image Cover */}
                  <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
                    <img
                      src={act.image || resolveAssetUrl('/baksos_karang_taruna_1790589027203.jpg')}
                      alt={`${act.title} - Dokumentasi Kegiatan Karang Taruna Manis Jaya Tangerang`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      onError={(e) => {
                        const target = e.currentTarget;
                        if (!target.dataset.tried) {
                          target.dataset.tried = '1';
                          target.src = resolveAssetUrl('/baksos_karang_taruna_1790589027203.jpg');
                        } else if (target.dataset.tried === '1') {
                          target.dataset.tried = '2';
                          target.src = resolveAssetUrl('/hero_karang_taruna_1790587873230.jpg');
                        }
                      }}
                    />

                    {/* Top Badges */}
                    <div className="absolute top-3 left-3 flex gap-1.5 flex-wrap">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border shadow-xs ${getBadgeStyle(act.category, act.badgeColor)}`}>
                        {act.category || act.badge}
                      </span>
                      {act.priority === 'Penting' && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-rose-500 text-white shadow-xs">
                          PENTING
                        </span>
                      )}
                    </div>

                    {/* Video badge & play overlay */}
                    {act.videoUrl && (
                      <>
                        <div className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/35 transition-colors pointer-events-none">
                          <div className="w-11 h-11 rounded-full bg-rose-600/90 text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform pl-0.5">
                            <Play className="w-5 h-5 fill-current" />
                          </div>
                        </div>
                        <div className="absolute bottom-3 left-3 px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-bold flex items-center gap-1 shadow-sm backdrop-blur-xs">
                          <Video className="w-3 h-3" />
                          <span>Video (≤60s)</span>
                        </div>
                      </>
                    )}

                    {/* Photo count pill */}
                    <div className="absolute bottom-3 right-3 px-2 py-0.5 rounded-lg bg-black/60 text-white text-[10px] font-bold flex items-center gap-1 backdrop-blur-xs">
                      <ImageIcon className="w-3 h-3" />
                      <span>{act.photoCount || (act.photos ? act.photos.length : 1)} Foto</span>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="p-5 space-y-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <div className="flex items-center gap-2">
                        <span className="flex items-center gap-1 font-semibold text-blue-600">
                          <Calendar className="w-3.5 h-3.5" />
                          {act.date}
                        </span>
                        {act.time && (
                          <>
                            <span>•</span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3 text-slate-400" />
                              {act.time} WIB
                            </span>
                          </>
                        )}
                      </div>
                      {act.averageRating && (
                        <span className="flex items-center gap-1 font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                          <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                          <span>{act.averageRating}</span>
                        </span>
                      )}
                    </div>

                    <h3 className="font-extrabold text-slate-900 text-sm sm:text-base leading-snug group-hover:text-blue-600 transition-colors line-clamp-2">
                      {act.title}
                    </h3>

                    {act.subtitle && (
                      <p className="text-[11px] font-medium text-slate-500 line-clamp-1 italic">
                        {act.subtitle}
                      </p>
                    )}

                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                      {act.description}
                    </p>

                    {/* Metadata highlights (Location & PIC) */}
                    <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs text-slate-500">
                      <div className="flex items-center gap-1.5 truncate">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{act.location}</span>
                      </div>
                      <div className="flex items-center gap-1.5 truncate">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">PIC: <strong>{act.author}</strong></span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="p-4 bg-slate-50/60 border-t border-slate-100 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => handleShare(act, e)}
                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-white rounded-lg transition-colors"
                      title="Salin Tautan Berita"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                    {canManageNews && onToggleArchive && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleArchive(act);
                        }}
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                          act.isArchived
                            ? 'text-amber-600 hover:text-amber-800 hover:bg-white'
                            : 'text-slate-400 hover:text-indigo-600 hover:bg-white'
                        }`}
                        title={
                          act.isArchived
                            ? 'Pulihkan dari Arsip ke Dashboard'
                            : 'Pindahkan ke Arsip Kegiatan'
                        }
                      >
                        {act.isArchived ? (
                          <ArchiveRestore className="w-3.5 h-3.5" />
                        ) : (
                          <Archive className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    {canManageNews && onDeleteActivity && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (window.confirm(`Hapus warta "${act.title}"?`)) {
                            onDeleteActivity(act.id);
                          }
                        }}
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-white rounded-lg transition-colors cursor-pointer"
                        title="Hapus Berita"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 font-bold text-blue-600 group-hover:translate-x-1 transition-transform">
                    <span>Detail Berita</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 6. LIST VIEW (Data-Dense Table-like rows) */}
      {viewMode === 'list' && (
        <div className="space-y-3">
          {filteredActivities.map((act) => {
            return (
              <div
                key={act.id}
                onClick={() => onSelectActivity(act)}
                className="group cursor-pointer bg-white rounded-2xl border border-slate-200 p-4 hover:border-blue-300 hover:shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-4 flex-1">
                  {/* Mini image */}
                  <div className="w-20 h-20 rounded-xl overflow-hidden bg-slate-100 shrink-0 relative">
                    <img
                      src={act.image || resolveAssetUrl('/baksos_karang_taruna_1790589027203.jpg')}
                      alt={`${act.title} - Karang Taruna Manis Jaya Tangerang`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      onError={(e) => {
                        const target = e.currentTarget;
                        if (!target.dataset.tried) {
                          target.dataset.tried = '1';
                          target.src = resolveAssetUrl('/baksos_karang_taruna_1790589027203.jpg');
                        }
                      }}
                    />
                    {act.videoUrl && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                        <div className="w-7 h-7 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-sm pl-0.5">
                          <Play className="w-3.5 h-3.5 fill-current" />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getBadgeStyle(act.category, act.badgeColor)}`}>
                        {act.category || act.badge}
                      </span>
                      <span className="text-[11px] text-slate-400 font-medium">{act.date}</span>
                    </div>

                    <h4 className="font-bold text-sm text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-1">
                      {act.title}
                    </h4>

                    <p className="text-xs text-slate-500 line-clamp-2">
                      {act.description}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 pt-1">
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        {act.location}
                      </span>
                      <span>•</span>
                      <span>Penulis: <strong>{act.author}</strong></span>
                      <span>•</span>
                      <span>{act.photoCount || (act.photos ? act.photos.length : 1)} Foto</span>
                    </div>
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                  <button
                    type="button"
                    onClick={(e) => handleShare(act, e)}
                    className="p-2 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-slate-50"
                    title="Bagikan"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>

                  <button className="px-3.5 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-600 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1">
                    <span>Lihat Detail</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
