import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const ADMIN_RESET_KEY = process.env.ADMIN_RESET_KEY || 'eval-reset-2026';
const SCREENSHOT_DIR = process.env.CAPTURE_FIGMA_AUDIT_DIR || '';

// Minimal valid 1x1 transparent PNG buffer for upload error testing
const ONE_BY_ONE_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

async function resetDatabase(request) {
  const res = await request.post('/api/admin/reset', {
    headers: { 'x-admin-key': ADMIN_RESET_KEY },
  });
  expect(res.ok(), `Admin reset failed with status ${res.status()}`).toBeTruthy();
  const data = await res.json();
  expect(data.reset).toBe(true);
  expect(data.recipesCount).toBe(6);
  expect(data.unitSystem).toBe('METRIC');
  if (Array.isArray(data.pantryStaples)) {
    expect(data.pantryStaples).toHaveLength(6);
  }
}

async function assertAllRecipeImagesLoaded(page) {
  const images = page.locator('section[aria-label="Rezeptsammlung"] img');
  const count = await images.count();
  for (let i = 0; i < count; i++) {
    const img = images.nth(i);
    await img.scrollIntoViewIfNeeded();
    await expect
      .poll(
        async () =>
          img.evaluate((el) => ({
            src: el.getAttribute('src'),
            complete: el.complete,
            naturalWidth: el.naturalWidth,
          })),
        { message: `Image #${i} failed to load` },
      )
      .toMatchObject({ complete: true });
    const nw = await img.evaluate((el) => el.naturalWidth);
    expect(nw).toBeGreaterThan(0);
  }
}

async function assertAccessibility(page, routeLabel) {
  const issues = await page.evaluate(() => {
    const problems = [];

    // 1. Check that no non-semantic clickable div/span exists
    const nonSemantic = document.querySelectorAll(
      'div[onclick], span[onclick], div[role="button"], span[role="button"], div[role="link"], span[role="link"]',
    );
    nonSemantic.forEach((el) => {
      problems.push(
        `Non-semantic interactive element <${el.tagName.toLowerCase()}>: "${(el.textContent || '').trim().slice(0, 40)}"`,
      );
    });

    // 2. Check all buttons, links, and inputs have accessible labels/text
    const controls = document.querySelectorAll('button, a, input, textarea, select');
    controls.forEach((el) => {
      const tag = el.tagName.toLowerCase();
      const ariaLabel = (el.getAttribute('aria-label') || '').trim();
      const ariaLabelledBy = el.getAttribute('aria-labelledby');
      let labelledByText = '';
      if (ariaLabelledBy) {
        const ref = document.getElementById(ariaLabelledBy);
        labelledByText = (ref?.textContent || '').trim();
      }
      const title = (el.getAttribute('title') || '').trim();
      const text = (el.textContent || '').trim();
      const id = el.getAttribute('id');
      let labelText = '';
      if (id) {
        const explicitLabel = document.querySelector(`label[for="${CSS.escape(id)}"]`);
        labelText = (explicitLabel?.textContent || '').trim();
      }
      if (!labelText) {
        const parentLabel = el.closest('label');
        labelText = (parentLabel?.textContent || '').trim();
      }

      const hasAccessibleName = Boolean(
        ariaLabel || labelledByText || labelText || text || title,
      );
      if (!hasAccessibleName) {
        problems.push(`Control <${tag}> without readable text or aria-label (class="${el.className}")`);
      }
    });

    // 3. Check mobile viewport has no horizontal overflow
    const overflow = document.documentElement.scrollWidth > window.innerWidth + 2;
    if (overflow) {
      problems.push(
        `Horizontal overflow detected: scrollWidth=${document.documentElement.scrollWidth} > innerWidth=${window.innerWidth}`,
      );
    }

    return problems;
  });

  expect(issues, `Accessibility issues on ${routeLabel}:\n${issues.join('\n')}`).toEqual([]);
}

async function assertNoOutOfScopeElements(page, routeLabel, { isDetailRoute = false } = {}) {
  const violations = await page.evaluate(
    ({ detail }) => {
      const found = [];
      const bodyText = document.body?.innerText || '';

      const forbiddenTextPatterns = [
        { name: 'Filter-Leiste / Kategorien / Zeitfilter', re: /\b(Kategorien|Ernährungsform|Zeitfilter|Filter zurücksetzen)\b/i },
        { name: 'Wochenplan / Kalender', re: /\b(Wochenplan|Mehrtagsplaner|Essensplan|Kalender)\b/i },
        { name: 'Audio-/Sprach-Import / Sprachsteuerung', re: /\b(Audio-Import|Sprachsteuerung|Mikrofon|Vorlesen|Whisper)\b/i },
        { name: 'Rezept-Teilen', re: /\bRezept teilen\b/i },
        { name: 'Schriftgröße / Zoom', re: /\b(Schriftgröße|Zoom-Schalter|Schrift vergrößern)\b/i },
        { name: 'Supermarkt-Offline-Banner', re: /\b(Offline-Modus|Supermarkt-Modus|Keine Internetverbindung)\b/i },
        { name: 'Login / Account', re: /\b(Anmelden|Registrieren|Login|Passwort|Mein Konto|Account|Konto)\b/i },
        { name: 'Kalorien / Nährwerte', re: /\b(kcal|Kalorien|Nährwerte)\b/i },
        { name: 'Rezept des Tages', re: /Rezept des Tages/i },
        { name: 'Bewertungssterne / Community-Feeds', re: /\b(Bewertungen|Community-Feed|Sterne vergeben)\b/i },
      ];

      for (const { name, re } of forbiddenTextPatterns) {
        if (re.test(bodyText)) {
          found.push(`Forbidden text (${name}) matched on page`);
        }
      }

      // Check aria-labels / buttons specifically for share or filter or zoom
      const interactiveEls = Array.from(document.querySelectorAll('button, a, input'));
      for (const el of interactiveEls) {
        const label = `${el.textContent || ''} ${el.getAttribute('aria-label') || ''}`.trim();
        if (/rezept teilen|\bteilen\b/i.test(label) && !/einkaufsliste|teilen-menü/i.test(label)) {
          found.push(`Forbidden share button/link found: "${label}"`);
        }
        if (/^(A\+|A-|Zoom)$/i.test(label)) {
          found.push(`Forbidden zoom button found: "${label}"`);
        }
        if (detail && /kochmodus/i.test(label)) {
          found.push(`Forbidden separate Kochmodus button on detail page: "${label}"`);
        }
        if (detail && /(metrisch|us-einheiten|einheiten umrechnen)/i.test(label)) {
          found.push(`Forbidden unit switcher on detail page: "${label}"`);
        }
      }

      return found;
    },
    { detail: isDetailRoute },
  );

  expect(violations, `Out-of-scope violations on ${routeLabel}:\n${violations.join('\n')}`).toEqual([]);
}

async function longPressTile(page, tileLocator, durationMs = 520) {
  await tileLocator.scrollIntoViewIfNeeded();
  const box = await tileLocator.boundingBox();
  expect(box, 'Tile bounding box missing for long press').not.toBeNull();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(durationMs);
  await page.mouse.up();
}

test.describe.serial('Rezeptbuch Prototyp — Gate 1 E2E (390x844)', () => {
  test.beforeEach(async ({ request }) => {
    await resetDatabase(request);
  });

  test('K1, K2, K8, Ticket 01: Sammlung (A-Z Default, A-Z-Leiste <15 versteckt / >=15 sichtbar + Scrubbing + Scroll-Spy, Sortieren-Sheet, Suche & Was hast du da? -> Trefferliste)', async ({
    page,
    request,
  }) => {
    await page.goto('/');

    const cards = page.locator('section[aria-label="Rezeptsammlung"] a[href^="/rezept/"]');
    await expect(cards).toHaveCount(6);
    await expect(page.getByText('6 Rezepte')).toBeVisible();

    // Default A-Z alphabetical order
    const titlesAZ = await page.locator('section[aria-label="Rezeptsammlung"] h2').allInnerTexts();
    expect(titlesAZ).toEqual([
      'Cremige Tomaten-Pasta',
      'Fluffige Pfannkuchen',
      'Gemüse-Omelett / Bauernpfanne',
      'Ofengemüse mit Feta',
      'Rotes Linsencurry',
      'Schnelle Gemüse-Nudelpfanne',
    ]);

    // All 6 recipe images must load cleanly
    await assertAllRecipeImagesLoaded(page);

    // Ticket 01: A-Z index bar is hidden when < 15 recipes
    const alphaNav = page.getByRole('navigation', { name: 'Alphabetische Schnellnavigation' });
    await expect(alphaNav).toHaveCount(0);

    // Sortieren sheet -> Dauer (schnellste zuerst)
    await page.getByRole('button', { name: 'Sortierung wählen' }).click();
    const sortDialog = page.getByRole('dialog', { name: 'Sortieren nach' });
    await expect(sortDialog).toBeVisible();
    await sortDialog.getByRole('radio', { name: /Dauer \(schnellste zuerst\)/i }).click();
    await expect(sortDialog).toBeHidden();
    await expect(alphaNav).toHaveCount(0);

    const titlesByDuration = await page
      .locator('section[aria-label="Rezeptsammlung"] h2')
      .allInnerTexts();
    // 15 Min. recipes come before 35 Min. (Ofengemüse mit Feta)
    expect(titlesByDuration.indexOf('Fluffige Pfannkuchen')).toBeLessThan(
      titlesByDuration.indexOf('Ofengemüse mit Feta'),
    );
    expect(titlesByDuration[titlesByDuration.length - 1]).toBe('Ofengemüse mit Feta');

    // Switch back to A-Z (still < 15 recipes -> A-Z bar stays hidden)
    await page.getByRole('button', { name: 'Sortierung wählen' }).click();
    await page.getByRole('radio', { name: /Alphabetisch \(A–Z\)/i }).click();
    await expect(alphaNav).toHaveCount(0);

    // Title search: "Curry"
    const searchInput = page.getByRole('searchbox', { name: /Nach Gericht oder Zutaten suchen/i });
    await searchInput.fill('Curry');
    await expect(cards).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Rotes Linsencurry' })).toBeVisible();
    await expect(alphaNav).toHaveCount(0);

    // Multi-ingredient search: "Tomaten, Zwiebel"
    await searchInput.fill('Tomaten, Zwiebel');
    await expect(cards).toHaveCount(2);
    await expect(page.getByRole('heading', { name: 'Cremige Tomaten-Pasta' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Rotes Linsencurry' })).toBeVisible();

    // Plural search: "Zwiebeln" -> matches normalized "zwiebel" across 3 recipes
    await searchInput.fill('Zwiebeln');
    await expect(cards).toHaveCount(3);
    await expect(page.getByRole('heading', { name: 'Gemüse-Omelett / Bauernpfanne' })).toBeVisible();

    // Reset search
    await page.getByRole('button', { name: 'Suche zurücksetzen' }).click();
    await expect(cards).toHaveCount(6);
    await expect(alphaNav).toHaveCount(0);

    // "Was hast du da?" sheet -> select Tomaten + Zwiebel -> Trefferliste
    await page.getByRole('button', { name: 'Was hast du da? Zutaten auswählen' }).click();
    const pantryDialog = page.getByRole('dialog', { name: 'Was hast du da?' });
    await expect(pantryDialog).toBeVisible();

    const sheetSearch = pantryDialog.getByRole('searchbox', { name: 'Zutat suchen' });
    await sheetSearch.fill('Tomaten');
    await pantryDialog.getByRole('button', { name: /^Tomaten\b/i }).first().click();

    await sheetSearch.fill('Zwiebel');
    await pantryDialog.getByRole('button', { name: /^Zwiebel\b/i }).first().click();

    const showMatchesBtn = pantryDialog.getByRole('button', { name: /2 Rezepte anzeigen/i });
    await expect(showMatchesBtn).toBeVisible();
    await showMatchesBtn.click();
    await expect(pantryDialog).toBeHidden();

    // Trefferliste view (Ticket 02: filter chips above grid, 0 redundant ingredient badges inside cards)
    await expect(page.getByText('2 Treffer')).toBeVisible();
    await expect(alphaNav).toHaveCount(0);
    const tomatenChip = page.getByRole('button', { name: 'Tomaten entfernen' });
    const zwiebelChip = page.getByRole('button', { name: 'Zwiebel entfernen' });
    await expect(tomatenChip).toBeVisible();
    await expect(zwiebelChip).toBeVisible();
    const chipBox = await tomatenChip.boundingBox();
    const gridBox = await page.locator('section[aria-label="Rezeptsammlung"]').boundingBox();
    expect(chipBox).not.toBeNull();
    expect(gridBox).not.toBeNull();
    expect(chipBox.y + chipBox.height).toBeLessThanOrEqual(gridBox.y + 1);
    await expect(cards).toHaveCount(2);
    await expect(page.locator('section[aria-label="Rezeptsammlung"]').getByText('Tomaten, Zwiebel')).toHaveCount(0);

    // Leeren clears Trefferliste back to 6 recipes
    await page.getByRole('button', { name: 'Leeren', exact: true }).click();
    await expect(cards).toHaveCount(6);
    await expect(page.getByText('6 Rezepte')).toBeVisible();
    await expect(alphaNav).toHaveCount(0);

    // Ticket V3-05: Ingredient pill uses exact-word matching ("Milch" -> 1 Treffer: Pfannkuchen, NOT Linsencurry with Kokosmilch),
    // while free-text search stays tolerant ("Milch" -> 2 Treffer)
    await page.getByRole('button', { name: 'Was hast du da? Zutaten auswählen' }).click();
    await expect(pantryDialog).toBeVisible();
    await sheetSearch.fill('Milch');
    await pantryDialog.getByRole('button', { name: /^Milch\b/i }).first().click();
    const showMilchBtn = pantryDialog.getByRole('button', { name: /1 Rezept anzeigen/i });
    await expect(showMilchBtn).toBeVisible();
    await showMilchBtn.click();
    await expect(pantryDialog).toBeHidden();
    await expect(page.getByText('1 Treffer')).toBeVisible();
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('Fluffige Pfannkuchen');
    await expect(page.locator('section[aria-label="Rezeptsammlung"]')).not.toContainText('Rotes Linsencurry');

    await page.getByRole('button', { name: 'Leeren', exact: true }).click();
    await expect(cards).toHaveCount(6);

    await searchInput.fill('Milch');
    await expect(page.getByText('2 Treffer')).toBeVisible();
    await expect(cards).toHaveCount(2);
    await page.getByRole('button', { name: 'Suche zurücksetzen' }).click();
    await expect(cards).toHaveCount(6);

    // Ticket 01: With >= 15 recipes, A-Z index bar appears, supports click + pointer scrub + scroll-spy without BottomNav overlap
    const extraTitles = [
      'Apfelstrudel',
      'Bananenbrot',
      'Dinkelbrot',
      'Erdbeerkuchen',
      'Kartoffelsuppe',
      'Lasagne',
      'Minestrone',
      'Pizzateig',
      'Zucchinipuffer',
    ];
    for (const title of extraTitles) {
      const createRes = await request.post('/api/recipes', {
        data: {
          title,
          servings: 2,
          prepTimeMinutes: 10,
          cookTimeMinutes: 20,
          ingredients: [{ name: 'Salz', amount: 1, unit: 'Prise', stepNumber: 1, orderIndex: 0 }],
          instructions: [{ stepNumber: 1, text: 'Zubereiten.' }],
        },
      });
      expect(createRes.ok()).toBeTruthy();
    }

    await page.reload();
    await expect(cards).toHaveCount(15);
    await expect(page.getByText('15 Rezepte')).toBeVisible();
    await expect(alphaNav).toBeVisible();

    // No BottomNav overlap
    const navBox = await alphaNav.boundingBox();
    const bottomNavBox = await page.locator('nav[aria-label="Hauptnavigation"]').boundingBox();
    expect(navBox).not.toBeNull();
    expect(bottomNavBox).not.toBeNull();
    expect(navBox.y + navBox.height).toBeLessThanOrEqual(bottomNavBox.y);

    // Discrete click on letter Z jumps to Zucchinipuffer
    await alphaNav.getByRole('button', { name: 'Zu Buchstabe Z springen' }).click();
    await expect(page.getByRole('heading', { name: 'Zucchinipuffer' })).toBeInViewport();

    // Pointer drag scrubbing shows floating bubble and updates position, then hides bubble on release
    const scrubStartX = navBox.x + navBox.width / 2;
    const scrubStartY = navBox.y + 12;
    const scrubEndY = navBox.y + navBox.height * 0.65;
    await page.mouse.move(scrubStartX, scrubStartY);
    await page.mouse.down();
    await page.mouse.move(scrubStartX, scrubEndY, { steps: 10 });
    const scrubBubble = alphaNav.locator('div[aria-hidden="true"]');
    await expect(scrubBubble).toBeVisible();
    await expect(scrubBubble).toHaveText(/^[A-Z]$/);
    await page.mouse.up();
    await expect(scrubBubble).toHaveCount(0);

    // Scroll-spy updates active letter when scrolling back to top (A -> Apfelstrudel)
    await page.waitForTimeout(420);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(alphaNav.getByRole('button', { name: 'Zu Buchstabe A springen' })).toHaveClass(/bg-accent/);

    // Non-AZ sort and search hide A-Z bar even when >= 15 recipes
    await page.getByRole('button', { name: 'Sortierung wählen' }).click();
    await page.getByRole('radio', { name: /Dauer \(schnellste zuerst\)/i }).click();
    await expect(alphaNav).toHaveCount(0);
    await page.getByRole('button', { name: 'Sortierung wählen' }).click();
    await page.getByRole('radio', { name: /Alphabetisch \(A–Z\)/i }).click();
    await expect(alphaNav).toBeVisible();

    await searchInput.fill('Apfel');
    await expect(alphaNav).toHaveCount(0);
    await page.getByRole('button', { name: 'Suche zurücksetzen' }).click();
    await expect(alphaNav).toBeVisible();

    await assertAccessibility(page, 'Sammlung mit >= 15 Rezepten');
    await assertNoOutOfScopeElements(page, 'Sammlung mit >= 15 Rezepten');
  });

  test('K3, K4, K7, K13: Import (ohne Tabs/Demo-Buttons/Vorschau, Direkt-Speichern, Kopierter Link erkannt, Abbrechen & 503 Fehler)', async ({
    page,
    request,
  }) => {
    // 1. Standard /import: no tabs, no manual entry, no demo buttons, no Import-Vorschau
    await page.goto('/import');
    await expect(page.getByRole('heading', { name: 'Rezept importieren' })).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(0);
    await expect(page.getByText(/Import-Vorschau/i)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /American Chocolate Chip Pancakes|Manuell/i })).toHaveCount(0);

    // Import demo://us-pancakes via backup URL input -> automatic Metric conversion & direct jump to /rezept/:id
    await page.getByLabel('Rezept-Link eingeben').fill('demo://us-pancakes');
    await page.getByRole('button', { name: 'Link importieren', exact: true }).click();

    await expect(page).toHaveURL(/\/rezept\/\d+/);
    await expect(page.getByRole('heading', { name: 'American Chocolate Chip Pancakes' })).toBeVisible();
    const ingredientsSec = page.locator('section[aria-label="Zutaten"]');
    await expect(ingredientsSec.getByText('180 g', { exact: true })).toBeVisible();
    await expect(ingredientsSec.getByText('300 ml', { exact: true })).toBeVisible();
    await expect(ingredientsSec.getByText('2 EL', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/191 °C/)).toBeVisible();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'American Chocolate Chip Pancakes' })).toBeVisible();
    await expect(ingredientsSec.getByText('180 g', { exact: true })).toBeVisible();

    // 2. Ticket 06: PWA Share Target ?url=demo://social-lemon-pasta triggers immediate auto-import -> direct jump to /rezept/:id
    await page.goto('/import?url=demo%3A%2F%2Fsocial-lemon-pasta');
    await expect(page).toHaveURL(/\/rezept\/\d+/);
    await expect(page.getByRole('heading', { name: 'One-Pot Zitronen-Pasta' })).toBeVisible();

    // Ticket 06 + 01: Failed Share Target (?text= with URL) clears query, shows error alert & manual URL input
    const shareFailPage = await page.context().newPage();
    try {
      await shareFailPage.route('**/api/import/url', (route) =>
        route.fulfill({
          status: 422,
          contentType: 'application/json',
          body: JSON.stringify({
            statusCode: 422,
            message: 'Kein Rezept auf dieser Seite gefunden.',
          }),
        }),
      );
      await shareFailPage.goto('/import?text=Schau%20mal%3A%20https%3A%2F%2Fexample.com%2Fbroken!');
      await expect(shareFailPage).toHaveURL(/\/import$/);
      const shareAlert = shareFailPage.getByRole('alert');
      await expect(shareAlert).toBeVisible();
      await expect(shareFailPage.getByLabel('Rezept-Link eingeben')).toBeVisible();
    } finally {
      await shareFailPage.close();
    }

    // Also verify granted clipboard detection without prompting + Ticket 01 sticky manual fallback on error
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'permissions', {
        configurable: true,
        value: {
          query: async () => ({ state: 'granted' }),
        },
      });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          readText: async () => 'https://www.chefkoch.de/rezepte/12345/pasta.html',
        },
      });
    });
    await page.goto('/import');
    await expect(page.getByRole('heading', { name: 'Kopierter Link erkannt' })).toBeVisible();
    await expect(page.getByText('chefkoch.de/rezepte/12345/pasta.html')).toBeVisible();
    await expect(page.getByLabel('Rezept-Link eingeben')).toHaveCount(0);

    // Ticket 01: When clipboard-detected import fails, manual URL field appears and remains visible after dismissing alert
    await page.route('**/api/import/url', (route) =>
      route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({
          statusCode: 422,
          message: 'Rezept konnte nicht ausgelesen werden.',
        }),
      }),
    );
    await page.getByRole('button', { name: /Kopierten Link importieren/i }).click();
    const detectedErrAlert = page.getByRole('alert');
    await expect(detectedErrAlert).toBeVisible();
    await expect(page.getByText('oder Link eingeben')).toBeVisible();
    await expect(page.getByLabel('Rezept-Link eingeben')).toBeVisible();
    await detectedErrAlert.getByRole('button', { name: 'Fehlermeldung schließen' }).click();
    await expect(detectedErrAlert).toHaveCount(0);
    await expect(page.getByLabel('Rezept-Link eingeben')).toBeVisible();
    await page.unroute('**/api/import/url');

    // Reset page init script for clean route intercept tests using fresh context page or normal navigation without share param
    const cleanPage = await page.context().newPage();
    try {
      let createRecipeCalls = 0;
      await cleanPage.route('**/api/recipes', async (route) => {
        if (route.request().method() === 'POST') {
          createRecipeCalls += 1;
        }
        await route.continue();
      });
      await cleanPage.route('**/api/import/url', async (route) => {
        await new Promise((r) => setTimeout(r, 900));
        await route.continue().catch(() => {});
      });

      // 3. "Wird importiert" + Abbrechen (AbortController) never calls createRecipe or navigates
      await cleanPage.goto('/import');
      await cleanPage.getByLabel('Rezept-Link eingeben').fill('demo://us-pancakes');
      await cleanPage.getByRole('button', { name: 'Link importieren', exact: true }).click();

      await expect(cleanPage.getByRole('heading', { name: 'Rezept wird importiert' })).toBeVisible();
      await expect(cleanPage.getByText('Rezept wird importiert …')).toBeVisible();
      await cleanPage.getByRole('button', { name: 'Abbrechen' }).click();

      await expect(cleanPage.getByRole('heading', { name: 'Rezept importieren' })).toBeVisible();
      await expect(cleanPage).toHaveURL(/\/import$/);
      await cleanPage.waitForTimeout(1100);
      expect(createRecipeCalls).toBe(0);
      await expect(cleanPage).toHaveURL(/\/import$/);
    } finally {
      await cleanPage.close();
    }

    // 4. Deterministic screenshot demoKey via API
    const demoShotRes = await request.post('/api/import/screenshot', {
      data: { demoKey: 'screenshot-auflauf' },
    });
    expect(demoShotRes.ok()).toBeTruthy();
    const demoShotPayload = await demoShotRes.json();
    expect(demoShotPayload.title).toBe('Kartoffel-Brokkoli-Auflauf');
    expect(demoShotPayload.sourceType).toBe('SCREENSHOT');
    expect(demoShotPayload.ingredients.length).toBeGreaterThan(0);

    // 5. Without OPENAI_API_KEY: live URL/screenshot return 503 & UI shows dismissible alert banner
    const healthRes = await request.get('/api/health');
    expect(healthRes.ok()).toBeTruthy();
    const health = await healthRes.json();
    if (!health.openaiConfigured) {
      const liveSocialRes = await request.post('/api/import/url', {
        data: { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
      });
      expect(liveSocialRes.status()).toBe(503);

      const liveShotRes = await request.post('/api/import/screenshot', {
        multipart: {
          file: {
            name: 'test-recipe.png',
            mimeType: 'image/png',
            buffer: ONE_BY_ONE_PNG,
          },
        },
      });
      expect(liveShotRes.status()).toBe(503);

      await page.goto('/import');
      await page.locator('input[type="file"]').setInputFiles({
        name: 'test-recipe.png',
        mimeType: 'image/png',
        buffer: ONE_BY_ONE_PNG,
      });
      const alert = page.getByRole('alert');
      await expect(alert).toBeVisible();
      await expect(alert).toContainText('Import fehlgeschlagen');
      await expect(alert).toContainText(/OPENAI_API_KEY/i);
      await alert.getByRole('button', { name: 'Fehlermeldung schließen' }).click();
      await expect(alert).toHaveCount(0);
    } else {
      await page.route('**/api/import/screenshot', (route) =>
        route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({
            message: 'Screenshot-Import fehlgeschlagen: OPENAI_API_KEY fehlt oder Dienst nicht erreichbar.',
          }),
        }),
      );
      await page.goto('/import');
      await page.locator('input[type="file"]').setInputFiles({
        name: 'test-recipe.png',
        mimeType: 'image/png',
        buffer: ONE_BY_ONE_PNG,
      });
      const alert = page.getByRole('alert');
      await expect(alert).toBeVisible();
      await expect(alert).toContainText('Import fehlgeschlagen');
      await alert.getByRole('button', { name: 'Fehlermeldung schließen' }).click();
      await expect(alert).toHaveCount(0);
      await page.unroute('**/api/import/screenshot');
    }
  });

  test('K6, K11/HK4.5, K13, K14: Rezeptdetail (Keep-on-Display, Portionsstepper, Zutat-fehlt-Sheet süß vs. herzhaft & aktive Ersetzung, 3-Spalten-Bearbeiten + Löschen)', async ({
    page,
  }) => {
    // 1. Keep-on-Display, no Kochmodus/unit-switcher/per-row Ersatz? buttons, scaling
    await page.goto('/');
    await page.getByRole('link', { name: /Rotes Linsencurry/i }).click();
    await expect(page).toHaveURL(/\/rezept\/\d+/);

    const wakeToggle = page.getByRole('button', { name: /Display bleibt an/i });
    await expect(wakeToggle).toBeVisible();
    await expect(wakeToggle).toHaveAttribute('aria-pressed', 'true');
    await wakeToggle.click();
    const wakePaused = page.getByRole('button', { name: /Display-Sperre pausiert/i });
    await expect(wakePaused).toBeVisible();
    await expect(wakePaused).toHaveAttribute('aria-pressed', 'false');

    await expect(page.getByRole('button', { name: /Kochmodus/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /US-Einheiten|Metrisch/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Ersatz\?$/i })).toHaveCount(0);

    await expect(page.getByText('Für 4 Portionen')).toBeVisible();
    const ingredientsSection = page.locator('section[aria-label="Zutaten"]');
    const prepSection = page.locator('section[aria-label="Zubereitung"]');

    const decBtn = page.getByRole('button', { name: 'Portionen verringern' });
    await decBtn.click();
    await decBtn.click();
    await expect(page.getByText('Für 2 Portionen')).toBeVisible();
    await expect(ingredientsSection).toContainText('125 g');
    await expect(ingredientsSection).toContainText('200 g');
    await expect(prepSection.locator('[aria-label="Zutaten für Schritt 1"]')).toContainText(/1 Stk\.\s*Zwiebel/);
    await expect(prepSection.locator('[aria-label="Zutaten für Schritt 2"]')).toContainText(/125 g\s*Rote Linsen/);
    await expect(prepSection.locator('[aria-label="Zutaten für Schritt 2"]')).toContainText(/200 g\s*stückige Tomaten/);

    // 2. Sweet vs. Savory Egg Substitute via Zutat-fehlt-Sheet
    await page.goto('/');
    await page.getByRole('link', { name: /Fluffige Pfannkuchen/i }).click();
    await page.getByRole('button', { name: /Zutat fehlt\? Ersatz finden/i }).click();
    let subDialog = page.getByRole('dialog', { name: 'Zutat fehlt?' });
    await expect(subDialog).toBeVisible();
    await subDialog.getByRole('button', { name: 'Eier', exact: true }).click();
    await expect(subDialog.getByText('Apfelmus')).toBeVisible();
    await expect(subDialog.getByText('Reife zerdrückte Banane')).toBeVisible();
    await subDialog.getByRole('button', { name: 'Ersatz-Auswahl schließen' }).click();

    await page.goto('/');
    await page.getByRole('link', { name: /Gemüse-Omelett \/ Bauernpfanne/i }).click();
    await page.getByRole('button', { name: /Zutat fehlt\? Ersatz finden/i }).click();
    subDialog = page.getByRole('dialog', { name: 'Zutat fehlt?' });
    await subDialog.getByRole('button', { name: 'Eier', exact: true }).click();
    await expect(subDialog.getByText('Kichererbsenmehl + Wasser')).toBeVisible();
    await expect(subDialog.getByText('Seidentofu püriert')).toBeVisible();
    await expect(subDialog.getByText('Apfelmus')).toHaveCount(0);
    await subDialog.getByRole('button', { name: 'Ersatz-Auswahl schließen' }).click();

    // 3. Active session replacement (Sahne -> Kokosmilch on Cremige Tomaten-Pasta)
    await page.goto('/');
    await page.getByRole('link', { name: /Cremige Tomaten-Pasta/i }).click();
    const originalStep3Text = await page
      .locator('section[aria-label="Zubereitung"] li')
      .nth(2)
      .locator('p')
      .innerText();

    await page.getByRole('button', { name: /Zutat fehlt\? Ersatz finden/i }).click();
    subDialog = page.getByRole('dialog', { name: 'Zutat fehlt?' });
    await subDialog.getByRole('button', { name: 'Sahne', exact: true }).click();
    await subDialog.getByRole('button', { name: /Kokosmilch/i }).click();
    await subDialog.getByRole('button', { name: 'Ersatzzutat wählen' }).click();
    await expect(subDialog).toBeHidden();

    await expect(page.locator('section[aria-label="Zutaten"] .line-through', { hasText: 'Sahne' })).toBeVisible();
    await expect(page.locator('section[aria-label="Zutaten"]').getByText('Kokosmilch')).toBeVisible();
    await expect(page.locator('[aria-label="Zutaten für Schritt 3"]')).toContainText('150 mlKokosmilch');
    await expect(page.locator('section[aria-label="Zubereitung"]').getByText(/Statt Sahne:/)).toBeVisible();
    expect(await page.locator('section[aria-label="Zubereitung"] li').nth(2).locator('p').innerText()).toBe(
      originalStep3Text,
    );

    // Revert replacement via Zutat fehlt? sheet
    await page.getByRole('button', { name: /Zutat fehlt\? Ersatz finden/i }).click();
    subDialog = page.getByRole('dialog', { name: 'Zutat fehlt?' });
    await subDialog.getByRole('button', { name: 'Sahne', exact: true }).click();
    await subDialog.getByRole('button', { name: 'Ersetzung für Sahne aufheben' }).click();
    await expect(subDialog).toBeHidden();
    await expect(page.locator('section[aria-label="Zubereitung"]').getByText(/Statt Sahne:/)).toHaveCount(0);
    await expect(page.locator('[aria-label="Zutaten für Schritt 3"]')).toContainText('150 mlSahne');

    // 4. Edit mode (3-column ingredients, unit combobox, in-step chips, save + reload)
    await page.goto('/');
    await page.getByRole('link', { name: /Fluffige Pfannkuchen/i }).click();
    await page.getByRole('button', { name: 'Bearbeiten' }).click();

    await expect(page.getByText('Menge', { exact: true })).toBeVisible();
    await expect(page.getByText('Einheit', { exact: true })).toBeVisible();
    await expect(page.getByText('Zutat', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Schr.', { exact: true })).toHaveCount(0);

    // Unit combobox dropdown opens on focus
    const unitInput = page.getByRole('combobox', { name: 'Einheit Zutat 1' });
    await unitInput.click();
    const unitListbox = page.getByRole('listbox', { name: 'Einheitenvorschläge Zutat 1' });
    await expect(unitListbox).toBeVisible();
    await unitListbox.getByRole('option', { name: 'g', exact: true }).click();

    // In-step ingredient chip remove + re-assign via BottomSheet (Ticket 10)
    await page.getByRole('button', { name: 'Mehl aus Schritt 1 entfernen' }).click();
    await page.getByRole('button', { name: 'Zutat zu Schritt 1 zuordnen' }).click();
    const stepPickerDialog = page.getByRole('dialog', { name: 'Zutaten für Schritt 1' });
    await expect(stepPickerDialog).toBeVisible();
    await expect(stepPickerDialog.getByRole('heading', { name: 'Aktiv' })).toBeVisible();
    await expect(stepPickerDialog.getByRole('heading', { name: 'Verfügbar' })).toBeVisible();
    await stepPickerDialog.getByRole('button', { name: 'Mehl', exact: true }).click();
    await expect(stepPickerDialog.getByRole('button', { name: 'Mehl abwählen' })).toBeVisible();
    await stepPickerDialog.getByRole('button', { name: 'Übernehmen' }).click();
    await expect(stepPickerDialog).toBeHidden();
    await expect(page.getByRole('button', { name: 'Mehl aus Schritt 1 entfernen' })).toBeVisible();

    await page.getByLabel('Titel *').fill('Fluffige Sonntags-Pfannkuchen');
    await page.getByLabel('Vorb. (Min)').fill('8');
    await page.getByRole('button', { name: 'Speichern' }).click();

    await expect(page.getByRole('heading', { name: 'Fluffige Sonntags-Pfannkuchen' })).toBeVisible();
    await expect(page.locator('section[aria-label="Aufwand"]').getByText('8 Min.', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Fluffige Sonntags-Pfannkuchen' })).toBeVisible();

    // 5. Floating Löschen button with confirmation dialog deletes newly imported recipe
    await page.goto('/import');
    await page.getByLabel('Rezept-Link eingeben').fill('demo://us-pancakes');
    await page.getByRole('button', { name: 'Link importieren', exact: true }).click();
    await expect(page).toHaveURL(/\/rezept\/\d+/);
    await expect(page.getByRole('heading', { name: 'American Chocolate Chip Pancakes' })).toBeVisible();

    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await page.getByRole('button', { name: 'Löschen', exact: true }).click();
    const deleteDialog = page.getByRole('dialog', { name: 'Rezept dauerhaft löschen?' });
    await expect(deleteDialog).toBeVisible();
    await deleteDialog.getByRole('button', { name: 'Löschen', exact: true }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: 'American Chocolate Chip Pancakes' })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'American Chocolate Chip Pancakes' })).toHaveCount(0);
  });

  test('K9: Notizen-Auto-Save bei onBlur ohne Original-Rezepttext zu verändern', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('link', { name: /Cremige Tomaten-Pasta/i }).click();
    await expect(page).toHaveURL(/\/rezept\/\d+/);
    await expect(page.getByRole('heading', { name: 'Cremige Tomaten-Pasta' })).toBeVisible();

    const originalHeading = await page.locator('h1').innerText();
    const originalIngredientsText = await page.locator('section[aria-label="Zutaten"]').innerText();
    const originalPrepText = await page.locator('section[aria-label="Zubereitung"]').innerText();

    const notesSection = page.locator('section[aria-label="Eigene Notizen"]');
    await expect(notesSection.getByRole('button', { name: /Notiz speichern/i })).toHaveCount(0);

    const textarea = notesSection.getByLabel('Persönliche Notiz');
    await textarea.fill('Wenn Julia mitisst, Mais weglassen');

    const savePromise = page.waitForResponse(
      (res) => res.url().includes('/notes') && res.request().method() === 'POST',
    );
    await textarea.blur();
    const saveRes = await savePromise;
    expect(saveRes.ok()).toBeTruthy();

    await page.reload();
    await expect(notesSection.getByLabel('Persönliche Notiz')).toHaveValue(
      'Wenn Julia mitisst, Mais weglassen',
    );
    expect(await page.locator('h1').innerText()).toBe(originalHeading);
    expect(await page.locator('section[aria-label="Zutaten"]').innerText()).toBe(originalIngredientsText);
    expect(await page.locator('section[aria-label="Zubereitung"]').innerText()).toBe(originalPrepText);
  });

  test('K10, K12: Auf-Einkaufsliste-Sheet (Vorrat-Trennung), Kachelansicht (Addition, Trennung Tomaten/stückige Tomaten), Long-Press Details, Enthaltene Rezepte ×, Kürzlich abgehakt (max 8 FIFO) & Export', async ({
    page,
    request,
    context,
  }) => {
    // 1. Cremige Tomaten-Pasta -> verify "Zutaten" vs "Das hast du vermutlich" (Olivenöl deselected, toggleable)
    await page.goto('/');
    await page.getByRole('link', { name: /Cremige Tomaten-Pasta/i }).click();
    await page.getByRole('button', { name: 'Auf Einkaufsliste' }).click();

    const sheet = page.getByRole('dialog', { name: 'Auf die Einkaufsliste' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('heading', { name: 'Zutaten' })).toBeVisible();
    await expect(sheet.getByRole('heading', { name: 'Das hast du vermutlich' })).toBeVisible();

    const oliveBtn = sheet.getByRole('button', { name: /Olivenöl/i });
    await expect(oliveBtn).toHaveAttribute('aria-pressed', 'false');
    await oliveBtn.click();
    await expect(oliveBtn).toHaveAttribute('aria-pressed', 'true');
    await oliveBtn.click();
    await expect(oliveBtn).toHaveAttribute('aria-pressed', 'false');

    await sheet.getByRole('button', { name: /5 Zutaten hinzufügen/i }).click();
    await expect(page.getByText(/5 Zutaten auf die Einkaufsliste übernommen/i)).toBeVisible();

    // 2. Rotes Linsencurry (4 servings: 400 g stückige Tomaten, 2 Stk. Zwiebel, 2 Zehe Knoblauch)
    await page.goto('/');
    await page.getByRole('link', { name: /Rotes Linsencurry/i }).click();
    await page.getByRole('button', { name: 'Auf Einkaufsliste' }).click();
    await page.getByRole('button', { name: /6 Zutaten hinzufügen/i }).click();

    // 3. Scaled Ofengemüse mit Feta (4 -> 2 servings: 500g -> 250g Kartoffeln)
    await page.goto('/');
    await page.getByRole('link', { name: /Ofengemüse mit Feta/i }).click();
    const decBtn = page.getByRole('button', { name: 'Portionen verringern' });
    await decBtn.click();
    await decBtn.click();
    await page.getByRole('button', { name: 'Auf Einkaufsliste' }).click();
    await page.getByRole('button', { name: /4 Zutaten hinzufügen/i }).click();

    // 4. Gemüse-Omelett / Bauernpfanne (300g Kartoffeln, 1 Stk. Zwiebel)
    await page.goto('/');
    await page.getByRole('link', { name: /Gemüse-Omelett \/ Bauernpfanne/i }).click();
    await page.getByRole('button', { name: 'Auf Einkaufsliste' }).click();
    await page.getByRole('button', { name: /4 Zutaten hinzufügen/i }).click();

    // 5. Visit /einkauf
    await page.goto('/einkauf');
    const grid = page.locator('[aria-label="Offene Einkaufsartikel"]');
    await expect(grid).toBeVisible();

    // Tomaten and stückige Tomaten intentionally remain separate (DESIGN_DECISIONS.md §7.3)
    await expect(grid.getByRole('button', { name: /^Tomaten\b/ })).toContainText('Benötigt: 400 g');
    await expect(grid.getByRole('button', { name: /stückige Tomaten/ })).toContainText('Benötigt: 400 g');

    // Merged items across recipes
    await expect(grid.getByRole('button', { name: /^Zwiebel\b/ })).toContainText('Benötigt: 4 Stk.');
    await expect(grid.getByRole('button', { name: /^Knoblauch\b/ })).toContainText('Benötigt: 4 Zehe');
    await expect(grid.getByRole('button', { name: /^Kartoffeln\b/ })).toContainText('Benötigt: 550 g');

    // Manual Quick-Add (Sauerteigbrot) + manual Zwiebel contribution via API merged with recipe
    await page.getByLabel('Neuer Einkaufsartikel').fill('Sauerteigbrot');
    await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
    await expect(grid.getByRole('button', { name: /Sauerteigbrot/ })).toBeVisible();

    const manualOnionRes = await request.post('/api/shopping', {
      data: { name: 'Zwiebel', amount: 2, unit: 'Stk.' },
    });
    expect(manualOnionRes.ok()).toBeTruthy();
    await page.reload();
    await expect(grid.getByRole('button', { name: /^Zwiebel\b/ })).toContainText('Benötigt: 6 Stk.');

    // Remove Cremige Tomaten-Pasta via Enthaltene Rezepte × tile -> subtracts 1 Stk. Zwiebel & preserves manual/other recipes
    const recipesSection = page.locator('section[aria-label="Enthaltene Rezepte"]');
    await recipesSection
      .getByRole('button', { name: 'Cremige Tomaten-Pasta von Einkaufsliste entfernen' })
      .click();
    await expect(recipesSection.getByText('Cremige Tomaten-Pasta')).toHaveCount(0);
    await expect(grid.getByRole('button', { name: /^Pasta\b/ })).toHaveCount(0);
    await expect(grid.getByRole('button', { name: /^Zwiebel\b/ })).toContainText('Benötigt: 5 Stk.');
    await expect(grid.getByRole('button', { name: /Sauerteigbrot/ })).toBeVisible();

    // Long-Press (~500ms) opens Artikel-Details sheet -> edit Notiz (max 40 chars) + save
    await longPressTile(page, grid.getByRole('button', { name: /^Kartoffeln\b/ }));
    const detailDialog = page.getByRole('dialog', { name: 'Kartoffeln' });
    await expect(detailDialog).toBeVisible();
    await detailDialog.getByLabel('Notiz').fill('Bio festkochend');
    await expect(detailDialog.getByText('15 / 40')).toBeVisible();
    await detailDialog.getByRole('button', { name: 'Speichern' }).click();
    await expect(detailDialog).toBeHidden();
    await expect(grid.getByRole('button', { name: /^Kartoffeln\b/ })).toContainText('Bio festkochend');

    // Check off 9 quick-added items -> Kürzlich abgehakt caps at max 8 FIFO, 1-tap restore, Leeren
    for (let i = 1; i <= 9; i++) {
      await page.getByLabel('Neuer Einkaufsartikel').fill(`FifoTest ${i}`);
      await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
      const tile = grid.getByRole('button', { name: new RegExp(`^FifoTest ${i}$`) });
      await expect(tile).toBeVisible();
      await tile.click();
    }
    const recentlySection = page.locator('section[aria-label="Kürzlich abgehakt"]');
    await expect(recentlySection).toContainText('Kürzlich abgehakt (8)');
    await expect(recentlySection.getByRole('button', { name: /FifoTest 1\b/ })).toHaveCount(0);
    await expect(recentlySection.getByRole('button', { name: /FifoTest 9\b/ })).toBeVisible();

    // 1-tap restore FifoTest 9 -> back in active grid
    await recentlySection.getByRole('button', { name: /FifoTest 9\b/ }).click();
    await expect(grid.getByRole('button', { name: /FifoTest 9\b/ })).toBeVisible();
    await expect(recentlySection).toContainText('Kürzlich abgehakt (7)');

    // Leeren clears Kürzlich abgehakt
    await recentlySection.getByRole('button', { name: 'Leeren' }).click();
    await expect(recentlySection).toHaveCount(0);

    // Check off FifoTest 9 again + remove it cleanly via delete API or check Bring! export ignores checked items
    await grid.getByRole('button', { name: /FifoTest 9\b/ }).click();

    const bringButton = page.getByRole('button', { name: /Zu Bring! hinzufügen/i });
    await expect(bringButton).toBeVisible();
    const deeplink = await bringButton.getAttribute('data-bring-deeplink');
    expect(deeplink).toContain('https://api.getbring.com/rest/bringrecipes/deeplink?url=');
    expect(deeplink).toContain('source=web');
    expect(deeplink).toContain('baseQuantity=1');
    expect(deeplink).toContain('requestedQuantity=1');
    expect(decodeURIComponent(deeplink)).toContain('/api/shopping/bring-export');

    const bringRes = await request.get('/api/shopping/bring-export');
    expect(bringRes.status()).toBe(200);
    const html = await bringRes.text();
    const jsonLdMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(jsonLdMatch).not.toBeNull();
    const jsonLd = JSON.parse(jsonLdMatch[1]);
    expect(jsonLd['@type']).toBe('Recipe');
    expect(jsonLd.author).toBeTruthy();
    expect(jsonLd.name).toBeTruthy();
    expect(jsonLd.image).toBeTruthy();
    expect(jsonLd.recipeYield).toBe('1');
    expect(Array.isArray(jsonLd.recipeInstructions)).toBe(true);
    expect(jsonLd.recipeInstructions.length).toBeGreaterThan(0);
    expect(jsonLd.recipeIngredient).toEqual(
      expect.arrayContaining(['550 g Kartoffeln', '400 g stückige Tomaten', 'Sauerteigbrot']),
    );
    expect(jsonLd.recipeIngredient.join(' ')).not.toContain('FifoTest 9');

    // Als Text kopieren
    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await page.evaluate(() => {
      window.__copiedText = '';
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (txt) => {
            window.__copiedText = txt;
          },
        },
      });
    });
    await page.getByRole('button', { name: /Als Text kopieren/i }).click();
    await expect(page.getByText('Als Text kopiert!')).toBeVisible();
    const copied = await page.evaluate(() => window.__copiedText);
    expect(copied).toContain('Einkaufsliste:');
    expect(copied).toContain('550 g Kartoffeln (Bio festkochend)');
    expect(copied).toContain('Sauerteigbrot');
  });

  test('K13: Einstellungen Übersicht, Einheiten-Unterseite & Grundzutaten-Unterseite (inkl. Ticket 07 Deduplizierung)', async ({
    page,
    request,
  }) => {
    await page.goto('/einstellungen');

    // Grouped overview without active BottomNav tab and without Konto/Account/Login
    await expect(page.getByText('Profil')).toBeVisible();
    await expect(page.getByText('Haushalt')).toBeVisible();
    await expect(page.getByText('Hilfe & FAQ')).toBeVisible();
    await expect(page.getByText('Über Rezeptbuch')).toBeVisible();
    await expect(page.locator('nav[aria-label="Hauptnavigation"] [aria-current="page"]')).toHaveCount(0);

    const unitsLink = page.getByRole('link', { name: /Einheiten/i });
    const pantryLink = page.getByRole('link', { name: /Grundzutaten/i });
    await expect(unitsLink).toContainText('Metrisch');
    await expect(pantryLink).toContainText('6 Zutaten');

    // 1. /einstellungen/einheiten (no BottomNav)
    await unitsLink.click();
    await expect(page).toHaveURL(/\/einstellungen\/einheiten$/);
    await expect(page.locator('nav[aria-label="Hauptnavigation"]')).toHaveCount(0);

    const metricBtn = page.getByRole('button', { name: /Metrisch/i });
    const usBtn = page.getByRole('button', { name: /US-Einheiten/i });
    await expect(metricBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(usBtn).toHaveAttribute('aria-pressed', 'false');

    await usBtn.click();
    await expect(page.getByText('Einheitensystem gespeichert.')).toBeVisible();
    await expect(usBtn).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await expect(page.getByRole('button', { name: /US-Einheiten/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Import demo://us-pancakes under IMPERIAL -> keeps cups / tbsp / °F
    await page.goto('/import');
    await page.getByLabel('Rezept-Link eingeben').fill('demo://us-pancakes');
    await page.getByRole('button', { name: 'Link importieren', exact: true }).click();
    await expect(page).toHaveURL(/\/rezept\/\d+/);
    const impIngredients = page.locator('section[aria-label="Zutaten"]');
    await expect(impIngredients.getByText('1,5 cups', { exact: true })).toBeVisible();
    await expect(impIngredients.getByText('2 tbsp', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/375 °F/)).toBeVisible();

    // Switch back to METRIC
    await page.goto('/einstellungen/einheiten');
    await page.getByRole('button', { name: /Metrisch/i }).click();
    await expect(page.getByText('Einheitensystem gespeichert.')).toBeVisible();

    // 2. /einstellungen/grundzutaten (no BottomNav) -> Ticket 07 deduplication ("Kn" -> only Knoblauch & Knoblauchpulver), add Knoblauch, verify Shopping Sheet, remove & reset
    const prepRecipeRes = await request.post('/api/recipes', {
      data: {
        title: 'Knoblauch-Testgericht',
        servings: 2,
        ingredients: [
          { name: 'Knoblauchzehen, fein gehackt', amount: 2, unit: 'Zehe', stepNumber: 1, orderIndex: 0 },
          { name: 'Knoblauchzehe', amount: 1, unit: 'Zehe', stepNumber: 1, orderIndex: 1 },
        ],
        instructions: [{ stepNumber: 1, text: 'Knoblauch kurz anbraten.' }],
      },
    });
    expect(prepRecipeRes.ok()).toBeTruthy();

    await page.goto('/einstellungen');
    await expect(page.getByRole('link', { name: /Einheiten/i })).toContainText('Metrisch');
    await page.getByRole('link', { name: /Grundzutaten/i }).click();
    await expect(page).toHaveURL(/\/einstellungen\/grundzutaten$/);
    await expect(page.locator('nav[aria-label="Hauptnavigation"]')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Deine Grundzutaten (6)' })).toBeVisible();

    const pantryInput = page.getByLabel('Neue Grundzutat');
    await pantryInput.fill('Kn');
    const pantryListbox = page.getByRole('listbox', { name: 'Vorschläge für Grundzutaten' });
    await expect(pantryListbox).toBeVisible();
    const pantryOptions = pantryListbox.getByRole('option');
    await expect(pantryOptions).toHaveCount(2);
    await expect(pantryOptions.nth(0)).toHaveText('Knoblauch');
    await expect(pantryOptions.nth(1)).toHaveText('Knoblauchpulver');

    await pantryOptions.nth(0).click();
    await expect(page.getByRole('heading', { name: 'Deine Grundzutaten (7)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Knoblauch entfernen' })).toBeVisible();

    // Normalized duplicate check: adding "Knoblauchzehe" when "Knoblauch" is already present is ignored
    await pantryInput.fill('Knoblauchzehe');
    await page.getByRole('button', { name: 'Grundzutat hinzufügen' }).click();
    await expect(page.getByRole('heading', { name: 'Deine Grundzutaten (7)' })).toBeVisible();

    // Verify Knoblauch now lands under "Das hast du vermutlich" in Auf die Einkaufsliste
    await page.goto('/');
    await page.getByRole('link', { name: /Cremige Tomaten-Pasta/i }).click();
    await page.getByRole('button', { name: 'Auf Einkaufsliste' }).click();
    const shoppingSheet = page.getByRole('dialog', { name: 'Auf die Einkaufsliste' });
    await expect(shoppingSheet.getByRole('button', { name: /Knoblauch/i })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await shoppingSheet.getByRole('button', { name: 'Auswahl schließen' }).click();

    // Return to Grundzutaten, remove Knoblauch, then test Auf Standard zurücksetzen
    await page.goto('/einstellungen/grundzutaten');
    await page.getByRole('button', { name: 'Knoblauch entfernen' }).click();
    await expect(page.getByRole('heading', { name: 'Deine Grundzutaten (6)' })).toBeVisible();

    await page.getByRole('button', { name: 'Salz entfernen' }).click();
    await expect(page.getByRole('heading', { name: 'Deine Grundzutaten (5)' })).toBeVisible();
    await page.getByRole('button', { name: 'Auf Standard zurücksetzen' }).click();
    await expect(page.getByRole('heading', { name: 'Deine Grundzutaten (6)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salz entfernen' })).toBeVisible();
  });

  test('Ticket 02, 04 & 11: Einzelnes Such-Clear-×, kurze Präfix-Suche („Pf“, „Om“) & Wortgrenzen-Schutz für „Eier“', async ({
    page,
    request,
  }) => {
    const boloRes = await request.post('/api/recipes', {
      data: {
        title: 'Bolognese Klassisch',
        description: 'Kräftige Sauce mit Hackfleisch, langsam geschmort',
        servings: 4,
        prepTimeMinutes: 15,
        cookTimeMinutes: 45,
        ingredients: [
          { name: 'Hackfleisch', amount: 500, unit: 'g', stepNumber: 1, orderIndex: 0 },
          { name: 'Rotwein', amount: 150, unit: 'ml', stepNumber: 1, orderIndex: 1 },
          { name: 'Weizenmehl', amount: 20, unit: 'g', stepNumber: 1, orderIndex: 2 },
        ],
        instructions: [{ stepNumber: 1, text: 'Alles langsam köcheln.' }],
      },
    });
    expect(boloRes.ok()).toBeTruthy();

    const apfelRes = await request.post('/api/recipes', {
      data: {
        title: 'Apfelkuchen',
        description: 'Saftiger Kuchen vom Blech',
        servings: 4,
        prepTimeMinutes: 15,
        cookTimeMinutes: 35,
        ingredients: [
          { name: 'Apfel', amount: 4, unit: 'Stk.', stepNumber: 1, orderIndex: 0 },
          { name: 'Mehl', amount: 200, unit: 'g', stepNumber: 1, orderIndex: 1 },
        ],
        instructions: [{ stepNumber: 1, text: 'Alles im Ofen backen.' }],
      },
    });
    expect(apfelRes.ok()).toBeTruthy();

    await page.goto('/');

    // Ticket 02: Native ::-webkit-search-cancel-button hidden in CSS + single custom X clear button on main search
    const mainSearch = page.getByRole('searchbox', { name: /Nach Gericht oder Zutaten suchen/i });
    const hasHiddenCancelCssRule = await page.evaluate(() => {
      const checkRules = (rules) => {
        for (const r of rules || []) {
          if (r.cssRules && checkRules(r.cssRules)) return true;
          if (
            r.selectorText &&
            r.selectorText.includes('::-webkit-search-cancel-button') &&
            r.style?.display === 'none'
          ) {
            return true;
          }
        }
        return false;
      };
      for (const sheet of document.styleSheets) {
        try {
          if (checkRules(sheet.cssRules)) return true;
        } catch {
          // Ignore cross-origin sheets
        }
      }
      return false;
    });
    expect(hasHiddenCancelCssRule).toBe(true);

    await mainSearch.fill('Eier');
    const mainBox = await mainSearch.boundingBox();
    expect(mainBox).not.toBeNull();
    // Clicking right side of input field (where native cancel X would sit) must not clear input
    await page.mouse.click(mainBox.x + mainBox.width - 96, mainBox.y + mainBox.height / 2);
    await expect(mainSearch).toHaveValue('Eier');

    const mainClearBtns = page.getByRole('button', { name: 'Suche zurücksetzen' });
    await expect(mainClearBtns).toHaveCount(1);
    await expect(mainClearBtns).toBeVisible();

    // Ticket 11: Searching "Eier" excludes Hackfleisch/Rotwein/Weizenmehl; searching "Ei" matches word boundary only (excludes Bolognese & Feierabend)
    const cards = page.locator('section[aria-label="Rezeptsammlung"] a[href^="/rezept/"]');
    await expect(page.getByRole('heading', { name: 'Fluffige Pfannkuchen' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Gemüse-Omelett / Bauernpfanne' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Bolognese Klassisch' })).toHaveCount(0);

    await mainSearch.fill('Ei');
    await expect(cards).toHaveCount(2);
    await expect(page.getByRole('heading', { name: 'Fluffige Pfannkuchen' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Gemüse-Omelett / Bauernpfanne' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Bolognese Klassisch' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Schnelle Gemüse-Nudelpfanne' })).toHaveCount(0);

    // Ticket 04: Short query word-start prefix ("Pf" -> Pfannkuchen, not Apfelkuchen; "Om" -> Omelett, not Tomaten-Pasta)
    await mainSearch.fill('Pf');
    await expect(page.getByRole('heading', { name: 'Fluffige Pfannkuchen' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Apfelkuchen' })).toHaveCount(0);

    await mainSearch.fill('Om');
    await expect(cards).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Gemüse-Omelett / Bauernpfanne' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Cremige Tomaten-Pasta' })).toHaveCount(0);

    await mainClearBtns.click();
    await expect(mainSearch).toHaveValue('');
    await expect(cards).toHaveCount(8);

    // Ticket 02 + Ticket 11: Sheet search clear button & "Was hast du da?" Eier filter excludes Bolognese
    await page.getByRole('button', { name: 'Was hast du da? Zutaten auswählen' }).click();
    const pantryDialog = page.getByRole('dialog', { name: 'Was hast du da?' });
    await expect(pantryDialog).toBeVisible();

    const sheetSearch = pantryDialog.getByRole('searchbox', { name: 'Zutat suchen' });
    await sheetSearch.fill('Tomat');
    const sheetClearBtn = pantryDialog.getByRole('button', { name: 'Zutatensuche zurücksetzen' });
    await expect(sheetClearBtn).toHaveCount(1);
    await expect(sheetClearBtn).toBeVisible();
    await sheetClearBtn.click();
    await expect(sheetSearch).toHaveValue('');

    await sheetSearch.fill('Eier');
    await pantryDialog.getByRole('button', { name: /^Eier\b/i }).first().click();
    const showEggMatchesBtn = pantryDialog.getByRole('button', { name: /2 Rezepte anzeigen/i });
    await expect(showEggMatchesBtn).toBeVisible();
    await showEggMatchesBtn.click();

    await expect(page.getByText('2 Treffer')).toBeVisible();
    await expect(cards).toHaveCount(2);
    await expect(page.getByRole('heading', { name: 'Bolognese Klassisch' })).toHaveCount(0);
    await assertAccessibility(page, 'Suche & Pantry Eier-Filter');
    await assertNoOutOfScopeElements(page, 'Suche & Pantry Eier-Filter');
  });

  test('Ticket 03, 13, 15, 16: Multi-Screenshot-Upload, Social-Import Abbrechen, 422 Nicht-Rezept & 409 Duplikat-Hinweis', async ({
    page,
    request,
  }) => {
    // 1. Ticket 03: Multi-screenshot upload (2 PNGs -> multipart `files` -> 1 created recipe; >8 -> validation alert)
    await page.goto('/import');
    const fileInput = page.locator('input[type="file"]');
    await expect(fileInput).toHaveAttribute('multiple', '');

    let sawMultipartFilesCount = 0;
    let sawSingularFileField = false;
    await page.route('**/api/import/screenshot', async (route) => {
      const buf = route.request().postDataBuffer();
      const bodyStr = buf ? buf.toString('latin1') : '';
      sawMultipartFilesCount = (bodyStr.match(/name="files"/g) || []).length;
      sawSingularFileField = /name="file"/.test(bodyStr);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          title: 'Mehrseiten-Gemüseauflauf',
          description: 'Einfacher Auflauf aus dem Ofen.',
          sourceType: 'SCREENSHOT',
          servings: 2,
          prepTimeMinutes: 10,
          cookTimeMinutes: 25,
          ingredients: [
            { name: 'Kartoffeln', amount: 500, unit: 'g', stepNumber: 1, orderIndex: 0 },
          ],
          instructions: [{ stepNumber: 1, text: 'Alles im Ofen backen.' }],
        }),
      });
    });

    await fileInput.setInputFiles([
      { name: 'shot-1.png', mimeType: 'image/png', buffer: ONE_BY_ONE_PNG },
      { name: 'shot-2.png', mimeType: 'image/png', buffer: ONE_BY_ONE_PNG },
    ]);
    await expect(page).toHaveURL(/\/rezept\/\d+/);
    await expect(page.getByRole('heading', { name: 'Mehrseiten-Gemüseauflauf' })).toBeVisible();
    expect(sawMultipartFilesCount).toBe(2);
    expect(sawSingularFileField).toBe(false);
    await page.unroute('**/api/import/screenshot');

    // > 8 screenshots triggers max-8 alert without network call
    await page.goto('/import');
    let screenshotCalls = 0;
    await page.route('**/api/import/screenshot', async (route) => {
      screenshotCalls += 1;
      await route.abort();
    });
    await fileInput.setInputFiles(
      Array.from({ length: 9 }, (_, idx) => ({
        name: `shot-${idx + 1}.png`,
        mimeType: 'image/png',
        buffer: ONE_BY_ONE_PNG,
      })),
    );
    const maxAlert = page.getByRole('alert');
    await expect(maxAlert).toBeVisible();
    await expect(maxAlert).toContainText('Maximal 8 Screenshots gleichzeitig möglich.');
    expect(screenshotCalls).toBe(0);
    await page.unroute('**/api/import/screenshot');

    // 2. Ticket 13: Social import loading + Abbrechen cancellation (no forbidden terms like Whisper/Mikrofon/Audio-Import)
    let createRecipeCalls = 0;
    await page.route('**/api/recipes', async (route) => {
      if (route.request().method() === 'POST') {
        createRecipeCalls += 1;
      }
      await route.continue();
    });
    await page.route('**/api/import/url', async (route) => {
      await new Promise((r) => setTimeout(r, 900));
      await route.abort().catch(() => {});
    });

    await page.goto('/import');
    await page.getByLabel('Rezept-Link eingeben').fill('https://www.instagram.com/reel/C123456/');
    await page.getByRole('button', { name: 'Link importieren', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Rezept wird importiert' })).toBeVisible();
    await assertNoOutOfScopeElements(page, 'Import wird importiert (Social)');
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(page.getByRole('heading', { name: 'Rezept importieren' })).toBeVisible();
    await page.waitForTimeout(1000);
    expect(createRecipeCalls).toBe(0);
    await page.unroute('**/api/import/url');

    // 3. Ticket 15: 422 non-recipe error alert never calls POST /api/recipes
    await page.route('**/api/import/url', async (route) => {
      await route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({
          statusCode: 422,
          message:
            'Hier wurde kein Rezept erkannt. Bitte gib einen Link zu einem konkreten Rezept ein oder lade einen Rezept-Screenshot hoch.',
        }),
      });
    });

    await page.getByLabel('Rezept-Link eingeben').fill('https://de.wikipedia.org/wiki/Lasagne');
    await page.getByRole('button', { name: 'Link importieren', exact: true }).click();
    const nonRecipeAlert = page.getByRole('alert');
    await expect(nonRecipeAlert).toBeVisible();
    await expect(nonRecipeAlert).toContainText('Import fehlgeschlagen');
    await expect(nonRecipeAlert).toContainText(/kein Rezept erkannt/i);
    expect(createRecipeCalls).toBe(0);
    await assertAccessibility(page, 'Import 422 Fehler');
    await assertNoOutOfScopeElements(page, 'Import 422 Fehler');
    await page.unroute('**/api/import/url');

    // 4. Ticket 16: 409 duplicate notice banner with "Zum Rezept öffnen" link
    const recipesRes = await request.get('/api/recipes');
    expect(recipesRes.ok()).toBeTruthy();
    const existingRecipes = await recipesRes.json();
    const existingTarget = existingRecipes.find((r) => r.title === 'Cremige Tomaten-Pasta') || existingRecipes[0];

    await page.route('**/api/import/url', async (route) => {
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({
          statusCode: 409,
          message: `Dieses Rezept („${existingTarget.title}“) ist bereits in deiner Sammlung.`,
          existingRecipeId: existingTarget.id,
          existingRecipeTitle: existingTarget.title,
        }),
      });
    });

    await page.getByLabel('Rezept-Link eingeben').fill('https://www.chefkoch.de/rezepte/12345/tomaten-pasta.html');
    await page.getByRole('button', { name: 'Link importieren', exact: true }).click();

    const dupNotice = page.getByRole('status');
    await expect(dupNotice).toBeVisible();
    await expect(dupNotice).toContainText(existingTarget.title);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await assertAccessibility(page, 'Import 409 Duplikat');
    await assertNoOutOfScopeElements(page, 'Import 409 Duplikat');

    const openExistingLink = dupNotice.getByRole('link', { name: /Zum Rezept öffnen/i });
    await expect(openExistingLink).toBeVisible();
    await openExistingLink.click();
    await expect(page).toHaveURL(new RegExp(`/rezept/${existingTarget.id}$`));
    await expect(page.getByRole('heading', { name: existingTarget.title })).toBeVisible();
    expect(createRecipeCalls).toBe(0);
  });

  test('Ticket 04, 05, 07, 08, 09: Quelle inline, referrerPolicy, Edit-X-Zurück, Textarea Auto-Grow ohne Scrollbar & Truncated Pills ohne Overflow', async ({
    page,
    request,
  }) => {
    const longIngredientName =
      'Extra natives kaltgepresstes Bio-Olivenöl aus der Toskana erster Güteklasse';
    const createdRes = await request.post('/api/recipes', {
      data: {
        title: 'Toskana-Testgericht',
        description: 'Erste Zeile.\nZweite Zeile.',
        sourceType: 'WEB',
        sourceUrl: 'https://example.com/rezepte/toskana-testgericht',
        imageUrl: '/images/tomaten-pasta.png',
        servings: 2,
        prepTimeMinutes: 10,
        cookTimeMinutes: 15,
        ingredients: [
          {
            name: longIngredientName,
            amount: 2,
            unit: 'EL',
            stepNumber: 1,
            orderIndex: 0,
          },
        ],
        instructions: [{ stepNumber: 1, text: 'Alles sorgfältig verrühren.' }],
      },
    });
    expect(createdRes.ok()).toBeTruthy();
    const createdRecipe = await createdRes.json();

    // 1. Ticket 05: RecipeImage referrerPolicy="no-referrer" on CollectionPage and DetailPage
    await page.goto('/');
    const collectionImgs = page.locator('section[aria-label="Rezeptsammlung"] img');
    await expect(collectionImgs.first()).toBeVisible();
    const imgCount = await collectionImgs.count();
    expect(imgCount).toBeGreaterThan(0);
    for (let i = 0; i < imgCount; i++) {
      await expect(collectionImgs.nth(i)).toHaveAttribute('referrerpolicy', 'no-referrer');
    }

    await page.goto(`/rezept/${createdRecipe.id}`);
    const detailImg = page.locator('img').first();
    await expect(detailImg).toBeVisible();
    await expect(detailImg).toHaveAttribute('referrerpolicy', 'no-referrer');

    // 2. Ticket 04: Quelle link renders inline without <ExternalLink> SVG
    const sourceSection = page.locator('section[aria-label="Quelle"]');
    const sourceLink = sourceSection.getByRole('link', {
      name: 'https://example.com/rezepte/toskana-testgericht',
    });
    await expect(sourceLink).toBeVisible();
    await expect(sourceLink.locator('svg')).toHaveCount(0);
    expect(await sourceLink.evaluate((el) => window.getComputedStyle(el).display)).toBe('inline');

    // 3. Ticket 09: Long ingredient pill in step stays single-line with truncate and no page overflow
    const stepPill = page.locator('[aria-label="Zutaten für Schritt 1"] > span').first();
    await expect(stepPill).toBeVisible();
    const stepPillMetrics = await stepPill.evaluate((el) => {
      const textSpan = el.querySelector('span.truncate');
      const cs = textSpan ? window.getComputedStyle(textSpan) : null;
      return {
        height: el.getBoundingClientRect().height,
        whiteSpace: cs?.whiteSpace,
        textOverflow: cs?.textOverflow,
        overflowX: cs?.overflowX,
      };
    });
    expect(stepPillMetrics.height).toBeLessThanOrEqual(36);
    expect(stepPillMetrics.whiteSpace).toBe('nowrap');
    expect(stepPillMetrics.textOverflow).toBe('ellipsis');
    await assertAccessibility(page, 'Detail mit langer Zutat');
    await assertNoOutOfScopeElements(page, 'Detail mit langer Zutat', { isDetailRoute: true });

    // 4. Ticket 08: Notes textarea auto-grows with overflow: hidden and no vertical scrollbar
    const notesTextarea = page.getByLabel('Persönliche Notiz');
    await notesTextarea.fill('Zeile 1\nZeile 2\nZeile 3\nZeile 4\nZeile 5\nZeile 6');
    const noteMetrics = await notesTextarea.evaluate((el) => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      overflowY: window.getComputedStyle(el).overflowY,
    }));
    expect(noteMetrics.overflowY).toBe('hidden');
    expect(noteMetrics.scrollHeight).toBeLessThanOrEqual(noteMetrics.clientHeight + 1);

    // 5. Ticket 07 & 08: Edit mode top-left <X> returns to detail view, and description/step textareas have no scrollbars
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await expect(page.getByRole('heading', { name: 'Rezept bearbeiten' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Zurück zur Sammlung' })).toHaveCount(0);
    const cancelEditBtn = page.getByRole('button', { name: 'Bearbeiten abbrechen' });
    await expect(cancelEditBtn).toBeVisible();

    const descTextarea = page.getByLabel('Beschreibung');
    await descTextarea.fill('Absatz 1\nAbsatz 2\nAbsatz 3\nAbsatz 4\nAbsatz 5\nAbsatz 6');
    const descMetrics = await descTextarea.evaluate((el) => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      overflowY: window.getComputedStyle(el).overflowY,
    }));
    expect(descMetrics.overflowY).toBe('hidden');
    expect(descMetrics.scrollHeight).toBeLessThanOrEqual(descMetrics.clientHeight + 1);

    const stepTextarea = page.getByRole('textbox', { name: 'Schritt 1', exact: true });
    await stepTextarea.fill('Schrittzeile 1\nSchrittzeile 2\nSchrittzeile 3\nSchrittzeile 4');
    const stepMetrics = await stepTextarea.evaluate((el) => ({
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      overflowY: window.getComputedStyle(el).overflowY,
    }));
    expect(stepMetrics.overflowY).toBe('hidden');
    expect(stepMetrics.scrollHeight).toBeLessThanOrEqual(stepMetrics.clientHeight + 1);

    // Ticket 09: In-step edit chip & +Zutat BottomSheet chips truncate on single line
    const editChip = page.getByRole('button', {
      name: `${longIngredientName} aus Schritt 1 entfernen`,
    });
    expect((await editChip.boundingBox()).height).toBeLessThanOrEqual(36);
    await page.getByRole('button', { name: 'Zutat zu Schritt 1 zuordnen' }).click();
    const stepDialog = page.getByRole('dialog', { name: 'Zutaten für Schritt 1' });
    await expect(stepDialog).toBeVisible();
    const activeSheetChip = stepDialog.getByRole('button', {
      name: `${longIngredientName} abwählen`,
    });
    expect((await activeSheetChip.boundingBox()).height).toBeLessThanOrEqual(38);
    await assertAccessibility(page, 'Schritt-Zutaten-Sheet mit langer Zutat');
    await stepDialog.getByRole('button', { name: 'Übernehmen' }).click();

    // Ticket 07 & Ticket 05: Clean cancel exits immediately; dirty cancel (X or Abbrechen) prompts confirmation dialog
    await page.getByLabel('Titel *').fill('Verworfener Titel');
    await cancelEditBtn.click();
    const discardDialog = page.getByRole('dialog', { name: 'Änderungen verwerfen?' });
    await expect(discardDialog).toBeVisible();
    await expect(
      discardDialog.getByText('Deine ungespeicherten Änderungen an diesem Rezept gehen verloren.'),
    ).toBeVisible();

    await discardDialog.getByRole('button', { name: 'Weiter bearbeiten' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(page.getByLabel('Titel *')).toHaveValue('Verworfener Titel');

    await page.getByRole('button', { name: 'Abbrechen', exact: true }).click();
    await expect(discardDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(discardDialog).toBeHidden();
    await expect(page.getByLabel('Titel *')).toHaveValue('Verworfener Titel');

    await cancelEditBtn.click();
    await expect(discardDialog).toBeVisible();
    await discardDialog.getByRole('button', { name: 'Verwerfen' }).click();
    await expect(discardDialog).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/rezept/${createdRecipe.id}$`));
    await expect(page.getByRole('heading', { name: 'Toskana-Testgericht' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Rezept bearbeiten' })).toHaveCount(0);

    // Clean cancel (no edits) closes immediately without dialog
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await expect(page.getByRole('heading', { name: 'Rezept bearbeiten' })).toBeVisible();
    await page.getByRole('button', { name: 'Bearbeiten abbrechen' }).click();
    await expect(page.getByRole('dialog', { name: 'Änderungen verwerfen?' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Rezept bearbeiten' })).toHaveCount(0);

    // 6. Ticket 09: Verify long ingredient chip truncation on CollectionPage, SettingsPantryPage, ShoppingPage
    await page.goto('/');
    await page.getByRole('button', { name: 'Was hast du da? Zutaten auswählen' }).click();
    const pantryDialog = page.getByRole('dialog', { name: 'Was hast du da?' });
    await pantryDialog.getByRole('searchbox', { name: 'Zutat suchen' }).fill('Toskana');
    const longPantryBtn = pantryDialog.getByRole('button', { name: /Extra natives/i }).first();
    expect((await longPantryBtn.boundingBox()).height).toBeLessThanOrEqual(38);
    await longPantryBtn.click();
    await pantryDialog.getByRole('button', { name: /1 Rezept anzeigen/i }).click();
    const selectedFilterChip = page.getByRole('button', { name: `${longIngredientName} entfernen` });
    expect((await selectedFilterChip.boundingBox()).height).toBeLessThanOrEqual(36);
    await assertAccessibility(page, 'Sammlung mit langer Filter-Zutat');

    await page.goto('/einstellungen/grundzutaten');
    await page.getByLabel('Neue Grundzutat').fill(longIngredientName);
    await page.getByRole('button', { name: 'Grundzutat hinzufügen' }).click();
    const pantryChip = page.getByRole('button', { name: `${longIngredientName} entfernen` });
    await expect(pantryChip).toBeVisible();
    expect((await pantryChip.boundingBox()).height).toBeLessThanOrEqual(38);
    await assertAccessibility(page, 'Grundzutaten mit langer Zutat');

    await page.goto('/einkauf');
    await page.getByLabel('Neuer Einkaufsartikel').fill(longIngredientName);
    await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
    const shopGrid = page.locator('[aria-label="Offene Einkaufsartikel"]');
    await shopGrid.getByRole('button', { name: new RegExp(longIngredientName.slice(0, 20)) }).click();
    const recentChip = page
      .locator('section[aria-label="Kürzlich abgehakt"]')
      .getByRole('button', { name: new RegExp(longIngredientName.slice(0, 20)) });
    await expect(recentChip).toBeVisible();
    expect((await recentChip.boundingBox()).height).toBeLessThanOrEqual(36);
    await assertAccessibility(page, 'Einkauf Kürzlich abgehakt mit langer Zutat');
  });

  test('Accessibility-Check & Harter Negativ-Check (§7 Out-of-Scope) auf allen Nutzer-Routen', async ({
    page,
  }) => {
    const routes = [
      { path: '/', label: 'Sammlung (/)', isDetailRoute: false },
      { path: '/import', label: 'Import (/import)', isDetailRoute: false },
      { path: '/einkauf', label: 'Einkauf (/einkauf)', isDetailRoute: false },
      { path: '/einstellungen', label: 'Einstellungen (/einstellungen)', isDetailRoute: false },
      { path: '/einstellungen/einheiten', label: 'Einheiten (/einstellungen/einheiten)', isDetailRoute: false },
      { path: '/einstellungen/grundzutaten', label: 'Grundzutaten (/einstellungen/grundzutaten)', isDetailRoute: false },
    ];

    for (const r of routes) {
      await page.goto(r.path);
      await page.waitForLoadState('networkidle');
      await assertAccessibility(page, r.label);
      await assertNoOutOfScopeElements(page, r.label, { isDetailRoute: r.isDetailRoute });
    }

    // /rezept/:id (view + edit mode)
    await page.goto('/');
    await page.locator('section[aria-label="Rezeptsammlung"] a[href^="/rezept/"]').first().click();
    await expect(page).toHaveURL(/\/rezept\/\d+/);
    await page.waitForLoadState('networkidle');
    await assertAccessibility(page, 'Rezeptdetail (/rezept/:id)');
    await assertNoOutOfScopeElements(page, 'Rezeptdetail (/rezept/:id)', { isDetailRoute: true });

    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await assertAccessibility(page, 'Rezept bearbeiten (/rezept/:id)');
    await assertNoOutOfScopeElements(page, 'Rezept bearbeiten (/rezept/:id)', { isDetailRoute: true });
  });

  test('Admin-Reset über /admin stellt 6 Seed-Rezepte, leere Einkaufsliste, METRIC & 6 Grundzutaten wieder her', async ({
    page,
  }) => {
    // Mutate state first
    await page.goto('/einstellungen/einheiten');
    await page.getByRole('button', { name: /US-Einheiten/i }).click();
    await expect(page.getByText('Einheitensystem gespeichert.')).toBeVisible();

    await page.goto('/einstellungen/grundzutaten');
    await page.getByLabel('Neue Grundzutat').fill('Kreuzkümmel');
    await page.getByRole('button', { name: 'Grundzutat hinzufügen' }).click();
    await expect(page.getByRole('heading', { name: 'Deine Grundzutaten (7)' })).toBeVisible();

    await page.goto('/einkauf');
    await page.getByLabel('Neuer Einkaufsartikel').fill('Testartikel');
    await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
    await expect(page.getByText('Testartikel')).toBeVisible();

    // Perform reset via /admin UI
    await page.goto('/admin');
    await page.getByLabel('Admin-Schlüssel').fill(ADMIN_RESET_KEY);
    await page.getByRole('button', { name: 'Testdaten auf Ausgangszustand zurücksetzen' }).click();

    await expect(page.getByText('Ausgangszustand wiederhergestellt')).toBeVisible();
    await expect(page.getByText(/6 Seed-Rezepte aktiv, Einheitensystem: METRIC/i)).toBeVisible();

    // Verify clean state across routes
    await page.goto('/');
    await expect(page.locator('section[aria-label="Rezeptsammlung"] a[href^="/rezept/"]')).toHaveCount(
      6,
    );
    await page.goto('/einkauf');
    await expect(page.getByText('Deine Einkaufsliste ist leer.')).toBeVisible();
    await page.goto('/einstellungen');
    await expect(page.getByRole('link', { name: /Einheiten/i })).toContainText('Metrisch');
    await expect(page.getByRole('link', { name: /Grundzutaten/i })).toContainText('6 Zutaten');
  });

  test('Ticket 01: Suche, Zutaten-Filter und Sortierung bleiben über URL-Parameter beim Zurücknavigieren erhalten', async ({
    page,
  }) => {
    const getSearchParams = () => new URL(page.url()).searchParams;
    const assertFilteredStateActive = async () => {
      const cards = page.locator('section[aria-label="Rezeptsammlung"] a[href^="/rezept/"]');
      await expect(page).toHaveURL(/[?&]q=Pasta/);
      expect(getSearchParams().getAll('zutat')).toEqual(['Tomaten', 'Zwiebel']);
      expect(getSearchParams().get('q')).toBe('Pasta');
      expect(getSearchParams().get('sort')).toBe('duration');

      await expect(page.getByRole('button', { name: 'Tomaten entfernen' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Zwiebel entfernen' })).toBeVisible();
      await expect(page.getByRole('searchbox', { name: /Nach Gericht oder Zutaten suchen/i })).toHaveValue('Pasta');
      await expect(page.getByRole('button', { name: 'Sortierung wählen' })).toContainText('Dauer');
      await expect(page.getByText('1 Treffer')).toBeVisible();
      await expect(cards).toHaveCount(1);
      await expect(page.getByRole('heading', { name: 'Cremige Tomaten-Pasta' })).toBeVisible();
    };

    await page.goto('/');
    const cards = page.locator('section[aria-label="Rezeptsammlung"] a[href^="/rezept/"]');
    await expect(cards).toHaveCount(6);
    expect(new URL(page.url()).search).toBe('');

    // 1. Select ingredients via "Was hast du da?"
    await page.getByRole('button', { name: 'Was hast du da? Zutaten auswählen' }).click();
    const pantryDialog = page.getByRole('dialog', { name: 'Was hast du da?' });
    await expect(pantryDialog).toBeVisible();
    const sheetSearch = pantryDialog.getByRole('searchbox', { name: 'Zutat suchen' });
    await sheetSearch.fill('Tomaten');
    await pantryDialog.getByRole('button', { name: /^Tomaten\b/i }).first().click();
    await sheetSearch.fill('Zwiebel');
    await pantryDialog.getByRole('button', { name: /^Zwiebel\b/i }).first().click();
    await pantryDialog.getByRole('button', { name: /2 Rezepte anzeigen/i }).click();
    await expect(pantryDialog).toBeHidden();
    await expect(page.getByText('2 Treffer')).toBeVisible();
    expect(getSearchParams().getAll('zutat')).toEqual(['Tomaten', 'Zwiebel']);
    expect(getSearchParams().has('sort')).toBe(false);

    // 2. Change sort to "Dauer" (-> sort=duration) and verify default "az" omits sort param
    await page.getByRole('button', { name: 'Sortierung wählen' }).click();
    await page.getByRole('radio', { name: /Dauer \(schnellste zuerst\)/i }).click();
    expect(getSearchParams().get('sort')).toBe('duration');
    await expect(page.getByRole('button', { name: 'Sortierung wählen' })).toContainText('Dauer');

    await page.getByRole('button', { name: 'Sortierung wählen' }).click();
    await page.getByRole('radio', { name: /Alphabetisch \(A–Z\)/i }).click();
    expect(getSearchParams().has('sort')).toBe(false);

    await page.getByRole('button', { name: 'Sortierung wählen' }).click();
    await page.getByRole('radio', { name: /Dauer \(schnellste zuerst\)/i }).click();
    expect(getSearchParams().get('sort')).toBe('duration');

    // 3. Enter search query -> updates q param
    const searchInput = page.getByRole('searchbox', { name: /Nach Gericht oder Zutaten suchen/i });
    await searchInput.fill('Pasta');
    await assertFilteredStateActive();

    // 4. Navigate to recipe detail and return via "Zurück zur Sammlung"
    await page.getByRole('link', { name: /Cremige Tomaten-Pasta/i }).click();
    await expect(page).toHaveURL(/\/rezept\/\d+/);
    await page.getByRole('button', { name: 'Zurück zur Sammlung' }).click();
    await assertFilteredStateActive();

    // 5. Edit + save recipe on /rezept/:id and return via "Zurück zur Sammlung"
    await page.getByRole('link', { name: /Cremige Tomaten-Pasta/i }).click();
    await expect(page).toHaveURL(/\/rezept\/\d+/);
    await page.getByRole('button', { name: 'Bearbeiten' }).click();
    await page.getByLabel('Vorb. (Min)').fill('12');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.locator('section[aria-label="Aufwand"]').getByText('12 Min.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Zurück zur Sammlung' }).click();
    await assertFilteredStateActive();

    // 6. Browser back (page.goBack()) from /rezept/:id also restores filtered state
    await page.getByRole('link', { name: /Cremige Tomaten-Pasta/i }).click();
    await expect(page).toHaveURL(/\/rezept\/\d+/);
    await page.goBack();
    await assertFilteredStateActive();

    // 7. Navigating to Settings and back via "Zurück zur Sammlung" preserves filtered state
    await page.getByRole('link', { name: 'Einstellungen' }).click();
    await expect(page).toHaveURL(/\/einstellungen$/);
    await page.getByRole('link', { name: 'Zurück zur Sammlung' }).click();
    await assertFilteredStateActive();

    // 8. Explicit reset via × and "Leeren" clears filter params cleanly
    await page.getByRole('button', { name: 'Suche zurücksetzen' }).click();
    await expect(searchInput).toHaveValue('');
    expect(getSearchParams().has('q')).toBe(false);
    expect(getSearchParams().getAll('zutat')).toEqual(['Tomaten', 'Zwiebel']);
    await expect(page.getByText('2 Treffer')).toBeVisible();

    await page.getByRole('button', { name: 'Tomaten entfernen' }).click();
    expect(getSearchParams().getAll('zutat')).toEqual(['Zwiebel']);
    await expect(page.getByText('3 Treffer')).toBeVisible();

    await page.getByRole('button', { name: 'Leeren', exact: true }).click();
    expect(getSearchParams().getAll('zutat')).toEqual([]);
    expect(getSearchParams().get('sort')).toBe('duration');
    await expect(page.getByText('6 Rezepte')).toBeVisible();

    await page.getByRole('button', { name: 'Sortierung wählen' }).click();
    await page.getByRole('radio', { name: /Alphabetisch \(A–Z\)/i }).click();
    expect(new URL(page.url()).search).toBe('');
  });

  test('V4 Ticket 01: Zutat fehlt? Skeletons, lange Ratio ohne Horizontal-Overflow & stabile Sheet-Höhe', async ({
    page,
    request,
  }) => {
    const createRes = await request.post('/api/recipes', {
      data: {
        title: 'Backpulver-Rührkuchen',
        servings: 4,
        prepTimeMinutes: 10,
        cookTimeMinutes: 30,
        ingredients: [
          { name: 'Backpulver', amount: 1, unit: 'Pck.', stepNumber: 1, orderIndex: 0 },
          { name: 'Mehl', amount: 250, unit: 'g', stepNumber: 1, orderIndex: 1 },
          { name: 'Eier', amount: 3, unit: 'Stk.', stepNumber: 1, orderIndex: 2 },
        ],
        instructions: [{ stepNumber: 1, text: 'Alle Zutaten verrühren und backen.' }],
      },
    });
    expect(createRes.ok()).toBeTruthy();
    const created = await createRes.json();

    const longRatio =
      'ca. 1 TL Natron + 1 TL Zitronensaft oder Apfelessig pro 1 TL Backpulver (sofort verarbeiten!)';
    expect(longRatio.length).toBeGreaterThan(90);

    await page.route('**/api/substitutes', async (route) => {
      const payload = route.request().postDataJSON();
      await new Promise((r) => setTimeout(r, 450));
      if (payload?.ingredient === 'Backpulver') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            substitutes: [
              {
                name: 'Natron + Säure',
                ratio: longRatio,
                hint: 'Sofort nach dem Verrühren in den vorgeheizten Backofen schieben.',
              },
              {
                name: 'Hirschhornsalz',
                ratio: '1:1',
                hint: 'Eher für flaches Gebäck wie Kekse geeignet.',
              },
              {
                name: 'Weinsteinbackpulver',
                ratio: '1:1',
                hint: 'Direkt als gleichwertiger Ersatz verwendbar.',
              },
            ],
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          substitutes: [
            { name: 'Dinkelmehl Type 630', ratio: '1:1', hint: 'Gleiche Menge verwenden.' },
            { name: 'Weizenvollkornmehl', ratio: '1:1', hint: 'Etwas mehr Flüssigkeit zugeben.' },
            { name: 'Hafermehl', ratio: '1:1', hint: 'Für milden Geschmack.' },
          ],
        }),
      });
    });

    await page.goto(`/rezept/${created.id}`);
    await page.getByRole('button', { name: /Zutat fehlt\? Ersatz finden/i }).click();

    const subDialog = page.getByRole('dialog', { name: 'Zutat fehlt?' });
    await expect(subDialog).toBeVisible();

    const loadingStatus = subDialog.locator('[aria-busy="true"][aria-label="Suche passende Alternativen…"]');
    await expect(loadingStatus).toBeVisible();
    await expect(loadingStatus.locator('> div')).toHaveCount(3);

    const footerBtn = subDialog.getByRole('button', { name: 'Ersatzzutat wählen' });
    const loadingDialogBox = await subDialog.boundingBox();
    const loadingFooterBox = await footerBtn.boundingBox();
    expect(loadingDialogBox).not.toBeNull();
    expect(loadingFooterBox).not.toBeNull();

    const longRatioCard = subDialog.getByRole('button', { name: /Natron \+ Säure/i });
    await expect(longRatioCard).toBeVisible();
    await expect(loadingStatus).toHaveCount(0);
    await expect(subDialog.getByText(longRatio)).toBeVisible();

    const loadedDialogBox = await subDialog.boundingBox();
    const loadedFooterBox = await footerBtn.boundingBox();
    expect(Math.abs(loadedDialogBox.height - loadingDialogBox.height)).toBeLessThanOrEqual(4);
    expect(Math.abs(loadedFooterBox.y - loadingFooterBox.y)).toBeLessThanOrEqual(4);

    // No horizontal overflow on BottomSheet scroll container, card, or document
    const overflowInfo = await subDialog.evaluate((dialogEl) => {
      const scrollContainer = dialogEl.querySelector('div.overflow-y-auto.overflow-x-hidden');
      const cardBtn = Array.from(dialogEl.querySelectorAll('button')).find((b) =>
        (b.textContent || '').includes('Natron + Säure'),
      );
      return {
        scrollContainerOk: scrollContainer
          ? scrollContainer.scrollWidth <= scrollContainer.clientWidth
          : false,
        cardOk: cardBtn ? cardBtn.scrollWidth <= cardBtn.clientWidth : false,
        docOk: document.documentElement.scrollWidth <= window.innerWidth + 2,
      };
    });
    expect(overflowInfo).toEqual({ scrollContainerOk: true, cardOk: true, docOk: true });

    // Switching ingredients keeps sheet height / footer stable across loading -> loaded
    await subDialog.getByRole('button', { name: 'Mehl', exact: true }).click();
    await expect(loadingStatus).toBeVisible();
    await expect(loadingStatus.locator('> div')).toHaveCount(3);
    const switchLoadingBox = await subDialog.boundingBox();
    const switchLoadingFooter = await footerBtn.boundingBox();
    expect(Math.abs(switchLoadingBox.height - loadedDialogBox.height)).toBeLessThanOrEqual(4);

    await expect(subDialog.getByRole('button', { name: /Dinkelmehl Type 630/i })).toBeVisible();
    const switchLoadedBox = await subDialog.boundingBox();
    const switchLoadedFooter = await footerBtn.boundingBox();
    expect(Math.abs(switchLoadedBox.height - switchLoadingBox.height)).toBeLessThanOrEqual(4);
    expect(Math.abs(switchLoadedFooter.y - switchLoadingFooter.y)).toBeLessThanOrEqual(4);
  });

  test('V4 Ticket 03, 04 & 05: Schnelle Suche (Entkopplung), Pantry-Sheet feste Höhe + sticky Suche & Scroll-Reset', async ({
    page,
    request,
  }) => {
    // Seed 10 extra recipes (16 total) with 6-7 unique ingredients each (~65+ unique ingredients)
    // so Pantry "Kombinierbar" overflows the 85vh sheet body and Collection page is comfortably scrollable
    const extraRecipes = [
      { title: 'Apfelstrudel', ings: ['Apfel', 'Zimt', 'Rosinen', 'Vanilleschote', 'Puderzucker', 'Strudelteig', 'Mandeln'] },
      { title: 'Bananenbrot', ings: ['Banane', 'Walnüsse', 'Ahornsirup', 'Natron', 'Muskatnuss', 'Leinsamen'] },
      { title: 'Dinkelbrot', ings: ['Dinkelmehl', 'Sauerteig', 'Kümmel', 'Koriander', 'Fenchelsamen', 'Meersalz'] },
      { title: 'Erdbeerkuchen', ings: ['Erdbeeren', 'Mascarpone', 'Gelatine', 'Biskuitboden', 'Limette', 'Minze'] },
      { title: 'Kartoffelsuppe', ings: ['Sellerie', 'Porree', 'Lauch', 'Majoran', 'Lorbeerblatt', 'Muskatblüte'] },
      { title: 'Gemüselasagne', ings: ['Aubergine', 'Ricotta', 'Mozzarella', 'Basilikum', 'Oregano', 'Thymian'] },
      { title: 'Minestrone', ings: ['Zucchini', 'Staudensellerie', 'Weiße Bohnen', 'Wirsing', 'Rosmarin', 'Salbei'] },
      { title: 'Pizzateig', ings: ['Frischhefe', 'Hartweizengrieß', 'Backmalz', 'Pizzamehl', 'Meersalzflocken', 'Peperoni'] },
      { title: 'Zucchinipuffer', ings: ['Petersilie', 'Dill', 'Schnittlauch', 'Fetakäse', 'Paniermehl', 'Schmand'] },
      { title: 'Kürbisrisotto', ings: ['Hokkaidokürbis', 'Risottoreis', 'Weißwein', 'Schalotte', 'Kürbiskerne', 'Kürbiskernöl'] },
    ];
    for (const item of extraRecipes) {
      const res = await request.post('/api/recipes', {
        data: {
          title: item.title,
          servings: 2,
          prepTimeMinutes: 10,
          cookTimeMinutes: 20,
          ingredients: item.ings.map((name, orderIndex) => ({
            name,
            amount: 100,
            unit: 'g',
            stepNumber: 1,
            orderIndex,
          })),
          instructions: [{ stepNumber: 1, text: 'Zubereiten.' }],
        },
      });
      expect(res.ok()).toBeTruthy();
    }

    await page.goto('/');
    const cards = page.locator('section[aria-label="Rezeptsammlung"] a[href^="/rezept/"]');
    await expect(cards).toHaveCount(16);

    // Ticket 04: "Was hast du da?" sheet maintains fixed height (<= 2 px) and sticky search stays visible on scroll
    await page.getByRole('button', { name: 'Was hast du da? Zutaten auswählen' }).click();
    const pantryDialog = page.getByRole('dialog', { name: 'Was hast du da?' });
    await expect(pantryDialog).toBeVisible();

    const sheetSearch = pantryDialog.getByRole('searchbox', { name: 'Zutat suchen' });
    const baseHeight = (await pantryDialog.boundingBox()).height;

    await sheetSearch.fill('Milch');
    await expect(pantryDialog.getByRole('button', { name: /^Milch\b/i })).toBeVisible();
    const milchHeight = (await pantryDialog.boundingBox()).height;
    expect(Math.abs(milchHeight - baseHeight)).toBeLessThanOrEqual(2);

    await sheetSearch.fill('zzzzzz');
    await expect(pantryDialog.getByText('Keine weiteren Zutaten gefunden.')).toBeVisible();
    const emptyHeight = (await pantryDialog.boundingBox()).height;
    expect(Math.abs(emptyHeight - baseHeight)).toBeLessThanOrEqual(2);

    await pantryDialog.getByRole('button', { name: 'Zutatensuche zurücksetzen' }).click();
    const searchBoxBeforeScroll = await sheetSearch.boundingBox();
    const scrolled = await pantryDialog.evaluate((dialogEl) => {
      const scrollBody = dialogEl.querySelector('div.flex-1.min-h-0.overflow-y-auto');
      if (!scrollBody) return false;
      scrollBody.scrollTop = 250;
      return scrollBody.scrollTop > 0;
    });
    expect(scrolled).toBe(true);
    await expect(sheetSearch).toBeInViewport();
    const searchBoxAfterScroll = await sheetSearch.boundingBox();
    expect(Math.abs(searchBoxAfterScroll.y - searchBoxBeforeScroll.y)).toBeLessThanOrEqual(1);

    await pantryDialog.getByRole('button', { name: 'Zutatenauswahl schließen' }).click();
    await expect(pantryDialog).toBeHidden();

    // Ticket 03: Rapid pressSequentially loses 0 chars, updates ?q= after debounce, and immediate card click preserves ?q= on back
    const searchInput = page.getByRole('searchbox', { name: /Nach Gericht oder Zutaten suchen/i });
    await searchInput.click();
    await searchInput.pressSequentially('Linsencurry', { delay: 0 });
    await expect(searchInput).toHaveValue('Linsencurry');
    await expect(page).toHaveURL(/\?q=Linsencurry/);
    await expect(cards).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Rotes Linsencurry' })).toBeVisible();

    await page.getByRole('button', { name: 'Suche zurücksetzen' }).click();
    await expect(cards).toHaveCount(16);

    // Immediate click after rapid typing (before 275ms debounce completes)
    await searchInput.click();
    await searchInput.pressSequentially('Pasta', { delay: 0 });
    await expect(searchInput).toHaveValue('Pasta');
    await page.getByRole('link', { name: /Cremige Tomaten-Pasta/i }).click();
    await expect(page).toHaveURL(/\/rezept\/\d+/);

    await page.getByRole('button', { name: 'Zurück zur Sammlung' }).click();
    await expect(page).toHaveURL(/\?q=Pasta/);
    await expect(searchInput).toHaveValue('Pasta');
    await expect(page.getByRole('heading', { name: 'Cremige Tomaten-Pasta' })).toBeVisible();

    await page.getByRole('link', { name: /Cremige Tomaten-Pasta/i }).click();
    await expect(page).toHaveURL(/\/rezept\/\d+/);
    await page.goBack();
    await expect(page).toHaveURL(/\?q=Pasta/);
    await expect(searchInput).toHaveValue('Pasta');

    await page.getByRole('button', { name: 'Suche zurücksetzen' }).click();
    await expect(cards).toHaveCount(16);

    // Ticket 05: Pure query-param change on / preserves scrollY; navigating to /rezept/:id resets scrollY to 0
    await page.evaluate(() => window.scrollTo(0, 600));
    await expect
      .poll(async () => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(300);

    await page.getByRole('button', { name: 'Sortierung wählen' }).evaluate((el) => el.click());
    await page.getByRole('radio', { name: /Dauer \(schnellste zuerst\)/i }).click();
    await expect(page).toHaveURL(/\?sort=duration/);
    await page.waitForTimeout(150);
    const scrollAfterSort = await page.evaluate(() => window.scrollY);
    expect(scrollAfterSort).toBeGreaterThan(300);

    await cards.last().click();
    await expect(page).toHaveURL(/\/rezept\/\d+/);
    await expect(page.getByRole('button', { name: 'Zurück zur Sammlung' })).toBeInViewport();
    await expect(page.locator('img').first()).toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('V4 Ticket 06: Bring!-Export Fehlerbehandlung (leere Liste, lokale URL, Public-Origin 2s-Fallback)', async ({
    page,
    context,
  }) => {
    await page.goto('/einkauf');
    const bringButton = page.getByRole('button', { name: /Zu Bring! hinzufügen/i });
    await expect(bringButton).toBeVisible();

    // 1. Empty list notice
    await bringButton.click();
    const emptyAlert = page.getByRole('alert');
    await expect(emptyAlert).toBeVisible();
    await expect(emptyAlert).toContainText('Deine Einkaufsliste ist leer');
    await expect(emptyAlert.getByRole('button', { name: 'Als Text kopieren' })).toHaveCount(0);
    await emptyAlert.getByRole('button', { name: 'Bring!-Hinweis schließen' }).click();
    await expect(emptyAlert).toHaveCount(0);

    // Add 1 item
    await page.getByLabel('Neuer Einkaufsartikel').fill('Hafermilch');
    await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
    await expect(page.locator('[aria-label="Offene Einkaufsartikel"]').getByRole('button', { name: /Hafermilch/ })).toBeVisible();

    // 2. Local origin notice + working "Als Text kopieren" fallback button
    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await page.evaluate(() => {
      window.__copiedText = '';
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (txt) => {
            window.__copiedText = txt;
          },
        },
      });
    });

    await bringButton.click();
    const localAlert = page.getByRole('alert');
    await expect(localAlert).toBeVisible();
    await expect(localAlert).toContainText('Bring! kann lokale Adressen nicht abrufen');
    const fallbackCopyBtn = localAlert.getByRole('button', { name: 'Als Text kopieren' });
    await expect(fallbackCopyBtn).toBeVisible();
    await fallbackCopyBtn.click();
    await expect(page.getByText('Als Text kopiert!')).toBeVisible();
    expect(await page.evaluate(() => window.__copiedText)).toContain('Hafermilch');
    await localAlert.getByRole('button', { name: 'Bring!-Hinweis schließen' }).click();

    // 3. Public-origin 2 s fallback banner (stub window.open returning null so document.hidden remains false)
    await page.evaluate(() => {
      window.__REZEPTBUCH_ORIGIN_OVERRIDE__ = 'https://rezeptbuch.example.com';
      window.__openedBringUrls = [];
      window.open = (url) => {
        window.__openedBringUrls.push(url);
        return null;
      };
    });

    await bringButton.click();
    const openedUrls = await page.evaluate(() => window.__openedBringUrls);
    expect(openedUrls).toHaveLength(1);
    expect(openedUrls[0]).toContain('https://api.getbring.com/rest/bringrecipes/deeplink?url=');
    expect(openedUrls[0]).toContain('source=web');
    expect(openedUrls[0]).toContain('baseQuantity=1');
    expect(openedUrls[0]).toContain('requestedQuantity=1');
    expect(decodeURIComponent(openedUrls[0])).toContain('https://rezeptbuch.example.com/api/shopping/bring-export');

    const timeoutAlert = page.getByRole('alert');
    await expect(timeoutAlert).toBeVisible({ timeout: 5000 });
    await expect(timeoutAlert).toContainText('Die Bring!-App wurde auf diesem Gerät nicht gefunden');
    await expect(timeoutAlert.getByRole('button', { name: 'Als Text kopieren' })).toBeVisible();
  });

  if (SCREENSHOT_DIR) {
    test('Visual Audit Capture: Alle 18 Figma Screens/Sheets im 390x844 Viewport', async ({
      page,
      request,
    }) => {
      fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

      const snap = async (filename, { fullPage = false } = {}) => {
        await page.evaluate(() => document.fonts?.ready);
        await page.waitForTimeout(200);
        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, filename),
          fullPage,
        });
      };

      // 01 Startseite (70:391)
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      await assertAllRecipeImagesLoaded(page);
      await snap('01_startseite_70_391.png');

      // 02 Sortieren-Sheet (126:82)
      await page.getByRole('button', { name: 'Sortierung wählen' }).click();
      await expect(page.getByRole('dialog', { name: 'Sortieren nach' })).toBeVisible();
      await snap('02_sortieren_sheet_126_82.png');
      await page.getByRole('button', { name: 'Sortierung schließen' }).click();

      // 03 Was-hast-du-da-Sheet (115:1726)
      await page.getByRole('button', { name: 'Was hast du da? Zutaten auswählen' }).click();
      const pantryDialog = page.getByRole('dialog', { name: 'Was hast du da?' });
      await expect(pantryDialog).toBeVisible();
      await pantryDialog.getByRole('button', { name: /^Tomaten\b/i }).first().click();
      await pantryDialog.getByRole('button', { name: /^Zwiebel\b/i }).first().click();
      await snap('03_was_hast_du_da_sheet_115_1726.png');

      // 04 Trefferliste (142:1889)
      await pantryDialog.getByRole('button', { name: /2 Rezepte anzeigen/i }).click();
      await expect(page.getByText('2 Treffer')).toBeVisible();
      await snap('04_trefferliste_142_1889.png');

      // 05 Rezeptdetail (70:196) — Cremige Tomaten-Pasta (+ below-the-fold)
      await page.getByRole('link', { name: /Cremige Tomaten-Pasta/i }).click();
      await expect(page).toHaveURL(/\/rezept\/\d+/);
      await page.waitForLoadState('networkidle');
      await snap('05_rezeptdetail_70_196.png');
      await snap('05b_rezeptdetail_below_70_196.png', { fullPage: true });

      // 06 Zutat-fehlt-Sheet (105:83) — Sahne -> Kokosmilch
      await page.getByRole('button', { name: /Zutat fehlt\? Ersatz finden/i }).click();
      const subDialog = page.getByRole('dialog', { name: 'Zutat fehlt?' });
      await expect(subDialog).toBeVisible();
      await subDialog.getByRole('button', { name: 'Sahne', exact: true }).click();
      await expect(subDialog.getByText('Kokosmilch')).toBeVisible();
      await subDialog.getByRole('button', { name: /Kokosmilch/i }).click();
      await snap('06_zutat_fehlt_sheet_105_83.png');

      // 07 Detail mit aktiver Ersetzung (90:1049) (+ below-the-fold)
      await subDialog.getByRole('button', { name: 'Ersatzzutat wählen' }).click();
      await expect(page.locator('section[aria-label="Zutaten"] .line-through', { hasText: 'Sahne' })).toBeVisible();
      await snap('07_detail_aktive_ersetzung_90_1049.png');
      await snap('07b_detail_aktive_ersetzung_below_90_1049.png', { fullPage: true });

      // 08 Auf-Einkaufsliste-Sheet (170:73)
      await page.getByRole('button', { name: 'Auf Einkaufsliste' }).click();
      await expect(page.getByRole('dialog', { name: 'Auf die Einkaufsliste' })).toBeVisible();
      await snap('08_auf_einkaufsliste_sheet_170_73.png');
      await page.getByRole('button', { name: 'Auswahl schließen' }).click();

      // 09 Rezept bearbeiten (115:1231) (+ below-the-fold with unit combobox open)
      await page.getByRole('button', { name: 'Bearbeiten' }).click();
      await expect(page.getByRole('heading', { name: 'Rezept bearbeiten' })).toBeVisible();
      await snap('09_rezept_bearbeiten_115_1231.png');
      await page.getByRole('combobox', { name: 'Einheit Zutat 1' }).click();
      await expect(page.getByRole('listbox', { name: 'Einheitenvorschläge Zutat 1' })).toBeVisible();
      await snap('09b_rezept_bearbeiten_below_115_1231.png', { fullPage: true });

      // 10 Import Standard (146:157)
      await page.goto('/import');
      await page.waitForLoadState('networkidle');
      await snap('10_import_standard_146_157.png');

      // 11 Kopierter Link erkannt (146:74) via mocked clipboard permission
      const recognizedPage = await page.context().newPage();
      try {
        await recognizedPage.addInitScript(() => {
          Object.defineProperty(navigator, 'permissions', {
            configurable: true,
            value: {
              query: async () => ({ state: 'granted' }),
            },
          });
          Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: {
              readText: async () =>
                'https://www.chefkoch.de/rezepte/12345/tomatenpasta.html',
            },
          });
        });
        await recognizedPage.goto('/import');
        await expect(
          recognizedPage.getByRole('heading', { name: 'Kopierter Link erkannt' }),
        ).toBeVisible();
        await recognizedPage.evaluate(() => document.fonts?.ready);
        await recognizedPage.waitForTimeout(200);
        await recognizedPage.screenshot({
          path: path.join(SCREENSHOT_DIR, '11_import_erkannt_146_74.png'),
          fullPage: false,
        });
      } finally {
        await recognizedPage.close();
      }

      // 12 Wird importiert (153:143)
      const loadingPage = await page.context().newPage();
      try {
        await loadingPage.route('**/api/import/url', async (route) => {
          await new Promise((r) => setTimeout(r, 1800));
          await route.abort().catch(() => {});
        });
        await loadingPage.goto('/import');
        await loadingPage.getByLabel('Rezept-Link eingeben').fill('https://www.chefkoch.de/rezepte/12345/tomatenpasta.html');
        await loadingPage.getByRole('button', { name: 'Link importieren', exact: true }).click();
        await expect(loadingPage.getByRole('heading', { name: 'Rezept wird importiert' })).toBeVisible();
        await loadingPage.evaluate(() => document.fonts?.ready);
        await loadingPage.waitForTimeout(200);
        await loadingPage.screenshot({
          path: path.join(SCREENSHOT_DIR, '12_import_wird_importiert_153_143.png'),
          fullPage: false,
        });
      } finally {
        await loadingPage.close();
      }

      // 13 Fehler (153:73)
      const healthForShot = await (await request.get('/api/health')).json();
      if (healthForShot.openaiConfigured) {
        await page.route('**/api/import/screenshot', (route) =>
          route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: JSON.stringify({
              message: 'Die Rezept-URL oder das Bild konnte nicht ausgelesen werden. Bitte prüfe den Link oder versuche es mit einem Screenshot.',
            }),
          }),
        );
      }
      await page.goto('/import');
      await page.locator('input[type="file"]').setInputFiles({
        name: 'test-recipe.png',
        mimeType: 'image/png',
        buffer: ONE_BY_ONE_PNG,
      });
      await expect(page.getByRole('alert')).toBeVisible();
      await snap('13_import_fehler_153_73.png');
      if (healthForShot.openaiConfigured) {
        await page.unroute('**/api/import/screenshot');
      }

      // Populate Shopping List for 14 & 15
      await page.goto('/');
      await page.getByRole('link', { name: /Cremige Tomaten-Pasta/i }).click();
      await page.getByRole('button', { name: 'Auf Einkaufsliste' }).click();
      await page.getByRole('button', { name: /5 Zutaten hinzufügen/i }).click();
      await page.goto('/');
      await page.getByRole('link', { name: /Rotes Linsencurry/i }).click();
      await page.getByRole('button', { name: 'Auf Einkaufsliste' }).click();
      await page.getByRole('button', { name: /6 Zutaten hinzufügen/i }).click();
      await request.post('/api/shopping', { data: { name: 'Sauerteigbrot' } });

      // 14 Einkaufsliste Kachelansicht (146:237) — check off Pasta so Kürzlich abgehakt is populated too
      await page.goto('/einkauf');
      await page.waitForLoadState('networkidle');
      const grid = page.locator('[aria-label="Offene Einkaufsartikel"]');
      await grid.getByRole('button', { name: /^Pasta\b/ }).click();
      await expect(page.locator('section[aria-label="Kürzlich abgehakt"]')).toBeVisible();
      await snap('14_einkaufsliste_kachelansicht_146_237.png');

      // 15 Artikel-Details-Sheet (165:73)
      await longPressTile(page, grid.getByRole('button', { name: /^Tomaten\b/ }));
      await expect(page.getByRole('dialog', { name: 'Tomaten' })).toBeVisible();
      await snap('15_artikel_details_sheet_165_73.png');
      await page.getByRole('button', { name: 'Artikel-Details schließen' }).click();

      // 16 Einstellungen Übersicht (146:436)
      await page.goto('/einstellungen');
      await page.waitForLoadState('networkidle');
      await snap('16_einstellungen_uebersicht_146_436.png');

      // 17 Einheiten (169:73)
      await page.goto('/einstellungen/einheiten');
      await page.waitForLoadState('networkidle');
      await snap('17_einstellungen_einheiten_169_73.png');

      // 18 Grundzutaten (169:129)
      await page.goto('/einstellungen/grundzutaten');
      await page.waitForLoadState('networkidle');
      await snap('18_einstellungen_grundzutaten_169_129.png');
    });
  }
});
