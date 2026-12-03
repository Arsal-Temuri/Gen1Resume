import dotenv from 'dotenv';
dotenv.config({ override: true });
import { spawn, type ChildProcess } from 'child_process';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  runServerExtraction,
  runServerPass1Tailor,
  runServerPass2Audit,
} from './server/gemini.ts';
import {
  applySecurityHeaders,
  attachResponseAbortController,
  createApiRateLimitMiddleware,
  isValidPdfBase64MagicBytes,
} from './server/security.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_PDF_BASE64_CHARS = 14_000_000; // ~10 MB binary PDF
const MAX_TEXT_CHARS = 80_000;

function getAiProviderMode(): 'hybrid' | 'local' | 'gemini' {
  const raw = (process.env.AI_PROVIDER || 'hybrid').trim().toLowerCase();
  if (raw === 'local' || raw === 'gemini') return raw;
  return 'hybrid';
}

function getLocalAiUrl(): string {
  return (process.env.LOCAL_AI_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
}

async function forwardToLocalAiBackend<T>(
  endpoint: '/extract' | '/tailor' | '/audit',
  payload: unknown,
  signal?: AbortSignal
): Promise<T> {
  const baseUrl = getLocalAiUrl();
  let response: globalThis.Response;
  try {
    response = await fetch(`${baseUrl}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      const abortErr = new Error('Operation was cancelled.') as Error & { statusCode?: number };
      abortErr.name = 'AbortError';
      abortErr.statusCode = 499;
      throw abortErr;
    }
    const connErr = new Error(
      `Local Python AI backend is not reachable at ${baseUrl}. Start it with "npm run ai:serve" or switch AI_PROVIDER=gemini in .env.`
    ) as Error & { statusCode?: number };
    connErr.statusCode = 503;
    throw connErr;
  }

  let parsed: { data?: T; detail?: string; error?: string } = {};
  try {
    parsed = (await response.json()) as { data?: T; detail?: string; error?: string };
  } catch {
    // ignore JSON parse error; handled below
  }

  if (!response.ok) {
    const err = new Error(
      parsed.detail || parsed.error || `Local AI backend returned status ${response.status}.`
    ) as Error & { statusCode?: number };
    err.statusCode = response.status;
    throw err;
  }

  if (parsed.data === undefined) {
    const err = new Error('Local AI backend returned an empty response payload.') as Error & {
      statusCode?: number;
    };
    err.statusCode = 502;
    throw err;
  }

  return parsed.data;
}

async function ensureLocalAiBackendRunning(): Promise<ChildProcess | null> {
  if (getAiProviderMode() === 'gemini') return null;

  const healthUrl = `${getLocalAiUrl()}/health`;
  try {
    const res = await fetch(healthUrl, { signal: AbortSignal.timeout(1500) });
    if (res.ok) return null; // Already running externally
  } catch {
    // Not running yet; spawn it below
  }

  const pythonExe =
    process.platform === 'win32'
      ? path.join(__dirname, 'ai_backend', '.venv', 'Scripts', 'python.exe')
      : path.join(__dirname, 'ai_backend', '.venv', 'bin', 'python');

  console.log('Starting local Python AI backend on port 8000...');
  const child = spawn(
    pythonExe,
    ['-m', 'uvicorn', 'ai_backend.main:app', '--host', '127.0.0.1', '--port', '8000'],
    {
      cwd: __dirname,
      stdio: 'inherit',
      env: process.env,
    }
  );

  child.on('error', (err) => {
    console.error('[ai_backend] failed to start:', err.message);
  });

  const cleanup = () => {
    if (!child.killed) {
      child.kill();
    }
  };
  process.on('exit', cleanup);
  process.on('SIGINT', () => {
    cleanup();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    cleanup();
    process.exit(0);
  });

  return child;
}

async function startServer(): Promise<void> {
  await ensureLocalAiBackendRunning();
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(applySecurityHeaders);
  app.use(express.json({ limit: '16mb' }));

  const geminiRateLimiter = createApiRateLimitMiddleware({
    windowMs: 5 * 60 * 1000, // 5-minute sliding window
    maxRequests: 30,
  });

  app.get('/api/health', async (_req: Request, res: Response) => {
    const aiProvider = getAiProviderMode();
    let localBackend: Record<string, unknown> | null = null;
    if (aiProvider !== 'gemini') {
      try {
        const r = await fetch(`${getLocalAiUrl()}/health`);
        if (r.ok) {
          localBackend = (await r.json()) as Record<string, unknown>;
        }
      } catch {
        localBackend = { ok: false };
      }
    }
    res.json({ ok: true, aiProvider, localBackend });
  });

  app.use('/api/gemini', geminiRateLimiter);

  app.post('/api/gemini/extract', async (req: Request, res: Response) => {
    const controller = attachResponseAbortController(res);
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || (body.mode !== 'text' && body.mode !== 'pdf' && body.mode !== 'docx')) {
        res.status(400).json({ error: 'Invalid extraction mode. Expected "text", "pdf", or "docx".' });
        return;
      }

      if (body.mode === 'text') {
        const resumeText = typeof body.resumeText === 'string' ? body.resumeText.trim() : '';
        if (resumeText.length < 20) {
          res.status(400).json({ error: 'Please provide at least 20 characters of resume text.' });
          return;
        }
        if (resumeText.length > MAX_TEXT_CHARS) {
          res.status(400).json({ error: 'Resume text exceeds the 80,000 character limit.' });
          return;
        }
        const data =
          getAiProviderMode() === 'gemini'
            ? await runServerExtraction({ mode: 'text', resumeText }, controller.signal)
            : await forwardToLocalAiBackend('/extract', { mode: 'text', resumeText }, controller.signal);
        if (!res.writableEnded) res.json({ data });
        return;
      }

      if (body.mode === 'docx') {
        const docxBase64 = typeof body.docxBase64 === 'string' ? body.docxBase64.trim() : '';
        if (!docxBase64) {
          res.status(400).json({ error: 'DOCX payload is empty.' });
          return;
        }
        if (docxBase64.length > MAX_PDF_BASE64_CHARS) {
          res.status(413).json({ error: 'DOCX file exceeds the 10 MB upload limit.' });
          return;
        }
        const data = await forwardToLocalAiBackend(
          '/extract',
          {
            mode: 'docx',
            docxBase64,
            fileName: typeof body.fileName === 'string' ? body.fileName.slice(0, 200) : 'resume.docx',
          },
          controller.signal
        );
        if (!res.writableEnded) res.json({ data });
        return;
      }

      const pdfBase64 = typeof body.pdfBase64 === 'string' ? body.pdfBase64.trim() : '';
      if (!pdfBase64) {
        res.status(400).json({ error: 'PDF payload is empty.' });
        return;
      }
      if (pdfBase64.length > MAX_PDF_BASE64_CHARS) {
        res.status(413).json({ error: 'PDF file exceeds the 10 MB upload limit.' });
        return;
      }
      if (!isValidPdfBase64MagicBytes(pdfBase64)) {
        res.status(400).json({
          error: 'The uploaded file is not a valid PDF document (missing %PDF- signature).',
        });
        return;
      }

      const pdfPayload = {
        mode: 'pdf' as const,
        pdfBase64,
        fileName: typeof body.fileName === 'string' ? body.fileName.slice(0, 200) : 'resume.pdf',
      };
      const data =
        getAiProviderMode() === 'gemini'
          ? await runServerExtraction(pdfPayload, controller.signal)
          : await forwardToLocalAiBackend('/extract', pdfPayload, controller.signal);
      if (!res.writableEnded) res.json({ data });
    } catch (err) {
      if (res.writableEnded || res.destroyed) return;
      const status =
        typeof err === 'object' &&
        err !== null &&
        'statusCode' in err &&
        typeof (err as { statusCode: unknown }).statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : 500;
      const message =
        err instanceof Error ? err.message : 'Unexpected server error during resume extraction.';
      if (status >= 500) {
        console.error('[/api/gemini/extract] error:', err);
      }
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/gemini/tailor', async (req: Request, res: Response) => {
    const controller = attachResponseAbortController(res);
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body.approvedProfile !== 'object' || body.approvedProfile === null) {
        res.status(400).json({ error: 'Approved Master Profile evidence is required.' });
        return;
      }

      const jobDescription =
        typeof body.jobDescription === 'string' ? body.jobDescription.trim() : '';
      if (jobDescription.length < 30) {
        res
          .status(400)
          .json({ error: 'Please supply a fuller job description (at least 30 characters).' });
        return;
      }
      if (jobDescription.length > MAX_TEXT_CHARS) {
        res.status(400).json({ error: 'Job description exceeds maximum supported length.' });
        return;
      }

      const approvedIndex = (body.approvedProfile as { approvedFactIndex?: Record<string, unknown> })
        .approvedFactIndex;
      if (!approvedIndex || Object.keys(approvedIndex).length === 0) {
        res
          .status(400)
          .json({ error: 'At least one approved career fact is required before tailoring.' });
        return;
      }

      const tailorPayload = {
        approvedProfile: body.approvedProfile as Parameters<
          typeof runServerPass1Tailor
        >[0]['approvedProfile'],
        jobDescription,
        targetRole:
          typeof body.targetRole === 'string' ? body.targetRole.trim().slice(0, 160) : '',
        companyName:
          typeof body.companyName === 'string' ? body.companyName.trim().slice(0, 160) : '',
        focusDirective:
          typeof body.focusDirective === 'string'
            ? body.focusDirective.trim().slice(0, 1200)
            : '',
      };
      const data =
        getAiProviderMode() === 'gemini'
          ? await runServerPass1Tailor(tailorPayload, controller.signal)
          : await forwardToLocalAiBackend('/tailor', tailorPayload, controller.signal);
      if (!res.writableEnded) res.json({ data });
    } catch (err) {
      if (res.writableEnded || res.destroyed) return;
      const status =
        typeof err === 'object' &&
        err !== null &&
        'statusCode' in err &&
        typeof (err as { statusCode: unknown }).statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : 500;
      const message =
        err instanceof Error
          ? err.message
          : 'Unexpected server error during Pass 1 resume tailoring.';
      if (status >= 500) {
        console.error('[/api/gemini/tailor] error:', err);
      }
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/gemini/audit', async (req: Request, res: Response) => {
    const controller = attachResponseAbortController(res);
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (
        !body ||
        !Array.isArray(body.claims) ||
        typeof body.approvedProfile !== 'object' ||
        body.approvedProfile === null
      ) {
        res
          .status(400)
          .json({ error: 'Generated claims and approved profile evidence are required for auditing.' });
        return;
      }

      if (body.claims.length === 0) {
        res.json({
          data: {
            audit_results: [],
            overall_audit_summary: {
              total_claims: 0,
              verified_count: 0,
              paraphrased_count: 0,
              unsupported_count: 0,
            },
          },
        });
        return;
      }

      const auditPayload = {
        claims: body.claims as Parameters<typeof runServerPass2Audit>[0]['claims'],
        approvedProfile: body.approvedProfile as Parameters<
          typeof runServerPass2Audit
        >[0]['approvedProfile'],
        resumeContext: (body.resumeContext ?? {
          experience: [],
          projects: [],
          education: [],
          skills: [],
        }) as Parameters<typeof runServerPass2Audit>[0]['resumeContext'],
      };
      const data =
        getAiProviderMode() === 'gemini'
          ? await runServerPass2Audit(auditPayload, controller.signal)
          : await forwardToLocalAiBackend('/audit', auditPayload, controller.signal);
      if (!res.writableEnded) res.json({ data });
    } catch (err) {
      if (res.writableEnded || res.destroyed) return;
      const status =
        typeof err === 'object' &&
        err !== null &&
        'statusCode' in err &&
        typeof (err as { statusCode: unknown }).statusCode === 'number'
          ? (err as { statusCode: number }).statusCode
          : 500;
      const message =
        err instanceof Error
          ? err.message
          : 'Unexpected server error during Pass 2 factual auditing.';
      if (status >= 500) {
        console.error('[/api/gemini/audit] error:', err);
      }
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Gen1Resume server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Gen1Resume server:', err);
  process.exit(1);
});
