/**
 * Manajer Video Dokumentasi Karang Taruna Kelurahan Manis Jaya
 * - Mendukung durasi maksimal 60 detik
 * - Ekstraksi otomatis gambar thumbnail dari frame video
 * - Penyimpanan aman di IndexedDB & Data URL ringan untuk sinkronisasi Turso + GitHub
 */

const DB_NAME = 'kt_manisjaya_media';
const DB_VERSION = 1;
const STORE_NAME = 'video_blobs';

function openIndexedDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB not supported'));
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e: any) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Simpan blob video ke IndexedDB agar aman dari batas kuota localStorage
 */
export async function saveVideoBlobToIndexedDb(id: string, blob: Blob): Promise<void> {
  try {
    const db = await openIndexedDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put({ id, blob, updatedAt: Date.now() });
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.warn('IndexedDB saveVideo notice:', err);
  }
}

/**
 * Ambil blob video dari IndexedDB
 */
export async function getVideoBlobFromIndexedDb(id: string): Promise<Blob | null> {
  try {
    const db = await openIndexedDb();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(id);
    return new Promise<Blob | null>((resolve) => {
      req.onsuccess = () => {
        resolve(req.result?.blob || null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/**
 * Ekstrak durasi dan generate frame thumbnail dari berkas video
 */
export function extractVideoMetaAndThumbnail(
  file: File | Blob
): Promise<{ duration: number; thumbnail: string; objectUrl: string }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const objectUrl = URL.createObjectURL(file);
    video.src = objectUrl;

    video.onloadedmetadata = () => {
      const duration = Math.round(video.duration || 0);
      const seekTime = Math.min(1, duration > 1 ? 1 : 0.2);
      video.currentTime = seekTime;

      video.onseeked = () => {
        try {
          const canvas = document.createElement('canvas');
          const width = video.videoWidth || 640;
          const height = video.videoHeight || 360;
          canvas.width = Math.min(width, 800);
          canvas.height = Math.round((canvas.width / width) * height);

          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const thumb = canvas.toDataURL('image/jpeg', 0.82);
            resolve({ duration, thumbnail: thumb, objectUrl });
            return;
          }
        } catch {
          // fallback jika canvas tainted
        }
        resolve({ duration, thumbnail: '', objectUrl });
      };

      video.onerror = () => {
        resolve({ duration, thumbnail: '', objectUrl });
      };
    };

    video.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Format berkas video tidak didukung atau rusak.'));
    };
  });
}

/**
 * Ekstrak ID video YouTube untuk rendering player iframe
 */
export function extractYouTubeVideoId(url: string | undefined | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  const regExp = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/;
  const match = trimmed.match(regExp);
  return match && match[1] ? match[1] : null;
}

/**
 * Penyimpanan utama video:
 * - Selalu simpan blob ke IndexedDB lokal (0 delay pemutaran).
 * - Untuk video ringan (<= 512 KB), kembalikan data URI agar ikut tersinkron ke Turso & GitHub.
 * - Untuk video berukuran lebih besar, gunakan key IndexedDB (`vid_...`) atau sarankan tautan YouTube/HTTPS.
 */
export async function saveVideoToPrimaryStorage(
  file: File,
  newsId: string
): Promise<string> {
  const cleanId = `vid_${newsId || Date.now()}`;

  await saveVideoBlobToIndexedDb(cleanId, file);
  if (newsId) {
    await saveVideoBlobToIndexedDb(newsId, file);
  }

  if (file.size <= 512 * 1024) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || cleanId));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    return dataUrl;
  }

  return cleanId;
}

export async function uploadVideoToServerVault(
  file: File,
  videoKeyName?: string
): Promise<{ fileUrl: string }> {
  const fileUrl = await saveVideoToPrimaryStorage(file, videoKeyName || `vid_${Date.now()}`);
  return { fileUrl };
}

/**
 * Mengubah URL video mentah (YouTube, https://, data:video/, vid_..., blob:)
 * menjadi URL yang dapat diputar pada browser saat ini.
 */
export async function resolvePlayableVideoUrl(
  rawUrl: string | undefined | null,
  newsId?: string
): Promise<string> {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.trim() === '') return '';
  const trimmed = rawUrl.trim();

  if (extractYouTubeVideoId(trimmed)) {
    return trimmed;
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }

  if (trimmed.startsWith('/filebase_vault/') || trimmed.startsWith('filebase_vault/')) {
    const { resolveAssetUrl } = await import('./assetUrl');
    return resolveAssetUrl(trimmed);
  }

  if (trimmed.startsWith('data:video/')) {
    return trimmed;
  }

  if (trimmed.startsWith('video_') || trimmed.startsWith('vid_')) {
    const cachedBlob = await getVideoBlobFromIndexedDb(trimmed);
    if (cachedBlob && cachedBlob.size > 0) {
      return URL.createObjectURL(cachedBlob);
    }
  }

  if (newsId) {
    const cached = await getVideoBlobFromIndexedDb(newsId);
    if (cached && cached.size > 0) {
      return URL.createObjectURL(cached);
    }
  }

  return trimmed;
}
