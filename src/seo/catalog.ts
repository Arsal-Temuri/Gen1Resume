import { DEFAULT_PLAN_CONFIGS, PAID_PLANS_AVAILABLE } from '../utils/rbac.ts';

export const DEFAULT_CANONICAL_SITE_URL = 'https://gen1resume.ai.studio';
export const SITE_NAME = 'Gen1Resume';
export const CREATOR_NAME = 'Arsal Temuri';
export const CREATOR_EMAIL = 'arsal.temuri@gmail.com';
export const CREATOR_LINKEDIN = 'https://www.linkedin.com/in/arsaltemuri/';
export const OG_IMAGE_PATH = '/og-image.jpg';
export const SEO_LAST_MODIFIED = '2026-12-12';

export type PublicRouteId =
  | 'home'
  | 'ai-resume-tailoring'
  | 'ats-resume-optimization'
  | 'how-it-works'
  | 'pricing'
  | 'faq'
  | 'about'
  | 'privacy'
  | 'terms'
  | 'guides'
  | 'guide-master-resume'
  | 'guide-ats-pdf'
  | 'guide-anti-hallucination';

export type ResolvedRouteKind = PublicRouteId | 'app' | 'not-found';

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export interface PublicRouteMeta {
  id: PublicRouteId;
  path: string;
  title: string;
  description: string;
  h1: string;
  eyebrow: string;
  lead: string;
  changefreq: 'weekly' | 'monthly';
  priority: string;
  breadcrumbs: readonly BreadcrumbItem[];
  articleSlug?: string;
}

export interface FaqItem {
  id: string;
  category: 'tailoring' | 'ats' | 'privacy' | 'plans';
  question: string;
  answer: string;
}

export interface GuideSection {
  heading: string;
  paragraphs: readonly string[];
  bullets?: readonly string[];
}

export interface GuideArticle {
  routeId: 'guide-master-resume' | 'guide-ats-pdf' | 'guide-anti-hallucination';
  slug: string;
  path: string;
  title: string;
  seoTitle: string;
  description: string;
  category: string;
  readingTime: string;
  publishedAt: string;
  updatedAt: string;
  summary: string;
  sections: readonly GuideSection[];
}

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'no-hallucination',
    category: 'tailoring',
    question: 'Does Gen1Resume invent skills or exaggerate my experience?',
    answer:
      'No. Gen1Resume uses a human-in-the-loop Master Profile Vault and a two-pass verification pipeline. Only career facts you explicitly approve can enter tailoring, and an independent Pass 2 audit checks every generated bullet against your approved facts and labels each claim Verified, Paraphrased, or Unsupported.',
  },
  {
    id: 'two-pass-audit',
    category: 'tailoring',
    question: 'How does the two-pass factual verification work?',
    answer:
      'In Pass 1, Gen1Resume selects and tailors content strictly from your approved Fact IDs to match the job description within a one-page budget. In Pass 2, an independent audit compares every generated claim back to your source Fact IDs and flags any ungrounded wording so you can edit or remove it before exporting.',
  },
  {
    id: 'ats-friendly',
    category: 'ats',
    question: 'Are Gen1Resume exported PDFs ATS-friendly?',
    answer:
      'Yes. Gen1Resume generates direct, single-column, selectable-text vector PDFs sized to fit cleanly on one US Letter page without relying on screenshots or multi-column tables that confuse applicant tracking systems. You can also export plain text and clean HTML.',
  },
  {
    id: 'match-score',
    category: 'ats',
    question: 'How does job description keyword matching work?',
    answer:
      'When you paste a job description in Tailoring Studio, Gen1Resume calculates a transparent weighted Match Score showing which requirements and skills are already backed by your approved experience and which keywords are missing—so you never resort to dishonest keyword stuffing.',
  },
  {
    id: 'free-starter-plan',
    category: 'plans',
    question: 'How many tailored resumes can I create for free?',
    answer: `The Starter plan is free ($0/month) and includes ${DEFAULT_PLAN_CONFIGS.free.monthlyAiLimit} tailored resumes per month, up to ${DEFAULT_PLAN_CONFIGS.free.maxSavedVersions} saved cloud versions, and 1-page ATS PDF, plain text, and HTML exports. Pro ($${DEFAULT_PLAN_CONFIGS.pro.monthlyPriceUsd}/month, ${DEFAULT_PLAN_CONFIGS.pro.monthlyAiLimit} resumes/month) and Enterprise ($${DEFAULT_PLAN_CONFIGS.enterprise.monthlyPriceUsd}/month, ${DEFAULT_PLAN_CONFIGS.enterprise.monthlyAiLimit} resumes/month) are ${PAID_PLANS_AVAILABLE ? 'also available' : 'currently listed as coming soon'}.`,
  },
  {
    id: 'privacy-pii',
    category: 'privacy',
    question: 'Is my resume data private, and is my phone number or email sent to AI?',
    answer:
      'Your Master Profile Vault and saved resume versions are stored privately under your verified Google account in Cloud Firestore. When tailoring a resume to a job description, Gen1Resume strips private contact details such as your personal email address and phone number from the AI tailoring payload.',
  },
  {
    id: 'formats-upload-export',
    category: 'ats',
    question: 'What resume file formats can I upload and download?',
    answer:
      'You can import your existing background by uploading a PDF resume (up to 10 MB) or pasting plain resume text, or by typing entries manually. On Starter you can export selectable 1-page ATS vector PDFs, plain text, clean HTML, and full JSON backups; native Word (.docx) export and side-by-side version comparison are part of upcoming Pro and Enterprise tiers.',
  },
  {
    id: 'vs-general-chatbots',
    category: 'tailoring',
    question: 'How is Gen1Resume different from pasting my resume into a general AI chatbot?',
    answer:
      'General chatbots rewrite freely in a chat window, often hallucinating metrics or breaking one-page formatting. Gen1Resume stores your approved facts with deterministic Fact IDs, cites the exact source fact behind every bullet, runs an independent verification pass, tracks application versions, and exports a clean 1-page vector PDF in one click.',
  },
] as const;

export const GUIDE_ARTICLES: readonly GuideArticle[] = [
  {
    routeId: 'guide-master-resume',
    slug: 'master-resume-method',
    path: '/guides/master-resume-method',
    title: 'The Master Resume Method: Store Your Career Facts Once and Tailor Faster',
    seoTitle: 'The Master Resume Method — Tailor Resumes Faster | Gen1Resume',
    description:
      'Learn how building one structured Master Resume of verified career facts lets you tailor honest, targeted 1-page resumes for every job in minutes.',
    category: 'Workflow Guide',
    readingTime: '5 min read',
    publishedAt: '2026-12-12',
    updatedAt: SEO_LAST_MODIFIED,
    summary:
      'Stop editing copies of old PDFs for every application. Maintaining a single structured Master Resume keeps your metrics accurate and cuts tailoring time dramatically.',
    sections: [
      {
        heading: 'Why editing your last PDF breaks down across multiple applications',
        paragraphs: [
          'Most job seekers keep a folder filled with files like Resume_Final_v4.pdf and Resume_Ops_Final2.pdf. Every time you delete a bullet to fit a new role onto one page, that real accomplishment disappears from the next application unless you remember to hunt through older files.',
          'Over a multi-week job search, small copy-paste mistakes accumulate—inconsistent dates, dropped metrics, and generic summaries that dilute your strongest relevant work.',
        ],
      },
      {
        heading: 'What belongs in a Master Resume Vault',
        paragraphs: [
          'A Master Resume is not meant to be sent directly to recruiters. It is your private, complete archive of every real accomplishment, project, tool, certification, and outcome you can confidently discuss in an interview.',
        ],
        bullets: [
          'Atomic experience bullets with clear scope, action, and real measurable outcomes.',
          'Technical or academic projects (especially valuable for students, fresh graduates, and software engineers).',
          'Exact skills, tools, frameworks, languages, and credentials you genuinely use.',
          'Verified education records, dates, titles, and locations kept consistent across every version.',
        ],
      },
      {
        heading: 'How to tailor from a Master Resume in minutes',
        paragraphs: [
          'Once your complete career history is organized into atomic facts, tailoring becomes a selection and framing exercise instead of rewriting from scratch. For each job description, you identify the highest-priority responsibilities, pull only the most relevant approved facts, and shape concise one-page bullets that mirror the employer’s terminology honestly.',
          'In Gen1Resume, every fact in your Master Profile Vault receives a deterministic Fact ID (such as EXP-1-B1 or PRJ-1-B2) and requires your explicit approval before it can ever be used in a tailored resume.',
        ],
      },
    ],
  },
  {
    routeId: 'guide-ats-pdf',
    slug: 'ats-resume-parsing-one-page-pdf',
    path: '/guides/ats-resume-parsing-one-page-pdf',
    title: 'How ATS Parsers Read Resumes (And Why Selectable 1-Column PDFs Work)',
    seoTitle: 'ATS Resume Parsing & 1-Page Vector PDF Guide | Gen1Resume',
    description:
      'Understand how Applicant Tracking Systems parse resume text, why multi-column templates fail, and how selectable single-column 1-page PDFs stay readable.',
    category: 'ATS Optimization',
    readingTime: '6 min read',
    publishedAt: '2026-12-12',
    updatedAt: SEO_LAST_MODIFIED,
    summary:
      'Applicant Tracking Systems do not "hate PDFs"—they struggle with flattened images, multi-column text boxes, and unreadable visual layouts. Here is what actually matters.',
    sections: [
      {
        heading: 'What Applicant Tracking Systems actually extract',
        paragraphs: [
          'An Applicant Tracking System (ATS) converts your uploaded file into structured text fields—contact header, job titles, employers, dates, education, and skills—so recruiters can search and review candidates efficiently.',
          'Problems happen when a document’s visual layout does not match its underlying reading order. Two-column sidebars, skill progress bars, embedded images, and text placed inside headers or footers frequently scramble sentences or drop contact details during extraction.',
        ],
      },
      {
        heading: 'Selectable vector PDF vs. image-based PDF vs. Word (.docx)',
        paragraphs: [
          'Modern ATS platforms parse clean, selectable-text PDFs reliably—provided the PDF contains real text glyphs in top-to-bottom reading order rather than a scanned or rasterized canvas screenshot.',
        ],
        bullets: [
          'Use a strict single-column layout with standard section headings (Summary, Experience, Projects, Education, Skills).',
          'Test selectability: if you can highlight and copy every line cleanly in order from top to bottom, an ATS parser can read it cleanly too.',
          'Avoid decorative icons, skill-rating stars, or floating sidebars that split related dates from job titles.',
          'Keep spacing and typography balanced so your entire resume fits comfortably on one US Letter page without microscopic font sizes.',
        ],
      },
      {
        heading: 'How Gen1Resume enforces ATS readability and 1-page fit',
        paragraphs: [
          'Gen1Resume measures your tailored content against one US Letter page before export and renders a direct, selectable-text single-column vector PDF (via jsPDF) instead of relying on inconsistent browser print dialogs. It also computes a weighted Match Score against the job description so you can see matched and missing keywords transparently.',
        ],
      },
    ],
  },
  {
    routeId: 'guide-anti-hallucination',
    slug: 'avoiding-ai-resume-hallucinations',
    path: '/guides/avoiding-ai-resume-hallucinations',
    title: 'How to Tailor Your Resume With AI Without Inventing Experience',
    seoTitle: 'Tailor Your Resume With AI Without Hallucinations | Gen1Resume',
    description:
      'See why generic AI resume tools fabricate metrics and skills—and how fact-approval and two-pass claim verification keep every resume bullet honest.',
    category: 'Fact Verification',
    readingTime: '5 min read',
    publishedAt: '2026-12-12',
    updatedAt: SEO_LAST_MODIFIED,
    summary:
      'An AI-tailored resume only helps if you can defend every single bullet in a live interview. Here is how to use AI for clarity and relevance without risking fabrication.',
    sections: [
      {
        heading: 'Why unconstrained AI prompts introduce risky resume claims',
        paragraphs: [
          'When you ask a general chatbot to "rewrite my resume to match this job description," the model optimizes for making your resume sound impressive relative to the posting. Without strict grounding rules, it often inserts missing tools from the job ad, rounds numbers upward, or turns a supporting role into leadership.',
          'Even if that resume gets past an initial screen, a single ungrounded tool or inflated number can derail a technical or behavioral interview within minutes.',
        ],
      },
      {
        heading: 'The four rules of honest AI resume tailoring',
        paragraphs: [
          'You can get the speed and clarity of AI tailoring without sacrificing integrity by enforcing clear guardrails:',
        ],
        bullets: [
          'Separate fact storage from generation: maintain an approved source list of what you actually did.',
          'Require explicit traceability: every tailored bullet should map back to a specific source fact.',
          'Audit output independently: check generated wording against the original facts before trusting it.',
          'Keep missing skills visible as gaps—never silently copy unowned job-description keywords into your Skills section.',
        ],
      },
      {
        heading: 'How Gen1Resume automates claim-by-claim auditing',
        paragraphs: [
          'Gen1Resume separates Pass 1 (tailoring strictly from your approved Fact IDs) from Pass 2 (an independent factual audit). Every claim in your tailored draft is classified as Verified, Paraphrased, or Unsupported with direct source Fact ID citations, and you can edit inline with full undo/redo before downloading your final PDF.',
        ],
      },
    ],
  },
] as const;

export const PUBLIC_ROUTES: Record<PublicRouteId, PublicRouteMeta> = {
  home: {
    id: 'home',
    path: '/',
    title: 'Gen1Resume — Fact-Verified AI Resume Tailoring',
    description:
      'Tailor an honest, ATS-friendly 1-page resume to any job description in minutes. Built around your verified career facts with two-pass claim auditing.',
    h1: 'The resume that gets you hired.',
    eyebrow: 'Fact-verified AI resume tailoring',
    lead: 'Write your experience once. Get a crisp, honest one-page ATS resume tailored to any job description in minutes—with every claim verified against your real work.',
    changefreq: 'weekly',
    priority: '1.0',
    breadcrumbs: [{ name: 'Home', path: '/' }],
  },
  'ai-resume-tailoring': {
    id: 'ai-resume-tailoring',
    path: '/ai-resume-tailoring',
    title: 'AI Resume Tailoring to Any Job Description | Gen1Resume',
    description:
      'Paste any job description and tailor your resume strictly from your approved career facts. Zero invented skills, instant match scoring, and 1-page PDF export.',
    h1: 'Tailor your resume to any job description—without AI guesswork.',
    eyebrow: 'AI Resume Tailoring',
    lead: 'Gen1Resume keeps your real career history in a private Master Profile Vault and tailors every line to the role you want, backed by deterministic Fact IDs and independent claim verification.',
    changefreq: 'weekly',
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'AI Resume Tailoring', path: '/ai-resume-tailoring' },
    ],
  },
  'ats-resume-optimization': {
    id: 'ats-resume-optimization',
    path: '/ats-resume-optimization',
    title: 'ATS Resume Optimization & Keyword Matching | Gen1Resume',
    description:
      'Optimize your resume for ATS screening with transparent job-description keyword matching, single-column layouts, and selectable-text 1-page vector PDFs.',
    h1: 'ATS resume optimization built for both parsers and hiring managers.',
    eyebrow: 'ATS Optimization',
    lead: 'Combine honest job-description keyword matching with guaranteed single-column, selectable-text one-page vector PDFs—no keyword stuffing and no broken layouts.',
    changefreq: 'weekly',
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'ATS Resume Optimization', path: '/ats-resume-optimization' },
    ],
  },
  'how-it-works': {
    id: 'how-it-works',
    path: '/how-it-works',
    title: 'How Gen1Resume Works — Two-Pass Verified Resume AI',
    description:
      'See how Gen1Resume extracts your career facts, enforces human approval, tailors to job descriptions, and audits every resume claim for factual accuracy.',
    h1: 'How Gen1Resume keeps every resume line 100% grounded.',
    eyebrow: 'How It Works',
    lead: 'Instead of letting AI improvise over an old PDF, Gen1Resume separates verified fact storage, grounded tailoring, and independent claim-by-claim auditing.',
    changefreq: 'monthly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'How It Works', path: '/how-it-works' },
    ],
  },
  pricing: {
    id: 'pricing',
    path: '/pricing',
    title: 'Gen1Resume Pricing — Free Starter & Upcoming Plans',
    description:
      'Start tailoring honest 1-page resumes free with Starter (3 resumes/month). Preview upcoming Pro ($9/mo, 40 resumes) and Enterprise ($29/mo, 200 resumes) plans.',
    h1: 'Simple pricing. Start free on Starter.',
    eyebrow: 'Pricing',
    lead: 'Everyone starts on the free Starter plan today with full two-pass fact verification and 1-page ATS PDF export. Pro and Enterprise tiers are on the roadmap and clearly labeled coming soon.',
    changefreq: 'monthly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Pricing', path: '/pricing' },
    ],
  },
  faq: {
    id: 'faq',
    path: '/faq',
    title: 'Gen1Resume FAQ — ATS, Fact Verification, Privacy & Plans',
    description:
      'Clear answers about Gen1Resume’s two-pass factual verification, ATS 1-page vector PDF exports, Google account privacy, and free Starter plan allowance.',
    h1: 'Frequently asked questions.',
    eyebrow: 'FAQ',
    lead: 'Straightforward answers on how Gen1Resume tailors resumes honestly, protects your privacy, and formats ATS-ready one-page PDFs.',
    changefreq: 'monthly',
    priority: '0.7',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'FAQ', path: '/faq' },
    ],
  },
  about: {
    id: 'about',
    path: '/about',
    title: 'About Gen1Resume — Built for Honest Job Applications',
    description:
      'Meet Arsal Temuri, the creator of Gen1Resume, learn why we built a fact-grounded AI resume tailoring tool, and find direct contact links.',
    h1: 'Built so you never have to choose between speed and honesty.',
    eyebrow: 'About & Contact',
    lead: 'Gen1Resume is an independent software product created by Arsal Temuri to help job seekers tailor crisp one-page resumes strictly from their verified real-world experience.',
    changefreq: 'monthly',
    priority: '0.6',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'About', path: '/about' },
    ],
  },
  privacy: {
    id: 'privacy',
    path: '/privacy',
    title: 'Privacy Policy | Gen1Resume',
    description:
      'How Gen1Resume handles Google Sign-In, private Cloud Firestore storage, AI tailoring requests without private contact PII, backups, and data deletion.',
    h1: 'Privacy Policy',
    eyebrow: 'Legal & Privacy',
    lead: 'Effective December 12, 2026. This policy explains clearly what data Gen1Resume stores, how AI requests work, and how you control or delete your information.',
    changefreq: 'monthly',
    priority: '0.4',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Privacy Policy', path: '/privacy' },
    ],
  },
  terms: {
    id: 'terms',
    path: '/terms',
    title: 'Terms of Service | Gen1Resume',
    description:
      'Terms governing use of Gen1Resume, ownership of your resume content, Starter plan allowances, user verification responsibilities, and acceptable use.',
    h1: 'Terms of Service',
    eyebrow: 'Legal',
    lead: 'Effective December 12, 2026. Plain-language terms for using Gen1Resume, operated independently by Arsal Temuri.',
    changefreq: 'monthly',
    priority: '0.4',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Terms of Service', path: '/terms' },
    ],
  },
  guides: {
    id: 'guides',
    path: '/guides',
    title: 'Resume Tailoring & ATS Optimization Guides | Gen1Resume',
    description:
      'Practical, fact-based guides on building a Master Resume, passing ATS PDF parsing, and tailoring resumes with AI without hallucinated experience.',
    h1: 'Resume engineering & ATS guides.',
    eyebrow: 'Educational Resources',
    lead: 'Original, practical playbooks on structuring your career facts, formatting readable one-page ATS resumes, and tailoring honestly for every application.',
    changefreq: 'weekly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Guides', path: '/guides' },
    ],
  },
  'guide-master-resume': {
    id: 'guide-master-resume',
    path: GUIDE_ARTICLES[0].path,
    title: GUIDE_ARTICLES[0].seoTitle,
    description: GUIDE_ARTICLES[0].description,
    h1: GUIDE_ARTICLES[0].title,
    eyebrow: GUIDE_ARTICLES[0].category,
    lead: GUIDE_ARTICLES[0].summary,
    changefreq: 'monthly',
    priority: '0.7',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Guides', path: '/guides' },
      { name: 'Master Resume Method', path: GUIDE_ARTICLES[0].path },
    ],
    articleSlug: GUIDE_ARTICLES[0].slug,
  },
  'guide-ats-pdf': {
    id: 'guide-ats-pdf',
    path: GUIDE_ARTICLES[1].path,
    title: GUIDE_ARTICLES[1].seoTitle,
    description: GUIDE_ARTICLES[1].description,
    h1: GUIDE_ARTICLES[1].title,
    eyebrow: GUIDE_ARTICLES[1].category,
    lead: GUIDE_ARTICLES[1].summary,
    changefreq: 'monthly',
    priority: '0.7',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Guides', path: '/guides' },
      { name: 'ATS Parsing & 1-Page PDFs', path: GUIDE_ARTICLES[1].path },
    ],
    articleSlug: GUIDE_ARTICLES[1].slug,
  },
  'guide-anti-hallucination': {
    id: 'guide-anti-hallucination',
    path: GUIDE_ARTICLES[2].path,
    title: GUIDE_ARTICLES[2].seoTitle,
    description: GUIDE_ARTICLES[2].description,
    h1: GUIDE_ARTICLES[2].title,
    eyebrow: GUIDE_ARTICLES[2].category,
    lead: GUIDE_ARTICLES[2].summary,
    changefreq: 'monthly',
    priority: '0.7',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Guides', path: '/guides' },
      { name: 'Avoiding AI Hallucinations', path: GUIDE_ARTICLES[2].path },
    ],
    articleSlug: GUIDE_ARTICLES[2].slug,
  },
};

export const PUBLIC_ROUTE_LIST: readonly PublicRouteMeta[] = Object.values(PUBLIC_ROUTES);

export function normalizePathname(rawPathname: string): string {
  const withoutQuery = rawPathname.split('?')[0]?.split('#')[0] ?? '/';
  const trimmed = withoutQuery.trim();
  if (!trimmed || trimmed === '/') return '/';
  const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeadingSlash.replace(/\/+$/, '') || '/';
}

export function resolveRouteKind(rawPathname: string): ResolvedRouteKind {
  const normalized = normalizePathname(rawPathname);
  if (normalized === '/app') return 'app';
  const match = PUBLIC_ROUTE_LIST.find((route) => route.path === normalized);
  return match ? match.id : 'not-found';
}

export function getGuideByRouteId(routeId: PublicRouteId): GuideArticle | null {
  return GUIDE_ARTICLES.find((article) => article.routeId === routeId) ?? null;
}
