import {
  CREATOR_EMAIL,
  CREATOR_LINKEDIN,
  CREATOR_NAME,
  DEFAULT_CANONICAL_SITE_URL,
  FAQ_ITEMS,
  GUIDE_ARTICLES,
  OG_IMAGE_PATH,
  PUBLIC_ROUTES,
  PUBLIC_ROUTE_LIST,
  SEO_LAST_MODIFIED,
  SITE_NAME,
  getGuideByRouteId,
  normalizePathname,
  resolveRouteKind,
  type PublicRouteId,
  type PublicRouteMeta,
} from '../src/seo/catalog.ts';
import { DEFAULT_PLAN_CONFIGS, PAID_PLANS_AVAILABLE, PLAN_TIER_ORDER } from '../src/utils/rbac.ts';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/**
 * Resolves the canonical public site origin.
 * Never returns localhost or preview `.run.app` origins as canonical URLs.
 */
export function getCanonicalSiteUrl(env: NodeJS.ProcessEnv = process.env): string {
  const candidate = (env.PUBLIC_SITE_URL || env.APP_URL || '').trim().replace(/\/+$/, '');
  if (!candidate) return DEFAULT_CANONICAL_SITE_URL;
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.endsWith('.run.app') ||
      (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')
    ) {
      return DEFAULT_CANONICAL_SITE_URL;
    }
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return DEFAULT_CANONICAL_SITE_URL;
  }
}

/**
 * Identifies local/staging preview hosts that should emit X-Robots-Tag: noindex
 * so staging previews never compete with https://gen1resume.ai.studio.
 */
export function isPreviewOrStagingHost(hostHeader: string | undefined): boolean {
  if (!hostHeader) return false;
  const host = hostHeader.split(',')[0]?.trim().split(':')[0]?.toLowerCase() ?? '';
  if (!host) return false;
  return host === 'localhost' || host === '127.0.0.1' || host.endsWith('.run.app');
}

/**
 * Robots policy approved by owner:
 * - Allow Search engines & AI Search/Retrieval bots on all public pages.
 * - Disallow AI model-training crawlers.
 * - Disallow private API and authenticated workspace routes for all bots.
 */
export function buildRobotsTxt(siteUrl: string = getCanonicalSiteUrl()): string {
  const cleanSiteUrl = siteUrl.replace(/\/+$/, '');
  return [
    '# Gen1Resume robots.txt',
    '# Policy: Allow search and AI search/retrieval crawlers on public pages;',
    '# disallow AI model-training crawlers and private application endpoints.',
    '',
    '# Search Engines & AI Search / Retrieval Crawlers (Allowed on public pages)',
    'User-agent: Googlebot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /app',
    '',
    'User-agent: Bingbot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /app',
    '',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /app',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /app',
    '',
    'User-agent: Claude-SearchBot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /app',
    '',
    'User-agent: Claude-User',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /app',
    '',
    'User-agent: Applebot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /app',
    '',
    'User-agent: DuckDuckBot',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /app',
    '',
    '# AI Model-Training Crawlers (Disallowed)',
    'User-agent: GPTBot',
    'Disallow: /',
    '',
    'User-agent: Google-Extended',
    'Disallow: /',
    '',
    'User-agent: ClaudeBot',
    'Disallow: /',
    '',
    'User-agent: anthropic-ai',
    'Disallow: /',
    '',
    'User-agent: CCBot',
    'Disallow: /',
    '',
    'User-agent: Bytespider',
    'Disallow: /',
    '',
    'User-agent: Meta-ExternalAgent',
    'Disallow: /',
    '',
    '# Default rule for all other well-behaved crawlers',
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /app',
    '',
    `Sitemap: ${cleanSiteUrl}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildSitemapXml(siteUrl: string = getCanonicalSiteUrl()): string {
  const cleanSiteUrl = siteUrl.replace(/\/+$/, '');
  const urls = PUBLIC_ROUTE_LIST.map((route) => {
    const loc = route.path === '/' ? `${cleanSiteUrl}/` : `${cleanSiteUrl}${route.path}`;
    return [
      '  <url>',
      `    <loc>${escapeHtml(loc)}</loc>`,
      `    <lastmod>${SEO_LAST_MODIFIED}</lastmod>`,
      `    <changefreq>${route.changefreq}</changefreq>`,
      `    <priority>${route.priority}</priority>`,
      '  </url>',
    ].join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
    '',
  ].join('\n');
}

export function buildLlmsTxt(siteUrl: string = getCanonicalSiteUrl()): string {
  const cleanSiteUrl = siteUrl.replace(/\/+$/, '');
  const free = DEFAULT_PLAN_CONFIGS.free;
  const pro = DEFAULT_PLAN_CONFIGS.pro;
  const ent = DEFAULT_PLAN_CONFIGS.enterprise;
  const paidNote = PAID_PLANS_AVAILABLE ? 'Available now' : 'Coming soon (locked during launch)';

  return [
    `# ${SITE_NAME}`,
    '',
    '> Gen1Resume is a fact-verified AI resume tailoring web application created by Arsal Temuri. Users store verified career facts once in a Master Profile Vault, paste any job description, and generate an honest, ATS-compatible 1-page vector PDF resume backed by a two-pass anti-hallucination audit.',
    '',
    '## Core Capabilities (Verified)',
    '- **Master Profile Vault:** Import an existing PDF resume (up to 10 MB) or paste resume text to extract structured career facts with deterministic Fact IDs (`EXP-1-B1`, `PRJ-1-B1`, `EDU-1`, `SKL-01`, `CRD-01`). Supports safe Merge or Replace imports and requires explicit user approval before any fact can enter AI tailoring.',
    '- **Two-Pass Anti-Hallucination Tailoring:** Pass 1 tailors a 1-page resume strictly from approved Fact IDs with source citations. Pass 2 independently audits every generated claim and labels each claim `Verified`, `Paraphrased`, or `Unsupported`.',
    '- **Transparent ATS Job-Fit Scoring:** Weighted Match Score against the pasted job description with matched vs. missing keyword breakdown.',
    '- **Clean 1-Page ATS Exports:** Direct selectable-text, single-column 1-page US Letter vector PDF export, plus Plain Text, Clean HTML, and JSON workspace backups. OpenXML Word (`.docx`) export and side-by-side Version Diff Comparison are built into upcoming Pro/Enterprise tiers.',
    '- **Private Cloud Vault & Privacy:** Google Sign-In authentication with private per-user Cloud Firestore storage. Private email addresses and phone numbers are stripped from AI tailoring payloads.',
    '',
    '## Current Plans & Availability',
    `- **Starter ($${free.monthlyPriceUsd}/month — Available now):** ${free.monthlyAiLimit} tailored resumes/month, up to ${free.maxSavedVersions} saved cloud versions, two-pass factual audit, 1-page ATS PDF / TXT / HTML exports.`,
    `- **Pro ($${pro.monthlyPriceUsd}/month — ${paidNote}):** ${pro.monthlyAiLimit} tailored resumes/month, up to ${pro.maxSavedVersions} saved cloud versions, Word (.docx) export, side-by-side version comparison.`,
    `- **Enterprise ($${ent.monthlyPriceUsd}/month — ${paidNote}):** ${ent.monthlyAiLimit} tailored resumes/month, up to ${ent.maxSavedVersions} saved cloud versions, Word (.docx) export, version comparison, custom quota support.`,
    '',
    '## Public Pages',
    `- [Homepage](${cleanSiteUrl}/): Interactive 1-page tailored resume preview, workflow overview, pricing, and FAQs.`,
    `- [AI Resume Tailoring](${cleanSiteUrl}/ai-resume-tailoring): How Gen1Resume tailors resumes to specific job descriptions strictly from approved career facts.`,
    `- [ATS Resume Optimization](${cleanSiteUrl}/ats-resume-optimization): Single-column selectable vector PDFs, live 1-page fit checks, and transparent keyword match scoring.`,
    `- [How It Works](${cleanSiteUrl}/how-it-works): Detailed breakdown of the Master Profile Vault, Fact IDs, Pass 1 tailoring, and Pass 2 factual auditing.`,
    `- [Pricing](${cleanSiteUrl}/pricing): Starter (free) and upcoming Pro/Enterprise plans.`,
    `- [FAQ](${cleanSiteUrl}/faq): Answers on fact verification, ATS compatibility, data privacy, and plans.`,
    `- [Guides](${cleanSiteUrl}/guides): Educational articles on the Master Resume method, ATS PDF parsing, and avoiding AI resume hallucinations.`,
    `- [About & Contact](${cleanSiteUrl}/about): Independent creator information (${CREATOR_NAME}) and direct contact.`,
    `- [Privacy Policy](${cleanSiteUrl}/privacy): Data handling, Google Sign-In, Firestore storage, and PII stripping.`,
    `- [Terms of Service](${cleanSiteUrl}/terms): Service terms and user content ownership.`,
    '',
    '## Guides',
    ...GUIDE_ARTICLES.map(
      (guide) => `- [${guide.title}](${cleanSiteUrl}${guide.path}): ${guide.summary}`
    ),
    '',
    '## Creator & Contact',
    `- Creator: ${CREATOR_NAME} (Independent product)`,
    `- Email: ${CREATOR_EMAIL}`,
    `- LinkedIn: ${CREATOR_LINKEDIN}`,
    `- Official URL: ${cleanSiteUrl}/`,
    '',
  ].join('\n');
}

export function buildRouteJsonLd(
  routeId: PublicRouteId,
  siteUrl: string = getCanonicalSiteUrl()
): Record<string, unknown>[] {
  const cleanSiteUrl = siteUrl.replace(/\/+$/, '');
  const meta = PUBLIC_ROUTES[routeId];
  const canonicalUrl = meta.path === '/' ? `${cleanSiteUrl}/` : `${cleanSiteUrl}${meta.path}`;
  const ogImageUrl = `${cleanSiteUrl}${OG_IMAGE_PATH}`;

  const creatorNode = {
    '@type': 'Person',
    name: CREATOR_NAME,
    email: CREATOR_EMAIL,
    sameAs: [CREATOR_LINKEDIN],
  };

  const websiteSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: `${cleanSiteUrl}/`,
    description: PUBLIC_ROUTES.home.description,
    creator: creatorNode,
  };

  const softwareAppSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: SITE_NAME,
    url: `${cleanSiteUrl}/`,
    image: ogImageUrl,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    description: PUBLIC_ROUTES.home.description,
    creator: creatorNode,
    featureList: [
      'Master Profile Vault with deterministic Fact IDs and human-in-the-loop approval',
      'PDF and text resume extraction with safe Merge or Replace import',
      'Two-pass anti-hallucination tailoring and independent claim-by-claim factual audit',
      'Weighted job description Match Score with matched and missing keyword breakdown',
      'Guaranteed 1-page selectable-text single-column ATS vector PDF export',
      'Private Google-authenticated Cloud Firestore storage and version history',
    ],
    offers: PAID_PLANS_AVAILABLE
      ? PLAN_TIER_ORDER.map((planId) => {
          const plan = DEFAULT_PLAN_CONFIGS[planId];
          return {
            '@type': 'Offer',
            name: plan.name,
            price: String(plan.monthlyPriceUsd),
            priceCurrency: 'USD',
            availability: 'https://schema.org/InStock',
            url: `${cleanSiteUrl}/pricing`,
          };
        })
      : {
          '@type': 'Offer',
          name: DEFAULT_PLAN_CONFIGS.free.name,
          price: '0',
          priceCurrency: 'USD',
          availability: 'https://schema.org/InStock',
          url: `${cleanSiteUrl}/pricing`,
          description: `${DEFAULT_PLAN_CONFIGS.free.monthlyAiLimit} tailored resumes per month with two-pass fact verification and 1-page ATS PDF export.`,
        },
  };

  const schemas: Record<string, unknown>[] = [];

  if (routeId === 'home') {
    schemas.push(websiteSchema, softwareAppSchema);
  } else if (
    routeId === 'ai-resume-tailoring' ||
    routeId === 'ats-resume-optimization' ||
    routeId === 'how-it-works' ||
    routeId === 'pricing'
  ) {
    schemas.push(softwareAppSchema);
  } else if (routeId === 'about') {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      url: canonicalUrl,
      name: meta.title,
      mainEntity: creatorNode,
    });
  }

  if (routeId === 'home' || routeId === 'faq') {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: FAQ_ITEMS.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    });
  }

  const guide = getGuideByRouteId(routeId);
  if (guide) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: guide.title,
      description: guide.description,
      image: ogImageUrl,
      datePublished: guide.publishedAt,
      dateModified: guide.updatedAt,
      mainEntityOfPage: canonicalUrl,
      author: creatorNode,
      publisher: {
        '@type': 'Person',
        name: CREATOR_NAME,
      },
    });
  }

  if (meta.breadcrumbs.length > 1) {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: meta.breadcrumbs.map((crumb, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: crumb.name,
        item: crumb.path === '/' ? `${cleanSiteUrl}/` : `${cleanSiteUrl}${crumb.path}`,
      })),
    });
  }

  return schemas;
}

function renderSharedCrawlerChrome(contentHtml: string): string {
  return [
    '<div class="seo-prerender-shell" style="max-width:920px;margin:0 auto;padding:32px 20px;font-family:system-ui,-apple-system,sans-serif;line-height:1.6;color:#0B0B0C">',
    '  <header style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #e4e4e7;padding-bottom:16px;margin-bottom:32px">',
    '    <a href="/" style="font-weight:700;font-size:18px;color:inherit;text-decoration:none">Gen1Resume</a>',
    '    <nav aria-label="Primary navigation" style="display:flex;gap:16px;font-size:14px">',
    '      <a href="/how-it-works">How it Works</a>',
    '      <a href="/ai-resume-tailoring">AI Tailoring</a>',
    '      <a href="/pricing">Pricing</a>',
    '      <a href="/guides">Guides</a>',
    '    </nav>',
    '  </header>',
    `  <main>${contentHtml}</main>`,
    '  <footer style="margin-top:48px;padding-top:20px;border-top:1px solid #e4e4e7;font-size:13px;color:#52525b">',
    `    <p><strong>${SITE_NAME}</strong> — Fact-verified AI resume tailoring built by ${CREATOR_NAME}.</p>`,
    '    <nav aria-label="Footer navigation" style="display:flex;flex-wrap:wrap;gap:14px;margin-top:10px">',
    '      <a href="/ai-resume-tailoring">AI Resume Tailoring</a>',
    '      <a href="/ats-resume-optimization">ATS Optimization</a>',
    '      <a href="/how-it-works">How It Works</a>',
    '      <a href="/pricing">Pricing</a>',
    '      <a href="/faq">FAQ</a>',
    '      <a href="/guides">Guides</a>',
    '      <a href="/about">About</a>',
    '      <a href="/privacy">Privacy Policy</a>',
    '      <a href="/terms">Terms of Service</a>',
    '    </nav>',
    `    <p style="margin-top:12px">Contact: <a href="mailto:${CREATOR_EMAIL}">${CREATOR_EMAIL}</a> · <a href="${CREATOR_LINKEDIN}">LinkedIn</a></p>`,
    '  </footer>',
    '</div>',
  ].join('\n');
}

export function buildPrerenderedBodyHtml(routeId: PublicRouteId | 'not-found'): string {
  if (routeId === 'not-found') {
    return renderSharedCrawlerChrome(
      [
        '<h1>Page not found</h1>',
        '<p>The page you requested does not exist on Gen1Resume. Explore our public pages below or return to the homepage.</p>',
        '<p><a href="/">Return to Gen1Resume Homepage</a></p>',
      ].join('\n')
    );
  }

  const meta: PublicRouteMeta = PUBLIC_ROUTES[routeId];
  const guide = getGuideByRouteId(routeId);

  if (guide) {
    const sectionsHtml = guide.sections
      .map((sec) => {
        const paras = sec.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n');
        const bullets = sec.bullets
          ? `<ul>${sec.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
          : '';
        return `<section><h2>${escapeHtml(sec.heading)}</h2>${paras}${bullets}</section>`;
      })
      .join('\n');

    return renderSharedCrawlerChrome(
      [
        `<article>`,
        `  <p>${escapeHtml(guide.category)} · ${escapeHtml(guide.readingTime)} · By ${escapeHtml(CREATOR_NAME)}</p>`,
        `  <h1>${escapeHtml(guide.title)}</h1>`,
        `  <p>${escapeHtml(guide.summary)}</p>`,
        sectionsHtml,
        `</article>`,
      ].join('\n')
    );
  }

  if (routeId === 'guides') {
    const listHtml = GUIDE_ARTICLES.map(
      (item) =>
        `<article><h2><a href="${escapeHtml(item.path)}">${escapeHtml(item.title)}</a></h2><p>${escapeHtml(item.summary)}</p></article>`
    ).join('\n');
    return renderSharedCrawlerChrome(
      `<h1>${escapeHtml(meta.h1)}</h1><p>${escapeHtml(meta.lead)}</p>${listHtml}`
    );
  }

  if (routeId === 'faq') {
    const faqsHtml = FAQ_ITEMS.map(
      (item) =>
        `<section><h2>${escapeHtml(item.question)}</h2><p>${escapeHtml(item.answer)}</p></section>`
    ).join('\n');
    return renderSharedCrawlerChrome(
      `<h1>${escapeHtml(meta.h1)}</h1><p>${escapeHtml(meta.lead)}</p>${faqsHtml}`
    );
  }

  const pricingHtml = PLAN_TIER_ORDER.map((planId) => {
    const plan = DEFAULT_PLAN_CONFIGS[planId];
    const availability =
      !PAID_PLANS_AVAILABLE && planId !== 'free' ? 'Coming soon' : 'Available now';
    return `<li><strong>${escapeHtml(plan.name)} — $${plan.monthlyPriceUsd}/month (${availability}):</strong> ${plan.monthlyAiLimit} tailored resumes/month, up to ${plan.maxSavedVersions} saved cloud versions. ${escapeHtml(plan.tagline)}</li>`;
  }).join('');

  if (routeId === 'pricing') {
    return renderSharedCrawlerChrome(
      [
        `<h1>${escapeHtml(meta.h1)}</h1>`,
        `<p>${escapeHtml(meta.lead)}</p>`,
        `<section><h2>Plans</h2><ul>${pricingHtml}</ul></section>`,
      ].join('\n')
    );
  }

  if (routeId === 'privacy') {
    return renderSharedCrawlerChrome(
      [
        `<h1>${escapeHtml(meta.h1)}</h1>`,
        `<p>${escapeHtml(meta.lead)}</p>`,
        '<h2>Information We Collect</h2><p>When you sign in with Google, Gen1Resume stores your Google display name, verified email address, profile photo URL, Master Profile Vault facts, and saved resume snapshots privately in Cloud Firestore.</p>',
        '<h2>How AI Tailoring Protects Your Privacy</h2><p>When tailoring a resume to a job description via Google Gemini, Gen1Resume sends only your explicitly approved career facts and the job description you paste. Private contact fields such as personal email addresses and phone numbers are excluded from AI tailoring payloads.</p>',
        '<h2>Backups & Data Deletion</h2><p>You can export a full JSON backup or permanently reset all workspace data at any time inside Settings, or contact arsal.temuri@gmail.com for assistance.</p>',
      ].join('\n')
    );
  }

  if (routeId === 'terms') {
    return renderSharedCrawlerChrome(
      [
        `<h1>${escapeHtml(meta.h1)}</h1>`,
        `<p>${escapeHtml(meta.lead)}</p>`,
        '<h2>Ownership of Your Content</h2><p>You retain full ownership of the career history, resume text, and exported documents you create in Gen1Resume.</p>',
        '<h2>User Review & Verification</h2><p>Gen1Resume provides two-pass claim verification to help prevent AI hallucinations, but you remain responsible for reviewing and approving every line of your resume before submitting it to employers.</p>',
        '<h2>Plans & Usage Limits</h2><p>The Starter plan provides 3 free tailored resumes per month. Pro and Enterprise plans are currently previewed as coming soon.</p>',
      ].join('\n')
    );
  }

  const faqPreviewHtml = FAQ_ITEMS.slice(0, 5)
    .map(
      (item) =>
        `<div><h3>${escapeHtml(item.question)}</h3><p>${escapeHtml(item.answer)}</p></div>`
    )
    .join('\n');

  return renderSharedCrawlerChrome(
    [
      `<section>`,
      `  <p>${escapeHtml(meta.eyebrow)}</p>`,
      `  <h1>${escapeHtml(meta.h1)}</h1>`,
      `  <p>${escapeHtml(meta.lead)}</p>`,
      `</section>`,
      `<section>`,
      `  <h2>Why Gen1Resume Exists</h2>`,
      `  <p>Generic one-size-fits-all resumes get overlooked, and unconstrained AI resume writers invent skills or metrics you cannot defend in interviews. Gen1Resume enforces a human-in-the-loop Master Profile Vault and two-pass factual verification so every tailored bullet stays truthful.</p>`,
      `</section>`,
      `<section>`,
      `  <h2>How Gen1Resume Works</h2>`,
      `  <ol>`,
      `    <li><strong>Build your Master Profile Vault once:</strong> Upload an existing PDF resume (up to 10 MB) or paste text to extract atomic career facts with deterministic Fact IDs, then approve only the facts you stand behind.</li>`,
      `    <li><strong>Paste any job description:</strong> Pass 1 tailors a 1-page resume strictly from approved Fact IDs and computes a transparent weighted Match Score with matched and missing keywords.</li>`,
      `    <li><strong>Verify every claim and export 1-page ATS PDF:</strong> Pass 2 independently audits every claim as Verified, Paraphrased, or Unsupported before you download a selectable-text single-column vector PDF.</li>`,
      `  </ol>`,
      `</section>`,
      `<section>`,
      `  <h2>Transparent Pricing</h2>`,
      `  <ul>${pricingHtml}</ul>`,
      `</section>`,
      `<section>`,
      `  <h2>Frequently Asked Questions</h2>`,
      faqPreviewHtml,
      `</section>`,
    ].join('\n')
  );
}

export interface RenderedSeoHtmlResult {
  statusCode: 200 | 404;
  html: string;
  isIndexable: boolean;
}

export function renderSeoHtmlDocument(params: {
  pathname: string;
  templateHtml: string;
  hostHeader?: string;
  siteUrl?: string;
}): RenderedSeoHtmlResult {
  const siteUrl = (params.siteUrl ?? getCanonicalSiteUrl()).replace(/\/+$/, '');
  const normalizedPath = normalizePathname(params.pathname);
  const routeKind = resolveRouteKind(normalizedPath);
  const previewHost = isPreviewOrStagingHost(params.hostHeader);

  let statusCode: 200 | 404 = 200;
  let title = PUBLIC_ROUTES.home.title;
  let description = PUBLIC_ROUTES.home.description;
  let canonicalUrl = `${siteUrl}/`;
  let ogType: 'website' | 'article' = 'website';
  let isIndexable = !previewHost;
  let jsonLdBlocks: Record<string, unknown>[] = [];
  let prerenderHtml = '';

  if (routeKind === 'app') {
    title = `Workspace | ${SITE_NAME}`;
    description = PUBLIC_ROUTES.home.description;
    canonicalUrl = `${siteUrl}/app`;
    isIndexable = false;
  } else if (routeKind === 'not-found') {
    statusCode = 404;
    title = `Page Not Found | ${SITE_NAME}`;
    description = 'The requested page could not be found on Gen1Resume.';
    canonicalUrl = `${siteUrl}${normalizedPath}`;
    isIndexable = false;
    prerenderHtml = buildPrerenderedBodyHtml('not-found');
  } else {
    const meta = PUBLIC_ROUTES[routeKind];
    title = meta.title;
    description = meta.description;
    canonicalUrl = meta.path === '/' ? `${siteUrl}/` : `${siteUrl}${meta.path}`;
    ogType = meta.articleSlug ? 'article' : 'website';
    jsonLdBlocks = buildRouteJsonLd(routeKind, siteUrl);
    prerenderHtml = buildPrerenderedBodyHtml(routeKind);
  }

  const ogImageUrl = `${siteUrl}${OG_IMAGE_PATH}`;
  const robotsMeta = isIndexable ? 'index, follow, max-image-preview:large' : 'noindex, nofollow';

  const headTags = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<meta name="robots" content="${robotsMeta}" />`,
    `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:type" content="${ogType}" />`,
    `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:image" content="${escapeHtml(ogImageUrl)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="Gen1Resume — Fact-Verified AI Resume Tailoring" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(ogImageUrl)}" />`,
    ...jsonLdBlocks.map(
      (schema) => `<script type="application/ld+json">${escapeJsonLd(schema)}</script>`
    ),
  ].join('\n    ');

  let html = params.templateHtml;
  const seoHeadPattern = /<!-- SEO_HEAD_START -->[\s\S]*?<!-- SEO_HEAD_END -->/;
  if (seoHeadPattern.test(html)) {
    html = html.replace(
      seoHeadPattern,
      `<!-- SEO_HEAD_START -->\n    ${headTags}\n    <!-- SEO_HEAD_END -->`
    );
  }

  if (prerenderHtml) {
    const noscriptPattern = /<!-- SEO_NOSCRIPT_START -->[\s\S]*?<!-- SEO_NOSCRIPT_END -->/;
    const wrapped = `<noscript>${prerenderHtml}</noscript>`;
    if (noscriptPattern.test(html)) {
      html = html.replace(
        noscriptPattern,
        `<!-- SEO_NOSCRIPT_START -->\n    ${wrapped}\n    <!-- SEO_NOSCRIPT_END -->`
      );
    } else {
      html = html.replace('<div id="root"></div>', `<div id="root"></div>\n    ${wrapped}`);
    }
  }

  return {
    statusCode,
    html,
    isIndexable,
  };
}
