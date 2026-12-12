import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLlmsTxt,
  buildRobotsTxt,
  buildRouteJsonLd,
  buildSitemapXml,
  getCanonicalSiteUrl,
  isPreviewOrStagingHost,
  renderSeoHtmlDocument,
} from './seo.ts';

const SAMPLE_TEMPLATE = `<!doctype html>
<html lang="en">
  <head>
    <!-- SEO_HEAD_START -->
    <title>Default</title>
    <!-- SEO_HEAD_END -->
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

test('getCanonicalSiteUrl falls back to https://gen1resume.ai.studio for localhost and preview hosts', () => {
  assert.equal(getCanonicalSiteUrl({}), 'https://gen1resume.ai.studio');
  assert.equal(
    getCanonicalSiteUrl({ APP_URL: 'http://localhost:3000' }),
    'https://gen1resume.ai.studio'
  );
  assert.equal(
    getCanonicalSiteUrl({ APP_URL: 'https://ais-dev-example.asia-east1.run.app' }),
    'https://gen1resume.ai.studio'
  );
  assert.equal(
    getCanonicalSiteUrl({ PUBLIC_SITE_URL: 'https://gen1resume.ai.studio/' }),
    'https://gen1resume.ai.studio'
  );
});

test('isPreviewOrStagingHost distinguishes preview hosts from production domain', () => {
  assert.equal(isPreviewOrStagingHost('localhost:3000'), true);
  assert.equal(isPreviewOrStagingHost('ais-pre-xyz.asia-east1.run.app'), true);
  assert.equal(isPreviewOrStagingHost('gen1resume.ai.studio'), false);
});

test('buildRobotsTxt allows search and AI search bots while blocking model-training bots and private paths', () => {
  const robots = buildRobotsTxt('https://gen1resume.ai.studio');

  // Allowed search & AI search crawlers
  for (const bot of ['Googlebot', 'Bingbot', 'OAI-SearchBot', 'PerplexityBot', 'Claude-SearchBot']) {
    assert.match(robots, new RegExp(`User-agent: ${bot}\\nAllow: /\\nDisallow: /api/\\nDisallow: /app`));
  }

  // Disallowed model-training crawlers
  for (const bot of ['GPTBot', 'Google-Extended', 'ClaudeBot', 'CCBot']) {
    assert.match(robots, new RegExp(`User-agent: ${bot}\\nDisallow: /`));
  }

  assert.match(robots, /Sitemap: https:\/\/gen1resume\.ai\.studio\/sitemap\.xml/);
});

test('buildSitemapXml emits valid public URLs and excludes private /app routes', () => {
  const xml = buildSitemapXml('https://gen1resume.ai.studio');
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<loc>https:\/\/gen1resume\.ai\.studio\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/gen1resume\.ai\.studio\/ai-resume-tailoring<\/loc>/);
  assert.match(xml, /<loc>https:\/\/gen1resume\.ai\.studio\/ats-resume-optimization<\/loc>/);
  assert.match(xml, /<loc>https:\/\/gen1resume\.ai\.studio\/guides\/master-resume-method<\/loc>/);
  assert.match(xml, /<loc>https:\/\/gen1resume\.ai\.studio\/privacy<\/loc>/);
  assert.doesNotMatch(xml, /\/app<\/loc>/);
  assert.doesNotMatch(xml, /\/api\//);
});

test('buildLlmsTxt accurately documents verified capabilities, pricing, and creator contact', () => {
  const llms = buildLlmsTxt('https://gen1resume.ai.studio');
  assert.match(llms, /# Gen1Resume/);
  assert.match(llms, /\*\*Starter \(\$0\/month — Available now\):\*\* 3 tailored resumes\/month/);
  assert.match(llms, /\*\*Pro \(\$9\/month — Coming soon/);
  assert.match(llms, /\*\*Enterprise \(\$29\/month — Coming soon/);
  assert.match(llms, /arsal\.temuri@gmail\.com/);
  assert.match(llms, /https:\/\/gen1resume\.ai\.studio\/how-it-works/);
});

test('buildRouteJsonLd generates accurate Schema.org markup without fabricated ratings', () => {
  const homeSchemas = buildRouteJsonLd('home', 'https://gen1resume.ai.studio');
  const types = homeSchemas.map((s) => s['@type']);
  assert.deepEqual(types, ['WebSite', 'SoftwareApplication', 'FAQPage']);

  const serialized = JSON.stringify(homeSchemas);
  assert.doesNotMatch(serialized, /aggregateRating/i);
  assert.match(serialized, /"price":"0"/);

  const guideSchemas = buildRouteJsonLd('guide-master-resume', 'https://gen1resume.ai.studio');
  const guideTypes = guideSchemas.map((s) => s['@type']);
  assert.deepEqual(guideTypes, ['Article', 'BreadcrumbList']);
});

test('renderSeoHtmlDocument injects route metadata, JSON-LD, prerendered HTML, and returns true 404s', () => {
  const home = renderSeoHtmlDocument({
    pathname: '/',
    templateHtml: SAMPLE_TEMPLATE,
    hostHeader: 'gen1resume.ai.studio',
    siteUrl: 'https://gen1resume.ai.studio',
  });
  assert.equal(home.statusCode, 200);
  assert.equal(home.isIndexable, true);
  assert.match(home.html, /<link rel="canonical" href="https:\/\/gen1resume\.ai\.studio\/" \/>/);
  assert.match(home.html, /<script type="application\/ld\+json">/);
  assert.match(home.html, /<div id="root"><\/div>/);
  assert.match(home.html, /<noscript>[\s\S]*The resume that gets you hired\.[\s\S]*Frequently Asked Questions[\s\S]*<\/noscript>/);

  const notFound = renderSeoHtmlDocument({
    pathname: '/this-page-does-not-exist',
    templateHtml: SAMPLE_TEMPLATE,
    hostHeader: 'gen1resume.ai.studio',
    siteUrl: 'https://gen1resume.ai.studio',
  });
  assert.equal(notFound.statusCode, 404);
  assert.equal(notFound.isIndexable, false);
  assert.match(notFound.html, /<meta name="robots" content="noindex, nofollow" \/>/);

  const appRoute = renderSeoHtmlDocument({
    pathname: '/app',
    templateHtml: SAMPLE_TEMPLATE,
    hostHeader: 'gen1resume.ai.studio',
    siteUrl: 'https://gen1resume.ai.studio',
  });
  assert.equal(appRoute.statusCode, 200);
  assert.equal(appRoute.isIndexable, false);
  assert.match(appRoute.html, /<meta name="robots" content="noindex, nofollow" \/>/);

  const stagingHome = renderSeoHtmlDocument({
    pathname: '/',
    templateHtml: SAMPLE_TEMPLATE,
    hostHeader: 'ais-pre-abc.asia-east1.run.app',
    siteUrl: 'https://gen1resume.ai.studio',
  });
  assert.equal(stagingHome.statusCode, 200);
  assert.equal(stagingHome.isIndexable, false);
  assert.match(stagingHome.html, /<meta name="robots" content="noindex, nofollow" \/>/);
});
