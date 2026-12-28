import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(backendDir, '..');
const distDir = path.join(backendDir, 'dist');
const matrixMdPath = path.join(repoRoot, 'IMPORT_TEST_URLS.md');

function loadLocalEnv() {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), '..', '.env'),
    path.join(backendDir, '.env'),
    path.join(repoRoot, '.env'),
  ];

  const seen = new Set();
  for (const envPath of candidates) {
    if (seen.has(envPath)) continue;
    seen.add(envPath);
    if (!fs.existsSync(envPath)) continue;

    for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) continue;

      const key = line.slice(0, eqIndex).trim();
      let value = line.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  }
}

function stripMarkdown(value) {
  return String(value ?? '')
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .replace(/^\*(.*)\*$/, '$1')
    .trim();
}

function parseImportTestMatrix(mdContent) {
  const lines = mdContent.split(/\r?\n/);
  let currentSection = '';
  const cases = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('## ')) {
      currentSection = line.slice(3).trim();
      continue;
    }
    if (line.startsWith('### ')) {
      currentSection = line.slice(4).trim();
      continue;
    }
    if (!line.startsWith('|') || !line.endsWith('|')) {
      continue;
    }

    const cells = line
      .slice(1, -1)
      .split('|')
      .map((cell) => stripMarkdown(cell));

    // Skip header / alignment separator rows
    if (cells.length < 3) continue;
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
    const firstLower = cells[0].toLowerCase();
    if (
      firstLower === 'website' ||
      firstLower === 'website / typ' ||
      firstLower === 'matrix-#' ||
      firstLower === '#'
    ) {
      continue;
    }

    if (currentSection.startsWith('1.')) {
      const [site, dish, note, url] = cells;
      cases.push({
        id: `WEB-DE-${cases.filter((c) => c.category === 'WEB-DE').length + 1}`,
        category: 'WEB-DE',
        matrixRef: 'WEB-DE',
        label: `${site}: ${dish}`,
        note,
        url,
        expected: 'success',
      });
    } else if (currentSection.startsWith('2.')) {
      const [site, dish, note, url] = cells;
      cases.push({
        id: `WEB-EN-${cases.filter((c) => c.category === 'WEB-EN').length + 1}`,
        category: 'WEB-EN',
        matrixRef: 'WEB-EN',
        label: `${site}: ${dish}`,
        note,
        url,
        expected: 'success-us',
      });
    } else if (currentSection.startsWith('4.')) {
      const [siteType, expectedDesc, url] = cells;
      let expected = 'error-422';
      if (/\b403\b/.test(expectedDesc)) {
        expected = 'error-403';
      } else if (/\b402\b/.test(expectedDesc)) {
        expected = 'error-502';
      } else if (/\b422\b/.test(expectedDesc)) {
        expected = 'error-422';
      }
      cases.push({
        id: `WEB-NEG-${cases.filter((c) => c.category === 'WEB-NEG').length + 1}`,
        category: 'WEB-NEG',
        matrixRef: 'WEB-NEG',
        label: siteType,
        note: expectedDesc,
        url,
        expected,
      });
    } else if (
      currentSection.startsWith('A. YouTube') ||
      currentSection.startsWith('B. Instagram') ||
      currentSection.startsWith('C. TikTok')
    ) {
      const platform = currentSection.startsWith('A.')
        ? 'YouTube'
        : currentSection.startsWith('B.')
          ? 'Instagram'
          : 'TikTok';
      const [matrixRef, testCase, titleCreator, url] = cells;
      const isTodo = !/^https?:\/\//i.test(url);

      let expected = 'success';
      if (isTodo) {
        expected = 'skip';
      } else if (
        /\bS12\b/.test(matrixRef) &&
        /duplikat/i.test(`${testCase} ${titleCreator}`)
      ) {
        expected = 'error-409';
      } else if (/\bS16\b/.test(matrixRef)) {
        expected = 'error-502';
      } else if (/\bS14\b/.test(matrixRef)) {
        expected = 'error-422';
      } else if (/\bS13\b/.test(matrixRef) && /\bS05\b/.test(matrixRef)) {
        expected = 'success-or-422';
      } else if (/\bS13\b/.test(matrixRef)) {
        expected = 'error-422';
      }

      cases.push({
        id: `${platform.toUpperCase()}-${matrixRef.replace(/\s*\/\s*/g, '+')}-${cases.filter((c) => c.category === platform).length + 1}`,
        category: platform,
        matrixRef,
        label: `${platform} (${matrixRef}): ${titleCreator}`,
        note: testCase,
        url,
        expected,
        checkS15: /\bS15\b/.test(matrixRef),
        checkS12Redirect:
          /\bS12\b/.test(matrixRef) &&
          expected === 'success' &&
          /vm\.tiktok\.com|vt\.tiktok\.com|tiktok\.com\/t\//i.test(url),
        checkS08: /\bS08\b/.test(matrixRef),
      });
    }
  }

  return cases;
}

function getHttpStatusFromError(err) {
  if (!err || typeof err !== 'object') return null;
  if (typeof err.getStatus === 'function') {
    return err.getStatus();
  }
  if (typeof err.status === 'number') {
    return err.status;
  }
  if (err.response && typeof err.response.status === 'number') {
    return err.response.status;
  }
  return null;
}

function formatDuration(ms) {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function pad(str, width) {
  const s = String(str ?? '');
  if (s.length >= width) return s.slice(0, width - 1) + '…';
  return s + ' '.repeat(width - s.length);
}

async function main() {
  loadLocalEnv();

  if (!fs.existsSync(distDir)) {
    console.error(
      `FEHLER: Kompilierte Backend-Artefakte fehlen unter ${distDir}.\nBitte zuerst "cd backend && npm run build" ausführen.`,
    );
    process.exit(1);
  }

  if (!fs.existsSync(matrixMdPath)) {
    console.error(`FEHLER: IMPORT_TEST_URLS.md nicht gefunden unter ${matrixMdPath}.`);
    process.exit(1);
  }

  const args = process.argv.slice(2);
  const verbose = args.includes('--verbose');
  const filterArg = args.find((a) => a.startsWith('--filter='));
  const filterTerm = filterArg ? filterArg.slice('--filter='.length).toLowerCase() : '';

  const tmpUploadsDir = fs.mkdtempSync(
    path.join(os.tmpdir(), 'rezeptbuch-import-matrix-'),
  );
  const previousUploadsDir = process.env.UPLOADS_DIR;
  process.env.UPLOADS_DIR = tmpUploadsDir;

  const require = createRequire(import.meta.url);
  const { Logger } = require('@nestjs/common');
  if (!verbose) {
    Logger.overrideLogger(['error', 'warn']);
  }

  const { AiService } = require(path.join(distDir, 'ai', 'ai.service.js'));
  const { SocialMediaService } = require(
    path.join(distDir, 'import', 'social-media.service.js'),
  );
  const { ScraperService } = require(
    path.join(distDir, 'import', 'scraper.service.js'),
  );
  const { ImageStorageService } = require(
    path.join(distDir, 'import', 'image-storage.service.js'),
  );
  const { ImportService } = require(
    path.join(distDir, 'import', 'import.service.js'),
  );
  const { normalizeSourceUrl } = require(
    path.join(distDir, 'common', 'url-normalizer.js'),
  );

  // In-memory mocks (no PostgreSQL required)
  const settingsServiceMock = {
    async getSettings() {
      return {
        id: 1,
        unitSystem: 'METRIC',
        pantryStaples: [],
      };
    },
  };

  const importedRecipes = [];
  let nextRecipeId = 1;
  const recipesServiceMock = {
    async findDuplicateBySourceUrl(rawUrl) {
      const normalizedTarget = normalizeSourceUrl(rawUrl);
      if (!normalizedTarget) return null;
      for (const candidate of importedRecipes) {
        if (
          candidate.sourceUrl &&
          normalizeSourceUrl(candidate.sourceUrl) === normalizedTarget
        ) {
          return { id: candidate.id, title: candidate.title };
        }
      }
      return null;
    },
  };

  const aiService = new AiService();
  const socialMediaService = new SocialMediaService(aiService);
  const scraperService = new ScraperService(aiService, socialMediaService);
  const imageStorageService = new ImageStorageService();
  const importService = new ImportService(
    settingsServiceMock,
    scraperService,
    aiService,
    recipesServiceMock,
    imageStorageService,
  );

  // Spy on SocialMediaService.extractRecipe so we capture stageUsed without changing pipeline behavior
  const stageByUrl = new Map();
  const origExtractRecipe = socialMediaService.extractRecipe.bind(socialMediaService);
  socialMediaService.extractRecipe = async (url, signal, options) => {
    const res = await origExtractRecipe(url, signal, options);
    stageByUrl.set(url, res?.stageUsed ?? 'unknown');
    return res;
  };

  // Spy on ScraperService.scrapeFromUrl to capture resolved URL + website extraction mode
  const effectiveUrlByInput = new Map();
  const origScrapeFromUrl = scraperService.scrapeFromUrl.bind(scraperService);
  scraperService.scrapeFromUrl = async (effectiveUrl, signal) => {
    const result = await origScrapeFromUrl(effectiveUrl, signal);
    effectiveUrlByInput.set(effectiveUrl, result);
    return result;
  };

  const mdContent = fs.readFileSync(matrixMdPath, 'utf8');
  const parsedCases = parseImportTestMatrix(mdContent);
  const testCases = filterTerm
    ? parsedCases.filter((tc) =>
        `${tc.id} ${tc.category} ${tc.matrixRef} ${tc.label} ${tc.url}`
          .toLowerCase()
          .includes(filterTerm),
      )
    : parsedCases;

  console.log('=== Rezeptbuch Live Import-Matrix Verifikation ===');
  console.log(`Quelle:       ${matrixMdPath}`);
  console.log(`OpenAI Model: ${aiService.getModel()} (Key gesetzt: ${aiService.isConfigured() ? 'JA' : 'NEIN'})`);
  console.log(`YouTube API:  ${process.env.YOUTUBE_API_KEY?.trim() ? 'JA' : 'NEIN (yt-dlp/Fallback)'}`);
  console.log(`Apify Token:  ${process.env.APIFY_API_TOKEN?.trim() ? 'JA' : 'NEIN'}`);
  console.log(`Cookies File: ${process.env.YTDLP_COOKIES_FILE?.trim() || 'nicht gesetzt'}`);
  console.log(`Temp Uploads: ${tmpUploadsDir}`);
  console.log(`Testfälle:    ${testCases.length}\n`);

  const results = [];
  const PER_TEST_TIMEOUT_MS = 85_000;

  try {
    for (let i = 0; i < testCases.length; i += 1) {
      const tc = testCases[i];

      if (tc.expected === 'skip') {
        console.log(`[${i + 1}/${testCases.length}] SKIPPED ${tc.label} (${tc.url})`);
        results.push({
          ...tc,
          status: 'SKIPPED',
          stageUsed: '-',
          details: 'TODO-Platzhalter in IMPORT_TEST_URLS.md',
          durationMs: 0,
        });
        continue;
      }

      console.log(`[${i + 1}/${testCases.length}] RUN     ${tc.label} -> ${tc.url}`);
      const started = Date.now();
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), PER_TEST_TIMEOUT_MS);

      let status = 'FAIL';
      let stageUsed = '-';
      let details = '';

      try {
        const preview = await importService.importFromUrl(
          tc.url,
          'METRIC',
          ac.signal,
        );
        clearTimeout(timer);

        const resolvedStage =
          stageByUrl.get(preview.sourceUrl || tc.url) ||
          stageByUrl.get(tc.url) ||
          (preview.sourceType === 'WEB' ? 'web-jsonld/html' : '-');
        stageUsed = resolvedStage;

        if (tc.expected === 'success' || tc.expected === 'success-us' || tc.expected === 'success-or-422') {
          const ingCount = preview.ingredients?.length ?? 0;
          const stepCount = preview.instructions?.length ?? 0;

          if (ingCount < 1 || stepCount < 1) {
            status = 'FAIL';
            details = `Unvollständiges Rezept (${ingCount} Zutaten, ${stepCount} Schritte)`;
          } else {
            status = 'PASS';
            details = `200 OK | "${preview.title}" (${ingCount}Z/${stepCount}S)`;

            if (tc.expected === 'success-us' || tc.checkS08) {
              details += ` | unit:${preview.detectedUnitSystem}->${preview.appliedUnitSystem}${preview.convertedFromOriginal ? ' (konvertiert)' : ''}`;
            }

            if (tc.checkS15) {
              const imgUrl = preview.imageUrl || '';
              if (!imgUrl.startsWith('/api/uploads/')) {
                status = 'FAIL';
                details = `S15 fehlgeschlagen: imageUrl ist nicht persistent (${imgUrl || 'null'})`;
              } else {
                const fileName = path.basename(imgUrl);
                const savedPath = path.join(tmpUploadsDir, fileName);
                if (!fs.existsSync(savedPath) || fs.statSync(savedPath).size === 0) {
                  status = 'FAIL';
                  details = `S15 fehlgeschlagen: Datei fehlt/leer (${savedPath})`;
                } else {
                  const kb = Math.round(fs.statSync(savedPath).size / 1024);
                  details += ` | S15:${fileName} (${kb}KB)`;
                }
              }
            }

            importedRecipes.push({
              id: nextRecipeId++,
              title: preview.title,
              sourceUrl: preview.sourceUrl || tc.url,
            });
          }
        } else {
          status = 'FAIL';
          details = `Erwartet ${tc.expected}, erhielt aber 200 OK ("${preview.title}")`;
        }

        // Extra S12 check for resolved shortlink redirects (e.g. vm.tiktok.com)
        if (status === 'PASS' && tc.checkS12Redirect) {
          const dupStart = Date.now();
          try {
            await importService.importFromUrl(tc.url, 'METRIC');
            results.push({
              id: `${tc.id}-S12-DUP`,
              category: tc.category,
              matrixRef: 'S12',
              label: `${tc.category} (S12 Redirect-Dup): ${tc.url}`,
              url: tc.url,
              expected: 'error-409',
              status: 'FAIL',
              stageUsed: 'shortlink-resolve',
              details: 'Erwartete 409 Conflict nach Redirect-Auflösung, erhielt 200 OK',
              durationMs: Date.now() - dupStart,
            });
          } catch (dupErr) {
            const dupStatus = getHttpStatusFromError(dupErr);
            results.push({
              id: `${tc.id}-S12-DUP`,
              category: tc.category,
              matrixRef: 'S12',
              label: `${tc.category} (S12 Redirect-Dup): ${tc.url}`,
              url: tc.url,
              expected: 'error-409',
              status: dupStatus === 409 ? 'PASS' : 'FAIL',
              stageUsed: 'shortlink-resolve',
              details:
                dupStatus === 409
                  ? `409 Conflict (kanonisches Redirect-Duplikat erkannt)`
                  : `Erwartete 409, erhielt HTTP ${dupStatus ?? 'ERR'}: ${dupErr?.message}`,
              durationMs: Date.now() - dupStart,
            });
          }
        }
      } catch (err) {
        clearTimeout(timer);
        const httpStatus = getHttpStatusFromError(err);
        const message = err?.message || String(err);

        if (tc.expected === 'error-403') {
          if (httpStatus === 502 && /\b403\b/.test(message)) {
            status = 'PASS';
            details = `502 (Upstream HTTP 403 erkannt)`;
          } else {
            status = 'FAIL';
            details = `Erwartet HTTP 502 (403), erhielt ${httpStatus ?? 'ERR'}: ${message}`;
          }
        } else if (tc.expected === 'error-502') {
          if (httpStatus === 502) {
            status = 'PASS';
            details = `502 Bad Gateway`;
          } else {
            status = 'FAIL';
            details = `Erwartet HTTP 502, erhielt ${httpStatus ?? 'ERR'}: ${message}`;
          }
        } else if (tc.expected === 'error-422') {
          if (httpStatus === 422) {
            status = 'PASS';
            details = `422 Unprocessable Entity`;
          } else {
            status = 'FAIL';
            details = `Erwartet HTTP 422, erhielt ${httpStatus ?? 'ERR'}: ${message}`;
          }
        } else if (tc.expected === 'error-409') {
          if (httpStatus === 409) {
            status = 'PASS';
            details = `409 Conflict (Duplikat erkannt)`;
          } else {
            status = 'FAIL';
            details = `Erwartet HTTP 409, erhielt ${httpStatus ?? 'ERR'}: ${message}`;
          }
        } else if (tc.expected === 'success-or-422') {
          if (httpStatus === 422) {
            status = 'PASS';
            details = `422 (Grenzfall sauber ohne Halluzination abgewiesen)`;
          } else {
            status = 'FAIL';
            details = `Erwartet 200/422, erhielt ${httpStatus ?? 'ERR'}: ${message}`;
          }
        } else {
          status = 'FAIL';
          details = `HTTP ${httpStatus ?? 'ERR'}: ${message}`;
        }
      }

      if (
        status === 'FAIL' &&
        /\b(?:S03|S04)\b/.test(tc.matrixRef) &&
        !process.env.YOUTUBE_API_KEY?.trim() &&
        !process.env.YTDLP_COOKIES_FILE?.trim()
      ) {
        details += ' (Hinweis: YOUTUBE_API_KEY / YTDLP_COOKIES_FILE nicht in .env gesetzt)';
      }

      const durationMs = Date.now() - started;
      console.log(
        `        -> ${status} [${formatDuration(durationMs)}] (stage=${stageUsed}) ${details}`,
      );

      results.push({
        ...tc,
        status,
        stageUsed,
        details,
        durationMs,
      });
    }
  } finally {
    if (previousUploadsDir === undefined) {
      delete process.env.UPLOADS_DIR;
    } else {
      process.env.UPLOADS_DIR = previousUploadsDir;
    }
    fs.rmSync(tmpUploadsDir, { recursive: true, force: true });
  }

  // Print summary table
  console.log('\n=== ZUSAMMENFASSUNG IMPORT-MATRIX ===');
  const header = [
    pad('Status', 9),
    pad('Matrix', 12),
    pad('Stage', 16),
    pad('Zeit', 8),
    pad('Testfall', 42),
    'Ergebnis / Details',
  ].join(' | ');
  console.log(header);
  console.log('-'.repeat(130));

  for (const r of results) {
    console.log(
      [
        pad(r.status, 9),
        pad(r.matrixRef, 12),
        pad(r.stageUsed, 16),
        pad(formatDuration(r.durationMs), 8),
        pad(r.label, 42),
        r.details,
      ].join(' | '),
    );
  }

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;
  const skipped = results.filter((r) => r.status === 'SKIPPED').length;

  console.log('-'.repeat(130));
  console.log(
    `Gesamt: ${results.length} | PASS: ${passed} | FAIL: ${failed} | SKIPPED: ${skipped}`,
  );

  if (failed > 0) {
    console.error('\nFAILING SCENARIOS:');
    for (const f of results.filter((r) => r.status === 'FAIL')) {
      console.error(` - [${f.matrixRef}] ${f.label} (${f.url}): ${f.details}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Unerwarteter Fehler in verify-import-matrix.mjs:', err);
  process.exit(1);
});
