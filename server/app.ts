import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLOUDY_POND_ERROR } from '../shared/constants.js';
import type { PathId } from '../shared/types.js';
import {
  pathInputsSchema,
  startVideoRequestSchema,
} from '../shared/validation.js';
import {
  getServerConfig,
  toPublicAppConfig,
  type ServerConfig,
} from './config.js';
import {
  formatApiErrorMessage,
  generateThreePaths,
  ServiceUnavailableError,
} from './geminiService.js';
import {
  fetchVideoContent,
  isValidOperationName,
  pollVeoJob,
  startVeoJob,
} from './veoService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DEMO_VIDEO_FILES: Record<PathId, string> = {
  expected: 'path.mp4',
  alternative: 'shore.mp4',
  wildcard: 'bloom.mp4',
};

const SAMPLE_VIDEOS_DIR = fs.existsSync(path.resolve(__dirname, 'sample-videos'))
  ? path.resolve(__dirname, 'sample-videos')
  : path.resolve(__dirname, '../../server/sample-videos');

export function createApp(overrideConfig?: Partial<ServerConfig>) {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  const resolveConfig = (): ServerConfig => {
    const base = getServerConfig();
    if (!overrideConfig) return base;
    return { ...base, ...overrideConfig };
  };

  app.get('/api/config', (_req, res) => {
    const cfg = resolveConfig();
    res.json(toPublicAppConfig(cfg));
  });

  app.post('/api/paths', async (req, res) => {
    const parsed = pathInputsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Please enter all three paths before revealing your three lives.',
        details: parsed.error.issues.map((i) => i.message),
      });
      return;
    }

    try {
      const cfg = resolveConfig();
      const result = await generateThreePaths(parsed.data, cfg);
      res.json(result);
    } catch (err) {
      console.error('[POST /api/paths] error:', err);
      const status =
        err instanceof ServiceUnavailableError ? err.statusCode : 502;
      res.status(status).json({
        error: formatApiErrorMessage(err, CLOUDY_POND_ERROR),
      });
    }
  });

  // Reuse existing demo videos without regenerating
  app.get('/api/demo-videos/:pathId', async (req, res) => {
    const pathId = req.params.pathId as PathId;
    const filename = DEMO_VIDEO_FILES[pathId];
    if (!filename) {
      res.status(400).json({ error: 'Invalid demo path ID.' });
      return;
    }

    const filePath = path.join(SAMPLE_VIDEOS_DIR, filename);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Demo video not found.' });
      return;
    }

    const buffer = await fs.promises.readFile(filePath);
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Length', buffer.length.toString());
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.status(200).send(buffer);
  });

  app.post('/api/videos', async (req, res) => {
    const parsed = startVideoRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid scene request for video generation.',
      });
      return;
    }

    try {
      const cfg = resolveConfig();
      const job = await startVeoJob(
        parsed.data.pathId,
        parsed.data.career,
        parsed.data.videoPrompt,
        cfg,
      );
      res.status(202).json(job);
    } catch (err) {
      console.error('[POST /api/videos] error:', err);
      const status =
        err instanceof ServiceUnavailableError ? err.statusCode : 502;
      res.status(status).json({
        error: formatApiErrorMessage(
          err,
          'Video generation is currently unavailable. Please try again.',
        ),
      });
    }
  });

  app.get('/api/videos/status', async (req, res) => {
    const operationName =
      typeof req.query.operationName === 'string'
        ? req.query.operationName.trim()
        : '';

    if (!operationName || !isValidOperationName(operationName)) {
      res.status(400).json({
        error: 'Valid operationName query parameter is required.',
      });
      return;
    }

    try {
      const cfg = resolveConfig();
      const result = await pollVeoJob(operationName, cfg);
      res.json(result);
    } catch (err) {
      console.error('[GET /api/videos/status] error:', err);
      res.status(502).json({
        error: formatApiErrorMessage(
          err,
          'Unable to check video generation status.',
        ),
      });
    }
  });

  app.get('/api/videos/content', async (req, res) => {
    const operationName =
      typeof req.query.operationName === 'string'
        ? req.query.operationName.trim()
        : '';

    if (!operationName || !isValidOperationName(operationName)) {
      res.status(400).json({
        error: 'Valid operationName query parameter is required.',
      });
      return;
    }

    try {
      const cfg = resolveConfig();
      const payload = await fetchVideoContent(operationName, cfg);

      res.setHeader('Content-Type', payload.mimeType);
      res.setHeader('Content-Length', payload.buffer.length.toString());
      res.setHeader('Cache-Control', 'private, max-age=3600');
      res.status(200).send(payload.buffer);
    } catch (err) {
      console.error('[GET /api/videos/content] error:', err);
      const status =
        err instanceof ServiceUnavailableError ? err.statusCode : 502;
      res.status(status).json({
        error: formatApiErrorMessage(err, 'Unable to load generated video.'),
      });
    }
  });

  // In production, serve the compiled Vite frontend
  const distDir = path.resolve(__dirname, '../../dist');
  const distDirAlt = path.resolve(__dirname, '../dist');
  const staticDir = fs.existsSync(distDir)
    ? distDir
    : fs.existsSync(distDirAlt)
      ? distDirAlt
      : null;

  if (process.env.NODE_ENV === 'production' && staticDir) {
    app.use(express.static(staticDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  return app;
}
