import {
  BadGatewayException,
  BadRequestException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import OpenAI from 'openai';
import { AiService } from './ai.service';

const mockCreate = jest.fn();
const mockTranscribeCreate = jest.fn();

jest.mock('openai', () => {
  const ctor = jest.fn().mockImplementation(() => ({
    chat: {
      completions: {
        create: mockCreate,
      },
    },
    audio: {
      transcriptions: {
        create: mockTranscribeCreate,
      },
    },
  }));
  (ctor as any).toFile = jest.fn(async (buf: Buffer, name: string) => ({
    name,
    size: buf.length,
  }));
  return {
    __esModule: true,
    default: ctor,
    toFile: (ctor as any).toFile,
  };
});

describe('AiService', () => {
  let service: AiService;
  const originalKey = process.env.OPENAI_API_KEY;

  beforeEach(() => {
    service = new AiService();
    mockCreate.mockReset();
    mockTranscribeCreate.mockReset();
    (OpenAI as unknown as jest.Mock).mockClear();
  });

  afterAll(() => {
    if (originalKey === undefined) {
      delete process.env.OPENAI_API_KEY;
    } else {
      process.env.OPENAI_API_KEY = originalKey;
    }
  });

  describe('error handling', () => {
    it('throws ServiceUnavailableException (503) when OPENAI_API_KEY is missing', async () => {
      delete process.env.OPENAI_API_KEY;

      await expect(
        service.parseRecipeFromImage(Buffer.from('img'), 'image/png'),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('maps OpenAI 400 error to BadRequestException (400)', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      mockCreate.mockRejectedValueOnce(
        Object.assign(new Error('400 unsupported image'), { status: 400 }),
      );

      await expect(
        service.parseRecipeFromImage(Buffer.from('bad'), 'image/png'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('maps OpenAI 401/403 auth errors to ServiceUnavailableException (503)', async () => {
      process.env.OPENAI_API_KEY = 'bad-key';
      mockCreate.mockRejectedValueOnce(
        Object.assign(new Error('401 Unauthorized'), { status: 401 }),
      );

      await expect(
        service.parseRecipeFromHtml('<html>recipe text</html>'),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('maps OpenAI 429 and network errors to BadGatewayException (502)', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      mockCreate.mockRejectedValueOnce(
        Object.assign(new Error('429 Rate limit reached'), { status: 429 }),
      );

      await expect(
        service.parseRecipeFromSocialMedia('Title', 'Description'),
      ).rejects.toBeInstanceOf(BadGatewayException);

      mockCreate.mockRejectedValueOnce(new Error('ECONNRESET'));

      await expect(
        service.getSubstitutes('Mehl', 'Pfannkuchen', 'sweet'),
      ).rejects.toBeInstanceOf(BadGatewayException);
    });

    it('maps malformed JSON responses to BadGatewayException (502)', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      mockCreate.mockResolvedValueOnce({
        choices: [{ message: { content: 'not valid { json' } }],
      });

      await expect(
        service.enrichRecipeIngredients(
          [{ name: 'Tomaten', amount: 200, unit: 'g' }],
          [{ stepNumber: 1, text: 'Schneiden' }],
        ),
      ).rejects.toBeInstanceOf(BadGatewayException);
    });

    it('rethrows AbortError without wrapping in BadGatewayException', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      const ac = new AbortController();
      ac.abort();

      await expect(
        service.parseRecipeFromHtml('<html>recipe</html>', ac.signal),
      ).rejects.toMatchObject({ name: 'AbortError' });
      expect(mockCreate).not.toHaveBeenCalled();
    });
  });

  describe('multi-image extraction (Ticket 03)', () => {
    it('sends all images in a single Vision request and merges into one recipe', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      mockCreate.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                isRecipe: true,
                title: 'Gemüseauflauf',
                description: 'Cremiger Auflauf aus dem Ofen.',
                servings: 4,
                prepTimeMinutes: 15,
                cookTimeMinutes: 30,
                ingredients: [
                  { name: 'Kartoffeln', amount: 500, unit: 'g', stepNumber: 1 },
                ],
                instructions: [
                  { stepNumber: 1, text: 'Kartoffeln schneiden und backen.' },
                ],
              }),
            },
          },
        ],
      });

      const result = await service.parseRecipeFromImages([
        { buffer: Buffer.from('page1'), mimeType: 'image/png' },
        { buffer: Buffer.from('page2'), mimeType: 'image/jpeg' },
        { buffer: Buffer.from('page3'), mimeType: 'image/webp' },
      ]);

      expect(result.title).toBe('Gemüseauflauf');
      expect(mockCreate).toHaveBeenCalledTimes(1);
      const callPayload = mockCreate.mock.calls[0][0];
      const userContent = callPayload.messages[1].content;
      const imageBlocks = userContent.filter((b: any) => b.type === 'image_url');
      expect(imageBlocks).toHaveLength(3);
      expect(imageBlocks[0].image_url.url).toContain('data:image/png;base64,');
      expect(imageBlocks[1].image_url.url).toContain('data:image/jpeg;base64,');
      expect(imageBlocks[2].image_url.url).toContain('data:image/webp;base64,');
    });
  });

  describe('strict isRecipe gate (Ticket 15)', () => {
    it('throws UnprocessableEntityException (422) when parseRecipeFromHtml returns isRecipe: false', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      mockCreate.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                isRecipe: false,
                reason: 'Wikipedia-Artikel ohne Kochrezept',
              }),
            },
          },
        ],
      });

      await expect(
        service.parseRecipeFromHtml('Geschichte der Stadt Bethlehem...'),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('throws UnprocessableEntityException (422) when parseRecipeFromSocialMedia or parseRecipeFromImages returns isRecipe: false', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      mockCreate.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                isRecipe: false,
                reason: 'Kein Rezept enthalten',
              }),
            },
          },
        ],
      });

      await expect(
        service.parseRecipeFromSocialMedia('Urlaubsvideo', 'Schöne Aussicht'),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);

      mockCreate.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                isRecipe: false,
                reason: 'Nur ein Landschaftsfoto',
              }),
            },
          },
        ],
      });

      await expect(
        service.parseRecipeFromImages([
          { buffer: Buffer.from('photo'), mimeType: 'image/png' },
        ]),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });
  });

  describe('enrichImportedRecipe & transcribeAudio (Tickets 06 & 13)', () => {
    it('returns compact title, description and step assignments from enrichImportedRecipe', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      mockCreate.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                title: 'Lasagne',
                description: 'Klassisch geschichtet mit Bolognese und Béchamel.',
                items: [{ name: 'passierte Tomaten', stepNumber: 1 }],
              }),
            },
          },
        ],
      });

      const enriched = await service.enrichImportedRecipe({
        title: 'Lasagne Rezept - wie beim Italiener',
        description: 'Original Rezept: Der Klassiker seit 2007.',
        ingredients: [{ name: 'passierte Tomaten', amount: 400, unit: 'g' }],
        instructions: [{ stepNumber: 1, text: 'Tomaten köcheln lassen.' }],
      });

      expect(enriched.title).toBe('Lasagne');
      expect(enriched.description).toBe(
        'Klassisch geschichtet mit Bolognese und Béchamel.',
      );
      expect(enriched.items).toEqual([
        { name: 'passierte Tomaten', stepNumber: 1 },
      ]);
    });

    it('transcribes audio with gpt-4o-mini-transcribe and falls back to whisper-1 internally', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      mockTranscribeCreate
        .mockRejectedValueOnce(
          Object.assign(new Error('model not supported'), { status: 400 }),
        )
        .mockResolvedValueOnce({
          text: '200 Gramm Spaghetti kochen und mit Zitrone mischen.',
        });

      const transcript = await service.transcribeAudio({
        buffer: Buffer.from('mp3bytes'),
        filename: 'audio.mp3',
      });

      expect(transcript).toBe('200 Gramm Spaghetti kochen und mit Zitrone mischen.');
      expect(mockTranscribeCreate).toHaveBeenCalledTimes(2);
      expect(mockTranscribeCreate.mock.calls[0][0].model).toBe('gpt-4o-mini-transcribe');
      expect(mockTranscribeCreate.mock.calls[1][0].model).toBe('whisper-1');
    });
  });

  describe('OpenAI json_object prompt requirement (Tickets 14 & 15)', () => {
    it('includes the word JSON in the system prompt for every response_format json_object call', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      const validRecipeJson = JSON.stringify({
        isRecipe: true,
        title: 'Pasta',
        description: null,
        servings: 2,
        prepTimeMinutes: 5,
        cookTimeMinutes: 10,
        ingredients: [{ name: 'Nudeln', amount: 200, unit: 'g', stepNumber: 1 }],
        instructions: [{ stepNumber: 1, text: 'Nudeln kochen.' }],
      });

      mockCreate
        .mockResolvedValueOnce({ choices: [{ message: { content: validRecipeJson } }] })
        .mockResolvedValueOnce({ choices: [{ message: { content: validRecipeJson } }] })
        .mockResolvedValueOnce({ choices: [{ message: { content: validRecipeJson } }] })
        .mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: JSON.stringify({ title: 'Pasta', description: null, items: [] }),
              },
            },
          ],
        })
        .mockResolvedValueOnce({
          choices: [{ message: { content: JSON.stringify({ items: [] }) } }],
        })
        .mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  substitutes: [{ name: 'Quark', ratio: '1:1', hint: 'Cremig' }],
                }),
              },
            },
          ],
        });

      await service.parseRecipeFromHtml('<html>Rezepttext</html>');
      await service.parseRecipeFromSocialMedia('Pasta', '200 g Nudeln kochen');
      await service.parseRecipeFromImages([
        { buffer: Buffer.from('img'), mimeType: 'image/png' },
      ]);
      await service.enrichImportedRecipe({
        title: 'Pasta',
        description: null,
        ingredients: [{ name: 'Nudeln', amount: 200, unit: 'g' }],
        instructions: [{ stepNumber: 1, text: 'Nudeln kochen.' }],
      });
      await service.enrichRecipeIngredients(
        [{ name: 'Nudeln', amount: 200, unit: 'g' }],
        [{ stepNumber: 1, text: 'Nudeln kochen.' }],
      );
      await service.getSubstitutes('Sahne', 'Pasta', 'savory');

      expect(mockCreate).toHaveBeenCalledTimes(6);
      for (const call of mockCreate.mock.calls) {
        const payload = call[0];
        expect(payload.response_format).toEqual({ type: 'json_object' });
        const systemMsg = payload.messages.find((m: any) => m.role === 'system');
        expect(systemMsg).toBeDefined();
        expect(String(systemMsg.content)).toMatch(/json/i);
      }
    });
  });

  describe('long videos, ad-filtering, multi-recipe gate & image detail (S06, S10, S14)', () => {
    it('supports up to 36000 chars in parseRecipeFromSocialMedia and instructs ignoring ads & rejecting multi-recipe compilations', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      const validRecipeJson = JSON.stringify({
        isRecipe: true,
        title: 'Zwiebelfleisch',
        description: 'Geschmortes Zwiebelfleisch.',
        servings: 4,
        prepTimeMinutes: 15,
        cookTimeMinutes: 90,
        ingredients: [{ name: 'Zwiebeln', amount: 500, unit: 'g', stepNumber: 1 }],
        instructions: [{ stepNumber: 1, text: 'Zwiebeln schmoren.' }],
      });
      mockCreate.mockResolvedValueOnce({
        choices: [{ message: { content: validRecipeJson } }],
      });

      const longText = 'A'.repeat(28000) + '\n500 g Zwiebeln schmoren.';
      await service.parseRecipeFromSocialMedia('Langes Video', longText);

      const payload = mockCreate.mock.calls[0][0];
      const systemMsg = String(payload.messages[0].content);
      const userMsg = String(payload.messages[1].content);
      expect(systemMsg).toMatch(/Werbung|Werbeblöcke|Sponsoring|Affiliate/i);
      expect(systemMsg).toMatch(/Sammelvideo/i);
      expect(userMsg).toContain('500 g Zwiebeln schmoren.');
    });

    it('throws 422 when multi-recipe compilation video returns isRecipe: false', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      mockCreate.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                isRecipe: false,
                reason: 'Mehrere verschiedene Rezepte in einem Beitrag (Sammelvideo)',
              }),
            },
          },
        ],
      });

      await expect(
        service.parseRecipeFromSocialMedia(
          '3 schnelle Pfannengerichte',
          'Gericht 1... Gericht 2... Gericht 3...',
        ),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });

    it('defaults parseRecipeFromImages detail to low when > 6 images and passes up to 12000 chars contextText', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      mockCreate.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                isRecipe: true,
                title: 'Waffeln',
                description: null,
                servings: 4,
                prepTimeMinutes: 10,
                cookTimeMinutes: 15,
                ingredients: [{ name: 'Mehl', amount: 250, unit: 'g', stepNumber: 1 }],
                instructions: [{ stepNumber: 1, text: 'Backen.' }],
              }),
            },
          },
        ],
      });

      const slides = Array.from({ length: 8 }, (_, idx) => ({
        buffer: Buffer.from(`slide-${idx}`),
        mimeType: 'image/jpeg',
      }));
      const longContext = 'C'.repeat(9000) + ' END_MARKER';

      await service.parseRecipeFromImages(slides, { contextText: longContext });

      const userContent = mockCreate.mock.calls[0][0].messages[1].content;
      expect(String(userContent[0].text)).toContain('END_MARKER');
      const imageBlocks = userContent.filter((b: any) => b.type === 'image_url');
      expect(imageBlocks).toHaveLength(8);
      for (const block of imageBlocks) {
        expect(block.image_url.detail).toBe('low');
      }
    });
  });

  describe('Überarbeitung V4 — Tickets 01 & 02 prompts and schemas', () => {
    it('instructs compact ratio (<= ~25 chars) and detailed hints in getSubstitutes prompt (Ticket 01)', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      mockCreate.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                substitutes: [
                  {
                    name: 'Natron + Zitronensaft',
                    ratio: '0,5 TL pro TL',
                    hint: '0,5 TL Natron mit 1 TL Zitronensaft pro TL Backpulver mischen.',
                  },
                ],
              }),
            },
          },
        ],
      });

      const res = await service.getSubstitutes('Backpulver', 'Muffins', 'sweet');
      expect(res).toHaveLength(1);
      const systemMsg = String(mockCreate.mock.calls[0][0].messages[0].content);
      expect(systemMsg).toMatch(/JSON/i);
      expect(systemMsg).toMatch(/kurz und kompakt/i);
      expect(systemMsg).toMatch(/25\s*Zeichen/i);
      expect(systemMsg).toMatch(/hint/i);
    });

    it('sends indexed ingredients and parses { index, name, amount, unit, stepNumber } in enrichImportedRecipe (Ticket 02)', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      mockCreate.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                title: 'Taco-Pfanne',
                description: 'Schnelle Pfanne mit Bohnen und Lauch.',
                items: [
                  { index: 0, name: 'Lauch', amount: 1, unit: 'Stange', stepNumber: 1 },
                  { index: 1, name: 'Kidneybohnen', amount: 400, unit: 'g', stepNumber: 2 },
                ],
              }),
            },
          },
        ],
      });

      const enriched = await service.enrichImportedRecipe({
        title: 'Taco-Pfanne Rezept',
        description: 'Lecker',
        ingredients: [
          { name: 'REWE Regional Lauch', amount: 1, unit: 'Stange' },
          { name: 'Kidneybohnen (ca. 400 g)', amount: 1, unit: 'Dose' },
        ],
        instructions: [
          { stepNumber: 1, text: 'Lauch anbraten.' },
          { stepNumber: 2, text: 'Bohnen zugeben.' },
        ],
      });

      const payload = mockCreate.mock.calls[0][0];
      const systemMsg = String(payload.messages[0].content);
      const userJson = JSON.parse(payload.messages[1].content);

      expect(systemMsg).toMatch(/REWE Regional/i);
      expect(systemMsg).toMatch(/stückige Tomaten/i);
      expect(userJson.ingredients).toEqual([
        { index: 0, name: 'REWE Regional Lauch', amount: 1, unit: 'Stange' },
        { index: 1, name: 'Kidneybohnen (ca. 400 g)', amount: 1, unit: 'Dose' },
      ]);
      expect(enriched.items).toEqual([
        { index: 0, name: 'Lauch', amount: 1, unit: 'Stange', stepNumber: 1 },
        { index: 1, name: 'Kidneybohnen', amount: 400, unit: 'g', stepNumber: 2 },
      ]);
    });

    it('includes ingredient-cleaning rules in parseRecipeFromHtml, parseRecipeFromSocialMedia and parseRecipeFromImages prompts (Ticket 02)', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      const validRecipeJson = JSON.stringify({
        isRecipe: true,
        title: 'Lauchsuppe',
        description: null,
        servings: 2,
        prepTimeMinutes: 10,
        cookTimeMinutes: 20,
        ingredients: [{ name: 'Lauch', amount: 1, unit: 'Stange', stepNumber: 1 }],
        instructions: [{ stepNumber: 1, text: 'Lauch schneiden.' }],
      });

      mockCreate
        .mockResolvedValueOnce({ choices: [{ message: { content: validRecipeJson } }] })
        .mockResolvedValueOnce({ choices: [{ message: { content: validRecipeJson } }] })
        .mockResolvedValueOnce({ choices: [{ message: { content: validRecipeJson } }] });

      await service.parseRecipeFromHtml('<html>1 Stange REWE Regional Lauch</html>');
      await service.parseRecipeFromSocialMedia('Lauchsuppe', '1 Stange Lauch kochen.');
      await service.parseRecipeFromImages([
        { buffer: Buffer.from('img'), mimeType: 'image/png' },
      ]);

      expect(mockCreate).toHaveBeenCalledTimes(3);
      for (const call of mockCreate.mock.calls) {
        const systemMsg = String(call[0].messages[0].content);
        expect(systemMsg).toMatch(/REWE Regional/i);
        expect(systemMsg).toMatch(/EDEKA Bio/i);
        expect(systemMsg).toMatch(/stückige Tomaten/i);
      }
    });

    it('passes existingIngredients vocabulary to enrichImportedRecipe and cleanExistingRecipeIngredients (Ticket V4-07)', async () => {
      process.env.OPENAI_API_KEY = 'test-key';
      mockCreate
        .mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  title: 'Paprikapfanne',
                  description: 'Kurz.',
                  items: [
                    {
                      index: 0,
                      name: 'Spitzpaprika, rot',
                      amount: 2,
                      unit: 'Stk.',
                      stepNumber: 1,
                    },
                  ],
                }),
              },
            },
          ],
        })
        .mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  items: [
                    {
                      index: 0,
                      name: 'Spitzpaprika, rot',
                      amount: 2,
                      unit: 'Stk.',
                      stepNumber: 1,
                    },
                  ],
                }),
              },
            },
          ],
        });

      const existingIngredients = ['Spitzpaprika, rot', 'Mehl', 'Kokosmilch'];

      const enriched = await service.enrichImportedRecipe({
        title: 'Paprikapfanne',
        description: null,
        ingredients: [{ name: 'rote Spitzpaprika', amount: 2, unit: 'Stk.' }],
        instructions: [{ stepNumber: 1, text: 'Paprika schneiden.' }],
        existingIngredients,
      });

      const cleanedOnly = await service.cleanExistingRecipeIngredients({
        title: 'Paprikapfanne',
        ingredients: [{ name: 'rote Spitzpaprika', amount: 2, unit: 'Stk.' }],
        instructions: [{ stepNumber: 1, text: 'Paprika schneiden.' }],
        existingIngredients,
      });

      expect(enriched.items[0].name).toBe('Spitzpaprika, rot');
      expect(cleanedOnly[0].name).toBe('Spitzpaprika, rot');

      for (const call of mockCreate.mock.calls) {
        const systemMsg = String(call[0].messages[0].content);
        expect(systemMsg).toContain('Spitzpaprika, rot');
        expect(systemMsg).toContain('Paprika, rot');
        expect(systemMsg).toContain('nach Bedarf');
        expect(systemMsg).toMatch(/Kokosmilch != Milch/i);
        expect(systemMsg).toMatch(/JSON/);
      }
    });
  });
});
