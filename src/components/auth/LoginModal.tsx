import React, { useState, useEffect } from 'react';
import {
  Lock,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  KeyRound,
  Users,
  UserPlus,
  Mail,
  Phone,
  CreditCard,
  MapPin,
  CheckCircle2,
  HelpCircle,
  X,
  Clock,
  Ban,
} from 'lucide-react';
import { GoogleAuthProvider, signInWithPopup, signInWithRedirect } from 'firebase/auth';
import { UserAccount, DEFAULT_USERS, OWNER_ADMIN_EMAIL, verifyAdminPasswordClientSide } from '../../types/auth';
import {
  DetailedMember,
  PendingMemberRegistration,
  loadPendingRegistrations,
  savePendingRegistrations,
  reconcileUsersAndMembersList,
} from '../../data/membersData';
import { pullFullStateFromTurso } from '../../services/tursoService';
import { BrandLogo } from '../workspace/BrandLogo';
import { addNotification } from '../../services/notificationService';
import { auth, logoutGoogle } from '../../services/googleAuthService';
import { validateEmailAddress } from '../../services/emailVerificationService';

interface LoginModalProps {
  isOpen: boolean;
  onLogin: (user: UserAccount) => void;
  onRegisterUser?: (user: UserAccount) => void;
  onRegisterPending?: (pendingReg: PendingMemberRegistration) => void | Promise<void>;
  usersList: UserAccount[];
  onClose?: () => void;
  canDismiss?: boolean;
}

type AuthMode = 'login' | 'register' | 'pending_approval';

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onLogin,
  onRegisterUser,
  onRegisterPending,
  usersList,
  onClose,
  canDismiss = true,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [isVerifyingAdmin, setIsVerifyingAdmin] = useState(false);
  const [isCheckingLogin, setIsCheckingLogin] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [submittedPendingReg, setSubmittedPendingReg] = useState<PendingMemberRegistration | null>(null);

  // Login States
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Register Form States
  const [regName, setRegName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regNik, setRegNik] = useState('');
  const [regRw, setRegRw] = useState('RW 01');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  // Reset fields whenever the modal is opened
  useEffect(() => {
    if (isOpen) {
      setUsername('');
      setPassword('');
      setErrorMsg(null);
      setInfoMsg(null);
      setShowPassword(false);
      setMode('login');
      setSubmittedPendingReg(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  // Handle Owner Google Sign-In for exclusive Administrator access (Popup + Redirect fallback)
  const handleOwnerGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setIsGoogleLoading(true);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({
      prompt: 'select_account',
      login_hint: OWNER_ADMIN_EMAIL,
    });

    try {
      const result = await signInWithPopup(auth, provider);
      const email = (result.user.email || '').trim().toLowerCase();

      if (email !== OWNER_ADMIN_EMAIL || !result.user.emailVerified) {
        await logoutGoogle().catch(() => {});
        setErrorMsg(
          `Ditolak: Akun Google (${result.user.email || 'tidak diketahui'}) bukan pemilik resmi situs. Akses Administrator hanya dimiliki oleh ${OWNER_ADMIN_EMAIL}.`
        );
        return;
      }

      onLogin({
        ...DEFAULT_USERS[0],
        password: '',
        email: OWNER_ADMIN_EMAIL,
        avatar: result.user.photoURL || DEFAULT_USERS[0].avatar,
        lastLogin: new Date().toISOString(),
      });
    } catch (err: any) {
      const code = err?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          setInfoMsg('Jendela popup diblokir browser. Mengalihkan ke halaman masuk Google...');
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr: any) {
          setErrorMsg(redirectErr?.message || 'Gagal mengalihkan ke autentikasi Google.');
        }
      } else if (code === 'auth/popup-closed-by-user') {
        setErrorMsg('Login Google dibatalkan sebelum selesai.');
      } else if (code === 'auth/unauthorized-domain') {
        const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
        setErrorMsg(
          `Domain "${currentHost}" belum terdaftar pada Authorized Domains Firebase Auth. Anda tetap dapat masuk sebagai Administrator menggunakan Username "Administrator" atau "${OWNER_ADMIN_EMAIL}" dan Kata Sandi Pemilik di formulir atas.`
        );
      } else {
        setErrorMsg(err?.message || 'Gagal memverifikasi akun Google pemilik.');
      }
    } finally {
      setIsGoogleLoading(false);
    }
  };

  // Handle Login Submission
  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedInput = username.trim();
    if (!trimmedInput) {
      setErrorMsg('Silakan masukkan Username, NIK, atau Email Anda.');
      return;
    }

    if (!password) {
      setErrorMsg('Silakan masukkan kata sandi Anda.');
      return;
    }

    const lowerInput = trimmedInput.toLowerCase();
    const isAdminAttempt =
      lowerInput === 'administrator' ||
      lowerInput === 'admin' ||
      lowerInput === 'usr-administrator' ||
      lowerInput === OWNER_ADMIN_EMAIL;

    // Eksklusif Pemilik: Verifikasi via server jika tersedia, atau verifikasi SHA-256 aman pada hosting statis
    if (isAdminAttempt) {
      setIsVerifyingAdmin(true);
      try {
        let serverHandled = false;
        let serverVerified = false;
        let serverMsg = '';

        try {
          const resp = await fetch('/api/auth/verify-admin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              identifier: trimmedInput,
              password: password.trim(),
            }),
          });
          const contentType = (resp.headers.get('content-type') || '').toLowerCase();
          if (resp.status !== 404 && resp.status !== 405 && contentType.includes('application/json')) {
            const data = await resp.json().catch(() => ({}));
            serverHandled = true;
            serverVerified = Boolean(resp.ok && data?.verified);
            serverMsg = data?.message || '';
          }
        } catch {
          // Server endpoint tidak terjangkau (mode statis / offline) -> lanjut ke verifikasi hash lokal
        }

        const verified = serverHandled
          ? serverVerified
          : await verifyAdminPasswordClientSide(password.trim());

        if (!verified) {
          setErrorMsg(
            serverMsg ||
              'Akses Administrator ditolak! Kata sandi pemilik tidak valid. Pastikan Anda menggunakan kata sandi Administrator atau masuk dengan Google Pemilik di bawah.'
          );
          return;
        }

        onLogin({
          ...DEFAULT_USERS[0],
          password: '',
          email: OWNER_ADMIN_EMAIL,
          lastLogin: new Date().toISOString(),
        });
      } finally {
        setIsVerifyingAdmin(false);
      }
      return;
    }

    const cleanDigits = trimmedInput.replace(/\D/g, '');

    const lookupAccountAndPending = (baseUsers: UserAccount[]) => {
      let combinedUsers: UserAccount[] = Array.isArray(baseUsers) ? baseUsers : [];
      try {
        const rawMembers = localStorage.getItem('kt_members_v3');
        if (rawMembers) {
          const parsedMembers: DetailedMember[] = JSON.parse(rawMembers);
          if (Array.isArray(parsedMembers) && parsedMembers.length > 0) {
            combinedUsers = reconcileUsersAndMembersList(combinedUsers, parsedMembers);
          }
        }
      } catch {}

      const foundUser = combinedUsers.find((u) => {
        if (!u || u.id === 'usr-administrator' || u.isSuperAdmin) return false;
        if (u.username && u.username.toLowerCase() === lowerInput) return true;
        if (u.nik) {
          const uNikDigits = u.nik.replace(/\D/g, '');
          if (cleanDigits.length >= 8 && uNikDigits === cleanDigits) return true;
          if (u.nik.toLowerCase() === lowerInput) return true;
        }
        if (u.noAnggota && u.noAnggota.toLowerCase() === lowerInput) return true;
        if (u.email && u.email.toLowerCase() === lowerInput) return true;
        return false;
      });

      const pendingList = loadPendingRegistrations();
      const matchedPending = pendingList.find((p) => {
        if (!p) return false;
        if (p.username && p.username.toLowerCase() === lowerInput) return true;
        if (p.email && p.email.toLowerCase() === lowerInput) return true;
        if (p.nik) {
          const pNikDigits = p.nik.replace(/\D/g, '');
          if (cleanDigits.length >= 8 && pNikDigits === cleanDigits) return true;
          if (p.nik.toLowerCase() === lowerInput) return true;
        }
        return false;
      });

      return { foundUser, matchedPending };
    };

    setIsCheckingLogin(true);
    try {
      let { foundUser, matchedPending } = lookupAccountAndPending(usersList);

      // Jika belum ditemukan di cache lokal (atau masih pending lokal), sinkronkan dari Turso terlebih dahulu
      if (!foundUser) {
        await pullFullStateFromTurso().catch(() => null);
        let refreshedUsers: UserAccount[] = Array.isArray(usersList) ? usersList : [];
        try {
          const rawUsers = localStorage.getItem('kt_users_list_v3');
          if (rawUsers) {
            const parsed = JSON.parse(rawUsers);
            if (Array.isArray(parsed)) refreshedUsers = parsed;
          }
        } catch {}
        const refreshed = lookupAccountAndPending(refreshedUsers);
        foundUser = refreshed.foundUser;
        matchedPending = refreshed.matchedPending;
      }

      if (!foundUser && matchedPending) {
        if (matchedPending.status === 'Menunggu Persetujuan') {
          setErrorMsg(
            `Pendaftaran akun Anda (@${matchedPending.username}) masih berstatus "Menunggu Persetujuan" di menu Anggota. Anda belum dapat login sebelum pendaftaran disetujui oleh pengurus.`
          );
          return;
        }
        if (matchedPending.status === 'Ditolak') {
          setErrorMsg(
            `Pendaftaran akun Anda (@${matchedPending.username}) tidak disetujui oleh pengurus Karang Taruna${
              matchedPending.rejectionReason ? ` (${matchedPending.rejectionReason})` : ''
            }, sehingga Anda tidak dapat login.`
          );
          return;
        }
      }

      if (!foundUser) {
        setErrorMsg('Akun, NIK, atau email tidak terdaftar. Silakan periksa kembali atau daftar user baru melalui tab pendaftaran.');
        return;
      }

      if (foundUser.approvalStatus === 'pending') {
        setErrorMsg('Pendaftaran akun Anda masih menunggu persetujuan pengurus di menu Anggota dan belum dapat login.');
        return;
      }

      if (foundUser.approvalStatus === 'rejected') {
        setErrorMsg('Pendaftaran akun Anda tidak disetujui oleh pengurus sehingga tidak dapat login.');
        return;
      }

      if (foundUser.status === 'Tidak Aktif') {
        setErrorMsg('Akun Anda sedang berstatus Tidak Aktif. Silakan hubungi pengurus Karang Taruna Manis Jaya untuk mengaktifkan kembali.');
        return;
      }

      const isValidPassword =
        Boolean(foundUser.password) &&
        (foundUser.password === password || foundUser.password === password.trim());

      if (!isValidPassword) {
        setErrorMsg('Kata sandi yang Anda masukkan salah. Silakan periksa kembali.');
        return;
      }

      onLogin({
        ...foundUser,
        isSuperAdmin: false,
        lastLogin: new Date().toISOString(),
      });
    } finally {
      setIsCheckingLogin(false);
    }
  };

  // Handle Register Form Submission -> Langsung simpan ke antrean Persetujuan Anggota
  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!regName.trim()) {
      setErrorMsg('Nama lengkap wajib diisi.');
      return;
    }

    const cleanUsername = regUsername.trim().toLowerCase();
    if (!cleanUsername || cleanUsername.length < 3) {
      setErrorMsg('Username minimal harus 3 karakter.');
      return;
    }

    const reservedUsernames = new Set([
      'administrator',
      'admin',
      'superadmin',
      'root',
      'owner',
      'pemilik',
    ]);
    if (reservedUsernames.has(cleanUsername)) {
      setErrorMsg(`Username "${cleanUsername}" dikhususkan untuk Administrator pemilik situs. Silakan pilih username lain.`);
      return;
    }

    // Check if username is already taken in active users, members, or pending registrations
    const pendingList = loadPendingRegistrations();
    const existsInUsers = usersList.some(
      (u) => (u.username || '').toLowerCase() === cleanUsername
    );
    const matchedPendingUsername = pendingList.find(
      (p) => (p.username || '').toLowerCase() === cleanUsername
    );
    if (existsInUsers) {
      setErrorMsg(`Username "${cleanUsername}" sudah digunakan. Silakan pilih username lain.`);
      return;
    }
    if (matchedPendingUsername) {
      setErrorMsg(
        matchedPendingUsername.status === 'Ditolak'
          ? `Pendaftaran dengan username "${cleanUsername}" sebelumnya tidak disetujui pengurus. Silakan hubungi pengurus atau gunakan username lain.`
          : `Username "${cleanUsername}" sudah terdaftar dan sedang menunggu persetujuan pengurus di menu Anggota.`
      );
      return;
    }

    // Email validation (opsional sebagai kontak, namun jika diisi harus valid & unik)
    const trimmedEmail = regEmail.trim();
    if (trimmedEmail) {
      const emailCheck = validateEmailAddress(trimmedEmail);
      if (!emailCheck.isValid) {
        setErrorMsg(
          emailCheck.errorMessage ||
            'Format email tidak valid! Masukkan alamat email yang benar (contoh: nama@gmail.com) atau kosongkan jika tidak ingin mengisi email.'
        );
        return;
      }

      const lowerEmail = trimmedEmail.toLowerCase();
      if (lowerEmail === OWNER_ADMIN_EMAIL || lowerEmail === 'admin@karangtarunamanisjaya.id') {
        setErrorMsg('Alamat email tersebut dikhususkan untuk pemilik Administrator situs dan tidak dapat dipakai mendaftar akun anggota.');
        return;
      }
      const emailExists = usersList.some(
        (u) => (u.email || '').toLowerCase() === lowerEmail
      );
      if (emailExists) {
        setErrorMsg(`Email "${trimmedEmail}" sudah terdaftar pada akun lain. Silakan gunakan alamat email lain.`);
        return;
      }
      const matchedPendingEmail = pendingList.find(
        (p) => (p.email || '').toLowerCase() === lowerEmail
      );
      if (matchedPendingEmail) {
        setErrorMsg(
          matchedPendingEmail.status === 'Ditolak'
            ? `Pendaftaran dengan email "${trimmedEmail}" sebelumnya tidak disetujui pengurus.`
            : `Email "${trimmedEmail}" sudah diajukan dan saat ini menunggu persetujuan pengurus di menu Anggota.`
        );
        return;
      }
    }

    // Password validation
    if (regPassword.length < 6) {
      setErrorMsg('Kata sandi minimal harus 6 karakter.');
      return;
    }

    if (regPassword !== regConfirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok. Harap periksa kembali.');
      return;
    }

    finalizeRegistration();
  };

  // Helper to get initials
  const getInitials = (name: string): string => {
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  };

  // Finalize new user registration and queue for approval inside Menu Anggota
  const finalizeRegistration = () => {
    const cleanUsername = regUsername.trim().toLowerCase();
    const cleanEmail = regEmail.trim();
    const pendingReg: PendingMemberRegistration = {
      id: `reg-${Date.now()}`,
      name: regName.trim(),
      username: cleanUsername,
      password: regPassword,
      email: cleanEmail,
      nik: regNik.trim() || undefined,
      rw: regRw || 'RW 01',
      phone: regPhone.trim() || undefined,
      avatarInitials: getInitials(regName),
      status: 'Menunggu Persetujuan',
      submittedAt: new Date().toISOString(),
      emailVerified: false,
    };

    const existingPending = loadPendingRegistrations().filter(
      (p) =>
        (p.username || '').toLowerCase() !== cleanUsername &&
        (!cleanEmail || (p.email || '').toLowerCase() !== cleanEmail.toLowerCase())
    );
    savePendingRegistrations([pendingReg, ...existingPending]);

    addNotification({
      title: 'Pendaftaran Menunggu Persetujuan',
      message: `${pendingReg.name} (@${pendingReg.username}) mendaftar dan masuk ke antrean Persetujuan Anggota di menu Data Anggota.`,
      type: 'anggota',
      linkTab: 'anggota',
      actionLabel: 'Tinjau Anggota',
    });

    if (onRegisterPending) {
      onRegisterPending(pendingReg);
    } else if (onRegisterUser) {
      onRegisterUser({
        id: pendingReg.id,
        name: pendingReg.name,
        username: pendingReg.username,
        password: pendingReg.password,
        email: pendingReg.email,
        nik: pendingReg.nik,
        rw: `${pendingReg.rw} Kelurahan Manis Jaya`,
        phone: pendingReg.phone,
        role: 'Anggota Karang Taruna',
        avatarInitials: pendingReg.avatarInitials,
        status: 'Tidak Aktif',
        approvalStatus: 'pending',
        isSuperAdmin: false,
        allowedMenus: ['beranda', 'ringkasan', 'arsip_kegiatan', 'jadwal', 'berita', 'voting'],
      });
    }

    setSubmittedPendingReg(pendingReg);
    setRegName('');
    setRegUsername('');
    setRegEmail('');
    setRegNik('');
    setRegPhone('');
    setRegPassword('');
    setRegConfirmPassword('');
    setErrorMsg(null);
    setInfoMsg(null);
    setMode('pending_approval');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-fadeIn overflow-y-auto">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[94vh] my-auto">
        {/* Top Header Decorative Banner */}
        <div className="bg-gradient-to-r from-[#0d213a] via-[#153457] to-[#0f3d64] text-white p-5 sm:p-6 relative overflow-hidden shrink-0">
          <div className="absolute top-0 right-0 -mr-8 -mt-8 w-44 h-44 bg-blue-500/20 rounded-full blur-2xl pointer-events-none" />

          <div className="relative z-10 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3.5">
              <BrandLogo size="md" />
              <div className="space-y-0.5">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-500/30 text-blue-200 border border-blue-400/30 text-[10px] font-bold uppercase tracking-wider">
                  <ShieldCheck className="w-3 h-3 text-blue-300" />
                  Autentikasi Karang Taruna
                </span>
                <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
                  {mode === 'login' && 'Masuk ke Sistem Karang Taruna'}
                  {mode === 'register' && 'Pendaftaran Pengguna Baru'}
                  {mode === 'pending_approval' && 'Menunggu Persetujuan Anggota'}
                </h2>
                <p className="text-[11px] sm:text-xs text-slate-300 font-normal leading-relaxed">
                  Kelurahan Manis Jaya, Kec. Jatiuwung, Kota Tangerang
                </p>
              </div>
            </div>
            {canDismiss && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white transition-colors shrink-0 cursor-pointer"
                title="Tutup & Lanjutkan sebagai Pengunjung (Tamu)"
                aria-label="Tutup dialog login"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Mode Switcher Tabs */}
          {mode !== 'pending_approval' && (
            <div className="mt-4 grid grid-cols-2 gap-2 bg-slate-900/60 p-1 rounded-2xl border border-slate-700/60 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                }}
                className={`py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'login'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-extrabold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Masuk (Login)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg(null);
                }}
                className={`py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mode === 'register'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-extrabold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Daftar User Baru</span>
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Form Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1">
          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5 animate-fadeIn">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="leading-snug">
                <span className="font-bold block">Pemberitahuan:</span>
                {errorMsg}
              </div>
            </div>
          )}

          {infoMsg && (
            <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 text-blue-800 text-xs flex items-start gap-2.5 animate-fadeIn">
              <HelpCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div className="leading-snug">
                <span className="font-bold block">Informasi Bantuan:</span>
                {infoMsg}
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* 1. TAMPILAN LOGIN                                              */}
          {/* ============================================================== */}
          {mode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  Username / NIK / Email
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    autoFocus
                    autoComplete="username"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Masukkan username, NIK, atau email"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-800">
                    Kata Sandi (Password)
                  </label>
                  <button
                    type="button"
                    className="text-[11px] text-blue-600 font-semibold cursor-pointer hover:underline"
                    onClick={() => {
                      setErrorMsg(null);
                      setInfoMsg(
                        `Anggota: Hubungi Pengurus Karang Taruna RW setempat atau Administrator (${OWNER_ADMIN_EMAIL}) untuk mereset kata sandi akun Anda. Pemilik Situs dapat langsung menekan tombol "Masuk Administrator dengan Akun Google Pemilik" di bawah.`
                      );
                    }}
                  >
                    Lupa Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi akun Anda"
                    className="w-full pl-10 pr-10 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs sm:text-sm text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isVerifyingAdmin || isCheckingLogin || isGoogleLoading}
                className="w-full py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-60 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-blue-600/30 transition-all flex items-center justify-center gap-2 transform active:scale-95 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>
                  {isVerifyingAdmin
                    ? 'Memverifikasi Akses...'
                    : isCheckingLogin
                    ? 'Memeriksa Status Akun...'
                    : 'Masuk ke Workspace Karang Taruna'}
                </span>
              </button>

              {/* Akses Eksklusif Pemilik / Administrator via Google */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <p className="text-[11px] text-slate-500 font-semibold text-center">
                  Khusus Pemilik Situs (Administrator Eksklusif)
                </p>
                <button
                  type="button"
                  disabled={isGoogleLoading || isVerifyingAdmin}
                  onClick={handleOwnerGoogleLogin}
                  className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                  <span>
                    {isGoogleLoading
                      ? 'Memverifikasi Akun Google Pemilik...'
                      : 'Masuk Administrator dengan Akun Google Pemilik'}
                  </span>
                </button>
              </div>

              {/* Callout ke Pendaftaran User Baru */}
              <div className="pt-2 border-t border-slate-100 text-center space-y-2">
                <p className="text-xs text-slate-500 font-medium">
                  Belum memiliki akun terdaftar?
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setErrorMsg(null);
                  }}
                  className="w-full py-2.5 px-4 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 text-emerald-600" />
                  <span>Daftar User Baru (Setiap Pengurus/Pemuda Baru Wajib Daftar)</span>
                </button>

                {canDismiss && onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full py-2 px-4 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                  >
                    Lanjutkan sebagai Pengunjung / Tamu
                  </button>
                )}
              </div>
            </form>
          )}

          {/* ============================================================== */}
          {/* 2. TAMPILAN PENDAFTARAN USER BARU                             */}
          {/* ============================================================== */}
          {mode === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-3.5 animate-fadeIn">
              <div className="bg-gradient-to-r from-blue-50 via-indigo-50 to-blue-50 p-3 rounded-2xl border border-blue-200/90 text-[11px] text-blue-900 flex items-start gap-2.5 leading-relaxed shadow-xs">
                <Clock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-bold text-blue-950">
                    Pendaftaran Melalui Persetujuan Anggota
                  </p>
                  <p className="text-slate-700">
                    Data pendaftar baru langsung disimpan ke daftar <strong>Persetujuan Anggota</strong> pada menu <strong>Data Anggota</strong>. Akun dapat digunakan untuk login setelah disetujui oleh pengurus.
                  </p>
                </div>
              </div>

              {/* Nama Lengkap */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Nama Lengkap *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Contoh: Muhammad Ryan Pratama"
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Username & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Username Akun *
                  </label>
                  <div className="relative">
                    <span className="text-slate-400 font-mono text-xs absolute left-3 top-1/2 -translate-y-1/2">
                      @
                    </span>
                    <input
                      type="text"
                      required
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="ryan_pratama"
                      className="w-full pl-8 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Email (Opsional)
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      value={regEmail}
                      onChange={(e) => {
                        setRegEmail(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="nama@gmail.com"
                      className={`w-full pl-9 pr-3 py-2 bg-slate-50 border rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-1 ${
                        !regEmail.trim()
                          ? 'border-slate-300 focus:ring-blue-500'
                          : !validateEmailAddress(regEmail).isValid
                          ? 'border-rose-400 bg-rose-50/20 focus:ring-rose-500'
                          : 'border-emerald-400 bg-emerald-50/20 focus:ring-emerald-500'
                      }`}
                    />
                  </div>
                  {regEmail.trim() && !validateEmailAddress(regEmail).isValid && (
                    <span className="mt-1 text-[11px] text-rose-600 font-semibold flex items-center gap-1 animate-fadeIn">
                      <AlertCircle className="w-3 h-3 text-rose-500 shrink-0" />
                      <span>Format email tidak valid (contoh: nama@gmail.com)</span>
                    </span>
                  )}
                </div>
              </div>

              {/* NIK & Wilayah RW */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    NIK KTP (16 Digit) / No. KTA
                  </label>
                  <div className="relative">
                    <CreditCard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      maxLength={16}
                      value={regNik}
                      onChange={(e) => setRegNik(e.target.value.replace(/\D/g, ''))}
                      placeholder="3671012345678901"
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Wilayah RW Manis Jaya *
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={regRw}
                      onChange={(e) => setRegRw(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                    >
                      <option value="RW 01">RW 01 - Manis Jaya</option>
                      <option value="RW 02">RW 02 - Manis Jaya</option>
                      <option value="RW 03">RW 03 - Manis Jaya</option>
                      <option value="RW 04">RW 04 - Manis Jaya</option>
                      <option value="RW 05">RW 05 - Manis Jaya</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* No Handphone / WhatsApp */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1">
                  Nomor WhatsApp / Handphone
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="tel"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="08123456789"
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Password & Confirm */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Kata Sandi *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Min. 6 karakter"
                      className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword(!showRegPassword)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                    >
                      {showRegPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Ulangi Kata Sandi *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="Ketik ulang kata sandi"
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 space-y-2">
                <button
                  type="submit"
                  className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-emerald-600/30 transition-all flex items-center justify-center gap-2 transform active:scale-95 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Daftar &amp; Ajukan Persetujuan Anggota</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                  }}
                  className="w-full py-2 text-center text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                >
                  Sudah punya akun terdaftar? Masuk di sini
                </button>
              </div>
            </form>
          )}

          {/* ============================================================== */}
          {/* 3. TAMPILAN KONFIRMASI MENUNGGU PERSETUJUAN ANGGOTA            */}
          {/* ============================================================== */}
          {mode === 'pending_approval' && submittedPendingReg && (
            <div className="space-y-4 animate-fadeIn">
              <div className="p-5 rounded-2xl bg-gradient-to-br from-amber-50 via-white to-blue-50 border border-amber-200 shadow-xs space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0 border border-amber-200">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase tracking-wider">
                      Menunggu Persetujuan Pengurus
                    </span>
                    <h3 className="text-sm sm:text-base font-black text-slate-900 mt-1 leading-tight">
                      Pendaftaran Terkirim ke Menu Anggota
                    </h3>
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  Terima kasih <strong>{submittedPendingReg.name}</strong>. Data pendaftaran Anda telah disimpan di daftar <strong>Persetujuan Anggota</strong> pada menu <strong>Data Anggota</strong> Karang Taruna Manis Jaya.
                </p>

                <div className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Nama Lengkap:</span>
                    <span className="font-bold text-slate-800">{submittedPendingReg.name}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Username Login:</span>
                    <span className="font-mono font-bold text-blue-700">@{submittedPendingReg.username}</span>
                  </div>
                  {submittedPendingReg.email && (
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Email:</span>
                      <span className="font-mono text-slate-700">{submittedPendingReg.email}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Wilayah:</span>
                    <span className="font-semibold text-slate-700">{submittedPendingReg.rw}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                    <span className="text-slate-400">Status Akun:</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                      {submittedPendingReg.status}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-900 text-slate-100 text-[11px] leading-relaxed flex items-start gap-2">
                  <Ban className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Anda <strong>belum dapat login</strong> sebelum pendaftaran disetujui oleh pengurus di menu Data Anggota. Jika pendaftaran disetujui, akun Anda otomatis masuk ke Daftar Anggota dan aktif untuk login. Jika tidak disetujui, akun tidak dapat login.
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setUsername(submittedPendingReg.username);
                    setPassword('');
                    setErrorMsg(null);
                    setInfoMsg(
                      `Akun @${submittedPendingReg.username} sedang menunggu persetujuan pengurus di menu Anggota. Anda dapat login setelah disetujui.`
                    );
                    setMode('login');
                  }}
                  className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>Kembali ke Halaman Login</span>
                </button>
                {canDismiss && onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full py-2 px-4 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                  >
                    Tutup &amp; Lanjutkan sebagai Pengunjung
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Security & Organization Badge Footer */}
          <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 text-[11px] text-slate-500 flex items-start gap-2">
            <Users className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <p className="leading-snug">
              <strong>Sistem Resmi:</strong> Karang Taruna Kelurahan Manis Jaya menjamin keamanan data pemuda dan integrasi hak akses ke seluruh modul program kerja.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
