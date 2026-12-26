import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function apiServerPlugin() {
  return {
    name: 'api-server-middleware',
    configureServer(server: any) {
      server.middlewares.use('/api/catalog', (req: any, res: any) => {
        if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        (async () => {
          try {
            const { handleCatalogRefresh, handleCatalogRequest, incomingCatalogRequest } =
              await server.ssrLoadModule('/src/server/catalogHandler.ts');
            const authorization = req.headers?.authorization;
            const incoming = incomingCatalogRequest(
              req.method,
              Array.isArray(authorization) ? authorization[0] : authorization
            );
            const response =
              req.method === 'POST'
                ? await handleCatalogRefresh(incoming)
                : await handleCatalogRequest(incoming);
            res.statusCode = response.status;
            response.headers.forEach((value: string, key: string) => {
              res.setHeader(key, value);
            });
            res.end(Buffer.from(await response.arrayBuffer()));
          } catch (err: any) {
            console.error('Error handling catalog in dev middleware:', err);
            res.statusCode = 502;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Katalog tidak dapat dimuat' }));
          }
        })();
      });

      server.middlewares.use('/api/banners', (req: any, res: any) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => {
          chunks.push(chunk);
        });
        req.on('end', async () => {
          try {
            const { handleBannerRequest } = await server.ssrLoadModule('/src/server/bannerHandler.ts');
            const authorization = req.headers?.authorization;
            const response = await handleBannerRequest(
              new Request('http://localhost/api/banners', {
                method: 'POST',
                headers: {
                  authorization: Array.isArray(authorization) ? authorization[0] : authorization || '',
                  'content-type': 'application/json',
                },
                body: Buffer.concat(chunks).toString('utf8'),
              })
            );
            res.statusCode = response.status;
            response.headers.forEach((value: string, key: string) => {
              res.setHeader(key, value);
            });
            res.end(Buffer.from(await response.arrayBuffer()));
          } catch (err: any) {
            console.error('Error handling banners in dev middleware:', err);
            res.statusCode = 502;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Gambar promo gagal disimpan' }));
          }
        });
      });

      server.middlewares.use('/api/ai-assistant', (req: any, res: any) => {
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => {
          chunks.push(chunk);
        });
        req.on('end', async () => {
          try {
            const { handleAiAssistantRequest } = await server.ssrLoadModule('/api/ai-assistant.ts');
            const headers = new Headers();
            const authorization = req.headers?.authorization;
            if (authorization) headers.set('authorization', Array.isArray(authorization) ? authorization[0] : authorization);
            if (req.headers?.['content-type']) headers.set('content-type', String(req.headers['content-type']));
            const forwarded = req.headers?.['x-forwarded-for'];
            headers.set('x-forwarded-for', String(forwarded || req.socket?.remoteAddress || 'local'));
            const method = String(req.method || 'GET');
            const response = await handleAiAssistantRequest(
              new Request('http://localhost/api/ai-assistant', {
                method,
                headers,
                body: method === 'GET' || method === 'HEAD' ? undefined : Buffer.concat(chunks).toString('utf8'),
              })
            );
            res.statusCode = response.status;
            response.headers.forEach((value: string, key: string) => {
              res.setHeader(key, value);
            });
            res.end(Buffer.from(await response.arrayBuffer()));
          } catch {
            console.error('Error handling AI query in dev middleware');
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'Asisten sedang tidak tersedia' }));
          }
        });
      });

      server.middlewares.use('/api/notify-signup', (req: any, res: any) => {
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => {
          chunks.push(chunk);
        });
        req.on('end', async () => {
          try {
            const { handleNotifySignup } = await server.ssrLoadModule('/api/notify-signup.ts');
            const headers = new Headers();
            const authorization = req.headers?.authorization;
            if (authorization) headers.set('authorization', Array.isArray(authorization) ? authorization[0] : authorization);
            if (req.headers?.['content-type']) headers.set('content-type', String(req.headers['content-type']));
            headers.set('x-forwarded-for', String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'local'));
            const method = String(req.method || 'GET');
            const response = await handleNotifySignup(
              new Request('http://localhost/api/notify-signup', {
                method,
                headers,
                body: method === 'GET' || method === 'HEAD' ? undefined : Buffer.concat(chunks).toString('utf8'),
              })
            );
            res.statusCode = response.status;
            res.end(Buffer.from(await response.arrayBuffer()));
          } catch {
            res.statusCode = 500;
            res.end();
          }
        });
      });
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), apiServerPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
