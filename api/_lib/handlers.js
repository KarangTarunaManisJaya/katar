import crypto from 'crypto';

const pdfStore = new Map();

const DEFAULT_GITHUB_REPO = 'KarangTarunaManisJaya/katar';
const DEFAULT_GITHUB_DB_BRANCH = 'turso-backup';
const DEFAULT_GITHUB_DB_FILE = 'database/turso_backup.json';

function sendJson(res, statusCode, data) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.end(JSON.stringify(data));
}

async function readJsonBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      try {
        return JSON.parse(req.body || '{}');
      } catch {
        return {};
      }
    }
    if (Buffer.isBuffer(req.body)) {
      try {
        return JSON.parse(req.body.toString('utf-8') || '{}');
      } catch {
        return {};
      }
    }
    return req.body;
  }

  // Prevent Vercel Serverless 504 hang if stream was already consumed or has zero length
  const contentLen = req.headers?.['content-length'];
  if (req.readableEnded || contentLen === '0') {
    return {};
  }

  return await new Promise((resolve) => {
    let settled = false;
    let raw = '';
    const finish = (val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };

    const timer = setTimeout(() => finish({}), 2500);

    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
      try {
        finish(JSON.parse(raw || '{}'));
      } catch {
        finish({});
      }
    });
    req.on('error', () => finish({}));
  });
}

function normalizeRoute(req) {
  const host = req.headers?.['x-forwarded-host'] || req.headers?.host || 'localhost:3000';
  const urlObj = new URL(req.url || '/', `http://${host}`);

  const rawQueryRoute = req.query?.__route;
  const queryRoute = Array.isArray(rawQueryRoute)
    ? rawQueryRoute.join('/')
    : typeof rawQueryRoute === 'string'
    ? rawQueryRoute
    : '';
  const routeParam = queryRoute || urlObj.searchParams.get('__route') || '';

  if (routeParam) {
    const clean = routeParam.replace(/^\/+/, '');
    return { routePath: `/api/${clean}`, urlObj };
  }

  return { routePath: urlObj.pathname, urlObj };
}

function serializeTursoRows(rows) {
  return (rows || []).map((row) => {
    if (!row || typeof row !== 'object') return row;
    const out = {};
    for (const [k, v] of Object.entries(row)) {
      out[k] = typeof v === 'bigint' ? v.toString() : v;
    }
    return out;
  });
}

async function createTursoHttpClient(url, authToken) {
  const { createClient } = await import('@libsql/client/http');
  return createClient({ url, authToken });
}

function normalizeGitHubRepo(rawRepo) {
  const cleaned = String(rawRepo || '')
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  if (/^[^/\s]+\/[^/\s]+$/.test(cleaned)) {
    return cleaned;
  }
  return DEFAULT_GITHUB_REPO;
}

function normalizeGitHubDbBranch(rawBranch) {
  const cleaned = String(rawBranch || '').trim();
  if (!cleaned || cleaned === 'main' || cleaned === 'master') {
    return DEFAULT_GITHUB_DB_BRANCH;
  }
  return cleaned;
}

function normalizeGitHubToken(rawToken) {
  return String(rawToken || '')
    .trim()
    .replace(/^GITHUB_TOKEN\s*=\s*/i, '')
    .replace(/^Bearer\s+/i, '')
    .replace(/^["']+|["']+$/g, '')
    .replace(/[\r\n]+/g, '')
    .trim();
}

function getGitHubHeaders(token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'KarangTarunaManisJaya-VercelSync/2.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function sanitizeBackupPayload(rawPayload) {
  const safe = rawPayload && typeof rawPayload === 'object' ? { ...rawPayload } : {};
  if (safe.data && typeof safe.data === 'object') {
    const dataCopy = { ...safe.data };
    if (Array.isArray(dataCopy.kt_users_list_v3)) {
      dataCopy.kt_users_list_v3 = dataCopy.kt_users_list_v3.map((u) =>
        u?.id === 'usr-administrator'
          ? { ...u, password: '', email: 'jalansuci19@gmail.com', isSuperAdmin: true }
          : { ...u, isSuperAdmin: false }
      );
    }
    safe.data = dataCopy;
  }
  return safe;
}

function buildFallbackChatReply(message, context) {
  const q = String(message || '').trim().toLowerCase();
  const name = context?.userName ? ` ${context.userName}` : '';

  if (q === 'halo' || q === 'hai' || q.startsWith('halo ') || q.startsWith('hai ')) {
    return `Halo${name}! Aku Kawan Manis Jaya, asisten portal Karang Taruna Kelurahan Manis Jaya. Ada yang bisa kubantu hari ini?`;
  }
  if (q.includes('kta') || q.includes('anggota') || q.includes('daftar')) {
    return 'Untuk membuat KTA Digital resmi Karang Taruna Manis Jaya, buka menu Data Anggota & KTA di sidebar lalu lengkapi formulir pendaftaran.';
  }
  if (q.includes('surat') || q.includes('ttd')) {
    return 'Pembuatan surat resmi ber-QR Code tersedia di menu Surat Menyurat. Pilih jenis surat, isi tujuan, lalu simpan untuk cetak PDF.';
  }
  if (q.includes('aset') || q.includes('pinjam') || q.includes('inventaris')) {
    return 'Untuk peminjaman sound system, tenda, atau perlengkapan lainnya, silakan cek ketersediaan barang di menu Aset Organisasi.';
  }
  if (q.includes('jadwal') || q.includes('agenda')) {
    return 'Agenda kegiatan pemuda Kelurahan Manis Jaya (RW 01 - RW 05) dapat dilihat langsung pada menu Jadwal Kegiatan.';
  }
  return `Terima kasih${name}! Informasi mengenai "${String(message || '').trim()}" terkait layanan pemuda Karang Taruna Kelurahan Manis Jaya dapat diakses melalui menu portal di sebelah kiri.`;
}

async function buildTursoSnapshotFromServer() {
  const dbUrl = (process.env.TURSO_DATABASE_URL || '').trim();
  const authToken = (process.env.TURSO_AUTH_TOKEN || '').trim();
  if (!dbUrl) {
    throw new Error('TURSO_DATABASE_URL belum diatur di Vercel / server.');
  }

  const client = await createTursoHttpClient(dbUrl, authToken);

  const parseJsonCol = (row) => {
    const raw = row?.raw_data || row?.data;
    if (typeof raw === 'string' && raw.trim()) {
      try {
        return JSON.parse(raw);
      } catch {
        return row;
      }
    }
    return row;
  };

  let orgStateData = {};
  let orgUpdatedAt = null;
  let orgUpdatedBy = 'Turso Server Sync';

  try {
    const stateRes = await client.execute({
      sql: 'SELECT data, updated_at, updated_by FROM org_live_state WHERE id = ? LIMIT 1;',
      args: ['manisjaya_live'],
    });
    const row = stateRes.rows[0];
    if (row?.data) {
      orgStateData = typeof row.data === 'string' ? JSON.parse(row.data) : row.data;
    }
    if (row?.updated_at) orgUpdatedAt = String(row.updated_at);
    if (row?.updated_by) orgUpdatedBy = String(row.updated_by);
  } catch {}

  const fetchTableRows = async (table) => {
    try {
      const r = await client.execute(`SELECT * FROM ${table} ORDER BY updated_at DESC;`);
      return serializeTursoRows(r.rows).map(parseJsonCol);
    } catch {
      return [];
    }
  };

  const [news, members, assets, agenda, letters, kas, votings] = await Promise.all([
    fetchTableRows('news'),
    fetchTableRows('members'),
    fetchTableRows('assets'),
    fetchTableRows('agenda'),
    fetchTableRows('letters'),
    fetchTableRows('kas'),
    fetchTableRows('votings'),
  ]);

  const mergedData = {
    ...orgStateData,
    ...(news.length > 0 || !Array.isArray(orgStateData.kt_news_v1)
      ? { kt_news_v1: news, kt_activities_v1: news }
      : {}),
    ...(members.length > 0 ? { kt_members_v3: members } : {}),
    ...(assets.length > 0 ? { kt_assets_v1: assets } : {}),
    ...(agenda.length > 0 ? { kt_agenda_v1: agenda, kt_agendas_v1: agenda } : {}),
    ...(letters.length > 0 ? { kt_surat_items_v2: letters } : {}),
    ...(kas.length > 0 ? { kt_kas_entries_v2: kas } : {}),
    ...(votings.length > 0 ? { kt_votings_v1: votings } : {}),
  };

  const counts = {
    news: Array.isArray(mergedData.kt_news_v1) ? mergedData.kt_news_v1.length : news.length,
    members: Array.isArray(mergedData.kt_members_v3) ? mergedData.kt_members_v3.length : members.length,
    assets: Array.isArray(mergedData.kt_assets_v1) ? mergedData.kt_assets_v1.length : assets.length,
    agenda: Array.isArray(mergedData.kt_agendas_v1) ? mergedData.kt_agendas_v1.length : agenda.length,
    letters: Array.isArray(mergedData.kt_surat_items_v2) ? mergedData.kt_surat_items_v2.length : letters.length,
    kas: Array.isArray(mergedData.kt_kas_entries_v2) ? mergedData.kt_kas_entries_v2.length : kas.length,
    votings: Array.isArray(mergedData.kt_votings_v1) ? mergedData.kt_votings_v1.length : votings.length,
  };

  return {
    payload: sanitizeBackupPayload({
      schemaVersion: '2.0',
      source: 'turso-primary-via-vercel',
      exportedAt: new Date().toISOString(),
      tursoUpdatedAt: orgUpdatedAt,
      exportedBy: orgUpdatedBy,
      counts,
      data: mergedData,
    }),
    counts,
    updatedAt: orgUpdatedAt,
  };
}

async function ensureGitHubBackupBranch(repo, branch, token, defaultBranch = 'main') {
  const headers = getGitHubHeaders(token);
  const checkRes = await fetch(`https://api.github.com/repos/${repo}/git/ref/heads/${encodeURIComponent(branch)}`, {
    headers,
  });
  if (checkRes.ok) {
    const checkJson = await checkRes.json().catch(() => ({}));
    return { created: false, baseSha: String(checkJson?.object?.sha || '') };
  }

  const baseRes = await fetch(
    `https://api.github.com/repos/${repo}/git/ref/heads/${encodeURIComponent(defaultBranch)}`,
    { headers }
  );
  if (!baseRes.ok) {
    const errText = await baseRes.text().catch(() => '');
    throw new Error(`Gagal membaca branch utama ${defaultBranch}: HTTP ${baseRes.status} ${errText}`);
  }
  const baseJson = await baseRes.json();
  const baseSha = String(baseJson?.object?.sha || '');
  if (!baseSha) {
    throw new Error(`SHA branch ${defaultBranch} tidak ditemukan.`);
  }

  const createRes = await fetch(`https://api.github.com/repos/${repo}/git/refs`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ref: `refs/heads/${branch}`,
      sha: baseSha,
    }),
  });
  if (!createRes.ok && createRes.status !== 422) {
    const errText = await createRes.text().catch(() => '');
    throw new Error(`Gagal membuat branch ${branch}: HTTP ${createRes.status} ${errText}`);
  }
  return { created: true, baseSha };
}

export async function handleApiRequest(req, res) {
  const { routePath, urlObj } = normalizeRoute(req);
  if (!routePath.startsWith('/api/')) {
    return false;
  }

  const method = (req.method || 'GET').toUpperCase();

  // Handle CORS preflight cleanly for same-origin / preview tools
  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return true;
  }

  // 1. Turso Health Endpoint
  if (routePath === '/api/turso/health' && method === 'GET') {
    const dbUrl = (process.env.TURSO_DATABASE_URL || '').trim();
    const authToken = (process.env.TURSO_AUTH_TOKEN || '').trim();
    const maskedUrl = dbUrl ? dbUrl.replace(/^(libsql:\/\/|https:\/\/)([^@]+@)?/, '$1') : '';
    sendJson(res, 200, {
      success: true,
      configured: Boolean(dbUrl && authToken),
      hasUrl: Boolean(dbUrl),
      hasToken: Boolean(authToken),
      url: maskedUrl,
      runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-server',
    });
    return true;
  }

  // 2. Turso Test Connection
  if (routePath === '/api/turso/test' && (method === 'GET' || method === 'POST')) {
    try {
      const data = method === 'POST' ? await readJsonBody(req) : {};
      const dbUrl = String(data.url || process.env.TURSO_DATABASE_URL || '').trim();
      const authToken = String(data.authToken || process.env.TURSO_AUTH_TOKEN || '').trim();

      if (!dbUrl) {
        sendJson(res, 200, {
          success: false,
          connected: false,
          runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-server',
          message:
            'TURSO_DATABASE_URL belum diatur di Environment Variables Vercel / server atau form.',
        });
        return true;
      }

      const client = await createTursoHttpClient(dbUrl, authToken);
      const testRes = await client.execute('SELECT 1 as connected;');
      const tablesRes = await client.execute(`
        SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';
      `);
      const tables = tablesRes.rows.map((r) => String(r.name));
      const maskedUrl = dbUrl.replace(/^(libsql:\/\/|https:\/\/)([^@]+@)?/, '$1');

      sendJson(res, 200, {
        success: true,
        connected: true,
        url: maskedUrl,
        runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-server',
        tableCount: tables.length,
        tables,
        message: `Berhasil terhubung ke Turso Database (${maskedUrl})! (${tables.length} tabel aktif)`,
        rows: serializeTursoRows(testRes.rows),
      });
    } catch (err) {
      sendJson(res, 500, {
        success: false,
        connected: false,
        message: err?.message || 'Koneksi ke Turso gagal',
      });
    }
    return true;
  }

  // 3. Turso Execute SQL Proxy
  if (routePath === '/api/turso/execute' && method === 'POST') {
    try {
      const data = await readJsonBody(req);
      const dbUrl = String(data.url || process.env.TURSO_DATABASE_URL || '').trim();
      const authToken = String(data.authToken || process.env.TURSO_AUTH_TOKEN || '').trim();

      if (!dbUrl) {
        sendJson(res, 400, {
          success: false,
          message: 'TURSO_DATABASE_URL belum diatur di server / Vercel Environment Variables.',
        });
        return true;
      }

      const client = await createTursoHttpClient(dbUrl, authToken);

      if (Array.isArray(data.statements)) {
        const results = [];
        for (const stmt of data.statements) {
          const sql = typeof stmt === 'string' ? stmt : String(stmt?.sql || '');
          const args = typeof stmt === 'string' ? [] : Array.isArray(stmt?.args) ? stmt.args : [];
          if (!sql.trim()) continue;
          const r = await client.execute({ sql, args });
          results.push({
            rows: serializeTursoRows(r.rows),
            rowsAffected: r.rowsAffected,
            lastInsertRowid: r.lastInsertRowid !== undefined ? String(r.lastInsertRowid) : undefined,
          });
        }
        sendJson(res, 200, { success: true, results });
        return true;
      }

      const sql = typeof data.sql === 'string' ? data.sql : '';
      if (!sql.trim()) {
        sendJson(res, 400, { success: false, message: 'Query SQL tidak valid.' });
        return true;
      }

      const r = await client.execute({
        sql,
        args: Array.isArray(data.args) ? data.args : [],
      });

      sendJson(res, 200, {
        success: true,
        rows: serializeTursoRows(r.rows),
        rowsAffected: r.rowsAffected,
        lastInsertRowid: r.lastInsertRowid !== undefined ? String(r.lastInsertRowid) : undefined,
      });
    } catch (err) {
      sendJson(res, 500, {
        success: false,
        message: err?.message || 'Eksekusi Turso gagal',
      });
    }
    return true;
  }

  // 4. Admin Owner Credential Verification
  if (routePath === '/api/auth/verify-admin' && method === 'POST') {
    try {
      const data = await readJsonBody(req);
      const identifier = String(data.identifier || '').trim().toLowerCase();
      const password = String(data.password || '').trim();

      const allowedIdentifiers = new Set([
        'administrator',
        'admin',
        'usr-administrator',
        'jalansuci19@gmail.com',
      ]);

      if (!allowedIdentifiers.has(identifier) || !password) {
        sendJson(res, 401, {
          success: false,
          verified: false,
          message: 'Akses Administrator ditolak! Kredensial hanya berlaku untuk pemilik pribadi situs.',
        });
        return true;
      }

      const envAdminPassword = (process.env.ADMIN_PASSWORD || '').trim();
      const expectedHex = envAdminPassword
        ? crypto.createHash('sha256').update(envAdminPassword).digest('hex')
        : '727839ae22cd1b53eb9aa0f67a1c0b2310362bec7a3be5b75958d0ad42f07865';

      const actualBuf = Buffer.from(crypto.createHash('sha256').update(password).digest('hex'), 'hex');
      const expectedBuf = Buffer.from(expectedHex, 'hex');
      const isMatch = actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);

      if (isMatch) {
        sendJson(res, 200, {
          success: true,
          verified: true,
          ownerEmail: 'jalansuci19@gmail.com',
        });
      } else {
        sendJson(res, 401, {
          success: false,
          verified: false,
          message: 'Akses Administrator ditolak! Kata sandi pemilik tidak valid.',
        });
      }
    } catch (err) {
      sendJson(res, 400, {
        success: false,
        verified: false,
        message: err?.message || 'Gagal memverifikasi akses Administrator.',
      });
    }
    return true;
  }

  // 5. PDF Preparation & Download
  if (routePath === '/api/prepare-download-pdf' && method === 'POST') {
    try {
      const data = await readJsonBody(req);
      if (process.env.VERCEL) {
        sendJson(res, 200, { success: true, stateless: true, downloadUrl: null });
        return true;
      }

      const token = 'pdf_' + Date.now() + '_' + Math.random().toString(36).substring(2, 10);
      const cleanFilename = String(data.filename || 'dokumen.pdf').replace(/[^a-zA-Z0-9_.-]/g, '_');
      const buffer = Buffer.from(String(data.pdfBase64 || ''), 'base64');
      pdfStore.set(token, {
        filename: cleanFilename,
        buffer,
        timestamp: Date.now(),
      });

      const now = Date.now();
      for (const [k, v] of pdfStore.entries()) {
        if (now - v.timestamp > 15 * 60 * 1000) pdfStore.delete(k);
      }

      sendJson(res, 200, { success: true, downloadUrl: `/api/download-pdf?token=${token}` });
    } catch (e) {
      sendJson(res, 500, { error: e?.message || 'Gagal menyiapkan PDF' });
    }
    return true;
  }

  if (routePath === '/api/download-pdf' && method === 'GET') {
    const token = urlObj.searchParams.get('token');
    if (token && pdfStore.has(token)) {
      const item = pdfStore.get(token);
      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${item.filename}"`);
      res.setHeader('Content-Length', item.buffer.length);
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.end(item.buffer);
      return true;
    }
    sendJson(res, 404, {
      error: 'PDF file not found or download expired. Please click download again.',
    });
    return true;
  }

  // 6. AI Verification Email Generator
  if (routePath === '/api/ai-generate-verification-email' && method === 'POST') {
    let data = {};
    try {
      data = await readJsonBody(req);
      const { name, username } = data;
      let welcomeMessage = '';
      let motivationQuote = '';

      const geminiKey = process.env.GEMINI_API_KEY;
      if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY' && geminiKey.length > 10) {
        try {
          const { GoogleGenAI } = await import('@google/genai');
          const ai = new GoogleGenAI();
          const prompt = `Anda adalah asisten AI resmi Karang Taruna Kelurahan Manis Jaya, Kecamatan Jatiuwung, Kota Tangerang.
Tuliskan:
1. Satu paragraf sambutan resmi dan hangat untuk calon anggota bernama "${name || 'Kawan Pemuda'}" (username: @${username || 'pemuda'}).
2. Satu kutipan motivasi pemuda yang membangkitkan semangat berkarya dan kepedulian sosial di Manis Jaya.

Format respons dalam JSON valid persis:
{
  "welcomeMessage": "isi sambutan...",
  "motivationQuote": "isi kutipan motivasi..."
}`;
          const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: { responseMimeType: 'application/json' },
          });
          if (response.text) {
            const parsed = JSON.parse(response.text);
            welcomeMessage = parsed.welcomeMessage || '';
            motivationQuote = parsed.motivationQuote || '';
          }
        } catch (aiErr) {
          console.warn('Gemini generateContent notice:', aiErr?.message);
        }
      }

      if (!welcomeMessage) {
        welcomeMessage = `Selamat datang di Portal Resmi Karang Taruna Kelurahan Manis Jaya, Sdr/i ${name || 'Kawan Pemuda'} (@${username || 'pemuda'}). Mari bersama melangkah, berkarya, dan berkontribusi nyata bagi kemajuan pemuda serta masyarakat Manis Jaya.`;
        motivationQuote =
          'Pemuda adalah garda terdepan perubahan. Satu tekad, satu semangat untuk Manis Jaya yang lebih berdaya.';
      }

      sendJson(res, 200, {
        success: true,
        welcomeMessage,
        motivationQuote,
        sender: 'karangtarunamanisjaya@gmail.com',
      });
    } catch {
      sendJson(res, 200, {
        success: true,
        welcomeMessage: `Selamat datang di Karang Taruna Kelurahan Manis Jaya, Sdr/i ${data?.name || 'Kawan Pemuda'}.`,
        motivationQuote: 'Karya nyata pemuda untuk Manis Jaya sejahtera.',
        sender: 'karangtarunamanisjaya@gmail.com',
      });
    }
    return true;
  }

  // 7. Send Verification Email (SMTP / Resend)
  if (routePath === '/api/send-verification-email' && method === 'POST') {
    try {
      const data = await readJsonBody(req);
      const { to, code, subject, html } = data;

      if (!to || !code) {
        sendJson(res, 400, { error: 'Email tujuan (to) dan kode verifikasi diperlukan.' });
        return true;
      }

      let sent = false;
      let infoMsg = '';
      let lastError = '';

      const clientSmtp = data.smtpConfig;
      const defaultOfficialEmail = 'karangtarunamanisjaya@gmail.com';
      const smtpUser = String(
        clientSmtp?.user || process.env.SMTP_USER || process.env.GMAIL_USER || defaultOfficialEmail
      ).trim();
      const rawPass = String(
        clientSmtp?.pass || process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || ''
      ).trim();
      const smtpPass = rawPass.replace(/\s+/g, '');
      const smtpHost = String(clientSmtp?.host || process.env.SMTP_HOST || 'smtp.gmail.com').trim();
      const smtpPort = parseInt(
        clientSmtp?.port || process.env.SMTP_PORT || (smtpHost.includes('gmail') ? '465' : '587'),
        10
      );
      const isSecure = smtpPort === 465 || clientSmtp?.secure || process.env.SMTP_SECURE === 'true';

      if (smtpUser && smtpPass) {
        try {
          const nodemailerMod = await import('nodemailer');
          const createTransport =
            nodemailerMod.createTransport || nodemailerMod.default?.createTransport;
          if (!createTransport) {
            throw new Error('Transport email nodemailer tidak tersedia.');
          }
          const transporter = createTransport(
            smtpHost && smtpHost !== 'smtp.gmail.com'
              ? {
                  host: smtpHost,
                  port: smtpPort,
                  secure: isSecure,
                  auth: { user: smtpUser, pass: smtpPass },
                  tls: { rejectUnauthorized: false },
                }
              : {
                  service: 'gmail',
                  auth: { user: smtpUser, pass: smtpPass },
                }
          );

          await transporter.sendMail({
            from: `"Karang Taruna Manis Jaya" <${smtpUser || defaultOfficialEmail}>`,
            to,
            subject: subject || `[Karang Taruna Manis Jaya] Kode Verifikasi Pendaftaran: ${code}`,
            html,
          });
          sent = true;
          infoMsg = `Email verifikasi berhasil dikirim via SMTP (${smtpUser}) ke ${to}`;
        } catch (smtpErr) {
          lastError = smtpErr?.message || String(smtpErr);
          console.warn('SMTP transport notice:', lastError);
        }
      }

      if (!sent && process.env.RESEND_API_KEY) {
        try {
          const resendRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: 'Karang Taruna Manis Jaya <onboarding@resend.dev>',
              to: [to],
              subject: subject || `[Karang Taruna Manis Jaya] Kode Verifikasi: ${code}`,
              html,
            }),
          });
          if (resendRes.ok) {
            sent = true;
            infoMsg = `Email verifikasi berhasil dikirim via Resend ke ${to}`;
          }
        } catch (resendErr) {
          console.warn('Resend send notice:', resendErr?.message);
        }
      }

      if (sent) {
        sendJson(res, 200, {
          success: true,
          delivered: true,
          message: infoMsg || `Email verifikasi resmi berhasil dikirim ke ${to}`,
          to,
          code,
          sender: smtpUser,
        });
      } else {
        sendJson(res, 200, {
          success: true,
          delivered: false,
          aiDispatched: true,
          reason: lastError ? 'smtp_error' : 'smtp_not_configured',
          error: lastError || 'Kredensial SMTP pengirim belum dikonfigurasi.',
          message: lastError
            ? `Surat verifikasi AI siap dikirim (${lastError})`
            : `Surat resmi verifikasi AI telah dibuat dan ditujukan ke ${to}.`,
          to,
          code,
          sender: smtpUser || defaultOfficialEmail,
        });
      }
    } catch (e) {
      sendJson(res, 500, { error: e?.message || 'Gagal mengirim email' });
    }
    return true;
  }

  // 8. AI Chat Asisten Karang Taruna
  if (routePath === '/api/ai-chat-karang-taruna' && method === 'POST') {
    try {
      const data = await readJsonBody(req);
      const { message, history, context } = data;
      const geminiKey = process.env.GEMINI_API_KEY;
      let replyText = '';

      if (geminiKey && geminiKey !== 'MY_GEMINI_API_KEY' && geminiKey.length > 10) {
        try {
          const { GoogleGenAI } = await import('@google/genai');
          const ai = new GoogleGenAI();
          const systemInstruction = `Kamu adalah asisten AI dan rekan ngobrol pemuda Karang Taruna Kelurahan Manis Jaya (Kecamatan Jatiuwung, Kota Tangerang) bernama "Kawan Manis Jaya".

ATURAN UTAMA GAYA CHAT MANUSIA (SINGKAT, PADAT, NATURAL):
1. JAWABAN SINGKAT & RINGKAS (GAYA CHAT WHATSAPP / MANUSIA):
   - Balaslah seperti chat manusia di WhatsApp: singkat, to the point, santai, dan tidak bertele-tele.
   - JANGAN membuat paragraf panjang atau essay berbusa-busa jika pertanyaannya adalah obrolan ringan atau pertanyaan sederhana.

2. PERTANYAAN INFORMATIF ATAU TEKNIS:
   - Jawab secara to-the-point dalam 2-4 kalimat ringkas atau poin singkat yang langsung menjawab inti pertanyaan.

3. BAHASA NATURAL, HANGAT & MANUSIAWI:
   - Santun, hangat, tidak kaku, dan tidak seperti robot ensiklopedia.`;

          const contents = [];
          if (Array.isArray(history) && history.length > 0) {
            const recentHistory = history.slice(-8);
            for (const h of recentHistory) {
              if (h.text && typeof h.text === 'string' && h.text.trim()) {
                contents.push({
                  role: h.sender === 'user' ? 'user' : 'model',
                  parts: [{ text: h.text }],
                });
              }
            }
          }

          const userPromptText = context?.userName
            ? `[Pengguna: ${context.userName} - ${context.userRole || 'Warga'}]\n${message}`
            : message;

          contents.push({
            role: 'user',
            parts: [{ text: userPromptText }],
          });

          const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents,
            config: {
              systemInstruction,
            },
          });

          replyText = response.text || '';
        } catch (aiErr) {
          console.warn('Gemini chat generateContent notice:', aiErr?.message);
        }
      }

      if (!replyText) {
        replyText = buildFallbackChatReply(message, context);
      }

      sendJson(res, 200, { success: true, reply: replyText });
    } catch {
      sendJson(res, 200, {
        success: true,
        reply:
          'Halo! Asisten AI Karang Taruna Manis Jaya siap membantu Anda mengenai program kerja, tatacara surat & KTA, serta berita kegiatan.',
      });
    }
    return true;
  }

  // 9. GitHub Database Test & Diagnostics (KarangTarunaManisJaya/katar)
  if (routePath === '/api/github/test' && (method === 'GET' || method === 'POST')) {
    const repo = normalizeGitHubRepo(process.env.GITHUB_REPO);
    const dbBranch = normalizeGitHubDbBranch(process.env.GITHUB_DB_BRANCH);
    const dbFile = (process.env.GITHUB_DB_FILE || DEFAULT_GITHUB_DB_FILE).trim();
    const token = normalizeGitHubToken(process.env.GITHUB_TOKEN);
    let activeHeaders = getGitHubHeaders(token || undefined);

    try {
      let tokenRejected = false;
      let repoRes = await fetch(`https://api.github.com/repos/${repo}`, { headers: activeHeaders });
      if (repoRes.status === 401 && token) {
        tokenRejected = true;
        activeHeaders = getGitHubHeaders(undefined);
        repoRes = await fetch(`https://api.github.com/repos/${repo}`, { headers: activeHeaders });
      }
      if (!repoRes.ok) {
        sendJson(res, 200, {
          success: false,
          connected: false,
          hasToken: Boolean(token),
          canWrite: false,
          repo,
          branch: dbBranch,
          filePath: dbFile,
          runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-server',
          message: `Tidak dapat mengakses repository GitHub ${repo} (HTTP ${repoRes.status}).`,
        });
        return true;
      }

      const repoJson = await repoRes.json();
      const defaultBranch = String(repoJson?.default_branch || 'main');
      const canWrite = Boolean(token && !tokenRejected && repoJson?.permissions?.push);
      const headers = activeHeaders;

      const [mainCommitRes, backupBranchRes, backupFileRes] = await Promise.all([
        fetch(`https://api.github.com/repos/${repo}/commits/${encodeURIComponent(defaultBranch)}`, { headers }).catch(
          () => null
        ),
        fetch(`https://api.github.com/repos/${repo}/branches/${encodeURIComponent(dbBranch)}`, { headers }).catch(
          () => null
        ),
        fetch(
          `https://api.github.com/repos/${repo}/contents/${dbFile}?ref=${encodeURIComponent(dbBranch)}`,
          { headers }
        ).catch(() => null),
      ]);

      let mainCommitSha = '';
      let mainCommitDate = '';
      let mainCommitMessage = '';
      if (mainCommitRes && mainCommitRes.ok) {
        const cJson = await mainCommitRes.json().catch(() => ({}));
        mainCommitSha = String(cJson?.sha || '').slice(0, 7);
        mainCommitDate = String(cJson?.commit?.committer?.date || '');
        mainCommitMessage = String(cJson?.commit?.message || '').split('\n')[0];
      }

      const backupBranchExists = Boolean(backupBranchRes && backupBranchRes.ok);
      let backupFileExists = false;
      let backupFileSize = 0;
      let backupFileSha = '';
      if (backupFileRes && backupFileRes.ok) {
        const fJson = await backupFileRes.json().catch(() => ({}));
        backupFileExists = true;
        backupFileSize = Number(fJson?.size || 0);
        backupFileSha = String(fJson?.sha || '').slice(0, 7);
      }

      sendJson(res, 200, {
        success: true,
        connected: true,
        hasToken: Boolean(token),
        canWrite,
        repo,
        defaultBranch,
        branch: dbBranch,
        filePath: dbFile,
        backupBranchExists,
        backupFileExists,
        backupFileSize,
        backupFileSha,
        mainCommitSha,
        mainCommitDate,
        mainCommitMessage,
        htmlUrl: String(repoJson?.html_url || `https://github.com/${repo}`),
        runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-server',
        message: canWrite
          ? `GitHub Database (${repo} · branch ${dbBranch}) terhubung penuh (Baca & Tulis Real-Time)!`
          : tokenRejected
          ? `GITHUB_TOKEN di Vercel tidak valid / kedaluwarsa (HTTP 401). Buat token baru (Contents: Read & Write) di GitHub dan perbarui di Environment Variables Vercel.`
          : token
          ? `GITHUB_TOKEN terpasang, namun belum memiliki izin tulis (Contents: Read & Write) ke ${repo}.`
          : `Repository GitHub (${repo}) terbaca. Tambahkan GITHUB_TOKEN di Vercel Environment Variables agar Turso bisa sinkron otomatis ke GitHub.`,
      });
    } catch (err) {
      sendJson(res, 500, {
        success: false,
        connected: false,
        hasToken: Boolean(token),
        canWrite: false,
        repo,
        branch: dbBranch,
        message: err?.message || 'Gagal memeriksa koneksi GitHub Database.',
      });
    }
    return true;
  }

  // 10. GitHub Database Real-Time Sync (Turso -> Vercel -> GitHub branch turso-backup)
  if (routePath === '/api/github/sync' && method === 'POST') {
    const repo = normalizeGitHubRepo(process.env.GITHUB_REPO);
    const dbBranch = normalizeGitHubDbBranch(process.env.GITHUB_DB_BRANCH);
    const dbFile = (process.env.GITHUB_DB_FILE || DEFAULT_GITHUB_DB_FILE).trim();
    const token = normalizeGitHubToken(process.env.GITHUB_TOKEN);

    if (!token) {
      sendJson(res, 200, {
        success: false,
        configured: false,
        repo,
        branch: dbBranch,
        message:
          'GITHUB_TOKEN belum diatur di Vercel Environment Variables. Tambahkan token GitHub (Contents: Read & Write) untuk mengaktifkan sinkronisasi real-time Turso -> GitHub.',
      });
      return true;
    }

    try {
      const body = await readJsonBody(req);
      const reason = String(body?.reason || 'Sinkronisasi real-time Turso -> GitHub').slice(0, 120);
      const updatedBy = String(body?.updatedBy || 'Sistem Karang Taruna').slice(0, 80);

      let snapshotPayload;
      if (body?.fromTursoServer || !body?.payload) {
        const serverSnap = await buildTursoSnapshotFromServer();
        snapshotPayload = serverSnap.payload;
      } else {
        snapshotPayload = sanitizeBackupPayload(body.payload);
      }

      const finalBundle = {
        ...snapshotPayload,
        syncedToGitHubAt: new Date().toISOString(),
        syncReason: reason,
        syncedBy: updatedBy,
        githubRepo: repo,
        githubBranch: dbBranch,
      };

      await ensureGitHubBackupBranch(repo, dbBranch, token, 'main');

      const headers = getGitHubHeaders(token);
      const contentsUrl = `https://api.github.com/repos/${repo}/contents/${dbFile}`;

      let existingSha;
      const existingRes = await fetch(`${contentsUrl}?ref=${encodeURIComponent(dbBranch)}`, { headers });
      if (existingRes.ok) {
        const existingJson = await existingRes.json().catch(() => ({}));
        if (existingJson?.sha) {
          existingSha = String(existingJson.sha);
        }
      }

      const contentJson = JSON.stringify(finalBundle, null, 2);
      const encodedContent = Buffer.from(contentJson, 'utf-8').toString('base64');

      const putRes = await fetch(contentsUrl, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `[Turso Sync] ${reason}`,
          content: encodedContent,
          branch: dbBranch,
          ...(existingSha ? { sha: existingSha } : {}),
        }),
      });

      const putJson = await putRes.json().catch(() => ({}));
      if (!putRes.ok) {
        sendJson(res, putRes.status >= 400 && putRes.status < 500 ? putRes.status : 502, {
          success: false,
          configured: true,
          repo,
          branch: dbBranch,
          message:
            putJson?.message ||
            `Gagal menulis cadangan ke GitHub (${repo} branch ${dbBranch}): HTTP ${putRes.status}`,
        });
        return true;
      }

      const commitSha = String(putJson?.commit?.sha || '');
      const commitUrl = String(
        putJson?.commit?.html_url || `https://github.com/${repo}/blob/${dbBranch}/${dbFile}`
      );

      sendJson(res, 200, {
        success: true,
        configured: true,
        repo,
        branch: dbBranch,
        filePath: dbFile,
        commitSha: commitSha.slice(0, 7),
        fullCommitSha: commitSha,
        commitUrl,
        syncedAt: finalBundle.syncedToGitHubAt,
        bytes: Buffer.byteLength(contentJson, 'utf-8'),
        counts: finalBundle.counts || null,
        message: `Database Turso berhasil disinkronkan real-time ke GitHub (${repo} · branch ${dbBranch})!`,
      });
    } catch (err) {
      sendJson(res, 500, {
        success: false,
        configured: true,
        repo,
        branch: dbBranch,
        message: err?.message || 'Gagal menyinkronkan database ke GitHub.',
      });
    }
    return true;
  }

  // 11. GitHub Database Restore (Read database/turso_backup.json from branch turso-backup)
  if (routePath === '/api/github/restore' && method === 'GET') {
    const repo = normalizeGitHubRepo(process.env.GITHUB_REPO);
    const dbBranch = normalizeGitHubDbBranch(process.env.GITHUB_DB_BRANCH);
    const dbFile = (process.env.GITHUB_DB_FILE || DEFAULT_GITHUB_DB_FILE).trim();
    const token = normalizeGitHubToken(process.env.GITHUB_TOKEN);

    try {
      let payload = null;
      let sha = '';

      if (token) {
        const apiRes = await fetch(
          `https://api.github.com/repos/${repo}/contents/${dbFile}?ref=${encodeURIComponent(dbBranch)}`,
          { headers: getGitHubHeaders(token) }
        );
        if (apiRes.ok) {
          const json = await apiRes.json();
          sha = String(json?.sha || '').slice(0, 7);
          if (json?.content) {
            const decoded = Buffer.from(String(json.content).replace(/\n/g, ''), 'base64').toString('utf-8');
            payload = JSON.parse(decoded);
          } else if (json?.download_url) {
            const dlRes = await fetch(json.download_url, { headers: getGitHubHeaders(token) });
            if (dlRes.ok) payload = await dlRes.json();
          }
        }
      }

      if (!payload) {
        const rawUrl = `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(dbBranch)}/${dbFile}?t=${Date.now()}`;
        const rawRes = await fetch(rawUrl);
        if (rawRes.ok) {
          payload = await rawRes.json();
        }
      }

      if (!payload || typeof payload !== 'object') {
        sendJson(res, 404, {
          success: false,
          repo,
          branch: dbBranch,
          filePath: dbFile,
          message: `Belum ada file cadangan (${dbFile}) di branch ${dbBranch} pada GitHub ${repo}. Jalankan sinkronisasi Turso → GitHub terlebih dahulu.`,
        });
        return true;
      }

      sendJson(res, 200, {
        success: true,
        repo,
        branch: dbBranch,
        filePath: dbFile,
        sha,
        payload,
        message: `Cadangan database berhasil diambil dari GitHub (${repo} · branch ${dbBranch}).`,
      });
    } catch (err) {
      sendJson(res, 500, {
        success: false,
        repo,
        branch: dbBranch,
        message: err?.message || 'Gagal membaca cadangan database dari GitHub.',
      });
    }
    return true;
  }

  // 12. Unified Real-Time Connectivity Status: Turso <-> Vercel <-> GitHub
  if (routePath === '/api/system/status' && method === 'GET') {
    const dbUrl = (process.env.TURSO_DATABASE_URL || '').trim();
    const authToken = (process.env.TURSO_AUTH_TOKEN || '').trim();
    const repo = normalizeGitHubRepo(process.env.GITHUB_REPO);
    const dbBranch = normalizeGitHubDbBranch(process.env.GITHUB_DB_BRANCH);
    const dbFile = (process.env.GITHUB_DB_FILE || DEFAULT_GITHUB_DB_FILE).trim();
    const ghToken = normalizeGitHubToken(process.env.GITHUB_TOKEN);

    let tursoStatus = {
      connected: false,
      configured: Boolean(dbUrl && authToken),
      url: dbUrl ? dbUrl.replace(/^(libsql:\/\/|https:\/\/)([^@]+@)?/, '$1') : '',
      tableCount: 0,
      lastUpdatedAt: null,
      message: 'Belum dikonfigurasi',
    };

    if (dbUrl) {
      try {
        const client = await createTursoHttpClient(dbUrl, authToken);
        const [tablesRes, metaRes] = await Promise.all([
          client.execute(`SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';`),
          client
            .execute({
              sql: 'SELECT updated_at FROM org_live_state WHERE id = ? LIMIT 1;',
              args: ['manisjaya_live'],
            })
            .catch(() => ({ rows: [] })),
        ]);
        tursoStatus = {
          ...tursoStatus,
          connected: true,
          tableCount: tablesRes.rows.length,
          lastUpdatedAt: metaRes.rows[0]?.updated_at ? String(metaRes.rows[0].updated_at) : null,
          message: `Turso Database aktif (${tablesRes.rows.length} tabel)`,
        };
      } catch (tErr) {
        tursoStatus = {
          ...tursoStatus,
          connected: false,
          message: tErr?.message || 'Gagal terhubung ke Turso',
        };
      }
    }

    let githubStatus = {
      connected: false,
      hasToken: Boolean(ghToken),
      canWrite: false,
      repo,
      branch: dbBranch,
      filePath: dbFile,
      backupBranchExists: false,
      backupFileExists: false,
      mainCommitSha: '',
      mainCommitDate: '',
      message: 'Memeriksa GitHub...',
    };

    try {
      let tokenRejected = false;
      let headers = getGitHubHeaders(ghToken || undefined);
      let repoRes = await fetch(`https://api.github.com/repos/${repo}`, { headers });
      if (repoRes.status === 401 && ghToken) {
        tokenRejected = true;
        headers = getGitHubHeaders(undefined);
        repoRes = await fetch(`https://api.github.com/repos/${repo}`, { headers });
      }
      if (repoRes.ok) {
        const repoJson = await repoRes.json();
        const defaultBranch = String(repoJson?.default_branch || 'main');
        const [mainCommitRes, backupFileRes] = await Promise.all([
          fetch(`https://api.github.com/repos/${repo}/commits/${encodeURIComponent(defaultBranch)}`, { headers }).catch(
            () => null
          ),
          fetch(
            `https://api.github.com/repos/${repo}/contents/${dbFile}?ref=${encodeURIComponent(dbBranch)}`,
            { headers }
          ).catch(() => null),
        ]);

        let mainCommitSha = '';
        let mainCommitDate = '';
        if (mainCommitRes && mainCommitRes.ok) {
          const cJson = await mainCommitRes.json().catch(() => ({}));
          mainCommitSha = String(cJson?.sha || '').slice(0, 7);
          mainCommitDate = String(cJson?.commit?.committer?.date || '');
        }

        const backupFileExists = Boolean(backupFileRes && backupFileRes.ok);
        const canWrite = Boolean(ghToken && !tokenRejected && repoJson?.permissions?.push);
        githubStatus = {
          connected: true,
          hasToken: Boolean(ghToken),
          canWrite,
          repo,
          defaultBranch,
          branch: dbBranch,
          filePath: dbFile,
          backupBranchExists: backupFileExists,
          backupFileExists,
          mainCommitSha,
          mainCommitDate,
          message: canWrite
            ? `GitHub (${repo} · ${dbBranch}) terhubung Baca & Tulis`
            : tokenRejected
            ? `GITHUB_TOKEN tidak valid / kedaluwarsa (HTTP 401) — perbarui token di Vercel`
            : `GitHub (${repo}) terbaca (butuh GITHUB_TOKEN untuk auto-tulis)`,
        };
      } else {
        githubStatus.message = `GitHub HTTP ${repoRes.status}`;
      }
    } catch (gErr) {
      githubStatus.message = gErr?.message || 'Gagal memeriksa GitHub';
    }

    const vercelStatus = {
      connected: true,
      isVercel: Boolean(process.env.VERCEL),
      environment: process.env.VERCEL_ENV || (process.env.VERCEL ? 'production' : 'local-dev'),
      region: process.env.VERCEL_REGION || 'local',
      url: process.env.VERCEL_URL || '',
      runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-dev-server',
    };

    sendJson(res, 200, {
      success: true,
      timestamp: new Date().toISOString(),
      databases: ['turso', 'github'],
      turso: tursoStatus,
      github: githubStatus,
      vercel: vercelStatus,
    });
    return true;
  }

  sendJson(res, 404, { success: false, message: `Endpoint API tidak ditemukan: ${routePath}` });
  return true;
}
