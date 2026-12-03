import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {handleApiRequest} from './api/_lib/handlers.js';

function createAppApiMiddleware() {
  return async (req: any, res: any, next: any) => {
    if (req.url && req.url.includes('ManisJaya_KarangTaruna_v1.2.0.apk')) {
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', 'attachment; filename="ManisJaya_KarangTaruna_v1.2.0.apk"');
      return next();
    }
    if (req.url && req.url.includes('ManisJaya_SourceCode_Mentahan.zip')) {
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="ManisJaya_SourceCode_Mentahan.zip"');
      return next();
    }

    // SEO static crawlers endpoints
    if (req.url === '/robots.txt' || req.url?.startsWith('/robots.txt')) {
      try {
        const fs = await import('fs');
        const filePath = path.resolve(process.cwd(), 'public/robots.txt');
        if (fs.existsSync(filePath)) {
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(fs.readFileSync(filePath, 'utf-8'));
          return;
        }
      } catch {}
    }
    if (req.url === '/sitemap.xml' || req.url?.startsWith('/sitemap.xml')) {
      try {
        const fs = await import('fs');
        const filePath = path.resolve(process.cwd(), 'public/sitemap.xml');
        if (fs.existsSync(filePath)) {
          res.setHeader('Content-Type', 'application/xml; charset=utf-8');
          res.end(fs.readFileSync(filePath, 'utf-8'));
          return;
        }
      } catch {}
    }

    // Delegate all /api/* requests to shared Vercel-compatible handler
    if (req.url && req.url.startsWith('/api/')) {
      try {
        const handled = await handleApiRequest(req, res);
        if (handled) return;
      } catch (apiErr: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: false, message: apiErr?.message || 'Internal Server Error' }));
        return;
      }
    }

    // Dedicated static file & video streaming handler for /filebase_vault/*
    if (req.url && req.url.startsWith('/filebase_vault/')) {
      try {
        const fs = await import('fs');
        const pathMod = await import('path');
        const urlPath = req.url.split('?')[0];
        const relPath = decodeURIComponent(urlPath.replace(/^\/filebase_vault\//, ''));
        const filePath = pathMod.join(process.cwd(), 'public', 'filebase_vault', relPath);

        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          const stat = fs.statSync(filePath);
          const total = stat.size;
          const ext = pathMod.extname(filePath).toLowerCase();
          const mimeMap: Record<string, string> = {
            '.mp4': 'video/mp4',
            '.webm': 'video/webm',
            '.mov': 'video/quicktime',
            '.json': 'application/json',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.png': 'image/png',
            '.pdf': 'application/pdf',
            '.txt': 'text/plain',
          };
          const contentType = mimeMap[ext] || 'application/octet-stream';

          const range = req.headers.range;
          if (range && range.startsWith('bytes=')) {
            const parts = range.replace(/bytes=/, '').split('-');
            const start = parseInt(parts[0], 10);
            const end = parts[1] ? parseInt(parts[1], 10) : total - 1;
            const chunksize = end - start + 1;
            const stream = fs.createReadStream(filePath, { start, end });

            res.writeHead(206, {
              'Content-Range': `bytes ${start}-${end}/${total}`,
              'Accept-Ranges': 'bytes',
              'Content-Length': chunksize,
              'Content-Type': contentType,
            });
            stream.pipe(res);
            return;
          } else {
            res.writeHead(200, {
              'Content-Length': total,
              'Accept-Ranges': 'bytes',
              'Content-Type': contentType,
              'Cache-Control': 'public, max-age=31536000',
            });
            fs.createReadStream(filePath).pipe(res);
            return;
          }
        }
      } catch (serveErr) {
        console.warn('Vault file stream error:', serveErr);
      }
    }

    next();
  };
}

export default defineConfig(() => {
  const port = parseInt(process.env.PORT || '3000', 10);
  // Use '/' on Vercel / standard root hosts, and './' when building for GitHub Pages subpath (/katar/)
  const base = process.env.VITE_BASE || (process.env.GITHUB_PAGES === 'true' ? './' : '/');

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'apk-headers-middleware',
        configureServer(server) {
          server.middlewares.use(createAppApiMiddleware());
        },
        configurePreviewServer(server) {
          server.middlewares.use(createAppApiMiddleware());
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve('.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      allowedHosts: true,
    },
    preview: {
      port,
      host: '0.0.0.0',
      allowedHosts: true,
    },
  };
});
