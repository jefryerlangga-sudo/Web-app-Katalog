import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  MAX_AI_BODY_BYTES,
  runtimeFromEnv,
  type AiRuntime,
} from './src/server/aiHandler';
import { handleAiAssistantRequest } from './api/ai-assistant';
import { handleBannerRequest } from './src/server/bannerHandler';
import type { TokenVerifier } from './src/server/requestGuard';
import { MemoryRateLimiter } from './src/server/requestGuard';
import { handleCatalogRefresh, handleCatalogRequest, incomingCatalogRequest } from './src/server/catalogHandler';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface AppOptions {
  /** Requests per IP and per uid per minute. 0 disables the limit (tests). */
  rateLimitPerMinute?: number;
  /** Test hook for the Firebase ID token check. */
  verifyIdToken?: TokenVerifier;
}

export function createApp(runtime: AiRuntime = runtimeFromEnv(), options: AppOptions = {}) {
  const app = express();
  const limit = options.rateLimitPerMinute ?? 30;
  const aiIpLimiter = new MemoryRateLimiter(limit, 60_000);
  const aiUidLimiter = new MemoryRateLimiter(limit, 60_000);

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: MAX_AI_BODY_BYTES }));

  app.post('/api/catalog', async (req, res) => {
    try {
      const response = await handleCatalogRefresh(
        incomingCatalogRequest(req.method, req.header('authorization'))
      );
      res.status(response.status);
      response.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });
      res.send(await response.text());
    } catch {
      console.error('catalog refresh error');
      res.status(502).set('Cache-Control', 'no-store').json({ error: 'Katalog tidak dapat dimuat' });
    }
  });

  app.get('/api/catalog', async (req, res) => {
    try {
      const response = await handleCatalogRequest(
        incomingCatalogRequest(req.method, req.header('authorization'))
      );
      res.status(response.status);
      response.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });
      res.send(await response.text());
    } catch {
      console.error('catalog error');
      res.status(502).set('Cache-Control', 'no-store').json({ error: 'Katalog tidak dapat dimuat' });
    }
  });

  app.post('/api/banners', async (req, res) => {
    try {
      const response = await handleBannerRequest(
        new Request('http://localhost/api/banners', {
          method: 'POST',
          headers: {
            authorization: req.header('authorization') || '',
            'content-type': 'application/json',
          },
          body: JSON.stringify(req.body ?? {}),
        })
      );
      res.status(response.status);
      response.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });
      res.send(await response.text());
    } catch {
      console.error('banner error');
      res.status(502).json({ error: 'Gambar promo gagal disimpan' });
    }
  });

  app.post('/api/ai-assistant', async (req, res) => {
    // Same checks as the Vercel function: verified Firebase ID token, rate limit, validation.
    const headers = new Headers({ 'content-type': 'application/json' });
    const authorization = req.header('authorization');
    if (authorization) headers.set('authorization', authorization);
    headers.set('x-forwarded-for', req.ip || req.socket.remoteAddress || 'local');
    try {
      const response = await handleAiAssistantRequest(
        new Request('http://localhost/api/ai-assistant', {
          method: 'POST',
          headers,
          body: JSON.stringify(req.body ?? {}),
        }),
        runtime,
        undefined,
        { verify: options.verifyIdToken, ipLimiter: aiIpLimiter, uidLimiter: aiUidLimiter }
      );
      res.status(response.status);
      response.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });
      res.send(await response.text());
    } catch {
      console.error('AI assistant error');
      res.status(500).json({ error: 'Asisten sedang tidak tersedia' });
    }
  });

  const distPath = path.resolve(__dirname, 'dist');
  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'), (err) => {
      if (err) res.status(404).end();
    });
  });

  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    const status =
      typeof err === 'object' && err && 'status' in err ? Number((err as { status?: number }).status) : 0;
    if (status === 400) {
      res.status(400).json({ error: 'JSON tidak valid' });
      return;
    }
    if (status === 413) {
      res.status(413).json({ error: 'Permintaan terlalu besar' });
      return;
    }
    next(err);
  });

  return app;
}

function isDirectRun(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  return fileURLToPath(import.meta.url) === path.resolve(entry);
}

if (isDirectRun()) {
  const PORT = process.env.PORT || 3000;
  createApp().listen(PORT, () => {
    console.log(`PortalTech Catalog server running on http://0.0.0.0:${PORT}`);
  });
}
