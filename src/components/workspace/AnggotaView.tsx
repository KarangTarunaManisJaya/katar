import React, { useState, useRef, useEffect } from 'react';
import {
  Users,
  UserPlus,
  FileSpreadsheet,
  MoreHorizontal,
  Search,
  RotateCcw,
  CheckCircle2,
  Eye,
  Pencil,
  Trash2,
  Calendar,
  QrCode,
  Download,
  Upload,
  Save,
  X,
  Check,
  ChevronLeft,
  ChevronRight,
  Info,
  Phone,
  Mail,
  MapPin,
  Briefcase,
  Award,
  Heart,
  FileText,
  UserCheck,
  Ban,
  Printer,
  Copy,
  ExternalLink,
  Shield,
  Clock,
  Sparkles,
  FileDown,
  KeyRound,
  ShieldCheck,
  EyeOff,
  Lock,
  Unlock,
  Sliders,
  LogIn,
  AlertCircle,
  Key,
  PenTool,
} from 'lucide-react';
import { useBranding } from '../../context/BrandingContext';
import { BrandLogo } from './BrandLogo';
import { UserAccount, ALL_MENU_DEFINITIONS, DEFAULT_USERS, isOwnerAdminAccount } from '../../types/auth';
import { WorkspaceTab } from './Sidebar';
import {
  DetailedMember,
  INITIAL_MEMBERS,
  EMPTY_MEMBER,
  memberToUserAccount,
  PendingMemberRegistration,
  loadPendingRegistrations,
  savePendingRegistrations,
  pendingRegistrationToMember,
} from '../../data/membersData';
import { resolveAssetUrl } from '../../utils/assetUrl';
import { OfficialKopSurat } from './surat/OfficialKopSurat';
import { OfficialSignatureBlock } from './surat/OfficialSignatureBlock';
import { downloadElementAsPdf, printElementDirectly } from '../../utils/pdfExport';
import { getDefaultSuratPenandatangan } from '../../utils/memberHelpers';
import { DigitalSignatureModal } from './common/DigitalSignatureModal';
import {
  fetchMembersFromTurso,
  saveMemberToTurso,
  pushFullStateToTurso,
  notifyTursoLocalDataChanged,
} from '../../services/tursoService';
import { pushBackupToGitHub } from '../../services/githubDbService';
import { addNotification } from '../../services/notificationService';

export type { DetailedMember } from '../../data/membersData';

export const EDUCATION_LIST = [
  'SD / Sederajat',
  'SMP / MTs',
  'SMA / SMK / MA',
  'Diploma (D1/D2/D3)',
  'Sarjana (S1 / D4)',
  'Magister (S2)',
  'Doktor (S3)',
  'Belum / Tidak Sekolah',
  'Lainnya',
];

export const JOB_LIST = [
  'Pelajar / Mahasiswa',
  'Karyawan Swasta',
  'Wiraswasta / Wirausaha',
  'Pegawai Negeri Sipil (PNS / ASN)',
  'Karyawan BUMN / BUMD',
  'Guru / Dosen / Tenaga Pendidik',
  'Tenaga Medis / Kesehatan',
  'Freelancer / Kreatif / IT',
  'Buruh Harian / Pabrik',
  'Driver / Ojek Online',
  'TNI / POLRI',
  'Ibu Rumah Tangga',
  'Belum / Tidak Bekerja',
  'Lainnya',
];

interface AnggotaViewProps {
  onToast: (msg: string) => void;
  currentUser?: UserAccount;
  usersList?: UserAccount[];
  onUpdateUsers?: (updated: UserAccount[]) => void;
  onSwitchUser?: (user: UserAccount) => void;
}

export const AnggotaView: React.FC<AnggotaViewProps> = ({
  onToast,
  currentUser,
  usersList,
  onUpdateUsers,
  onSwitchUser,
}) => {
  const { logoUrl } = useBranding();
  const isOwnerAdmin = isOwnerAdminAccount(currentUser);

  // Load persistent members or default (100% matched with user accounts)
  const [members, setMembers] = useState<DetailedMember[]>(() => {
    try {
      const saved = localStorage.getItem('kt_members_v3');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {}
    return INITIAL_MEMBERS;
  });

  // Listen to remote real-time Turso/Cloud updates and hydrate members from Turso
  useEffect(() => {
    let mounted = true;
    fetchMembersFromTurso()
      .then((remoteMembers) => {
        if (!mounted || !Array.isArray(remoteMembers) || remoteMembers.length === 0) return;
        setMembers((prev) => {
          const map = new Map<string, DetailedMember>();
          prev.forEach((m) => map.set(String(m.id), m));
          remoteMembers.forEach((r: any) => {
            if (r?.id) map.set(String(r.id), r as DetailedMember);
          });
          return Array.from(map.values());
        });
      })
      .catch(() => {});

    const handleRemoteRefresh = () => {
      try {
        const saved = localStorage.getItem('kt_members_v3');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) setMembers(parsed);
        }
      } catch (e) {}
      setPendingRegistrations(loadPendingRegistrations());
    };
    window.addEventListener('kt_database_restored', handleRemoteRefresh);
    window.addEventListener('kt_cloud_sync_update', handleRemoteRefresh);
    window.addEventListener('kt_pending_members_updated', handleRemoteRefresh);
    return () => {
      mounted = false;
      window.removeEventListener('kt_database_restored', handleRemoteRefresh);
      window.removeEventListener('kt_cloud_sync_update', handleRemoteRefresh);
      window.removeEventListener('kt_pending_members_updated', handleRemoteRefresh);
    };
  }, []);

  // Pending registrations queue (Persetujuan Anggota)
  const [pendingRegistrations, setPendingRegistrations] = useState<PendingMemberRegistration[]>(() =>
    loadPendingRegistrations()
  );
  const [pendingFilter, setPendingFilter] = useState<'semua' | 'Menunggu Persetujuan' | 'Ditolak'>('semua');
  const [pendingSearch, setPendingSearch] = useState('');
  const [rejectingTarget, setRejectingTarget] = useState<PendingMemberRegistration | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [isProcessingApprovalId, setIsProcessingApprovalId] = useState<string | null>(null);

  // Top sub-view mode: 'direktori' (Data & KTA) | 'persetujuan' (Persetujuan Anggota) | 'akses_sandi'
  const [mainViewMode, setMainViewMode] = useState<'direktori' | 'persetujuan' | 'akses_sandi'>('direktori');

  const [selectedMember, setSelectedMember] = useState<DetailedMember>(members[0] || EMPTY_MEMBER);
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);

  // Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('Semua Status');
  const [filterJabatan, setFilterJabatan] = useState('Semua Jabatan');
  const [filterDivisi, setFilterDivisi] = useState('Semua Divisi');
  const [filterGender, setFilterGender] = useState('Semua Gender');

  // Form tabs: utama | tambahan | dokumen | akses (Akses & Sandi included!)
  const [formTab, setFormTab] = useState<'utama' | 'tambahan' | 'dokumen' | 'akses'>('utama');

  // Form Fields (Controlled)
  const [formNoAnggota, setFormNoAnggota] = useState(selectedMember?.noAnggota || '');
  const [formNik, setFormNik] = useState(selectedMember?.nik || '');
  const [formName, setFormName] = useState(selectedMember?.name || '');
  const [formNickname, setFormNickname] = useState(selectedMember?.nickname || '');
  const [formBirthPlace, setFormBirthPlace] = useState(selectedMember?.birthPlace || '');
  const [formBirthDate, setFormBirthDate] = useState(selectedMember?.birthDate || '2000-01-01');
  const [formGender, setFormGender] = useState<'Laki-laki' | 'Perempuan'>(selectedMember?.gender || 'Laki-laki');
  const [formAddress, setFormAddress] = useState(selectedMember?.address || '');
  const [formAvatar, setFormAvatar] = useState(selectedMember?.avatar || '');
  const [formPhone, setFormPhone] = useState(selectedMember?.phone || '');
  const [formEmail, setFormEmail] = useState(selectedMember?.email || '');
  const [formSignatureUrl, setFormSignatureUrl] = useState(
    selectedMember?.signatureUrl || (selectedMember as any)?.digitalSignatureUrl || ''
  );
  const [isSigModalOpen, setIsSigModalOpen] = useState(false);

  // Additional form fields for "Data Tambahan" tab
  const [formEducation, setFormEducation] = useState(selectedMember?.education || 'SMA/SMK');
  const [formJob, setFormJob] = useState(selectedMember?.job || 'Pelajar / Mahasiswa');
  const [formCompany, setFormCompany] = useState(selectedMember?.company || '-');
  const [formSkills, setFormSkills] = useState(selectedMember?.skills || '-');
  const [formInterests, setFormInterests] = useState(selectedMember?.interests || '-');
  const [formEmergencyContact, setFormEmergencyContact] = useState(selectedMember?.emergencyContact || '-');
  const [formJabatan, setFormJabatan] = useState(selectedMember?.jabatan || 'Anggota');
  const [formDivisi, setFormDivisi] = useState(selectedMember?.divisi || 'Umum');
  const [formRw, setFormRw] = useState(selectedMember?.rw || 'RW 01');

  // Account Access & Password form fields (Tab 4: Akses & Sandi)
  const [formUsername, setFormUsername] = useState(selectedMember?.username || '');
  const [formPassword, setFormPassword] = useState(selectedMember?.password || '');
  const [formIsSuperAdmin, setFormIsSuperAdmin] = useState(selectedMember?.isSuperAdmin || false);
  const [formAllowedMenus, setFormAllowedMenus] = useState<WorkspaceTab[]>(
    selectedMember?.allowedMenus || ['beranda', 'ringkasan', 'jadwal', 'berita']
  );
  const [showFormPassword, setShowFormPassword] = useState(false);

  // Quick Modal: Edit Password & Access for a specific member
  const [aksesModalMember, setAksesModalMember] = useState<DetailedMember | null>(null);
  const [aksesModalPassword, setAksesModalPassword] = useState('');
  const [aksesModalUsername, setAksesModalUsername] = useState('');
  const [aksesModalSuperAdmin, setAksesModalSuperAdmin] = useState(false);
  const [aksesModalMenus, setAksesModalMenus] = useState<WorkspaceTab[]>([]);
  const [showAksesModalPass, setShowAksesModalPass] = useState(false);

  // Password visibility map in table
  const [showPassMap, setShowPassMap] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modals state
  const [showQrModal, setShowQrModal] = useState(false);
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportScope, setExportScope] = useState<'semua' | 'aktif' | 'filter' | 'pilihan'>('semua');
  const [exportTab, setExportTab] = useState<'excel' | 'pdf'>('excel');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [showOptionsDropdown, setShowOptionsDropdown] = useState(false);
  const [isKtaDownloaded, setIsKtaDownloaded] = useState(false);

  // File input refs
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const excelFileRef = useRef<HTMLInputElement | null>(null);
  const bukuIndukPrintRef = useRef<HTMLDivElement | null>(null);
  const ktaCardRef = useRef<HTMLDivElement | null>(null);
  const [isExportingKta, setIsExportingKta] = useState(false);

  const getTargetMembersForExport = (): DetailedMember[] => {
    if (exportScope === 'aktif') {
      return members.filter((m) => m.status === 'Aktif');
    }
    if (exportScope === 'filter') {
      return filteredMembers;
    }
    if (exportScope === 'pilihan' && selectedRowIds.length > 0) {
      return members.filter((m) => selectedRowIds.includes(m.id));
    }
    return members;
  };

  const handleExportMembersCsv = (targetList: DetailedMember[] = getTargetMembersForExport()) => {
    if (targetList.length === 0) {
      onToast('Tidak ada data anggota untuk diekspor.');
      return;
    }

    const headers = [
      'No',
      'No. Anggota / KTA',
      'NIK',
      'Nama Lengkap',
      'Nama Panggilan',
      'Tempat Lahir',
      'Tanggal Lahir',
      'Jenis Kelamin',
      'Jabatan',
      'Divisi / Seksi',
      'Lingkungan RW',
      'Alamat Lengkap',
      'No. Handphone / WA',
      'Email',
      'Pendidikan Terakhir',
      'Pekerjaan',
      'Perusahaan / Instansi',
      'Keahlian',
      'Minat / Hobi',
      'Kontak Darurat',
      'Username Portal',
      'Status Keaktifan',
      'Periode Kepengurusan',
    ];

    const rows = targetList.map((m, idx) => [
      idx + 1,
      `"${(m.noAnggota || '').replace(/"/g, '""')}"`,
      `"\t${(m.nik || '').replace(/"/g, '""')}"`,
      `"${(m.name || '').replace(/"/g, '""')}"`,
      `"${(m.nickname || '').replace(/"/g, '""')}"`,
      `"${(m.birthPlace || '').replace(/"/g, '""')}"`,
      `"${m.birthDate || ''}"`,
      `"${m.gender || ''}"`,
      `"${(m.jabatan || '').replace(/"/g, '""')}"`,
      `"${(m.divisi || '').replace(/"/g, '""')}"`,
      `"${m.rw || ''}"`,
      `"${(m.address || '').replace(/"/g, '""')}"`,
      `"\t${(m.phone || '').replace(/"/g, '""')}"`,
      `"${m.email || ''}"`,
      `"${m.education || ''}"`,
      `"${(m.job || '').replace(/"/g, '""')}"`,
      `"${(m.company || '').replace(/"/g, '""')}"`,
      `"${(m.skills || '').replace(/"/g, '""')}"`,
      `"${(m.interests || '').replace(/"/g, '""')}"`,
      `"${(m.emergencyContact || '').replace(/"/g, '""')}"`,
      `"${m.username || ''}"`,
      `"${m.status || ''}"`,
      `"${m.period || '2024 - 2027'}"`,
    ]);

    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const filename = `Buku_Induk_Anggota_Karang_Taruna_${new Date().toISOString().slice(0, 10)}.csv`;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    onToast(`Berhasil mengekspor ${targetList.length} data anggota format Excel/CSV.`);
  };

  const handleDownloadBukuIndukPdf = async () => {
    if (!bukuIndukPrintRef.current) return;
    try {
      setIsExportingPdf(true);
      onToast('Menyiapkan file PDF Buku Induk Anggota...');
      const success = await downloadElementAsPdf(
        bukuIndukPrintRef.current,
        `Buku_Induk_Anggota_Karang_Taruna_Manis_Jaya.pdf`,
        (status) => onToast(status)
      );
      if (success) {
        onToast('Buku Induk Anggota PDF berhasil diunduh!');
        setShowExportModal(false);
      }
    } catch {
      onToast('Gagal membuat PDF. Coba gunakan fitur Cetak Dokumen.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handlePrintBukuInduk = () => {
    if (!bukuIndukPrintRef.current) return;
    printElementDirectly(bukuIndukPrintRef.current);
    setShowExportModal(false);
    onToast('Membuka dialog cetak Buku Induk Anggota...');
  };

  // Save members list and synchronize with user accounts
  const saveMembersList = (newList: DetailedMember[]) => {
    setMembers(newList);
    try {
      localStorage.setItem('kt_members_v3', JSON.stringify(newList));
    } catch (e) {}

    // Convert members to user accounts and synchronize (always preserve dedicated Administrator account)
    const memberAccounts = newList.map(memberToUserAccount);
    const adminUser =
      (usersList || []).find(
        (u) => u.isSuperAdmin || u.id === 'usr-administrator' || (u.username && u.username.toLowerCase() === 'administrator')
      ) || DEFAULT_USERS[0];
    const updatedUsers = [
      adminUser,
      ...memberAccounts.filter((m) => m.id !== adminUser.id && (m.username || '').toLowerCase() !== 'administrator'),
    ];
    if (onUpdateUsers) {
      onUpdateUsers(updatedUsers);
    }
  };

  // Sync form inputs when selected member changes
  const handleSelectMember = (m: DetailedMember) => {
    setSelectedMember(m);
    setFormNoAnggota(m.noAnggota);
    setFormNik(m.nik);
    setFormName(m.name);
    setFormNickname(m.nickname);
    setFormBirthPlace(m.birthPlace);
    setFormBirthDate(m.birthDate || '1998-08-12');
    setFormGender(m.gender);
    setFormAddress(m.address);
    setFormAvatar(m.avatar);
    setFormPhone(m.phone);
    setFormEmail(m.email);
    setFormEducation(m.education || 'S1');
    setFormJob(m.job || 'Karyawan Swasta');
    setFormCompany(m.company || 'PT. Maju Bersama');
    setFormSkills(m.skills || 'Komunikasi, IT');
    setFormInterests(m.interests || 'Sosial, Kepemudaan');
    setFormEmergencyContact(m.emergencyContact || '0812 9876 5432');
    setFormJabatan(m.jabatan);
    setFormDivisi(m.divisi);
    setFormRw(m.rw || 'RW 03');
    setFormSignatureUrl(m.signatureUrl || (m as any).digitalSignatureUrl || '');

    // Access fields
    setFormUsername(m.username || m.nickname.toLowerCase() || 'user');
    setFormPassword(m.password || 'karangtaruna');
    setFormIsSuperAdmin(false);
    setFormAllowedMenus(
      (m.allowedMenus || ['beranda', 'ringkasan', 'jadwal', 'berita']).filter(
        (menu) => menu !== 'akses' && menu !== 'database' && menu !== 'pengaturan'
      )
    );
  };

  // Random Password Generator
  const generateRandomPassword = () => {
    const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$';
    let res = '';
    for (let i = 0; i < 10; i++) {
      res += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return res;
  };

  // Handle Save Form (From Panel 2 Form Tambah/Edit)
  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      onToast('Nama lengkap anggota wajib diisi!');
      return;
    }
    if (!formUsername.trim()) {
      onToast('Username login anggota wajib diisi!');
      return;
    }

    const updated: DetailedMember = {
      ...selectedMember,
      noAnggota: formNoAnggota,
      nik: formNik,
      name: formName,
      nickname: formNickname || formName.split(' ')[0],
      birthPlace: formBirthPlace,
      birthDate: formBirthDate,
      gender: formGender,
      address: formAddress,
      avatar: formAvatar,
      phone: formPhone,
      email: formEmail,
      education: formEducation,
      job: formJob,
      company: formCompany,
      skills: formSkills,
      interests: formInterests,
      emergencyContact: formEmergencyContact,
      jabatan: formJabatan,
      divisi: formDivisi,
      rw: formRw,
      signatureUrl: formSignatureUrl,
      digitalSignatureUrl: formSignatureUrl,
      // Access & Password (Anggota tidak dapat dinaikkan menjadi Super Admin)
      username: formUsername.trim().toLowerCase(),
      password: formPassword,
      isSuperAdmin: false,
      allowedMenus: formAllowedMenus.filter(
        (menu) => menu !== 'akses' && menu !== 'database' && menu !== 'pengaturan'
      ),
    };

    const exists = members.some((m) => m.id === selectedMember.id);
    let newList: DetailedMember[];
    if (exists) {
      newList = members.map((m) => (m.id === selectedMember.id ? updated : m));
    } else {
      newList = [updated, ...members];
    }

    saveMembersList(newList);
    saveMemberToTurso(updated).catch(() => {});
    setSelectedMember(updated);
    onToast(`Data & akun sandi anggota "${formName}" berhasil disimpan ke Turso & disinkronkan!`);
  };

  // Open Quick Modal for Password & Access
  const handleOpenAksesModal = (m: DetailedMember) => {
    if (!isOwnerAdmin) return;
    setAksesModalMember(m);
    setAksesModalUsername(m.username || m.nickname.toLowerCase() || 'user');
    setAksesModalPassword(m.password || 'karangtaruna');
    setAksesModalSuperAdmin(false);
    setAksesModalMenus(
      (m.allowedMenus || ['beranda', 'ringkasan', 'jadwal', 'berita']).filter(
        (menu) => menu !== 'akses' && menu !== 'database' && menu !== 'pengaturan'
      )
    );
    setShowAksesModalPass(false);
  };

  // Save from Quick Modal
  const handleSaveAksesModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aksesModalMember || !isOwnerAdmin) return;

    const updated: DetailedMember = {
      ...aksesModalMember,
      username: aksesModalUsername.trim().toLowerCase(),
      password: aksesModalPassword,
      isSuperAdmin: false,
      allowedMenus: aksesModalMenus.filter(
        (menu) => menu !== 'akses' && menu !== 'database' && menu !== 'pengaturan'
      ),
    };

    const newList = members.map((m) => (m.id === updated.id ? updated : m));
    saveMembersList(newList);
    saveMemberToTurso(updated).catch(() => {});
    if (selectedMember.id === updated.id) {
      setSelectedMember(updated);
      setFormUsername(updated.username);
      setFormPassword(updated.password);
      setFormIsSuperAdmin(false);
      setFormAllowedMenus(updated.allowedMenus);
    }
    setAksesModalMember(null);
    onToast(`Kata sandi dan hak akses untuk "${updated.name}" berhasil diperbarui di Turso!`);
  };

  // Copy password to clipboard
  const handleCopyPass = (id: string, pass: string) => {
    navigator.clipboard.writeText(pass);
    setCopiedId(id);
    onToast('Kata sandi berhasil disalin!');
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Toggle Member Status (Aktif / Tidak Aktif)
  const handleToggleStatus = (id: string) => {
    let changedMember: DetailedMember | null = null;
    const updatedList = members.map((m) => {
      if (m.id === id) {
        const nextStatus = m.status === 'Aktif' ? 'Tidak Aktif' : 'Aktif';
        const updated = { ...m, status: nextStatus as DetailedMember['status'] };
        changedMember = updated;
        if (selectedMember.id === id) {
          setSelectedMember(updated);
        }
        onToast(`Status keanggotaan ${m.name} diubah menjadi ${nextStatus}.`);
        return updated;
      }
      return m;
    });
    saveMembersList(updatedList);
    if (changedMember) saveMemberToTurso(changedMember).catch(() => {});
  };

  // Avatar Upload Handler
  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      onToast('Ukuran foto profil melebihi 2MB. Silakan pilih foto yang lebih kecil.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setFormAvatar(dataUrl);
      onToast('Foto profil anggota berhasil dimuat ke formulir!');
    };
    reader.readAsDataURL(file);
  };

  // Filter logic
  const filteredMembers = members.filter((m) => {
    const q = searchQuery.toLowerCase();
    const matchSearch =
      m.name.toLowerCase().includes(q) ||
      m.noAnggota.toLowerCase().includes(q) ||
      m.nik.toLowerCase().includes(q) ||
      m.phone.toLowerCase().includes(q) ||
      m.address.toLowerCase().includes(q) ||
      m.username.toLowerCase().includes(q);
    const matchStatus = filterStatus === 'Semua Status' || m.status === filterStatus;
    const matchJabatan = filterJabatan === 'Semua Jabatan' || m.jabatan === filterJabatan;
    const matchDivisi = filterDivisi === 'Semua Divisi' || m.divisi === filterDivisi;
    const matchGender = filterGender === 'Semua Gender' || m.gender === filterGender;
    return matchSearch && matchStatus && matchJabatan && matchDivisi && matchGender;
  });

  // Calculate dynamic stats
  const totalCount = members.length;
  const activeCount = members.filter((m) => m.status === 'Aktif').length;
  const pengurusCount = members.filter((m) => m.jabatan !== 'Anggota').length;
  const superAdminCount = members.filter((m) => m.isSuperAdmin).length;
  const pendingWaitingCount = pendingRegistrations.filter((p) => p.status === 'Menunggu Persetujuan').length;
  const pendingRejectedCount = pendingRegistrations.filter((p) => p.status === 'Ditolak').length;

  const filteredPendingRegistrations = pendingRegistrations.filter((p) => {
    const matchStatus = pendingFilter === 'semua' || p.status === pendingFilter;
    const q = pendingSearch.trim().toLowerCase();
    const matchQuery =
      !q ||
      (p.name || '').toLowerCase().includes(q) ||
      (p.username || '').toLowerCase().includes(q) ||
      (p.email || '').toLowerCase().includes(q) ||
      (p.nik || '').toLowerCase().includes(q) ||
      (p.rw || '').toLowerCase().includes(q);
    return matchStatus && matchQuery;
  });

  const handleApprovePending = async (reg: PendingMemberRegistration) => {
    setIsProcessingApprovalId(reg.id);
    try {
      const cleanUsername = String(reg.username || '').trim().toLowerCase();
      const cleanEmail = String(reg.email || '').trim().toLowerCase();
      const newMember = pendingRegistrationToMember(reg, members);

      const existsIdx = members.findIndex(
        (m) =>
          (m.username || '').toLowerCase() === cleanUsername ||
          (cleanEmail && (m.email || '').toLowerCase() === cleanEmail)
      );

      let updatedMembers: DetailedMember[];
      let savedMember: DetailedMember;
      if (existsIdx >= 0) {
        savedMember = {
          ...members[existsIdx],
          name: newMember.name,
          email: newMember.email,
          nik: newMember.nik || members[existsIdx].nik,
          rw: newMember.rw,
          phone: newMember.phone || members[existsIdx].phone,
          username: newMember.username,
          password: newMember.password,
          status: 'Aktif',
          isSuperAdmin: false,
        };
        updatedMembers = members.map((m, idx) => (idx === existsIdx ? savedMember : m));
      } else {
        savedMember = newMember;
        updatedMembers = [savedMember, ...members];
      }

      saveMembersList(updatedMembers);

      const remainingPending = pendingRegistrations.filter((p) => p.id !== reg.id);
      setPendingRegistrations(remainingPending);
      savePendingRegistrations(remainingPending);
      handleSelectMember(savedMember);

      notifyTursoLocalDataChanged(`Tambah anggota disetujui: ${savedMember.name}`);
      await saveMemberToTurso(savedMember).catch(() => false);
      await pushFullStateToTurso(
        `Tambah anggota disetujui: ${savedMember.name}`,
        currentUser?.name || 'Pengurus'
      ).catch(() => {});
      await pushBackupToGitHub(
        `Tambah anggota disetujui: ${savedMember.name}`,
        currentUser?.name || 'Pengurus'
      ).catch(() => {});

      addNotification({
        title: 'Anggota Baru Disetujui',
        message: `${savedMember.name} (@${savedMember.username}) telah disetujui dan resmi masuk ke Data Anggota (${savedMember.noAnggota}).`,
        type: 'anggota',
        linkTab: 'anggota',
        actionLabel: 'Lihat Anggota',
      });

      onToast(
        `${savedMember.name} (@${savedMember.username}) disetujui, masuk ke Data Anggota (${savedMember.noAnggota}), dan kini dapat login!`
      );
    } finally {
      setIsProcessingApprovalId(null);
    }
  };

  const handleRejectPending = async (reg: PendingMemberRegistration, reason?: string) => {
    setIsProcessingApprovalId(reg.id);
    try {
      const cleanUsername = String(reg.username || '').trim().toLowerCase();
      const cleanEmail = String(reg.email || '').trim().toLowerCase();

      const updatedPending: PendingMemberRegistration[] = pendingRegistrations.map((p) =>
        p.id === reg.id
          ? {
              ...p,
              status: 'Ditolak',
              reviewedAt: new Date().toISOString(),
              reviewedBy: currentUser?.name || 'Pengurus',
              rejectionReason: reason?.trim() || 'Pendaftaran tidak disetujui pengurus',
            }
          : p
      );

      setPendingRegistrations(updatedPending);
      savePendingRegistrations(updatedPending);

      // Pastikan akun yang ditolak tidak masuk ke daftar anggota aktif
      const filteredMembersAfterReject = members.filter(
        (m) =>
          (m.username || '').toLowerCase() !== cleanUsername &&
          (!cleanEmail || (m.email || '').toLowerCase() !== cleanEmail)
      );
      if (filteredMembersAfterReject.length !== members.length) {
        saveMembersList(filteredMembersAfterReject);
      }

      notifyTursoLocalDataChanged(`Update penolakan pendaftaran: ${reg.name}`);
      await pushFullStateToTurso(
        `Update penolakan pendaftaran anggota: ${reg.name}`,
        currentUser?.name || 'Pengurus'
      ).catch(() => {});
      await pushBackupToGitHub(
        `Update penolakan pendaftaran anggota: ${reg.name}`,
        currentUser?.name || 'Pengurus'
      ).catch(() => {});

      addNotification({
        title: 'Pendaftaran Anggota Ditolak',
        message: `Pendaftaran ${reg.name} (@${reg.username}) tidak disetujui sehingga akun tersebut tidak dapat login.`,
        type: 'anggota',
        linkTab: 'anggota',
      });

      onToast(`Pendaftaran ${reg.name} (@${reg.username}) tidak disetujui. Akun tidak dapat login.`);
      setRejectingTarget(null);
      setRejectReasonInput('');
    } finally {
      setIsProcessingApprovalId(null);
    }
  };

  const handleDeletePendingRecord = async (reg: PendingMemberRegistration) => {
    setIsProcessingApprovalId(reg.id);
    try {
      const remaining = pendingRegistrations.filter((p) => p.id !== reg.id);
      setPendingRegistrations(remaining);
      savePendingRegistrations(remaining);

      notifyTursoLocalDataChanged(`Hapus riwayat pendaftaran: ${reg.name}`);
      await pushFullStateToTurso(
        `Hapus riwayat pendaftaran anggota: ${reg.name}`,
        currentUser?.name || 'Pengurus'
      ).catch(() => {});
      await pushBackupToGitHub(
        `Hapus riwayat pendaftaran anggota: ${reg.name}`,
        currentUser?.name || 'Pengurus'
      ).catch(() => {});

      onToast(`Riwayat pendaftaran ${reg.name} berhasil dihapus.`);
    } finally {
      setIsProcessingApprovalId(null);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setFilterStatus('Semua Status');
    setFilterJabatan('Semua Jabatan');
    setFilterDivisi('Semua Divisi');
    setFilterGender('Semua Gender');
    onToast('Penyaringan data anggota berhasil direset.');
  };

  // Download e-KTA Digital as High-Resolution PDF / Card
  const handleDownloadKTA = async () => {
    setIsKtaDownloaded(true);
    if (ktaCardRef.current) {
      try {
        setIsExportingKta(true);
        onToast(`Menyiapkan e-KTA Digital untuk ${selectedMember.name}...`);
        const filename = `KTA_${selectedMember.noAnggota}_${selectedMember.name.replace(/\s+/g, '_')}.pdf`;
        const success = await downloadElementAsPdf(ktaCardRef.current, filename, (status) => onToast(status));
        if (success) {
          onToast(`e-KTA Digital resmi ${selectedMember.name} (${selectedMember.noAnggota}) berhasil diunduh!`);
          return;
        }
      } catch (err) {
        console.warn('PDF export error for KTA:', err);
      } finally {
        setIsExportingKta(false);
      }
    }

    // Direct printable fallback
    if (ktaCardRef.current) {
      printElementDirectly(ktaCardRef.current);
      onToast(`Membuka dialog cetak e-KTA untuk ${selectedMember.name}...`);
    }
  };

  const handlePrintKTA = () => {
    if (!ktaCardRef.current) return;
    printElementDirectly(ktaCardRef.current);
    onToast(`Membuka dialog cetak kartu e-KTA ${selectedMember.name}...`);
  };

  return (
    <div className="space-y-6 animate-fadeIn pb-16 text-slate-800">
      {/* Hidden file inputs */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleAvatarFileChange}
        accept="image/png, image/jpeg, image/webp"
        className="hidden"
      />
      <input
        type="file"
        ref={excelFileRef}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            onToast(`Berkas "${file.name}" berhasil diunggah!`);
            setShowImportModal(false);
          }
        }}
        accept=".xlsx, .xls, .csv"
        className="hidden"
      />

      {/* --------------------------------------------------------------------- */}
      {/* 1. TOP HEADER BANNER & SUB-TAB SWITCHER */}
      {/* --------------------------------------------------------------------- */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-blue-600/30">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight leading-tight">
                Anggota & Otorisasi Sistem
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Kelola data keanggotaan, kartu tanda anggota, kata sandi, serta hak akses menu secara terpusat dan sinkron.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Button: + Tambah Anggota */}
            <button
              onClick={() => {
                const nextNum = members.length + 1;
                const newNo = `KT-${String(nextNum).padStart(3, '0')}`;
                const newBlank: DetailedMember = {
                  id: `m-${Date.now()}`,
                  noAnggota: newNo,
                  nik: '367104' + Math.floor(1000000000 + Math.random() * 9000000000),
                  name: '',
                  nickname: '',
                  jabatan: 'Anggota',
                  divisi: 'Pemuda & Olahraga',
                  rw: 'RW 03',
                  phone: '0812 ',
                  email: '',
                  status: 'Aktif',
                  joinDate: '28 Sep 2026',
                  birthPlace: 'Tangerang',
                  birthDate: '2000-01-01',
                  gender: 'Laki-laki',
                  address: 'Kelurahan Manis Jaya, Tangerang',
                  education: 'SMA/SMK',
                  job: 'Wiraswasta',
                  company: 'Mandiri',
                  skills: 'Kepemudaan',
                  interests: 'Sosial',
                  emergencyContact: '-',
                  avatar: resolveAssetUrl('/src/assets/images/ahmad_fauzi_portrait_1790646239274.jpg'),
                  period: '2024 - 2027',
                  username: `anggota${nextNum}`,
                  password: 'karangtaruna',
                  isSuperAdmin: false,
                  allowedMenus: ['beranda', 'ringkasan', 'jadwal', 'berita'],
                };
                setSelectedMember(newBlank);
                setFormNoAnggota(newNo);
                setFormNik(newBlank.nik);
                setFormName('');
                setFormNickname('');
                setFormUsername(`anggota${nextNum}`);
                setFormPassword('karangtaruna');
                setFormIsSuperAdmin(false);
                setFormAllowedMenus(['beranda', 'ringkasan', 'jadwal', 'berita']);
                setFormTab('utama');
                onToast(`Formulir pendaftaran anggota baru (${newNo}) siap diisi.`);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-md shadow-blue-600/25 transition-all transform active:scale-95"
            >
              <UserPlus className="w-4 h-4" />
              <span>Tambah Anggota</span>
            </button>

            {/* Button: Import Excel */}
            <button
              onClick={() => excelFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
              title="Unggah Berkas Spreadsheet Data Anggota"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Import Excel</span>
            </button>

            {/* Button: Ekspor Data Anggota */}
            <button
              onClick={() => setShowExportModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-blue-200 bg-blue-50/80 hover:bg-blue-100 text-blue-700 text-xs font-bold shadow-2xs transition-all cursor-pointer"
              title="Ekspor Data Anggota ke Excel/CSV atau Cetak Buku Induk PDF Resmi"
            >
              <Download className="w-4 h-4 text-blue-600" />
              <span>Ekspor Data</span>
            </button>

            {/* Button: More Options */}
            <div className="relative">
              <button
                onClick={() => setShowOptionsDropdown(!showOptionsDropdown)}
                className="p-2.5 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-slate-800 shadow-2xs cursor-pointer"
                title="Opsi Lainnya"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {showOptionsDropdown && (
                <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 z-50 animate-fadeIn text-xs">
                  <button
                    onClick={() => {
                      setShowExportModal(true);
                      setExportTab('pdf');
                      setShowOptionsDropdown(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 font-semibold flex items-center gap-2 text-slate-700 cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-blue-600" />
                    <span>Cetak Buku Induk Anggota (PDF)</span>
                  </button>
                  <button
                    onClick={() => {
                      handleExportMembersCsv(members);
                      setShowOptionsDropdown(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 font-semibold flex items-center gap-2 text-slate-700 cursor-pointer"
                  >
                    <FileDown className="w-4 h-4 text-emerald-600" />
                    <span>Ekspor Lengkap ke Excel/CSV</span>
                  </button>
                  <button
                    onClick={() => {
                      setShowExportModal(true);
                      setExportTab('excel');
                      setShowOptionsDropdown(false);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 font-semibold flex items-center gap-2 text-slate-700 cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-indigo-600" />
                    <span>Buka Opsi Ekspor Terperinci</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* SUB-VIEW MODE TABS */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <button
            onClick={() => setMainViewMode('direktori')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              mainViewMode === 'direktori'
                ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Direktori Anggota & KTA Digital</span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                mainViewMode === 'direktori' ? 'bg-blue-500 text-white' : 'bg-slate-200 text-slate-700'
              }`}
            >
              {members.length}
            </span>
          </button>

          <button
            onClick={() => setMainViewMode('persetujuan')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              mainViewMode === 'persetujuan'
                ? 'bg-amber-600 text-white shadow-sm shadow-amber-600/30'
                : pendingWaitingCount > 0
                ? 'bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Persetujuan Anggota</span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                mainViewMode === 'persetujuan'
                  ? 'bg-amber-500 text-white'
                  : pendingWaitingCount > 0
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {pendingWaitingCount} Menunggu
            </span>
          </button>

          {isOwnerAdmin && (
            <button
              onClick={() => setMainViewMode('akses_sandi')}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                mainViewMode === 'akses_sandi'
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30 ring-1 ring-blue-400'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
              }`}
            >
              <KeyRound className="w-4 h-4" />
              <span>Akses Pengguna & Kata Sandi Anggota</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${
                  mainViewMode === 'akses_sandi' ? 'bg-blue-500 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                Sinkron 100%
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Banner Alert Jika Ada Pendaftar Baru Menunggu Persetujuan */}
      {pendingWaitingCount > 0 && mainViewMode !== 'persetujuan' && (
        <div className="bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border border-amber-300/90 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs animate-fadeIn">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs sm:text-sm font-extrabold text-amber-950">
                Ada {pendingWaitingCount} pendaftar pengguna baru menunggu persetujuan anggota
              </p>
              <p className="text-[11px] text-amber-800">
                Setujui agar pendaftar masuk ke Data Anggota &amp; bisa login, atau tolak jika tidak disetujui.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMainViewMode('persetujuan')}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all shrink-0 cursor-pointer flex items-center gap-1.5"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>Tinjau Persetujuan ({pendingWaitingCount})</span>
          </button>
        </div>
      )}

      {/* --------------------------------------------------------------------- */}
      {/* 2. STATS CARDS */}
      {/* --------------------------------------------------------------------- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-medium text-slate-500 block">Total Anggota</span>
              <div className="text-2xl font-black text-slate-900 mt-0.5 leading-none">{totalCount}</div>
              <span className="text-[11px] font-bold text-emerald-600 mt-1 block">Semua Terdaftar</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-medium text-slate-500 block">Anggota Aktif</span>
              <div className="text-2xl font-black text-slate-900 mt-0.5 leading-none">{activeCount}</div>
              <span className="text-[11px] font-bold text-emerald-600 mt-1 block">Siap Bertugas</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-600 flex items-center justify-center shrink-0">
              <UserCheck className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-medium text-slate-500 block">Pengurus Organisasi</span>
              <div className="text-2xl font-black text-slate-900 mt-0.5 leading-none">{pengurusCount}</div>
              <span className="text-[11px] font-bold text-purple-600 mt-1 block">Struktural Harian</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-medium text-slate-500 block">Super Administrator</span>
              <div className="text-2xl font-black text-slate-900 mt-0.5 leading-none">{superAdminCount}</div>
              <span className="text-[11px] font-bold text-indigo-600 mt-1 block">Akses Penuh Sistem</span>
            </div>
          </div>
        </div>
      </div>

      {/* --------------------------------------------------------------------- */}
      {/* 3. VIEW MODE A: DATA ANGGOTA & KTA DIGITAL */}
      {/* --------------------------------------------------------------------- */}
      {mainViewMode === 'direktori' && (
        <div className="space-y-6">
          {/* SEARCH & FILTER BAR */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs space-y-3">
            <div className="flex flex-col md:flex-row items-center justify-between gap-3">
              <div className="relative w-full md:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, NIK, username, RW..."
                  className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none"
                >
                  <option value="Semua Status">Semua Status</option>
                  <option value="Aktif">Aktif</option>
                  <option value="Tidak Aktif">Tidak Aktif</option>
                </select>

                <select
                  value={filterJabatan}
                  onChange={(e) => setFilterJabatan(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none"
                >
                  <option value="Semua Jabatan">Semua Jabatan</option>
                  <option value="Ketua">Ketua</option>
                  <option value="Wakil Ketua">Wakil Ketua</option>
                  <option value="Sekretaris">Sekretaris</option>
                  <option value="Bendahara">Bendahara</option>
                  <option value="Koordinator Olahraga">Koordinator Olahraga</option>
                  <option value="Divisi Humas & Dokumentasi">Divisi Humas</option>
                  <option value="Anggota">Anggota</option>
                </select>

                <button
                  onClick={handleResetFilters}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          </div>

          {/* 3 PANELS ROW */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* PANEL 1: TABEL DATA ANGGOTA (Width: 5 cols on lg) */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden flex flex-col justify-between">
              <div>
                <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-blue-600" />
                    <h3 className="font-bold text-sm text-slate-900">Daftar Anggota Karang Taruna</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    {selectedRowIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setExportScope('pilihan');
                          setShowExportModal(true);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer border border-blue-200/60"
                        title="Ekspor Anggota Terpilih"
                      >
                        <Download className="w-3 h-3" />
                        <span>Ekspor ({selectedRowIds.length})</span>
                      </button>
                    )}
                    <span className="text-xs text-slate-500 font-semibold">{filteredMembers.length} Orang</span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-700 font-bold uppercase text-[10px] tracking-wider border-b border-slate-100">
                      <tr>
                        <th className="py-3 px-2 w-8 text-center">
                          <input
                            type="checkbox"
                            checked={
                              filteredMembers.length > 0 &&
                              filteredMembers.every((m) => selectedRowIds.includes(m.id))
                            }
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedRowIds(filteredMembers.map((m) => m.id));
                              } else {
                                setSelectedRowIds([]);
                              }
                            }}
                            className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                            title="Pilih Semua Anggota di Tabel"
                          />
                        </th>
                        <th className="py-3 px-3">Anggota</th>
                        <th className="py-3 px-2">Jabatan & RW</th>
                        <th className="py-3 px-2 text-center">Status</th>
                        <th className="py-3 px-3 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredMembers.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-slate-400">
                            <div className="flex flex-col items-center justify-center gap-2">
                              <Users className="w-8 h-8 text-slate-300" />
                              <p className="font-semibold text-xs text-slate-600">Belum ada data anggota terdaftar</p>
                              <p className="text-[11px] text-slate-400">Silakan klik tombol <strong>+ Tambah Anggota</strong> untuk mendaftarkan anggota baru Karang Taruna.</p>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filteredMembers.map((m) => {
                          const isSelected = selectedMember?.id === m.id;

                          return (
                            <tr
                              key={m.id}
                              onClick={() => handleSelectMember(m)}
                              className={`cursor-pointer transition-colors ${
                                isSelected ? 'bg-blue-50/70 font-medium' : 'hover:bg-slate-50/60'
                              }`}
                            >
                            <td className="py-3 px-2 text-center" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={selectedRowIds.includes(m.id)}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedRowIds([...selectedRowIds, m.id]);
                                  } else {
                                    setSelectedRowIds(selectedRowIds.filter((id) => id !== m.id));
                                  }
                                }}
                                className="rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                              />
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2.5">
                                <img
                                  src={m.avatar}
                                  alt={m.name}
                                  referrerPolicy="no-referrer"
                                  className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 truncate leading-tight">{m.name}</p>
                                  <p className="text-[10px] text-slate-400 font-mono leading-tight">
                                    {m.noAnggota} · @{m.username}
                                  </p>
                                </div>
                              </div>
                            </td>

                            <td className="py-3 px-2 whitespace-nowrap">
                              <p className="font-semibold text-slate-800 text-[11px] leading-tight">{m.jabatan}</p>
                              <p className="text-[10px] text-slate-400 leading-tight">{m.rw}</p>
                            </td>

                            <td className="py-3 px-2 text-center whitespace-nowrap">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-bold ${
                                  m.status === 'Aktif'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {m.status}
                              </span>
                            </td>

                            <td
                              className="py-3 px-3 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleSelectMember(m)}
                                  title="Lihat Detail & KTA"
                                  className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    handleSelectMember(m);
                                    setFormTab('utama');
                                  }}
                                  title="Edit Profil"
                                  className="p-1 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenAksesModal(m)}
                                  title="Atur Kata Sandi & Hak Akses"
                                  className="p-1 text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      }))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="p-3 border-t border-slate-100 text-[11px] text-slate-400 text-center">
                Pilih salah satu anggota untuk melihat detail atau menyunting akun sandinya.
              </div>
            </div>

            {/* PANEL 2: FORM TAMBAH / EDIT ANGGOTA + AKSES SANDI (Width: 4 cols on lg) */}
            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-4">
              <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-slate-900 leading-tight">
                    Form Data & Akun Anggota
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Menyunting: <strong className="text-slate-800">{selectedMember.name || 'Baru'}</strong>
                  </p>
                </div>
              </div>

              {/* Form Tabs: Data Utama, Data Tambahan, Dokumen, Akses & Sandi */}
              <div className="flex items-center gap-1.5 border-b border-slate-100 text-xs pb-2 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setFormTab('utama')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-colors whitespace-nowrap ${
                    formTab === 'utama' ? 'bg-blue-50 text-blue-700' : 'text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  Utama
                </button>
                <button
                  type="button"
                  onClick={() => setFormTab('tambahan')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-colors whitespace-nowrap ${
                    formTab === 'tambahan' ? 'bg-blue-50 text-blue-700' : 'text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  Tambahan
                </button>
                <button
                  type="button"
                  onClick={() => setFormTab('dokumen')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-colors whitespace-nowrap ${
                    formTab === 'dokumen' ? 'bg-blue-50 text-blue-700' : 'text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  Dokumen
                </button>
                {isOwnerAdmin && (
                  <button
                    type="button"
                    onClick={() => setFormTab('akses')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-colors whitespace-nowrap flex items-center gap-1 ${
                      formTab === 'akses'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-indigo-600 hover:bg-indigo-50 font-semibold'
                    }`}
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Akses & Sandi</span>
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveForm} className="space-y-3.5 text-xs">
                {/* SUBTAB 1: DATA UTAMA */}
                {formTab === 'utama' && (
                  <div className="space-y-3 animate-fadeIn">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">No. Anggota</label>
                        <input
                          type="text"
                          required
                          value={formNoAnggota}
                          onChange={(e) => setFormNoAnggota(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 font-mono text-xs focus:ring-2 focus:ring-blue-500/20"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">NIK (KTP)</label>
                        <input
                          type="text"
                          required
                          value={formNik}
                          onChange={(e) => setFormNik(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 font-mono text-xs focus:ring-2 focus:ring-blue-500/20"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Nama Lengkap</label>
                      <input
                        type="text"
                        required
                        value={formName}
                        onChange={(e) => setFormName(e.target.value)}
                        placeholder="Nama lengkap anggota"
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-blue-500/20"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">Nama Panggilan</label>
                        <input
                          type="text"
                          value={formNickname}
                          onChange={(e) => setFormNickname(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">Jenis Kelamin</label>
                        <select
                          value={formGender}
                          onChange={(e: any) => setFormGender(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                        >
                          <option value="Laki-laki">Laki-laki</option>
                          <option value="Perempuan">Perempuan</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">No. HP / WhatsApp</label>
                        <input
                          type="text"
                          value={formPhone}
                          onChange={(e) => setFormPhone(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">Email</label>
                        <input
                          type="email"
                          value={formEmail}
                          onChange={(e) => setFormEmail(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Alamat Tinggal</label>
                      <textarea
                        rows={2}
                        value={formAddress}
                        onChange={(e) => setFormAddress(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs resize-none"
                      />
                    </div>
                  </div>
                )}

                {/* SUBTAB 2: DATA TAMBAHAN */}
                {formTab === 'tambahan' && (
                  <div className="space-y-3 animate-fadeIn">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">Jabatan</label>
                        <select
                          value={formJabatan}
                          onChange={(e) => setFormJabatan(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                        >
                          <option value="Ketua">Ketua</option>
                          <option value="Wakil Ketua">Wakil Ketua</option>
                          <option value="Sekretaris">Sekretaris</option>
                          <option value="Bendahara">Bendahara</option>
                          <option value="Koordinator Olahraga">Koordinator Olahraga</option>
                          <option value="Divisi Humas & Dokumentasi">Divisi Humas & Dokumentasi</option>
                          <option value="Anggota">Anggota</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">Wilayah RW</label>
                        <select
                          value={formRw}
                          onChange={(e) => setFormRw(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                        >
                          <option value="RW 01">RW 01</option>
                          <option value="RW 02">RW 02</option>
                          <option value="RW 03">RW 03</option>
                          <option value="RW 04">RW 04</option>
                          <option value="RW 05">RW 05</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">Pendidikan</label>
                        <select
                          value={formEducation}
                          onChange={(e) => setFormEducation(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white text-slate-800 font-medium focus:ring-1 focus:ring-blue-500 cursor-pointer"
                        >
                          <option value="">-- Pilih Pendidikan --</option>
                          {formEducation && !EDUCATION_LIST.includes(formEducation) && (
                            <option value={formEducation}>{formEducation}</option>
                          )}
                          {EDUCATION_LIST.map((edu) => (
                            <option key={edu} value={edu}>
                              {edu}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-slate-700 font-bold mb-1">Pekerjaan</label>
                        <select
                          value={formJob}
                          onChange={(e) => setFormJob(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-white text-slate-800 font-medium focus:ring-1 focus:ring-blue-500 cursor-pointer"
                        >
                          <option value="">-- Pilih Pekerjaan --</option>
                          {formJob && !JOB_LIST.includes(formJob) && (
                            <option value={formJob}>{formJob}</option>
                          )}
                          {JOB_LIST.map((job) => (
                            <option key={job} value={job}>
                              {job}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-slate-700 font-bold mb-1">Keahlian Utama</label>
                      <input
                        type="text"
                        value={formSkills}
                        onChange={(e) => setFormSkills(e.target.value)}
                        placeholder="contoh: Desain grafis, Futsal, IT"
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                      />
                    </div>
                  </div>
                )}

                {/* SUBTAB 3: DOKUMEN & TANDA TANGAN DIGITAL */}
                {formTab === 'dokumen' && (
                  <div className="space-y-4 animate-fadeIn">
                    <div className="text-center p-4 border border-dashed border-slate-200 rounded-2xl bg-slate-50">
                      <img
                        src={formAvatar}
                        alt="Foto Profil"
                        className="w-20 h-20 rounded-full object-cover mx-auto mb-2 border-2 border-white shadow-md"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-xs hover:bg-blue-700 cursor-pointer"
                      >
                        Unggah Foto Baru
                      </button>
                      <p className="text-[10px] text-slate-400 mt-1">Maksimal 2MB (JPG/PNG)</p>
                    </div>

                    {/* Tanda Tangan Digital Resmi Anggota */}
                    <div className="p-4 border border-slate-200 rounded-2xl bg-slate-50/80 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                            <PenTool className="w-3.5 h-3.5 text-emerald-600" />
                            Tanda Tangan Digital Resmi
                          </span>
                          <span className="text-[11px] text-slate-500 leading-snug block mt-0.5">
                            Otomatis diterapkan pada setiap surat keluar, proposal, dan laporan kegiatan resmi yang ditandatangani.
                          </span>
                        </div>
                        {formSignatureUrl && (
                          <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                            Tersimpan
                          </span>
                        )}
                      </div>

                      {formSignatureUrl ? (
                        <div className="bg-white p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                          <div className="h-14 max-w-[170px] flex items-center justify-center p-1 bg-slate-50 rounded border border-slate-100">
                            <img
                              src={formSignatureUrl}
                              alt="Tanda Tangan Digital"
                              className="max-h-full max-w-full object-contain"
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setIsSigModalOpen(true)}
                              className="px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                            >
                              Gores Ulang / Ubah
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setFormSignatureUrl('');
                                onToast('Tanda tangan digital dihapus dari formulir.');
                              }}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
                              title="Hapus tanda tangan digital"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center p-4 bg-white rounded-xl border border-dashed border-slate-300 space-y-2">
                          <p className="text-xs text-slate-500">Anggota ini belum memiliki tanda tangan digital resmi</p>
                          <button
                            type="button"
                            onClick={() => setIsSigModalOpen(true)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
                          >
                            <PenTool className="w-3.5 h-3.5" />
                            <span>Buat / Gores Tanda Tangan Digital</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* SUBTAB 4: FORM AKSES PENGGUNA & KATA SANDI ANGGOTA (Eksklusif Administrator Pemilik) */}
                {isOwnerAdmin && formTab === 'akses' && (
                  <div className="space-y-3.5 animate-fadeIn">
                    <div className="p-3 bg-indigo-50 border border-indigo-100 rounded-xl text-indigo-900 text-xs flex items-start gap-2">
                      <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold block">Akun & Otorisasi Sistem Anggota</span>
                        <span className="text-[11px] text-indigo-700 leading-snug">
                          Atur akun login &amp; menu anggota. Hak Administrator utama tetap terkunci eksklusif milik pemilik pribadi situs.
                        </span>
                      </div>
                    </div>

                    {/* Username */}
                    <div>
                      <label className="block text-slate-700 font-bold mb-1">
                        Username Login <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <UserCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          value={formUsername}
                          onChange={(e) => setFormUsername(e.target.value)}
                          placeholder="contoh: budi_kt"
                          className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 font-mono text-xs focus:ring-2 focus:ring-blue-500/20"
                        />
                      </div>
                    </div>

                    {/* Password */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-slate-700 font-bold">
                          Kata Sandi (Password) <span className="text-rose-500">*</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const newPass = generateRandomPassword();
                            setFormPassword(newPass);
                            setShowFormPassword(true);
                            onToast('Kata sandi acak baru telah dibuat!');
                          }}
                          className="text-[11px] text-blue-600 font-semibold hover:underline flex items-center gap-1"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>Acak Sandi</span>
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type={showFormPassword ? 'text' : 'password'}
                          required
                          value={formPassword}
                          onChange={(e) => setFormPassword(e.target.value)}
                          placeholder="Masukkan kata sandi"
                          className="w-full pl-9 pr-16 py-1.5 rounded-xl border border-slate-200 font-mono text-xs focus:ring-2 focus:ring-blue-500/20"
                        />
                        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setShowFormPassword(!showFormPassword)}
                            className="p-1 text-slate-400 hover:text-slate-600"
                            title={showFormPassword ? 'Sembunyikan' : 'Lihat Sandi'}
                          >
                            {showFormPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(formPassword);
                              onToast('Kata sandi disalin ke clipboard!');
                            }}
                            className="p-1 text-slate-400 hover:text-slate-600"
                            title="Salin Sandi"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Menu Permissions Checkboxes */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="font-bold text-slate-800 text-xs">
                          Hak Akses Menu ({formAllowedMenus.length} dari {ALL_MENU_DEFINITIONS.length})
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const memberMenuIds = ALL_MENU_DEFINITIONS.map((m) => m.id).filter(
                              (id) => id !== 'akses' && id !== 'database' && id !== 'pengaturan'
                            );
                            if (formAllowedMenus.length >= memberMenuIds.length) {
                              setFormAllowedMenus(['beranda']);
                            } else {
                              setFormAllowedMenus(memberMenuIds);
                            }
                          }}
                          className="text-[11px] text-blue-600 font-semibold hover:underline"
                        >
                          {formAllowedMenus.length >= ALL_MENU_DEFINITIONS.length - 3 ? 'Pilih Minimal' : 'Pilih Semua Anggota'}
                        </button>
                      </div>

                      <div className="max-h-48 overflow-y-auto space-y-1 p-2 bg-slate-50 border border-slate-200 rounded-xl">
                        {ALL_MENU_DEFINITIONS.map((menu) => {
                          const isAdminOnlyMenu =
                            menu.id === 'akses' || menu.id === 'database' || menu.id === 'pengaturan';
                          const isChecked = !isAdminOnlyMenu && formAllowedMenus.includes(menu.id);
                          const isBeranda = menu.id === 'beranda';

                          return (
                            <label
                              key={menu.id}
                              className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                                isAdminOnlyMenu
                                  ? 'text-slate-400 opacity-60 cursor-not-allowed'
                                  : isChecked
                                  ? 'bg-white border border-blue-200 shadow-2xs font-semibold text-slate-800 cursor-pointer'
                                  : 'text-slate-600 hover:bg-white/60 cursor-pointer'
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  disabled={isBeranda || isAdminOnlyMenu}
                                  checked={isChecked}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setFormAllowedMenus([...formAllowedMenus, menu.id]);
                                    } else {
                                      setFormAllowedMenus(formAllowedMenus.filter((id) => id !== menu.id));
                                    }
                                  }}
                                  className="rounded text-blue-600 focus:ring-blue-500"
                                />
                                <span>{menu.label}</span>
                              </div>
                              <span className="text-[10px] text-slate-400 font-normal">
                                {isAdminOnlyMenu ? 'Khusus Pemilik' : menu.category}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                  <button
                    type="submit"
                    className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-md shadow-blue-600/30 flex items-center justify-center gap-2 transition-all active:scale-95"
                  >
                    <Save className="w-4 h-4" />
                    <span>Simpan Data & Akun Sandi</span>
                  </button>
                </div>
              </form>
            </div>

            {/* PANEL 3: e-KTA DIGITAL & DETAIL ANGGOTA (Width: 3 cols on lg) */}
            <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200/80 shadow-2xs p-5 space-y-4">
              <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                <h4 className="font-extrabold text-sm text-slate-900">e-KTA Digital</h4>
                {selectedMember?.noAnggota && (
                  <span className="text-[10px] font-mono bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full font-bold">
                    {selectedMember.noAnggota}
                  </span>
                )}
              </div>

              {/* CARD PREVIEW */}
              {!selectedMember || !selectedMember.id ? (
                <div className="rounded-2xl p-6 bg-slate-50 border border-slate-200 text-center space-y-2 flex flex-col items-center justify-center">
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <QrCode className="w-6 h-6" />
                  </div>
                  <p className="font-bold text-xs text-slate-700">Belum Ada Anggota Terdaftar</p>
                  <p className="text-[11px] text-slate-400">
                    Setelah anggota ditambahkan, e-KTA Digital resmi dan kredensial aksesnya akan tampil di sini.
                  </p>
                </div>
              ) : (
                <>
                  <div
                    ref={ktaCardRef}
                    className="relative rounded-2xl overflow-hidden p-4 bg-gradient-to-br from-[#0a192f] via-[#102a45] to-[#0d3b66] text-white shadow-lg space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <BrandLogo size="sm" />
                        <div>
                          <p className="text-[11px] font-black uppercase tracking-wider leading-none">Karang Taruna</p>
                          <p className="text-[9px] text-blue-200 leading-none mt-0.5">Manis Jaya</p>
                        </div>
                      </div>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/30 text-emerald-300 font-mono">
                        {selectedMember.status}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 pt-1">
                      <img
                        src={selectedMember.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80'}
                        alt={selectedMember.name}
                        className="w-14 h-14 rounded-xl object-cover border-2 border-white/60 shadow-md"
                      />
                      <div className="min-w-0">
                        <p className="font-black text-sm text-white truncate leading-tight">{selectedMember.name}</p>
                        <p className="text-[11px] text-blue-300 font-medium leading-tight mt-0.5">
                          {selectedMember.jabatan}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono leading-tight mt-1">{selectedMember.rw}</p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[10px] font-mono text-slate-300">
                      <span>NIK: {(selectedMember.nik || '---').slice(0, 10)}•••</span>
                      <span>Masa: {selectedMember.period || '2024 - 2027'}</span>
                    </div>
                  </div>

                  {/* Quick Credentials Info (Khusus Pemilik Administrator) */}
                  {isOwnerAdmin && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 text-[11px]">Username:</span>
                        <span className="font-mono font-bold text-slate-800">@{selectedMember.username}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 text-[11px]">Kata Sandi:</span>
                        <span className="font-mono text-slate-700 flex items-center gap-1">
                          <span>{selectedMember.password}</span>
                          <button
                            onClick={() => handleCopyPass(selectedMember.id, selectedMember.password)}
                            className="text-slate-400 hover:text-slate-600"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 text-[11px]">Hak Akses:</span>
                        <span className="font-bold text-blue-600 text-[11px]">
                          {(selectedMember.allowedMenus || []).length} Menu
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadKTA}
                        disabled={isExportingKta}
                        className="py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                        title="Unduh e-KTA Digital format PDF"
                      >
                        {isExportingKta ? (
                          <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>Unduh PDF</span>
                      </button>

                      <button
                        type="button"
                        onClick={handlePrintKTA}
                        className="py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                        title="Cetak Fisik e-KTA Digital"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Cetak Kartu</span>
                      </button>
                    </div>

                    {isOwnerAdmin && (
                      <button
                        type="button"
                        onClick={() => handleOpenAksesModal(selectedMember)}
                        className="w-full py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Kelola Sandi & Hak Akses</span>
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* --------------------------------------------------------------------- */}
      {/* 3B. VIEW MODE: PERSETUJUAN ANGGOTA (Pendaftaran Pengguna Baru)        */}
      {/* --------------------------------------------------------------------- */}
      {mainViewMode === 'persetujuan' && (
        <div className="space-y-4 animate-fadeIn">
          {/* Header Banner */}
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-slate-900 via-[#153457] to-[#0f3d64] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0 border border-amber-400/30">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-sm sm:text-base text-white">
                  Persetujuan Pendaftaran Anggota Baru
                </h3>
                <p className="text-xs text-blue-200/90 mt-0.5 leading-relaxed">
                  Pengguna baru yang mendaftar masuk ke daftar ini terlebih dahulu. Klik <strong>Setujui</strong> agar masuk ke Data Anggota &amp; bisa login, atau <strong>Tolak</strong> agar tidak bisa login.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 text-xs">
              <span className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/30 text-amber-200 font-bold">
                {pendingWaitingCount} Menunggu
              </span>
              <span className="px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/30 text-rose-200 font-bold">
                {pendingRejectedCount} Ditolak
              </span>
            </div>
          </div>

          {/* Search & Status Filter */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={pendingSearch}
                onChange={(e) => setPendingSearch(e.target.value)}
                placeholder="Cari pendaftar (nama, @username, email, NIK, RW)..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
              {(['semua', 'Menunggu Persetujuan', 'Ditolak'] as const).map((statusTab) => (
                <button
                  key={statusTab}
                  type="button"
                  onClick={() => setPendingFilter(statusTab)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    pendingFilter === statusTab
                      ? statusTab === 'Ditolak'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : statusTab === 'Menunggu Persetujuan'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {statusTab === 'semua'
                    ? `Semua (${pendingRegistrations.length})`
                    : statusTab === 'Menunggu Persetujuan'
                    ? `Menunggu (${pendingWaitingCount})`
                    : `Ditolak (${pendingRejectedCount})`}
                </button>
              ))}
            </div>
          </div>

          {/* List / Table of Pending Registrations */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
            {filteredPendingRegistrations.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <UserCheck className="w-7 h-7" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-800">
                    {pendingRegistrations.length === 0
                      ? 'Belum Ada Pendaftaran Pengguna Baru'
                      : 'Tidak Ada Pendaftar Sesuai Filter'}
                  </h4>
                  <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                    Setiap pemuda/pengurus yang mendaftar lewat tombol <strong>Daftar User Baru</strong> akan muncul di halaman ini untuk disetujui atau ditolak.
                  </p>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredPendingRegistrations.map((reg) => {
                  const isBusy = isProcessingApprovalId === reg.id;
                  const isRejected = reg.status === 'Ditolak';
                  const submittedLabel = (() => {
                    try {
                      return new Date(reg.submittedAt).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                    } catch {
                      return reg.submittedAt;
                    }
                  })();

                  return (
                    <div
                      key={reg.id}
                      className={`p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                        isRejected ? 'bg-rose-50/30' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div
                          className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-sm shrink-0 border ${
                            isRejected
                              ? 'bg-rose-100 text-rose-700 border-rose-200'
                              : 'bg-amber-100 text-amber-800 border-amber-200'
                          }`}
                        >
                          {reg.avatarInitials || 'KT'}
                        </div>

                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-extrabold text-sm text-slate-900 leading-tight">{reg.name}</h4>
                            <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-100">
                              @{reg.username}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                isRejected
                                  ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                  : 'bg-amber-100 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {isRejected ? <Ban className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                              <span>{reg.status}</span>
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                            {reg.email && (
                              <span className="inline-flex items-center gap-1">
                                <Mail className="w-3.5 h-3.5 text-slate-400" />
                                <span className="font-mono">{reg.email}</span>
                              </span>
                            )}
                            {reg.phone && (
                              <span className="inline-flex items-center gap-1">
                                <Phone className="w-3.5 h-3.5 text-slate-400" />
                                <span className="font-mono">{reg.phone}</span>
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-slate-400" />
                              <span className="font-semibold">{reg.rw}</span>
                            </span>
                            {reg.nik && (
                              <span className="inline-flex items-center gap-1 font-mono text-slate-500">
                                NIK: {reg.nik}
                              </span>
                            )}
                          </div>

                          <p className="text-[10.5px] text-slate-400">
                            Diajukan: {submittedLabel}
                            {isRejected && reg.rejectionReason && (
                              <span className="text-rose-600 font-semibold ml-2">
                                · Alasan: {reg.rejectionReason} ({reg.reviewedBy || 'Pengurus'})
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApprovePending(reg)}
                          className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{isRejected ? 'Setujui Ulang ke Anggota' : 'Setujui Masuk Anggota'}</span>
                        </button>

                        {!isRejected ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setRejectingTarget(reg);
                              setRejectReasonInput('');
                            }}
                            className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Tolak (Tidak Setuju)</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeletePendingRecord(reg)}
                            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                            title="Hapus dari riwayat pendaftaran"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Tolak Pendaftaran Anggota */}
      {rejectingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <Ban className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-slate-900">
                    Tolak Pendaftaran Anggota?
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {rejectingTarget.name} (@{rejectingTarget.username})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectingTarget(null)}
                className="text-slate-400 hover:text-slate-700 font-bold cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-900 leading-relaxed">
              Pendaftar yang <strong>tidak disetujui</strong> tidak akan dimasukkan ke Data Anggota dan <strong>tidak dapat login</strong> ke aplikasi.
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Alasan Penolakan (Opsional)
              </label>
              <textarea
                rows={2}
                value={rejectReasonInput}
                onChange={(e) => setRejectReasonInput(e.target.value)}
                placeholder="Contoh: Belum berdomisili di Kelurahan Manis Jaya / data belum lengkap"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/20 resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRejectingTarget(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isProcessingApprovalId === rejectingTarget.id}
                onClick={() => handleRejectPending(rejectingTarget, rejectReasonInput)}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
              >
                Konfirmasi Tidak Setuju
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --------------------------------------------------------------------- */}
      {/* 4. VIEW MODE B: AKSES PENGGUNA & KATA SANDI ANGGOTA (Eksklusif Pemilik) */}
      {/* --------------------------------------------------------------------- */}
      {isOwnerAdmin && mainViewMode === 'akses_sandi' && (
        <div className="space-y-4 animate-fadeIn">
          {/* Banner Otorisasi */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-300 flex items-center justify-center shrink-0 border border-blue-400/30">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-sm text-white">
                  Akses Pengguna & Kata Sandi Anggota Terpadu
                </h3>
                <p className="text-xs text-blue-200/80">
                  Semua data anggota di bawah ini identik dan terhubung langsung dengan akun login sistem Karang Taruna.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  // Switch back to direktori and open add member
                  setMainViewMode('direktori');
                  setFormTab('akses');
                }}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>+ Buat Akun Anggota</span>
              </button>
            </div>
          </div>

          {/* Table of Members, Passwords, and Access Rights */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-700 font-bold uppercase text-[10px] tracking-wider border-b border-slate-200">
                  <tr>
                    <th className="py-3.5 px-4">Nama Anggota & Foto</th>
                    <th className="py-3.5 px-3">Jabatan / RW</th>
                    <th className="py-3.5 px-3">Username Login</th>
                    <th className="py-3.5 px-4">Kata Sandi (Password)</th>
                    <th className="py-3.5 px-3">Hak Akses Menu</th>
                    <th className="py-3.5 px-3 text-center">Status</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMembers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Users className="w-8 h-8 text-slate-300" />
                          <p className="font-semibold text-xs text-slate-600">Belum ada akun anggota terdaftar</p>
                          <p className="text-[11px] text-slate-400">Akun anggota yang dibuat akan otomatis tersinkronisasi di tabel ini.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredMembers.map((m) => {
                      const isVisible = showPassMap[m.id];
                      const isSuper = m.isSuperAdmin;

                    return (
                      <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={m.avatar}
                              alt={m.name}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-full object-cover border border-slate-200 shadow-2xs shrink-0"
                            />
                            <div>
                              <p className="font-bold text-slate-900 leading-tight flex items-center gap-1.5">
                                <span>{m.name}</span>
                                {isSuper && (
                                  <span className="text-[9px] bg-amber-100 text-amber-800 font-bold px-1.5 py-0.2 rounded">
                                    Admin
                                  </span>
                                )}
                              </p>
                              <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                                {m.noAnggota} · NIK: {m.nik}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <p className="font-semibold text-slate-800">{m.jabatan}</p>
                          <p className="text-[10px] text-slate-400">{m.rw}</p>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-1 rounded-lg">
                            @{m.username}
                          </span>
                        </td>

                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-slate-800 bg-slate-100 px-2.5 py-1 rounded-lg text-xs font-semibold">
                              {isVisible ? m.password : '••••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setShowPassMap((prev) => ({
                                  ...prev,
                                  [m.id]: !prev[m.id],
                                }))
                              }
                              className="p-1 text-slate-400 hover:text-slate-600 rounded"
                              title={isVisible ? 'Sembunyikan' : 'Lihat Sandi'}
                            >
                              {isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyPass(m.id, m.password)}
                              className="p-1 text-slate-400 hover:text-slate-600 rounded"
                              title="Salin Sandi"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>

                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                              isSuper ? 'bg-indigo-100 text-indigo-800' : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {isSuper ? 'Semua Menu (14)' : `${m.allowedMenus?.length || 4} Menu`}
                          </span>
                        </td>

                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              m.status === 'Aktif' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {m.status}
                          </span>
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenAksesModal(m)}
                              className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors"
                            >
                              <KeyRound className="w-3 h-3 text-indigo-600" />
                              <span>Atur Sandi</span>
                            </button>

                            {isOwnerAdmin && onSwitchUser && !m.isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  const account = memberToUserAccount(m);
                                  onSwitchUser(account);
                                }}
                                className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors"
                                title="Login sebagai akun anggota ini"
                              >
                                <LogIn className="w-3 h-3 text-slate-500" />
                                <span>Masuk</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  }))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* --------------------------------------------------------------------- */}
      {/* 5. MODAL ATUR KATA SANDI & HAK AKSES CEPAT (AksesSandiModal) */}
      {/* --------------------------------------------------------------------- */}
      {isOwnerAdmin && aksesModalMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md animate-fadeIn">
          <div className="bg-white rounded-3xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-slate-900 leading-tight">
                    Atur Sandi & Wewenang
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Anggota: <strong className="text-slate-800">{aksesModalMember.name}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAksesModalMember(null)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveAksesModal} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-700 font-bold mb-1">Username Login</label>
                <input
                  type="text"
                  required
                  value={aksesModalUsername}
                  onChange={(e) => setAksesModalUsername(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-xs focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-700">Kata Sandi Baru</label>
                  <button
                    type="button"
                    onClick={() => {
                      const newPass = generateRandomPassword();
                      setAksesModalPassword(newPass);
                      setShowAksesModalPass(true);
                      onToast('Sandi acak dibuat!');
                    }}
                    className="text-[11px] text-blue-600 font-semibold hover:underline flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Buat Acak</span>
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showAksesModalPass ? 'text' : 'password'}
                    required
                    value={aksesModalPassword}
                    onChange={(e) => setAksesModalPassword(e.target.value)}
                    className="w-full pl-3 pr-10 py-2 rounded-xl border border-slate-200 font-mono text-xs focus:ring-2 focus:ring-blue-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAksesModalPass(!showAksesModalPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showAksesModalPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Menu permissions list */}
              <div>
                <label className="block font-bold text-slate-800 text-xs mb-1.5">
                  Hak Akses Menu ({aksesModalMenus.length} dari {ALL_MENU_DEFINITIONS.length})
                </label>
                <div className="max-h-44 overflow-y-auto space-y-1 p-2 bg-slate-50 border border-slate-200 rounded-xl">
                  {ALL_MENU_DEFINITIONS.map((menu) => {
                    const isAdminOnlyMenu =
                      menu.id === 'akses' || menu.id === 'database' || menu.id === 'pengaturan';
                    const isChecked = !isAdminOnlyMenu && aksesModalMenus.includes(menu.id);
                    const isBeranda = menu.id === 'beranda';

                    return (
                      <label
                        key={menu.id}
                        className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                          isAdminOnlyMenu
                            ? 'text-slate-400 opacity-60 cursor-not-allowed'
                            : isChecked
                            ? 'bg-white border border-blue-200 shadow-2xs font-semibold text-slate-800 cursor-pointer'
                            : 'text-slate-600 hover:bg-white/60 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            disabled={isBeranda || isAdminOnlyMenu}
                            checked={isChecked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setAksesModalMenus([...aksesModalMenus, menu.id]);
                              } else {
                                setAksesModalMenus(aksesModalMenus.filter((id) => id !== menu.id));
                              }
                            }}
                            className="rounded text-blue-600 focus:ring-blue-500"
                          />
                          <span>{menu.label}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-normal">
                          {isAdminOnlyMenu ? 'Khusus Pemilik' : menu.category}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAksesModalMember(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-sm shadow-indigo-600/30"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --------------------------------------------------------------------- */}
      {/* 5. MODAL EKSPOR DATA ANGGOTA (EXCEL / CSV & BUKU INDUK RESMI PDF)      */}
      {/* --------------------------------------------------------------------- */}
      {showExportModal && (() => {
        const targetList = getTargetMembersForExport();
        const activeCount = members.filter((m) => m.status === 'Aktif').length;

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-fadeIn">
            <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-scaleUp">
              {/* Modal Header */}
              <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
                    <Download className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-slate-900 text-base sm:text-lg">
                      Ekspor & Cetak Data Keanggotaan
                    </h3>
                    <p className="text-xs text-slate-500">
                      Karang Taruna Kelurahan Manis Jaya · Periode 2024 - 2027
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowExportModal(false)}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scope Selector Bar */}
              <div className="p-4 bg-slate-100/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-700 shrink-0">Cakupan Data:</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setExportScope('semua')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                        exportScope === 'semua'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Semua Anggota ({members.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setExportScope('aktif')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                        exportScope === 'aktif'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Anggota Aktif ({activeCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setExportScope('filter')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                        exportScope === 'filter'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      Hasil Filter ({filteredMembers.length})
                    </button>
                    {selectedRowIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setExportScope('pilihan')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                          exportScope === 'pilihan'
                            ? 'bg-amber-600 text-white shadow-xs'
                            : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Dicentang ({selectedRowIds.length})
                      </button>
                    )}
                  </div>
                </div>

                {/* Tab Switcher: Excel vs PDF */}
                <div className="flex items-center bg-slate-200/80 p-1 rounded-xl shrink-0">
                  <button
                    type="button"
                    onClick={() => setExportTab('excel')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      exportTab === 'excel'
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Excel / CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportTab('pdf')}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      exportTab === 'pdf'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Printer className="w-3.5 h-3.5 text-blue-600" />
                    <span>Buku Induk (PDF)</span>
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div className="p-4 sm:p-6 overflow-y-auto flex-1 bg-slate-50 space-y-5">
                {exportTab === 'excel' ? (
                  <div className="space-y-4 max-w-2xl mx-auto py-4">
                    <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 sm:p-5 text-emerald-950 space-y-2">
                      <div className="flex items-center gap-2 font-bold text-emerald-900 text-sm">
                        <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                        <span>Ekspor Format Spreadsheet (.csv berstandar Excel)</span>
                      </div>
                      <p className="text-xs text-emerald-800 leading-relaxed">
                        Berkas akan diekspor dengan <strong>UTF-8 BOM</strong> sehingga otomatis terbaca rapi di Microsoft Excel, Google Sheets, dan LibreOffice tanpa teks berantakan. Kolom NIK dan Nomor HP diformat agar angka tidak berubah menjadi notasi ilmiah.
                      </p>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                      <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider">
                        Ringkasan Data yang Akan Diekspor ({targetList.length} Anggota):
                      </h4>
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600">
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Nomor Anggota & NIK Lengkap</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Nama Lengkap & Panggilan</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Jabatan, Divisi & Wilayah RW</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Nomor HP/WhatsApp & Email</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Tempat & Tanggal Lahir</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Pendidikan & Pekerjaan</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Keahlian & Minat Kepemudaan</span>
                        </li>
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          <span>Kontak Darurat & Periode</span>
                        </li>
                      </ul>
                    </div>

                    <div className="pt-2 flex justify-center">
                      <button
                        type="button"
                        onClick={() => {
                          handleExportMembersCsv(targetList);
                          setShowExportModal(false);
                        }}
                        className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold shadow-md shadow-emerald-600/30 flex items-center gap-2 transition-all transform active:scale-95 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-4 h-4" />
                        <span>Unduh Spreadsheet Sekarang ({targetList.length} Anggota)</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-blue-50 border border-blue-200 rounded-2xl p-3 sm:p-4 text-blue-950">
                      <div className="text-xs leading-relaxed">
                        <span className="font-bold block text-blue-900">
                          Buku Induk Anggota Resmi (Format A4 Dokumen Negara)
                        </span>
                        <span>
                          Menampilkan kop surat resmi Kelurahan & Karang Taruna, tabel keanggotaan terstruktur, serta legalitas tanda tangan dan pengesahan.
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={handleDownloadBukuIndukPdf}
                          disabled={isExportingPdf}
                          className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm flex items-center gap-1.5 cursor-pointer"
                        >
                          {isExportingPdf ? (
                            <>
                              <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                              <span>Menyiapkan PDF...</span>
                            </>
                          ) : (
                            <>
                              <Download className="w-3.5 h-3.5" />
                              <span>Unduh PDF</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={handlePrintBukuInduk}
                          className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm flex items-center gap-1.5 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Cetak Dokumen</span>
                        </button>
                      </div>
                    </div>

                    {/* Live Document Preview Sheet */}
                    <div className="bg-slate-200/60 p-4 sm:p-6 rounded-2xl overflow-x-auto flex justify-center">
                      <div
                        ref={bukuIndukPrintRef}
                        className="bg-white p-8 sm:p-10 rounded-2xl shadow-md border border-slate-300 w-full max-w-[210mm] min-w-[650px] text-slate-900 font-sans"
                      >
                        <OfficialKopSurat />

                        <div className="text-center my-6 space-y-1">
                          <h2 className="text-base sm:text-lg font-black uppercase tracking-wider text-slate-900 underline decoration-slate-900 decoration-1">
                            BUKU INDUK & REGISTER KEANGGOTAAN RESMI
                          </h2>
                          <p className="text-xs text-slate-600 font-semibold tracking-wide">
                            Nomor Dokumen: 002/REG-ANGGOTA/KT-MJ/{new Date().getFullYear()}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Periode Bakti Kepengurusan: 2024 - 2027 · Kelurahan Manis Jaya, Kota Tangerang
                          </p>
                        </div>

                        <div className="mb-4 text-xs text-slate-700 leading-relaxed text-justify">
                          Berikut ini adalah daftar rekapitulasi keanggotaan dan susunan pengurus Karang Taruna Kelurahan Manis Jaya yang terdaftar secara sah pada basis data organisasi:
                        </div>

                        {/* Statistik Singkat */}
                        <div className="grid grid-cols-4 gap-2 text-center text-[10px] my-3">
                          <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
                            <span className="text-slate-500 block">Total Register</span>
                            <span className="font-bold text-slate-900 text-xs">{targetList.length} Orang</span>
                          </div>
                          <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
                            <span className="text-slate-500 block">Status Aktif</span>
                            <span className="font-bold text-emerald-600 text-xs">
                              {targetList.filter((m) => m.status === 'Aktif').length} Orang
                            </span>
                          </div>
                          <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
                            <span className="text-slate-500 block">Laki-laki</span>
                            <span className="font-bold text-blue-600 text-xs">
                              {targetList.filter((m) => m.gender === 'Laki-laki').length}
                            </span>
                          </div>
                          <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg">
                            <span className="text-slate-500 block">Perempuan</span>
                            <span className="font-bold text-rose-600 text-xs">
                              {targetList.filter((m) => m.gender === 'Perempuan').length}
                            </span>
                          </div>
                        </div>

                        {/* Table of Members */}
                        <div className="overflow-x-auto my-4">
                          <table className="w-full text-[10px] border-collapse border border-slate-300">
                            <thead>
                              <tr className="bg-slate-100 text-slate-800">
                                <th className="border border-slate-300 px-2 py-2 text-center w-8">No</th>
                                <th className="border border-slate-300 px-2.5 py-2 text-left">No. KTA / NIK</th>
                                <th className="border border-slate-300 px-2.5 py-2 text-left">Nama Lengkap</th>
                                <th className="border border-slate-300 px-2 py-2 text-left">Jabatan / Amanah</th>
                                <th className="border border-slate-300 px-2 py-2 text-center">Divisi / RW</th>
                                <th className="border border-slate-300 px-2 py-2 text-left">Kontak / WA</th>
                                <th className="border border-slate-300 px-2 py-2 text-center">Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {targetList.map((m, idx) => (
                                <tr key={m.id} className="hover:bg-slate-50/50">
                                  <td className="border border-slate-300 px-2 py-1.5 text-center font-bold">
                                    {idx + 1}
                                  </td>
                                  <td className="border border-slate-300 px-2.5 py-1.5 whitespace-nowrap">
                                    <div className="font-mono font-semibold text-slate-900">{m.noAnggota}</div>
                                    <div className="text-[9px] text-slate-500 font-mono">{m.nik}</div>
                                  </td>
                                  <td className="border border-slate-300 px-2.5 py-1.5">
                                    <div className="font-bold text-slate-900">{m.name}</div>
                                    <div className="text-[9px] text-slate-500">
                                      {m.gender} · {m.birthPlace ? `${m.birthPlace}, ` : ''}{m.birthDate || ''}
                                    </div>
                                  </td>
                                  <td className="border border-slate-300 px-2 py-1.5 font-semibold text-slate-800">
                                    {m.jabatan}
                                  </td>
                                  <td className="border border-slate-300 px-2 py-1.5 text-center whitespace-nowrap">
                                    <div className="font-medium text-slate-700">{m.divisi}</div>
                                    <div className="text-[9px] font-bold text-blue-600">{m.rw}</div>
                                  </td>
                                  <td className="border border-slate-300 px-2 py-1.5 font-mono whitespace-nowrap">
                                    {m.phone}
                                  </td>
                                  <td className="border border-slate-300 px-2 py-1.5 text-center">
                                    <span
                                      className={`inline-block px-1.5 py-0.5 rounded text-[8px] font-bold ${
                                        m.status === 'Aktif'
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : 'bg-slate-100 text-slate-600'
                                      }`}
                                    >
                                      {m.status}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        <div className="mt-4 text-[10px] text-slate-600 leading-relaxed space-y-1">
                          <p>
                            • Dokumen Buku Induk ini diterbitkan secara sah sebagai bukti register keanggotaan Karang Taruna Kelurahan Manis Jaya.
                          </p>
                          <p>
                            • Tanggal Pengesahan Dokumen: <strong>{new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</strong>
                          </p>
                        </div>

                        {/* Signatures */}
                        <div className="mt-8">
                          <OfficialSignatureBlock
                            signatories={getDefaultSuratPenandatangan()}
                            organizationName="Karang Taruna Kelurahan Manis Jaya"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Footer */}
              <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Total {targetList.length} data anggota siap diproses
                </span>
                <button
                  type="button"
                  onClick={() => setShowExportModal(false)}
                  className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL TANDA TANGAN DIGITAL ANGGOTA */}
      {isSigModalOpen && (
        <DigitalSignatureModal
          isOpen={isSigModalOpen}
          onClose={() => setIsSigModalOpen(false)}
          onSave={(sigUrl) => {
            setFormSignatureUrl(sigUrl);
            onToast(`Tanda tangan digital untuk ${formName || 'anggota'} siap disimpan.`);
          }}
          signatoryName={formName}
          signatoryRole={formJabatan}
          memberId={selectedMember?.id}
          initialSignatureUrl={formSignatureUrl}
        />
      )}
    </div>
  );
};
