import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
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
  jsonBodyErrorHandler,
  validateAuditPayloadBounds,
  validateTailorPayloadBounds,
} from './server/security.ts';
import {
  commitServerTailorUsage,
  createFirebaseAuthMiddleware,
  releaseInFlightTailor,
  tryReserveInFlightTailor,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  buildLlmsTxt,
  buildRobotsTxt,
  buildSitemapXml,
  renderSeoHtmlDocument,
} from './server/seo.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_PDF_BASE64_CHARS = 14_000_000; // ~10 MB binary PDF
const MAX_TEXT_CHARS = 80_000;

async function startServer(): Promise<void> {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(applySecurityHeaders);

  // Route-scoped JSON body limits so only PDF extraction accepts large payloads
  const extractJsonParser = express.json({ limit: '16mb' });
  const compactJsonParser = express.json({ limit: '512kb' });

  // Tailoring consumes a monthly tailored-resume credit (server-enforced + server-metered)
  const requireVerifiedAuthForTailor = createFirebaseAuthMiddleware({
    enforceQuota: true,
  });

  // Profile extraction & factual auditing require verified active Firebase Auth + hourly anti-abuse caps,
  // but do NOT consume monthly tailored-resume credits.
  const requireVerifiedAuthActiveOnly = createFirebaseAuthMiddleware({
    enforceQuota: false,
  });

  const geminiBurstRateLimiter = createApiRateLimitMiddleware({
    windowMs: 5 * 60 * 1000, // 5-minute anti-burst window
    maxRequests: 30,
  });

  const extractHourlyRateLimiter = createApiRateLimitMiddleware({
    windowMs: 60 * 60 * 1000, // 1-hour anti-abuse window for free profile imports
    maxRequests: 12,
    errorMessage: (retryAfterSeconds) =>
      `Hourly profile import limit reached. Please wait ${Math.ceil(retryAfterSeconds / 60)} minute(s) before importing another resume.`,
  });

  const auditHourlyRateLimiter = createApiRateLimitMiddleware({
    windowMs: 60 * 60 * 1000, // 1-hour anti-abuse window for claim verification checks
    maxRequests: 30,
    errorMessage: (retryAfterSeconds) =>
      `Hourly verification check limit reached. Please wait ${Math.ceil(retryAfterSeconds / 60)} minute(s) and try again.`,
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Search engine & AI search crawler endpoints (consistent across dev and prod)
  app.get('/robots.txt', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buildRobotsTxt());
  });

  app.get('/sitemap.xml', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buildSitemapXml());
  });

  app.get('/llms.txt', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buildLlmsTxt());
  });

  app.get('/google89ae9bac2abf0a3d.html', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send('google-site-verification: google89ae9bac2abf0a3d.html');
  });

  app.post(
    '/api/gemini/extract',
    requireVerifiedAuthActiveOnly,
    geminiBurstRateLimiter,
    extractHourlyRateLimiter,
    extractJsonParser,
    async (req: Request, res: Response) => {
      const controller = attachResponseAbortController(res);
      try {
        const body = req.body as Record<string, unknown> | undefined;
        if (!body || (body.mode !== 'text' && body.mode !== 'pdf')) {
          res.status(400).json({ error: 'Invalid extraction mode. Expected "text" or "pdf".' });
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
          const data = await runServerExtraction({ mode: 'text', resumeText }, controller.signal);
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

        const data = await runServerExtraction(
          {
            mode: 'pdf',
            pdfBase64,
            fileName: typeof body.fileName === 'string' ? body.fileName.slice(0, 200) : 'resume.pdf',
          },
          controller.signal
        );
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
    }
  );

  app.post(
    '/api/gemini/tailor',
    requireVerifiedAuthForTailor,
    geminiBurstRateLimiter,
    compactJsonParser,
    async (req: Request, res: Response) => {
      const authContext = (req as AuthenticatedRequest).authContext;
      if (!authContext) {
        res.status(401).json({ error: 'Authentication context missing.' });
        return;
      }

      const controller = attachResponseAbortController(res);
      let reservedSlot = false;

      try {
        const body = req.body as Record<string, unknown> | undefined;
        const boundsCheck = validateTailorPayloadBounds(body?.approvedProfile);
        if (!boundsCheck.ok) {
          res.status(boundsCheck.status).json({ error: boundsCheck.error });
          return;
        }

        const jobDescription =
          typeof body?.jobDescription === 'string' ? body.jobDescription.trim() : '';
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

        const reservation = tryReserveInFlightTailor(
          authContext.uid,
          authContext.effectiveUsage,
          authContext.effectiveLimit
        );
        if (!reservation.allowed) {
          res.status(429).json({
            error: `Monthly tailored resume limit reached (${authContext.effectiveUsage}/${authContext.effectiveLimit} resumes). Wait for any active tailoring job to finish or upgrade your plan.`,
          });
          return;
        }
        reservedSlot = true;

        const targetRole =
          typeof body?.targetRole === 'string' ? body.targetRole.trim().slice(0, 160) : '';
        const companyName =
          typeof body?.companyName === 'string' ? body.companyName.trim().slice(0, 160) : '';

        const data = await runServerPass1Tailor(
          {
            approvedProfile: body!.approvedProfile as Parameters<
              typeof runServerPass1Tailor
            >[0]['approvedProfile'],
            jobDescription,
            targetRole,
            companyName,
            focusDirective:
              typeof body?.focusDirective === 'string'
                ? body.focusDirective.trim().slice(0, 1200)
                : '',
          },
          controller.signal
        );

        // Server-side atomic metering BEFORE delivering the tailored resume so quota cannot be bypassed
        const targetLabel =
          [targetRole, companyName].filter(Boolean).join(' @ ') || 'Tailored Resume';
        const usage = await commitServerTailorUsage(authContext, targetLabel);

        if (!res.writableEnded) {
          res.json({ data, usage });
        }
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
      } finally {
        if (reservedSlot) {
          releaseInFlightTailor(authContext.uid);
        }
      }
    }
  );

  app.post(
    '/api/gemini/audit',
    requireVerifiedAuthActiveOnly,
    geminiBurstRateLimiter,
    auditHourlyRateLimiter,
    compactJsonParser,
    async (req: Request, res: Response) => {
      const controller = attachResponseAbortController(res);
      try {
        const body = req.body as Record<string, unknown> | undefined;
        const boundsCheck = validateAuditPayloadBounds(
          body?.claims,
          body?.approvedProfile,
          body?.resumeContext
        );
        if (!boundsCheck.ok) {
          res.status(boundsCheck.status).json({ error: boundsCheck.error });
          return;
        }

        const claims = body!.claims as Parameters<typeof runServerPass2Audit>[0]['claims'];
        if (claims.length === 0) {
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

        const data = await runServerPass2Audit(
          {
            claims,
            approvedProfile: body!.approvedProfile as Parameters<
              typeof runServerPass2Audit
            >[0]['approvedProfile'],
            resumeContext: (body!.resumeContext ?? {
              experience: [],
              projects: [],
              education: [],
              skills: [],
            }) as Parameters<typeof runServerPass2Audit>[0]['resumeContext'],
          },
          controller.signal
        );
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
    }
  );

  app.use(jsonBodyErrorHandler);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.get('*', async (req: Request, res: Response, next) => {
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        const rawTemplate = fs.readFileSync(templatePath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        const rendered = renderSeoHtmlDocument({
          pathname: req.path,
          templateHtml: transformed,
          hostHeader: req.headers.host,
        });
        if (!rendered.isIndexable) {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        }
        res.setHeader(
          'Link',
          '</sitemap.xml>; rel="sitemap"; type="application/xml", </llms.txt>; rel="describedby"; type="text/markdown"'
        );
        res.status(rendered.statusCode).setHeader('Content-Type', 'text/html; charset=utf-8');
        res.send(rendered.html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const prodTemplatePath = path.join(distPath, 'index.html');
    const prodTemplateHtml = fs.existsSync(prodTemplatePath)
      ? fs.readFileSync(prodTemplatePath, 'utf-8')
      : '';

    // Disable automatic index.html serving so "/" also runs through SEO head + prerender injection.
    // Set long immutable cache lifetimes on Vite's content-hashed /assets/* files.
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (
            /\.(svg|ico|png|jpg|jpeg|webp|woff2|webmanifest)$/i.test(normalized)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=86400');
          }
        },
      })
    );

    app.get('*', (req: Request, res: Response) => {
      const rendered = renderSeoHtmlDocument({
        pathname: req.path,
        templateHtml: prodTemplateHtml,
        hostHeader: req.headers.host,
      });
      if (!rendered.isIndexable) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      }
      res.setHeader(
        'Link',
        '</sitemap.xml>; rel="sitemap"; type="application/xml", </llms.txt>; rel="describedby"; type="text/markdown"'
      );
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.status(rendered.statusCode).setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(rendered.html);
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
