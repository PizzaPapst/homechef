import { BadGatewayException } from '@nestjs/common';
import axios from 'axios';
import * as cheerio from 'cheerio';
import { SourceType } from '@prisma/client';
import { AiService } from '../ai/ai.service';
import { ScraperService } from './scraper.service';
import { SocialMediaService } from './social-media.service';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('ScraperService (Tickets 03, 05, 06, 12, 14)', () => {
  let scraper: ScraperService;
  let aiServiceMock: jest.Mocked<Partial<AiService>>;
  let socialMediaMock: jest.Mocked<Partial<SocialMediaService>>;
  const prevApifyToken = process.env.APIFY_API_TOKEN;
  const prevApifyWebActor = process.env.APIFY_WEB_ACTOR;

  beforeEach(() => {
    jest.resetAllMocks();
    delete process.env.APIFY_API_TOKEN;
    delete process.env.APIFY_WEB_ACTOR;
    aiServiceMock = {
      isConfigured: jest.fn().mockReturnValue(false),
      assertConfigured: jest.fn(),
      enrichImportedRecipe: jest.fn(),
      parseRecipeFromHtml: jest.fn(),
    };
    socialMediaMock = {
      extractRecipe: jest.fn(),
    };
    scraper = new ScraperService(
      aiServiceMock as unknown as AiService,
      socialMediaMock as unknown as SocialMediaService,
    );
  });

  afterEach(() => {
    if (prevApifyToken === undefined) {
      delete process.env.APIFY_API_TOKEN;
    } else {
      process.env.APIFY_API_TOKEN = prevApifyToken;
    }
    if (prevApifyWebActor === undefined) {
      delete process.env.APIFY_WEB_ACTOR;
    } else {
      process.env.APIFY_WEB_ACTOR = prevApifyWebActor;
    }
  });

  describe('extractImageUrl & two-pass JSON-LD @graph (Ticket 05)', () => {
    it('resolves cross-block @id ImageObject references in @graph (Chefkoch/Yoast style)', () => {
      const html = `
        <html>
          <head>
            <script type="application/ld+json">
              {
                "@context": "https://schema.org",
                "@type": "Recipe",
                "name": "Lasagne",
                "image": { "@id": "https://www.chefkoch.de/rezepte/1/Lasagne.html#primaryimage" }
              }
            </script>
            <script type="application/ld+json">
              {
                "@context": "https://schema.org",
                "@graph": [
                  {
                    "@type": "ImageObject",
                    "@id": "https://www.chefkoch.de/rezepte/1/Lasagne.html#primaryimage",
                    "contentUrl": "https://img.chefkoch-cdn.de/rezepte/1/crop-960x540/lasagne.jpg"
                  }
                ]
              }
            </script>
          </head>
          <body></body>
        </html>
      `;
      const $ = cheerio.load(html);
      const found = scraper.extractJsonLdFromCheerio($);
      expect(found).not.toBeNull();
      const imageUrl = scraper.extractImageUrl(
        found!.recipe.image,
        found!.graphById,
        'https://www.chefkoch.de/rezepte/1/Lasagne.html',
      );
      expect(imageUrl).toBe(
        'https://img.chefkoch-cdn.de/rezepte/1/crop-960x540/lasagne.jpg',
      );
    });

    it('handles string, largest ImageObject/URL-hint array, contentUrl, relative URL and cycle guard', () => {
      const graph = new Map<string, any>([
        ['#cycleA', { '@id': '#cycleA', image: { '@id': '#cycleB' } }],
        ['#cycleB', { '@id': '#cycleB', image: { '@id': '#cycleA' } }],
      ]);

      expect(
        scraper.extractImageUrl(
          '/images/pasta.jpg',
          graph,
          'https://example.com/rezepte/pasta',
        ),
      ).toBe('https://example.com/images/pasta.jpg');

      expect(
        scraper.extractImageUrl(
          [
            { '@type': 'ImageObject', url: 'https://example.com/small.jpg', width: 300, height: 300 },
            { '@type': 'ImageObject', contentUrl: 'https://example.com/large.jpg', width: 1200, height: 800 },
          ],
          graph,
        ),
      ).toBe('https://example.com/large.jpg');

      expect(
        scraper.extractImageUrl(
          [
            'https://cdn.example.com/dish-500x500.jpg',
            'https://cdn.example.com/dish-1200x1200.jpg',
          ],
          graph,
        ),
      ).toBe('https://cdn.example.com/dish-1200x1200.jpg');

      expect(
        scraper.extractImageUrl({ '@id': '#cycleA' }, graph),
      ).toBeNull();
    });

    it('resolves @id ImageObject even when stub reference and target node have equal key counts', () => {
      const html = `
        <html>
          <head>
            <script type="application/ld+json">
              {
                "@type": "Recipe",
                "name": "Test",
                "image": { "@id": "#img", "@type": "ImageObject" }
              }
            </script>
            <script type="application/ld+json">
              {
                "@graph": [
                  { "@id": "#img", "url": "https://example.com/real.jpg" }
                ]
              }
            </script>
          </head>
          <body></body>
        </html>
      `;
      const $ = cheerio.load(html);
      const found = scraper.extractJsonLdFromCheerio($);
      expect(found).not.toBeNull();
      expect(
        scraper.extractImageUrl(
          found!.recipe.image,
          found!.graphById,
          'https://example.com/r',
        ),
      ).toBe('https://example.com/real.jpg');
    });

    it('falls back to og:image, twitter:image and link[rel="image_src"] when JSON-LD has no image', async () => {
      const html = `
        <html>
          <head>
            <meta property="og:image" content="/assets/hero-lasagne.jpg" />
            <script type="application/ld+json">
              {
                "@type": "Recipe",
                "name": "Lasagne",
                "recipeIngredient": ["500 g Hackfleisch"],
                "recipeInstructions": ["Anbraten und schichten."]
              }
            </script>
          </head>
          <body></body>
        </html>
      `;
      mockedAxios.get.mockResolvedValueOnce({ data: html } as any);

      const result = await scraper.scrapeFromUrl('https://example.com/lasagne');
      expect(result.imageUrl).toBe('https://example.com/assets/hero-lasagne.jpg');
    });
  });

  describe('JSON-LD parsing fixes & cleaner (Tickets 06 & 12)', () => {
    it('fixes decimal commas only between digits, computes cookTime without double-counting, and cleans title/description', async () => {
      const html = `
        <html>
          <head>
            <script type="application/ld+json">
              {
                "@type": "Recipe",
                "name": "Lasagne Rezept - wie beim Italiener",
                "description": "Original Lasagne Rezept: klassisch geschichtet mit Bolognese und Parmesan. Der Chefkoch-Klassiker seit 2007.",
                "prepTime": "PT15M",
                "totalTime": "PT40M",
                "recipeYield": "4 Portionen",
                "image": "https://example.com/lasagne.jpg",
                "recipeIngredient": [
                  "0,5 l Milch",
                  "500 g Hackfleisch, gemischtes",
                  "400 g passierte Tomaten"
                ],
                "recipeInstructions": [
                  { "@type": "HowToStep", "text": "Hackfleisch anbraten." },
                  { "@type": "HowToStep", "text": "Mit Milch und Tomaten schichten." }
                ]
              }
            </script>
          </head>
          <body></body>
        </html>
      `;
      mockedAxios.get.mockResolvedValueOnce({ data: html } as any);

      const result = await scraper.scrapeFromUrl('https://www.chefkoch.de/rezepte/123');
      expect(result.title).toBe('Lasagne');
      expect(result.description).toBe(
        'Klassisch geschichtet mit Bolognese und Parmesan.',
      );
      expect(result.prepTimeMinutes).toBe(15);
      expect(result.cookTimeMinutes).toBe(25);
      expect(result.servings).toBe(4);
      expect(result.ingredients[0]).toMatchObject({
        amount: 0.5,
        unit: 'l',
        name: 'Milch',
      });
      expect(result.ingredients[1]).toMatchObject({
        amount: 500,
        unit: 'g',
        name: 'Hackfleisch, gemischtes',
      });
      expect(result.ingredients[2].normalizedName).toBe('passierte tomate');
    });

    it('never overwrites deterministic normalizedName from AI enrichment (Ticket 12 §3)', async () => {
      (aiServiceMock.isConfigured as jest.Mock).mockReturnValue(true);
      (aiServiceMock.enrichImportedRecipe as jest.Mock).mockResolvedValueOnce({
        title: 'Schnelle Pasta',
        description: 'Cremige Tomatenpasta.',
        items: [{ name: 'passierte Tomaten', stepNumber: 1 }],
      });

      const html = `
        <html>
          <head>
            <script type="application/ld+json">
              {
                "@type": "Recipe",
                "name": "Pasta Rezept - einfach",
                "recipeIngredient": ["400 g passierte Tomaten"],
                "recipeInstructions": ["Tomaten erwärmen."]
              }
            </script>
          </head>
          <body></body>
        </html>
      `;
      mockedAxios.get.mockResolvedValueOnce({ data: html } as any);

      const result = await scraper.scrapeFromUrl('https://example.com/pasta');
      expect(result.title).toBe('Schnelle Pasta');
      expect(result.ingredients[0].normalizedName).toBe('passierte tomate');
      expect(result.ingredients[0].stepNumber).toBe(1);
    });
  });

  describe('JSON-LD quality gate & cleaned HTML fallback (Ticket 14)', () => {
    it('falls back to cleaned HTML -> parseRecipeFromHtml when JSON-LD Recipe is an empty stub', async () => {
      (aiServiceMock.parseRecipeFromHtml as jest.Mock).mockResolvedValueOnce({
        isRecipe: true,
        title: 'Feldsalat mit Walnüssen',
        description: 'Knackiger Wintersalat mit Dressing.',
        servings: 2,
        prepTimeMinutes: 10,
        cookTimeMinutes: 0,
        ingredients: [{ name: 'Feldsalat', amount: 150, unit: 'g', stepNumber: 1 }],
        instructions: [{ stepNumber: 1, text: 'Salat waschen und anmachen.' }],
      });

      const html = `
        <html>
          <head>
            <meta property="og:image" content="https://example.com/salat.jpg" />
            <script type="application/ld+json">
              {
                "@type": "Recipe",
                "name": "Weihnachten Vorspeisen"
              }
            </script>
          </head>
          <body>
            <nav>Menu Navigation Startseite Kontakt</nav>
            <div class="comments">Tolles Rezept Kommentar!</div>
            <article>
              <h1>Feldsalat mit Walnüssen</h1>
              <p>Für diesen schnellen Wintersalat 150 g Feldsalat waschen, Walnüsse rösten und mit Senf-Honig-Dressing servieren.</p>
            </article>
            <footer>Copyright 2026 Impressum</footer>
          </body>
        </html>
      `;
      mockedAxios.get.mockResolvedValueOnce({ data: html } as any);

      const result = await scraper.scrapeFromUrl(
        'https://emmikochteinfach.de/kuechentipps/weihnachten-vorspeisen/',
      );

      expect(aiServiceMock.parseRecipeFromHtml).toHaveBeenCalledTimes(1);
      const passedHtmlText = (aiServiceMock.parseRecipeFromHtml as jest.Mock).mock
        .calls[0][0] as string;
      expect(passedHtmlText).toContain('Feldsalat');
      expect(passedHtmlText).not.toContain('Menu Navigation');
      expect(passedHtmlText).not.toContain('Tolles Rezept Kommentar');
      expect(passedHtmlText).not.toContain('Impressum');

      expect(result.sourceType).toBe(SourceType.WEB);
      expect(result.imageUrl).toBe('https://example.com/salat.jpg');
      expect(result.ingredients).toHaveLength(1);
      expect(result.instructions).toHaveLength(1);
    });
  });

  describe('scrapeWebPageOnly & Social Stage 1c blog-link integration (S09)', () => {
    it('extracts JSON-LD recipe via scrapeWebPageOnly and skips social URLs', async () => {
      expect(scraper.isSocialMediaUrl('https://instagr.am/p/ABC123/')).toBe(true);
      await expect(
        scraper.scrapeWebPageOnly('https://www.instagram.com/reel/ABC/'),
      ).resolves.toBeNull();

      mockedAxios.get.mockResolvedValueOnce({
        data: `
          <html><head><script type="application/ld+json">
          {
            "@type": "Recipe",
            "name": "Klassische Lasagne",
            "image": "https://emmikochteinfach.de/img/lasagne.jpg",
            "recipeIngredient": ["500 g Hackfleisch", "250 g Lasagneplatten"],
            "recipeInstructions": ["Hackfleisch anbraten und schichten."]
          }
          </script></head><body></body></html>
        `,
      } as any);

      const blogRecipe = await scraper.scrapeWebPageOnly(
        'https://emmikochteinfach.de/klassische-lasagne/',
      );
      expect(blogRecipe).not.toBeNull();
      expect(blogRecipe!.title).toBe('Klassische Lasagne');
      expect(blogRecipe!.imageUrl).toBe('https://emmikochteinfach.de/img/lasagne.jpg');
      expect(blogRecipe!.ingredients).toHaveLength(2);
      expect(blogRecipe!.instructions).toHaveLength(1);
    });

    it('passes fetchExternalRecipe callback to socialMediaService.extractRecipe while preserving SourceType.SOCIAL and social sourceUrl', async () => {
      (socialMediaMock.extractRecipe as jest.Mock).mockImplementationOnce(
        async (_url: string, _sig: AbortSignal, opts: any) => {
          expect(typeof opts?.fetchExternalRecipe).toBe('function');
          mockedAxios.get.mockResolvedValueOnce({
            data: `
              <html><head><script type="application/ld+json">
              {
                "@type": "Recipe",
                "name": "Sallys Lasagne",
                "image": "https://sallys-blog.de/lasagne.jpg",
                "recipeIngredient": ["400 g Tomaten"],
                "recipeInstructions": ["Sauce köcheln lassen."]
              }
              </script></head><body></body></html>
            `,
          } as any);
          const external = await opts.fetchExternalRecipe(
            'https://sallys-blog.de/lasagne',
          );
          return {
            parsed: external,
            imageUrl: external.imageUrl,
            stageUsed: 'blog-link',
          };
        },
      );

      const res = await scraper.scrapeFromUrl(
        'https://www.youtube.com/watch?v=0mdnCM2MpdQ',
      );
      expect(res.sourceType).toBe(SourceType.SOCIAL);
      expect(res.sourceUrl).toBe('https://www.youtube.com/watch?v=0mdnCM2MpdQ');
      expect(res.title).toBe('Sallys Lasagne');
      expect(res.imageUrl).toBe('https://sallys-blog.de/lasagne.jpg');
    });
  });

  describe('Two-stage web fetch & Apify web fallback (Ticket 03)', () => {
    const makeAxiosHttpError = (
      status: number,
      headers: Record<string, string> = {},
      data = '',
    ) =>
      Object.assign(new Error(`Request failed with status code ${status}`), {
        isAxiosError: true,
        response: { status, headers, data },
      });

    it('1) triggers Stage B Apify fallback on direct 403 when APIFY_API_TOKEN is set and extracts JSON-LD recipe', async () => {
      process.env.APIFY_API_TOKEN = 'test-apify-token';
      mockedAxios.isAxiosError.mockReturnValue(true);
      mockedAxios.get.mockRejectedValueOnce(
        makeAxiosHttpError(403, { 'cf-mitigated': 'challenge' }, 'Just a moment...'),
      );
      mockedAxios.post.mockResolvedValueOnce({
        data: [
          {
            url: 'https://www.rewe.de/rezepte/weihnachtsente-klassisch/',
            status: 'success',
            content: `
              <html><head><script type="application/ld+json">
              {
                "@type": "Webpage",
                "mainEntity": {
                  "@type": "Recipe",
                  "name": "Weihnachtsente",
                  "image": ["https://c.rewe-static.de/32300781/6/32300781.png"],
                  "recipeYield": "4",
                  "recipeIngredient": ["1 Ente", "3 Zwiebeln"],
                  "recipeInstructions": [{"@type": "HowToStep", "text": "Ente braten."}]
                }
              }
              </script></head><body></body></html>
            `,
          },
        ],
      } as any);

      const res = await scraper.scrapeFromUrl(
        'https://www.rewe.de/rezepte/weihnachtsente-klassisch/',
      );

      expect(mockedAxios.post).toHaveBeenCalledTimes(1);
      expect(mockedAxios.post.mock.calls[0][0]).toContain(
        'macheta~universal-bypasser/run-sync-get-dataset-items',
      );
      expect(mockedAxios.post.mock.calls[0][0]).toContain('timeout=45');
      expect(res.title).toBe('Weihnachtsente');
      expect(res.servings).toBe(4);
      expect(res.ingredients).toHaveLength(2);
      expect(res.instructions).toHaveLength(1);
      expect(res.usedApifyFallback).toBe(true);
      expect(res.forcePersistImage).toBe(true);
    });

    it('2) falls back to HTML->AI (parseRecipeFromHtml) when Stage B Apify HTML lacks JSON-LD', async () => {
      process.env.APIFY_API_TOKEN = 'test-apify-token';
      process.env.APIFY_WEB_ACTOR = 'apify~website-content-crawler';
      mockedAxios.isAxiosError.mockReturnValue(true);
      mockedAxios.get.mockRejectedValueOnce(makeAxiosHttpError(403));
      mockedAxios.post.mockResolvedValueOnce({
        data: [
          {
            html: `
              <html>
                <head><meta property="og:image" content="https://shop.example.com/cake.jpg" /></head>
                <body>
                  <main>
                    <h1>Marzipankissen</h1>
                    <p>Zutaten: 300 g Marzipanrohmasse, 300 g Mehl, 100 g Zucker. Zubereitung: Alles verkneten, Kissen formen und goldbraun backen.</p>
                  </main>
                </body>
              </html>
            `,
          },
        ],
      } as any);

      (aiServiceMock.parseRecipeFromHtml as jest.Mock).mockResolvedValueOnce({
        isRecipe: true,
        title: 'Marzipankissen',
        description: 'Feines Weihnachtsgebäck.',
        servings: 24,
        prepTimeMinutes: 45,
        cookTimeMinutes: 135,
        ingredients: [{ name: 'Marzipanrohmasse', amount: 300, unit: 'g', stepNumber: 1 }],
        instructions: [{ stepNumber: 1, text: 'Teig kneten und backen.' }],
      });

      const res = await scraper.scrapeFromUrl('https://shop.example.com/marzipankissen/');

      expect(mockedAxios.post.mock.calls[0][0]).toContain(
        'apify~website-content-crawler/run-sync-get-dataset-items',
      );
      expect(aiServiceMock.parseRecipeFromHtml).toHaveBeenCalledTimes(1);
      expect(res.title).toBe('Marzipankissen');
      expect(res.imageUrl).toBe('https://shop.example.com/cake.jpg');
      expect(res.usedApifyFallback).toBe(true);
      expect(res.forcePersistImage).toBe(true);
    });

    it('3) triggers Stage B on 200 Cloudflare/Akamai bot-challenge page and on 429 / 503 challenge, but NOT on normal 200 Recipe or plain 503', async () => {
      expect(
        scraper.shouldTriggerApifyWebFallback(
          200,
          { 'cf-mitigated': 'challenge' },
          '<html><title>Just a moment...</title></html>',
        ),
      ).toBe(true);
      expect(
        scraper.shouldTriggerApifyWebFallback(
          200,
          {},
          '<html><h1>Access Denied</h1><p>Akamai Reference #18.abc</p></html>',
        ),
      ).toBe(true);
      expect(
        scraper.shouldTriggerApifyWebFallback(
          200,
          { 'cf-mitigated': 'challenge' },
          '<script type="application/ld+json">{"@type":"Recipe","name":"Pasta"}</script>',
        ),
      ).toBe(false);
      expect(scraper.shouldTriggerApifyWebFallback(429, {}, '')).toBe(true);
      expect(
        scraper.shouldTriggerApifyWebFallback(503, { 'cf-mitigated': 'challenge' }, ''),
      ).toBe(true);
      expect(scraper.shouldTriggerApifyWebFallback(503, {}, 'Service Unavailable')).toBe(
        false,
      );

      process.env.APIFY_API_TOKEN = 'test-apify-token';
      mockedAxios.isAxiosError.mockReturnValue(true);

      // 200 Cloudflare challenge -> Apify
      mockedAxios.get.mockResolvedValueOnce({
        status: 200,
        headers: { 'cf-mitigated': 'challenge' },
        data: '<html><title>Just a moment...</title><div id="challenge-platform"></div></html>',
      } as any);
      mockedAxios.post.mockResolvedValueOnce({
        data: [
          {
            content: `
              <html><head><script type="application/ld+json">
              {
                "@type": "Recipe",
                "name": "Challenge Pasta",
                "recipeIngredient": ["200 g Spaghetti"],
                "recipeInstructions": ["Spaghetti kochen."]
              }
              </script></head><body></body></html>
            `,
          },
        ],
      } as any);

      const challengeRes = await scraper.scrapeFromUrl('https://protected.example.com/pasta');
      expect(challengeRes.title).toBe('Challenge Pasta');
      expect(challengeRes.usedApifyFallback).toBe(true);

      // 429 -> Apify
      mockedAxios.get.mockRejectedValueOnce(makeAxiosHttpError(429));
      mockedAxios.post.mockResolvedValueOnce({
        data: [
          {
            html: `
              <html><head><script type="application/ld+json">
              {
                "@type": "Recipe",
                "name": "RateLimit Suppe",
                "recipeIngredient": ["500 g Kürbis"],
                "recipeInstructions": ["Kürbis kochen und pürieren."]
              }
              </script></head><body></body></html>
            `,
          },
        ],
      } as any);

      const rateLimitRes = await scraper.scrapeFromUrl('https://protected.example.com/suppe');
      expect(rateLimitRes.title).toBe('RateLimit Suppe');

      // 503 with challenge -> Apify
      mockedAxios.get.mockRejectedValueOnce(
        makeAxiosHttpError(503, {}, '<html>Attention Required! | Cloudflare</html>'),
      );
      mockedAxios.post.mockResolvedValueOnce({
        data: [
          {
            html: `
              <html><head><script type="application/ld+json">
              {
                "@type": "Recipe",
                "name": "Cloudflare503 Salat",
                "recipeIngredient": ["100 g Rucola"],
                "recipeInstructions": ["Rucola waschen."]
              }
              </script></head><body></body></html>
            `,
          },
        ],
      } as any);

      const cf503Res = await scraper.scrapeFromUrl('https://protected.example.com/salat');
      expect(cf503Res.title).toBe('Cloudflare503 Salat');
    });

    it('4) NEVER triggers Stage B Apify fallback on HTTP 401 and throws BadGatewayException', async () => {
      process.env.APIFY_API_TOKEN = 'test-apify-token';
      mockedAxios.isAxiosError.mockReturnValue(true);
      mockedAxios.get.mockRejectedValueOnce(makeAxiosHttpError(401));

      await expect(
        scraper.scrapeFromUrl('https://paywall.example.com/secret-recipe'),
      ).rejects.toBeInstanceOf(BadGatewayException);
      expect(mockedAxios.post).not.toHaveBeenCalled();
    });

    it('5) throws BadGatewayException on 403 without calling Apify when APIFY_API_TOKEN is missing', async () => {
      delete process.env.APIFY_API_TOKEN;
      mockedAxios.isAxiosError.mockReturnValue(true);
      mockedAxios.get.mockRejectedValueOnce(makeAxiosHttpError(403));

      await expect(
        scraper.scrapeFromUrl('https://www.rewe.de/rezepte/weihnachtsente-klassisch/'),
      ).rejects.toBeInstanceOf(BadGatewayException);
      expect(mockedAxios.post).not.toHaveBeenCalled();
    });

    it('6) succeeds directly on Stage A with full browser headers (Netto scenario) without calling Apify', async () => {
      process.env.APIFY_API_TOKEN = 'test-apify-token';
      mockedAxios.get.mockResolvedValueOnce({
        status: 200,
        headers: {},
        data: `
          <html><head><script type="application/ld+json">
          {
            "@type": "Recipe",
            "name": "Burrata-Tannenbaum",
            "image": ["https://www.netto-online.de/media/contents/5/59/23695/images/burrata.webp"],
            "recipeYield": "4 Portionen",
            "recipeIngredient": ["4 Birnen", "3 Burrata"],
            "recipeInstructions": ["Birnen backen und mit Burrata anrichten."]
          }
          </script></head><body></body></html>
        `,
      } as any);

      const res = await scraper.scrapeFromUrl(
        'https://www.netto-online.de/rezeptwelt/burrata-tannenbaum.chtm',
      );

      expect(mockedAxios.post).not.toHaveBeenCalled();
      expect(mockedAxios.get).toHaveBeenCalledWith(
        'https://www.netto-online.de/rezeptwelt/burrata-tannenbaum.chtm',
        expect.objectContaining({
          timeout: 10_000,
          headers: expect.objectContaining({
            Accept:
              'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
            'Sec-Fetch-Dest': 'document',
            'Sec-Fetch-Mode': 'navigate',
            'Sec-Fetch-Site': 'none',
            'Upgrade-Insecure-Requests': '1',
          }),
        }),
      );
      expect(res.title).toBe('Burrata-Tannenbaum');
      expect(res.usedApifyFallback).toBeUndefined();
      expect(res.forcePersistImage).toBe(true);
    });

    it('7) ignores 402/404/500 even with challenge markers, handles mixed-case Cf-Mitigated and normal blog Access Denied, and propagates AbortError', async () => {
      process.env.APIFY_API_TOKEN = 'test-apify-token';
      mockedAxios.isAxiosError.mockReturnValue(true);

      // 402, 404, 500 never trigger Stage B even with Cloudflare markers
      for (const status of [402, 404, 500]) {
        mockedAxios.get.mockRejectedValueOnce(
          makeAxiosHttpError(status, { 'Cf-Mitigated': 'Challenge' }, 'Just a moment...'),
        );
        await expect(
          scraper.scrapeFromUrl(`https://example.com/status-${status}`),
        ).rejects.toBeInstanceOf(BadGatewayException);
      }
      expect(mockedAxios.post).not.toHaveBeenCalled();

      // Mixed/upper-case Cf-Mitigated on 503 triggers Stage B
      expect(
        scraper.shouldTriggerApifyWebFallback(
          503,
          { 'Cf-Mitigated': 'Challenge' },
          '',
        ),
      ).toBe(true);
      expect(
        scraper.shouldTriggerApifyWebFallback(
          503,
          { 'CF-MITIGATED': 'CHALLENGE' },
          '',
        ),
      ).toBe(true);

      // 200 blog containing "Access Denied" alongside @type: "Recipe" JSON-LD does NOT trigger Apify
      mockedAxios.get.mockResolvedValueOnce({
        status: 200,
        headers: {},
        data: `
          <html>
            <head><script type="application/ld+json">
              {
                "@type": "Recipe",
                "name": "Brot ohne Block",
                "recipeIngredient": ["500 g Mehl"],
                "recipeInstructions": ["Teig backen."]
              }
            </script></head>
            <body><p>Access Denied Akamai Reference #42 inside recipe story</p></body>
          </html>
        `,
      } as any);
      const blogRes = await scraper.scrapeFromUrl('https://example.com/blog-access-denied');
      expect(blogRes.title).toBe('Brot ohne Block');
      expect(mockedAxios.post).not.toHaveBeenCalled();

      // AbortError during Stage A propagates without triggering Apify
      const acA = new AbortController();
      mockedAxios.get.mockImplementationOnce(async () => {
        acA.abort();
        const err = new Error('canceled');
        err.name = 'AbortError';
        throw err;
      });
      await expect(
        scraper.scrapeFromUrl('https://example.com/abort-a', acA.signal),
      ).rejects.toMatchObject({ name: 'AbortError' });
      expect(mockedAxios.post).not.toHaveBeenCalled();

      // AbortError during Stage B propagates without wrapping in BadGatewayException
      const acB = new AbortController();
      mockedAxios.get.mockRejectedValueOnce(makeAxiosHttpError(403));
      mockedAxios.post.mockImplementationOnce(async () => {
        acB.abort();
        const err = new Error('canceled');
        err.name = 'CanceledError';
        (err as any).code = 'ERR_CANCELED';
        throw err;
      });
      await expect(
        scraper.scrapeFromUrl('https://example.com/abort-b', acB.signal),
      ).rejects.toMatchObject({ name: 'CanceledError' });
      expect(mockedAxios.post).toHaveBeenCalledTimes(1);
    });
  });

  describe('Ingredient cleaning & index-based AI enrichment (Überarbeitung V4 Ticket 02)', () => {
    it('deterministically parses REWE Regional, kl. Dose/n and Stange without OpenAI', async () => {
      (aiServiceMock.isConfigured as jest.Mock).mockReturnValue(false);

      const html = `
        <html>
          <head>
            <script type="application/ld+json">
              {
                "@type": "Recipe",
                "name": "Gemüse-Taco-Pfanne",
                "recipeIngredient": [
                  "1 Stange REWE Regional Lauch",
                  "1 kl. Dose/n Kidneybohnen (ca. 400 g)",
                  "400 g REWE Regional Kartoffeln (vorwiegend festkochend)"
                ],
                "recipeInstructions": [
                  "Gemüse schneiden und anbraten."
                ]
              }
            </script>
          </head>
          <body></body>
        </html>
      `;
      mockedAxios.get.mockResolvedValueOnce({ data: html } as any);

      const res = await scraper.scrapeFromUrl('https://www.rewe.de/rezepte/taco-pfanne/');
      expect(aiServiceMock.enrichImportedRecipe).not.toHaveBeenCalled();

      expect(res.ingredients[0]).toMatchObject({
        amount: 1,
        unit: 'Stange',
        name: 'Lauch',
        normalizedName: 'lauch',
      });
      expect(res.ingredients[1]).toMatchObject({
        amount: 1,
        unit: 'Dose',
        name: 'Kidneybohnen (ca. 400 g)',
        normalizedName: 'kidneybohne',
      });
      expect(res.ingredients[2]).toMatchObject({
        amount: 400,
        unit: 'g',
        name: 'Kartoffeln (vorwiegend festkochend)',
        normalizedName: 'kartoffel',
      });
    });

    it('maps AI enrichment by explicit index, updates amount/unit/name, recomputes deterministic normalizedName, and preserves product-changing terms', async () => {
      (aiServiceMock.isConfigured as jest.Mock).mockReturnValue(true);
      (aiServiceMock.enrichImportedRecipe as jest.Mock).mockResolvedValueOnce({
        title: 'Bunte Taco-Pfanne',
        description: 'Herzhaftes Pfannengericht mit Bohnen.',
        items: [
          { index: 0, name: 'Lauch', amount: 1, unit: 'Stange', stepNumber: 1 },
          { index: 1, name: 'Stückige Tomaten', amount: 400, unit: 'g', stepNumber: 2 },
          { index: 2, name: 'Kartoffeln', amount: 400, unit: 'g', stepNumber: 1 },
          { index: 3, name: 'Kokosmilch', amount: 200, unit: 'ml', stepNumber: 2 },
          { index: 4, name: 'Knoblauchpulver', amount: 1, unit: 'TL', stepNumber: 2 },
          { index: 5, name: 'Roggenmehl', amount: 100, unit: 'g', stepNumber: 3 },
          { index: 6, name: 'Geriebener Gouda', amount: 150, unit: 'g', stepNumber: 3 },
        ],
      });

      const html = `
        <html>
          <head>
            <script type="application/ld+json">
              {
                "@type": "Recipe",
                "name": "Bunte Taco-Pfanne Rezept",
                "recipeIngredient": [
                  "1 Stange REWE Regional Lauch",
                  "1 kl. Dose/n Tomaten, stückige (ca. 400 g)",
                  "400 g REWE Regional Kartoffeln (vorwiegend festkochend)",
                  "200 ml Kokosmilch",
                  "1 TL Knoblauchpulver",
                  "100 g Roggenmehl",
                  "150 g Gouda, geriebener"
                ],
                "recipeInstructions": [
                  "Lauch und Kartoffeln anbraten.",
                  "Tomaten, Kokosmilch und Knoblauchpulver zugeben.",
                  "Mit Mehl binden und Gouda überbacken."
                ]
              }
            </script>
          </head>
          <body></body>
        </html>
      `;
      mockedAxios.get.mockResolvedValueOnce({ data: html } as any);

      const res = await scraper.scrapeFromUrl('https://www.rewe.de/rezepte/bunte-taco-pfanne/');
      expect(res.title).toBe('Bunte Taco-Pfanne');

      expect(res.ingredients[0]).toMatchObject({
        name: 'Lauch',
        amount: 1,
        unit: 'Stange',
        normalizedName: 'lauch',
        stepNumber: 1,
      });
      expect(res.ingredients[1]).toMatchObject({
        name: 'Stückige Tomaten',
        amount: 400,
        unit: 'g',
        normalizedName: 'gehackte tomate',
        stepNumber: 2,
      });
      expect(res.ingredients[2]).toMatchObject({
        name: 'Kartoffeln',
        amount: 400,
        unit: 'g',
        normalizedName: 'kartoffel',
        stepNumber: 1,
      });
      expect(res.ingredients[3]).toMatchObject({
        name: 'Kokosmilch',
        normalizedName: 'kokosmilch',
      });
      expect(res.ingredients[4]).toMatchObject({
        name: 'Knoblauchpulver',
        normalizedName: 'knoblauchpulver',
      });
      expect(res.ingredients[5]).toMatchObject({
        name: 'Roggenmehl',
        normalizedName: 'roggenmehl',
      });
      expect(res.ingredients[6]).toMatchObject({
        name: 'Geriebener Gouda',
        normalizedName: 'gouda',
        stepNumber: 3,
      });
    });

    it('does not fall back to positional match when explicit indices are used and an index is omitted, and enforces sanity guards', async () => {
      (aiServiceMock.isConfigured as jest.Mock).mockReturnValue(true);
      (aiServiceMock.enrichImportedRecipe as jest.Mock).mockResolvedValueOnce({
        title: 'Testgericht',
        description: null,
        items: [
          { index: 1, name: '   ', amount: -5, unit: 'Stangen', stepNumber: 2 },
        ],
      });

      const html = `
        <html>
          <head>
            <script type="application/ld+json">
              {
                "@type": "Recipe",
                "name": "Testgericht",
                "recipeIngredient": [
                  "200 g Möhren",
                  "1 Stange Lauch"
                ],
                "recipeInstructions": [
                  "Möhren schneiden.",
                  "Lauch schneiden."
                ]
              }
            </script>
          </head>
          <body></body>
        </html>
      `;
      mockedAxios.get.mockResolvedValueOnce({ data: html } as any);

      const res = await scraper.scrapeFromUrl('https://example.com/test');
      // Index 0 was omitted in AI items with explicit indices -> must NOT pick item[0] (which is index 1)
      expect(res.ingredients[0]).toMatchObject({
        name: 'Möhren',
        amount: 200,
        unit: 'g',
        normalizedName: 'karotte',
        stepNumber: null,
      });
      // Index 1 had blank name and negative amount -> keeps original name and amount, normalizes unit & keeps stepNumber
      expect(res.ingredients[1]).toMatchObject({
        name: 'Lauch',
        amount: 1,
        unit: 'Stange',
        normalizedName: 'lauch',
        stepNumber: 2,
      });
    });
  });
});
