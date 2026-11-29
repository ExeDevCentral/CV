import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const vercelConfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));

test('HTML semantic landmarks and WCAG 2.2 AA accessibility fundamentals', () => {
  assert.match(html, /^<!DOCTYPE html>/i, 'Must start with HTML5 DOCTYPE');
  assert.match(html, /<a\s+href="#main-content"\s+class="skip-link"/, 'Must include skip-to-content link');
  assert.match(html, /<header\s+class="cv-header">/, 'Must have semantic <header>');
  assert.match(html, /<aside\s+class="sidebar"[^>]*aria-label=/, 'Must have labeled semantic <aside>');
  assert.match(html, /<main\s+class="main-content"\s+id="main-content"\s+tabindex="-1">/, 'Must have focusable semantic <main id="main-content">');
  assert.match(html, /<footer\s+class="cv-footer">/, 'Must have semantic <footer>');
  assert.match(html, /role="toolbar"[^>]*aria-label=/, 'Toolbar must expose role="toolbar" and aria-label');
  assert.match(html, /role="status"[^>]*aria-live="polite"/, 'Must have polite aria-live status toast region');

  // Accent swatches must be accessible buttons, not clickable divs
  assert.doesNotMatch(html, /<div[^>]*class="[^"]*accent-dot/, 'Accent controls must not be clickable <div> elements');
  assert.match(html, /<button[^>]*class="[^"]*accent-dot[^>]*aria-label=/, 'Accent controls must be labeled <button> elements');

  // Every target="_blank" link must include rel="noopener noreferrer"
  const blankLinks = [...html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/gi)];
  assert.ok(blankLinks.length > 0, 'Expected external target="_blank" links');
  for (const [tag] of blankLinks) {
    assert.match(tag, /rel="noopener noreferrer"/, `External link missing rel="noopener noreferrer": ${tag}`);
  }

  // CSS accessibility & print degradation
  assert.match(html, /:focus-visible/, 'CSS must style :focus-visible');
  assert.match(html, /@media\s*\(prefers-reduced-motion:\s*reduce\)/, 'CSS must respect prefers-reduced-motion');
  assert.match(html, /@media print[\s\S]*\.mobile-quick-nav[\s\S]*display:\s*none\s*!important/, 'Print stylesheet must hide mobile dock');
  assert.match(html, /@media print[\s\S]*\.focus-filter-bar[\s\S]*display:\s*none\s*!important/, 'Print stylesheet must hide focus filter bar');
});

test('SEO metadata, robots.txt, and sitemap.xml are complete and consistent', () => {
  const canonicalUrl = 'https://cv-xi-swart.vercel.app/';

  assert.match(html, /<title>[^<]*Exequiel Echevarr[ií]a[^<]*<\/title>/, 'Title must include Exequiel Echevarría');
  assert.match(html, /<meta\s+name="description"\s+content="[^"]{40,}"/, 'Meta description must be present and descriptive');
  assert.match(html, new RegExp(`<link\\s+rel="canonical"\\s+href="${canonicalUrl}"`), 'Canonical link must match production URL');
  assert.match(html, /<meta\s+property="og:title"\s+content="[^"]+"/, 'OpenGraph og:title required');
  assert.match(html, /<meta\s+property="og:description"\s+content="[^"]+"/, 'OpenGraph og:description required');
  assert.match(html, new RegExp(`<meta\\s+property="og:url"\\s+content="${canonicalUrl}"`), 'OpenGraph og:url required');
  assert.match(html, /<meta\s+property="og:image"\s+content="https:\/\/cv-xi-swart\.vercel\.app\/profile\.png"/, 'OpenGraph og:image required');
  assert.match(html, /<meta\s+name="twitter:card"\s+content="summary"/, 'Twitter card required');

  const robots = fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8');
  assert.match(robots, /User-agent:\s*\*/);
  assert.match(robots, /Sitemap:\s*https:\/\/cv-xi-swart\.vercel\.app\/sitemap\.xml/);

  const sitemap = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  assert.match(sitemap, /<loc>https:\/\/cv-xi-swart\.vercel\.app\/<\/loc>/);
  assert.match(sitemap, /Exequiel_Echevarria_CV_ES\.pdf/);
  assert.match(sitemap, /Exequiel_Echevarria_CV_EN\.pdf/);
});

test('JSON-LD structured data is valid and accurately describes Exequiel Echevarría', () => {
  const ldMatch = html.match(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch, 'JSON-LD script block must exist');

  const data = JSON.parse(ldMatch[1]);
  assert.equal(data['@context'], 'https://schema.org');
  assert.ok(Array.isArray(data['@graph']), 'JSON-LD must use @graph');

  const profilePage = data['@graph'].find((node) => node['@type'] === 'ProfilePage');
  const person = data['@graph'].find((node) => node['@type'] === 'Person');

  assert.ok(profilePage, 'ProfilePage node must exist');
  assert.equal(profilePage.url, 'https://cv-xi-swart.vercel.app/');

  assert.ok(person, 'Person node must exist');
  assert.equal(person.name, 'Exequiel Echevarría');
  assert.equal(person.worksFor?.name, 'ExePaginasWeb');
  assert.equal(person.worksFor?.foundingDate, '2025');
  assert.ok(person.sameAs.includes('https://github.com/ExeDevCentral'));
  assert.ok(person.sameAs.includes('https://www.linkedin.com/in/exequiel-echevarria/'));
});

test('vercel.json configures required security headers and PDF headers', () => {
  assert.ok(Array.isArray(vercelConfig.headers), 'vercel.json must define headers array');

  const globalRule = vercelConfig.headers.find((rule) => rule.source === '/(.*)');
  assert.ok(globalRule, 'Global /(.*) header rule must exist');

  const headerMap = new Map(globalRule.headers.map((h) => [h.key, h.value]));
  for (const required of [
    'Strict-Transport-Security',
    'X-Content-Type-Options',
    'X-Frame-Options',
    'Referrer-Policy',
    'Permissions-Policy',
  ]) {
    assert.ok(headerMap.has(required), `Missing required security header: ${required}`);
  }

  const pdfRule = vercelConfig.headers.find((rule) => rule.source === '/(.*).pdf');
  assert.ok(pdfRule, 'PDF header rule must be preserved');
  assert.ok(
    pdfRule.headers.some((h) => h.key === 'Content-Type' && h.value === 'application/pdf'),
    'PDF Content-Type header must remain application/pdf'
  );
});

test('all local asset and PDF references in index.html exist on disk', () => {
  const attrMatches = [...html.matchAll(/\b(?:href|src)="([^"]+)"/g)];
  const localRefs = attrMatches
    .map((m) => m[1])
    .filter((ref) => {
      if (!ref) return false;
      if (/^(https?:|mailto:|tel:|#|\/_vercel\/|data:)/i.test(ref)) return false;
      return true;
    });

  assert.ok(localRefs.length >= 3, 'Expected local references (profile.png + PDFs)');
  for (const ref of localRefs) {
    const cleanRef = ref.split(/[?#]/)[0].replace(/^\//, '');
    const resolved = path.join(ROOT, cleanRef);
    assert.ok(fs.existsSync(resolved), `Broken local asset/PDF link in index.html: ${ref}`);
  }
});

test('inline interactive JavaScript parses with zero syntax errors and preserves PDF hooks', () => {
  const scriptMatches = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .filter(([full]) => !/application\/ld\+json|src=/i.test(full));

  assert.equal(scriptMatches.length, 1, 'Expected single inline interactive <script>');
  const code = scriptMatches[0][1];

  assert.doesNotThrow(() => new Function(code), 'Inline JS must parse cleanly');
  assert.match(code, /function\s+setLanguage\s*\(/, 'generate_pdf.js depends on global setLanguage()');
  assert.match(code, /function\s+copyEmail\s*\(/, 'copyEmail() helper must exist');
  assert.match(code, /function\s+setFocusFilter\s*\(/, 'setFocusFilter() helper must exist');
});
