import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  const firebaseApiKey =
    env.apiKey_Firebase ||
    process.env.apiKey_Firebase ||
    env.VITE_FIREBASE_API_KEY ||
    process.env.VITE_FIREBASE_API_KEY ||
    '';

  return {
    base: './',
    define: {
      'import.meta.env.VITE_FIREBASE_API_KEY': JSON.stringify(firebaseApiKey),
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'serve-and-copy-enam-banco',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const rawUrl = (req.url || '').split('?')[0];
            if (!rawUrl.startsWith('/banco/')) {
              return next();
            }
            let decoded = '';
            try {
              decoded = decodeURIComponent(rawUrl).replace(/^\/+/, '');
            } catch {
              res.statusCode = 400;
              res.end('Bad Request');
              return;
            }
            const rootDir = path.resolve(__dirname);
            const bancoDir = path.resolve(rootDir, 'banco') + path.sep;
            const fullPath = path.resolve(rootDir, decoded);
            if (!fullPath.startsWith(bancoDir)) {
              res.statusCode = 403;
              res.end('Forbidden');
              return;
            }
            if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
              res.statusCode = 404;
              res.end('Not found');
              return;
            }
            const lower = fullPath.toLowerCase();
            if (lower.endsWith('.json')) {
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
            }
            if (req.method === 'HEAD') {
              res.statusCode = 200;
              res.end();
              return;
            }
            fs.createReadStream(fullPath).pipe(res);
          });
        },
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcFolder = path.resolve(__dirname, 'banco');
          const destFolder = path.resolve(distDir, 'banco');
          if (fs.existsSync(distDir) && fs.existsSync(srcFolder)) {
            fs.cpSync(srcFolder, destFolder, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
