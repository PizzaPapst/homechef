import {
  BadGatewayException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import axios from 'axios';
import { AiService, ParsedRecipeShape } from '../ai/ai.service';
import { SocialMediaPayload, SocialMediaService } from './social-media.service';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const VALID_RECIPE: ParsedRecipeShape = {
  isRecipe: true,
  title: 'One-Pot Zitronen-Pasta',
  description: 'Cremige Pasta mit Zitrone.',
  servings: 2,
  prepTimeMinutes: 5,
  cookTimeMinutes: 12,
  ingredients: [{ name: 'Spaghetti', amount: 250, unit: 'g', stepNumber: 1 }],
  instructions: [{ stepNumber: 1, text: 'Spaghetti in Brühe garen.' }],
};

describe('SocialMediaService (Ticket 13, 02, 03, 08)', () => {
  let service: SocialMediaService;
  let aiServiceMock: jest.Mocked<Partial<AiService>>;
  const envKeys = [
    'YOUTUBE_API_KEY',
    'APIFY_API_TOKEN',
    'APIFY_YOUTUBE_ACTOR',
    'APIFY_INSTAGRAM_ACTOR',
    'YTDLP_COOKIES_FILE',
  ] as const;
  const savedEnv: Record<string, string | undefined> = {};

  beforeAll(() => {
    for (const key of envKeys) {
      savedEnv[key] = process.env[key];
    }
  });

  beforeEach(() => {
    jest.resetAllMocks();
    for (const key of envKeys) {
      delete process.env[key];
    }
    aiServiceMock = {
      parseRecipeFromSocialMedia: jest.fn(),
      parseRecipeFromImages: jest.fn(),
      transcribeAudio: jest.fn(),
    };
    service = new SocialMediaService(aiServiceMock as unknown as AiService);
  });

  afterAll(() => {
    for (const key of envKeys) {
      if (savedEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = savedEnv[key];
      }
    }
  });

  describe('5-stage cascade & early exit', () => {
    it('Stage 1 (Caption fast-path): exits immediately when caption yields a complete recipe', async () => {
      const payload: SocialMediaPayload = {
        platform: 'tiktok',
        title: 'Zitronen-Pasta',
        description:
          'Zutaten: 250 g Spaghetti, 1 Zitrone, 150 ml Sahne. Zubereitung: Alles 10 Minuten kochen.',
        imageUrl: 'https://cdn.example.com/thumb.jpg',
        carouselImageUrls: ['https://cdn.example.com/slide1.jpg'],
        subtitleText: 'Subtitles should not be needed',
        subtitleUrl: null,
        videoUrl: 'https://cdn.example.com/video.mp4',
        audioUrl: null,
        durationSeconds: 30,
      };
      jest.spyOn(service, 'fetchPayload').mockResolvedValueOnce(payload);
      (aiServiceMock.parseRecipeFromSocialMedia as jest.Mock).mockResolvedValueOnce(
        VALID_RECIPE,
      );

      const res = await service.extractRecipe('https://www.tiktok.com/@chef/video/123');

      expect(res.stageUsed).toBe('caption');
      expect(res.parsed.title).toBe('One-Pot Zitronen-Pasta');
      expect(aiServiceMock.parseRecipeFromSocialMedia).toHaveBeenCalledTimes(1);
      expect(aiServiceMock.parseRecipeFromImages).not.toHaveBeenCalled();
      expect(aiServiceMock.transcribeAudio).not.toHaveBeenCalled();
    });

    it('Stage 2 (Carousel slides): downloads slides and exits early when caption has no recipe', async () => {
      const payload: SocialMediaPayload = {
        platform: 'instagram',
        title: 'Instagram Rezept',
        description: 'Mein liebstes Abendessen #food',
        imageUrl: 'https://cdn.example.com/slide1.jpg',
        carouselImageUrls: [
          'https://cdn.example.com/slide1.jpg',
          'https://cdn.example.com/slide2.jpg',
        ],
        subtitleText: null,
        subtitleUrl: null,
        videoUrl: null,
        audioUrl: null,
        durationSeconds: null,
      };
      jest.spyOn(service, 'fetchPayload').mockResolvedValueOnce(payload);
      mockedAxios.get
        .mockResolvedValueOnce({
          data: Buffer.from('img1'),
          headers: { 'content-type': 'image/jpeg' },
        } as any)
        .mockResolvedValueOnce({
          data: Buffer.from('img2'),
          headers: { 'content-type': 'image/png' },
        } as any);
      (aiServiceMock.parseRecipeFromImages as jest.Mock).mockResolvedValueOnce(
        VALID_RECIPE,
      );

      const res = await service.extractRecipe('https://www.instagram.com/p/ABC123/');

      expect(res.stageUsed).toBe('carousel');
      expect(aiServiceMock.parseRecipeFromImages).toHaveBeenCalledTimes(1);
      expect((aiServiceMock.parseRecipeFromImages as jest.Mock).mock.calls[0][0]).toHaveLength(2);
      expect(aiServiceMock.transcribeAudio).not.toHaveBeenCalled();
    });

    it('Stage 3 (Subtitles): parses json3/vtt subtitles and exits early without downloading video', async () => {
      const payload: SocialMediaPayload = {
        platform: 'youtube',
        title: 'Quick Pasta',
        description: 'Watch until the end!',
        imageUrl: 'https://i.ytimg.com/vi/abc/hqdefault.jpg',
        carouselImageUrls: [],
        subtitleText: null,
        subtitleUrl: 'https://www.youtube.com/api/timedtext?v=abc&fmt=json3',
        videoUrl: 'https://rr.googlevideo.com/video.mp4',
        audioUrl: null,
        durationSeconds: 45,
      };
      jest.spyOn(service, 'fetchPayload').mockResolvedValueOnce(payload);
      mockedAxios.get.mockResolvedValueOnce({
        data: {
          events: [
            { segs: [{ utf8: 'Heute machen wir 250 g Spaghetti ' }] },
            { segs: [{ utf8: 'mit Zitrone und kochen sie al dente.' }] },
          ],
        },
      } as any);
      (aiServiceMock.parseRecipeFromSocialMedia as jest.Mock).mockResolvedValueOnce(
        VALID_RECIPE,
      );

      const res = await service.extractRecipe('https://www.youtube.com/shorts/abc');

      expect(res.stageUsed).toBe('subtitles');
      expect(aiServiceMock.parseRecipeFromSocialMedia).toHaveBeenCalledTimes(1);
      expect(aiServiceMock.transcribeAudio).not.toHaveBeenCalled();
    });

    it('Stage 4 (Audio) -> Stage 5 (Keyframes): reuses single temp media download and cleans up tmpDir', async () => {
      const payload: SocialMediaPayload = {
        platform: 'instagram',
        title: 'Reel',
        description: 'Schaut zu!',
        imageUrl: null,
        carouselImageUrls: [],
        subtitleText: null,
        subtitleUrl: null,
        videoUrl: 'https://cdn.example.com/reel.mp4',
        audioUrl: null,
        durationSeconds: 20,
      };
      jest.spyOn(service, 'fetchPayload').mockResolvedValueOnce(payload);
      jest.spyOn(service, 'hasFfmpeg').mockResolvedValue(true);

      const downloadSpy = jest
        .spyOn(service as any, 'downloadMediaToFile')
        .mockImplementation(async (_url: string, targetPath: string) => {
          const fs = await import('node:fs');
          await fs.promises.writeFile(targetPath, Buffer.from('fake-mp4'));
          return true;
        });
      const ffmpegSpy = jest
        .spyOn(service as any, 'runFfmpeg')
        .mockImplementation(async (args: string[]) => {
          const fs = await import('node:fs');
          const outArg = args[args.length - 1];
          await fs.promises.writeFile(outArg, Buffer.from('fake-media-out'));
        });

      // Stage 4 transcription yields only music lyrics -> 422 -> fall through to Stage 5
      (aiServiceMock.transcribeAudio as jest.Mock).mockResolvedValueOnce(
        'la la la background music instrumental',
      );
      (aiServiceMock.parseRecipeFromSocialMedia as jest.Mock).mockRejectedValueOnce(
        new UnprocessableEntityException('Kein Rezept im Audio'),
      );
      (aiServiceMock.parseRecipeFromImages as jest.Mock).mockResolvedValueOnce(
        VALID_RECIPE,
      );

      const res = await service.extractRecipe('https://www.instagram.com/reel/XYZ/');

      expect(res.stageUsed).toBe('keyframes');
      // Video was downloaded only ONCE for both Stage 4 and Stage 5
      expect(downloadSpy).toHaveBeenCalledTimes(1);
      expect(ffmpegSpy).toHaveBeenCalled();
      expect(aiServiceMock.transcribeAudio).toHaveBeenCalledTimes(1);
      expect(aiServiceMock.parseRecipeFromImages).toHaveBeenCalledTimes(1);
    });

    it('skips Stage 1 fast-path for ingredient-only TikTok caption with teaser prose and falls through to Stage 4 audio + yt-dlp fallback on 403', async () => {
      const payload: SocialMediaPayload = {
        platform: 'tiktok',
        title: 'Überbackene Hähnchen Soße auf Kartoffelpüree',
        description:
          'Überbackene Hähnchen Soße auf Kartoffelpüree 🤤 die Zubereitung ist auch noch super einfach. Zutaten: 500 g Hähnchenbrust, 700 g Kartoffeln, 100 ml Sojasauce, 1 EL Senf, 200 ml Milch, 150 g Käse.',
        imageUrl: 'https://cdn.example.com/thumb.jpg',
        carouselImageUrls: [],
        subtitleText: null,
        subtitleUrl: null,
        videoUrl: 'https://cdn.tiktok.invalid/video.mp4',
        audioUrl: null,
        durationSeconds: 45,
        needsYtDlpMediaFallback: false,
      };
      jest.spyOn(service, 'fetchPayload').mockResolvedValueOnce(payload);
      jest.spyOn(service, 'hasFfmpeg').mockResolvedValue(true);

      // Direct axios download fails (e.g. HTTP 403 from TikTok CDN)
      const downloadSpy = jest
        .spyOn(service as any, 'downloadMediaToFile')
        .mockResolvedValueOnce(false);
      // Fallback to yt-dlp download succeeds
      const ytDlpDownloadSpy = jest
        .spyOn(service as any, 'downloadWithYtDlp')
        .mockImplementation(async (_url: string, tmpDir: string, baseName: string) => {
          const fs = await import('node:fs');
          const path = await import('node:path');
          const outPath = path.join(tmpDir, `${baseName}.mp4`);
          await fs.promises.writeFile(outPath, Buffer.from('fake-ytdlp-mp4'));
          return outPath;
        });
      jest
        .spyOn(service as any, 'runFfmpeg')
        .mockImplementation(async (args: string[]) => {
          const fs = await import('node:fs');
          const outArg = args[args.length - 1];
          await fs.promises.writeFile(outArg, Buffer.from('fake-mp3'));
        });

      (aiServiceMock.transcribeAudio as jest.Mock).mockResolvedValueOnce(
        'Zuerst schneiden wir das Hähnchen und marinieren es mit einem Esslöffel Senf, braten es an und überbacken alles 15 Minuten im Ofen.',
      );
      (aiServiceMock.parseRecipeFromSocialMedia as jest.Mock).mockResolvedValueOnce(
        VALID_RECIPE,
      );

      const res = await service.extractRecipe('https://vm.tiktok.com/ZGdVY4qcA/');

      expect(res.stageUsed).toBe('audio');
      expect(downloadSpy).toHaveBeenCalledTimes(1);
      expect(ytDlpDownloadSpy).toHaveBeenCalledTimes(1);
      expect(aiServiceMock.transcribeAudio).toHaveBeenCalledTimes(1);
      // Stage 1 was skipped, so parseRecipeFromSocialMedia was called ONLY ONCE (in Stage 4) with caption + transcript
      expect(aiServiceMock.parseRecipeFromSocialMedia).toHaveBeenCalledTimes(1);
      const combinedText = (aiServiceMock.parseRecipeFromSocialMedia as jest.Mock).mock
        .calls[0][1] as string;
      expect(combinedText).toContain('500 g Hähnchenbrust');
      expect(combinedText).toContain('15 Minuten im Ofen');
    });
  });

  describe('error propagation, AbortSignal & forbidden terms', () => {
    it('rethrows AbortError immediately without falling through to later stages', async () => {
      const ac = new AbortController();
      const payload: SocialMediaPayload = {
        platform: 'tiktok',
        title: 'Pasta',
        description: '250 g Pasta kochen und mit Öl mischen.',
        imageUrl: null,
        carouselImageUrls: ['https://cdn.example.com/1.jpg'],
        subtitleText: null,
        subtitleUrl: null,
        videoUrl: null,
        audioUrl: null,
        durationSeconds: null,
      };
      jest.spyOn(service, 'fetchPayload').mockResolvedValueOnce(payload);
      (aiServiceMock.parseRecipeFromSocialMedia as jest.Mock).mockImplementationOnce(
        async () => {
          ac.abort();
          const err = new Error('Aborted');
          err.name = 'AbortError';
          throw err;
        },
      );

      await expect(
        service.extractRecipe('https://www.tiktok.com/@a/video/1', ac.signal),
      ).rejects.toMatchObject({ name: 'AbortError' });

      expect(aiServiceMock.parseRecipeFromImages).not.toHaveBeenCalled();
    });

    it('rethrows ServiceUnavailableException (503) immediately inside the cascade', async () => {
      const payload: SocialMediaPayload = {
        platform: 'tiktok',
        title: 'Pasta',
        description: '250 g Pasta kochen und mit Öl mischen.',
        imageUrl: null,
        carouselImageUrls: ['https://cdn.example.com/1.jpg'],
        subtitleText: null,
        subtitleUrl: null,
        videoUrl: null,
        audioUrl: null,
        durationSeconds: null,
      };
      jest.spyOn(service, 'fetchPayload').mockResolvedValueOnce(payload);
      (aiServiceMock.parseRecipeFromSocialMedia as jest.Mock).mockRejectedValueOnce(
        new ServiceUnavailableException('Missing OpenAI key'),
      );

      await expect(
        service.extractRecipe('https://www.tiktok.com/@a/video/1'),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(aiServiceMock.parseRecipeFromImages).not.toHaveBeenCalled();
    });

    it('throws 502 with clean screenshot guidance (no demo text, no Whisper/Audio-Import/Mikrofon) when providers fail', async () => {
      mockedAxios.get.mockRejectedValue(new Error('network down'));
      jest
        .spyOn(service as any, 'runYtDlpJson')
        .mockRejectedValue(new Error('yt-dlp blocked'));

      let caught: unknown;
      try {
        await service.extractRecipe('https://www.tiktok.com/@a/video/999');
      } catch (e) {
        caught = e;
      }

      expect(caught).toBeInstanceOf(BadGatewayException);
      const msg = (caught as BadGatewayException).message;
      expect(msg).toBe(
        'Social-Media-Beitrag konnte nicht abgerufen werden. Bitte Link prüfen oder das Rezept per Screenshot importieren.',
      );
      expect(msg).not.toMatch(/Demo-Beispiele|Whisper|Audio-Import|Mikrofon/i);
    });

    it('throws 422 when social content was fetched but all stages fail to find a recipe', async () => {
      const payload: SocialMediaPayload = {
        platform: 'instagram',
        title: 'Urlaub',
        description: 'Schöner Tag am Meer ohne Rezept.',
        imageUrl: 'https://cdn.example.com/beach.jpg',
        carouselImageUrls: [],
        subtitleText: null,
        subtitleUrl: null,
        videoUrl: null,
        audioUrl: null,
        durationSeconds: 10,
      };
      jest.spyOn(service, 'fetchPayload').mockResolvedValueOnce(payload);

      await expect(
        service.extractRecipe('https://www.instagram.com/reel/BEACH/'),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
    });
  });

  describe('free provider parsing helpers', () => {
    it('extracts adaptive YouTube requested_formats and German subtitles', () => {
      const streams = service.extractYtDlpStreams({
        requested_formats: [
          { vcodec: 'avc1', acodec: 'none', url: 'https://video.only/v.mp4' },
          { vcodec: 'none', acodec: 'mp4a', url: 'https://audio.only/a.m4a' },
        ],
      });
      expect(streams).toEqual({
        videoUrl: 'https://video.only/v.mp4',
        audioUrl: 'https://audio.only/a.m4a',
        needsYtDlpMediaFallback: true,
      });

      const subUrl = service.pickYtDlpSubtitleUrl({
        automatic_captions: {
          en: [{ ext: 'vtt', url: 'https://sub/en.vtt' }],
          de: [{ ext: 'json3', url: 'https://sub/de.json3' }],
        },
      });
      expect(subUrl).toBe('https://sub/de.json3');
    });

    it('uses free tikwm.com API for TikTok carousel & video payload', async () => {
      mockedAxios.get.mockResolvedValueOnce({
        data: {
          code: 0,
          data: {
            title: '200 g Nudeln mit Pesto kochen',
            cover: 'https://tikwm.com/cover.jpg',
            play: 'https://tikwm.com/play.mp4',
            images: ['https://tikwm.com/s1.jpg', 'https://tikwm.com/s2.jpg'],
            duration: 28,
          },
        },
      } as any);

      const payload = await service.fetchPayload('https://www.tiktok.com/@u/video/1');
      expect(payload.platform).toBe('tiktok');
      expect(payload.description).toContain('200 g Nudeln');
      expect(payload.videoUrl).toBe('https://tikwm.com/play.mp4');
      expect(payload.carouselImageUrls).toEqual([
        'https://tikwm.com/s1.jpg',
        'https://tikwm.com/s2.jpg',
      ]);
      expect(payload.durationSeconds).toBe(28);
    });

    it('falls back to Apify for Instagram Reels when Embed and yt-dlp fail and APIFY_API_TOKEN is set', async () => {
      const prevToken = process.env.APIFY_API_TOKEN;
      process.env.APIFY_API_TOKEN = 'apify_api_test_token';
      try {
        mockedAxios.get.mockRejectedValue(new Error('HTTP 429'));
        jest
          .spyOn(service as any, 'runYtDlpJson')
          .mockRejectedValue(new Error('HTTP 429'));
        mockedAxios.post.mockResolvedValueOnce({
          data: [
            {
              caption:
                'Cremige Tomatenpasta\nZutaten: 250 g Pasta, 200 g Tomaten.\nZubereitung: Pasta kochen und mit Tomaten mischen.',
              displayUrl: 'https://scontent.cdninstagram.com/thumb.jpg',
              videoUrl: 'https://scontent.cdninstagram.com/reel.mp4',
              videoDuration: 32.5,
            },
          ],
        } as any);

        const payload = await service.fetchPayload(
          'https://www.instagram.com/reel/DYAdRC1R4pS/?hvrq=NXAzbDRkZGluOXYz',
        );

        expect(payload.platform).toBe('instagram');
        expect(payload.title).toBe('Cremige Tomatenpasta');
        expect(payload.description).toContain('250 g Pasta');
        expect(payload.imageUrl).toBe('https://scontent.cdninstagram.com/thumb.jpg');
        expect(payload.videoUrl).toBe('https://scontent.cdninstagram.com/reel.mp4');
        expect(payload.durationSeconds).toBe(32.5);
        expect(mockedAxios.post).toHaveBeenCalledWith(
          expect.stringContaining('apify~instagram-scraper/run-sync-get-dataset-items'),
          expect.objectContaining({
            directUrls: ['https://www.instagram.com/reel/DYAdRC1R4pS/'],
          }),
          expect.any(Object),
        );
      } finally {
        if (prevToken === undefined) {
          delete process.env.APIFY_API_TOKEN;
        } else {
          process.env.APIFY_API_TOKEN = prevToken;
        }
      }
    });

    it('resolves system yt-dlp via probeBinary and caches runner', async () => {
      const probeSpy = jest
        .spyOn(service as any, 'probeBinary')
        .mockResolvedValueOnce(true);

      const runner = await (service as any).getYtDlpRunner();
      expect(probeSpy).toHaveBeenCalledWith('yt-dlp', ['--version']);
      expect(typeof runner.exec).toBe('function');

      // Second call uses cache without re-probing
      const runner2 = await (service as any).getYtDlpRunner();
      expect(runner2).toBe(runner);
      expect(probeSpy).toHaveBeenCalledTimes(1);
    });

    it('times out stalled runYtDlpJson cleanly and still lets YouTube oembed/HTML meta fallbacks run', async () => {
      jest.useFakeTimers();
      try {
        const killMock = jest.fn();
        const stalledPromise: any = new Promise(() => {
          // never resolves
        });
        stalledPromise.kill = killMock;

        jest.spyOn(service as any, 'getYtDlpRunner').mockResolvedValue({
          exec: jest.fn().mockReturnValue(stalledPromise),
        });

        mockedAxios.get
          .mockResolvedValueOnce({
            data: {
              title: 'Schnelle Pasta',
              thumbnail_url: 'https://i.ytimg.com/vi/abc/hqdefault.jpg',
            },
          } as any)
          .mockResolvedValueOnce({
            data: '<html><head><meta property="og:description" content="200 g Pasta kochen" /></head></html>',
          } as any);

        const ac = new AbortController();
        const fetchPromise = service.fetchPayload(
          'https://www.youtube.com/shorts/abc',
          ac.signal,
        );

        await jest.advanceTimersByTimeAsync(15_100);
        const payload = await fetchPromise;

        expect(killMock).toHaveBeenCalled();
        expect(ac.signal.aborted).toBe(false);
        expect(payload.title).toBe('Schnelle Pasta');
        expect(payload.description).toBe('200 g Pasta kochen');
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('Matrix S03, S05, S06, S07, S09, S10, S11 coverage', () => {
    it('S03 & S11: uses YouTube Data API v3 (videos.list + commentThreads.list), prioritizes creator comment, skips yt-dlp on fast-path, and extracts Stage 1b comments', async () => {
      process.env.YOUTUBE_API_KEY = 'yt-api-test-key';
      const ytDlpSpy = jest.spyOn(service as any, 'runYtDlpJson');

      mockedAxios.get
        .mockResolvedValueOnce({
          data: {
            items: [
              {
                snippet: {
                  title: 'Paprika Sahne Hähnchen',
                  description: 'Rezept im angepinnten Kommentar! #shorts',
                  channelId: 'UC_CREATOR_1',
                  thumbnails: {
                    maxres: { url: 'https://i.ytimg.com/vi/6wPljCnk-O4/maxresdefault.jpg' },
                  },
                },
                contentDetails: { duration: 'PT48S' },
              },
            ],
          },
        } as any)
        .mockResolvedValueOnce({
          data: {
            items: [
              {
                snippet: {
                  topLevelComment: {
                    snippet: {
                      textDisplay: 'Sieht super lecker aus!',
                      authorChannelId: { value: 'UC_RANDOM' },
                    },
                  },
                },
              },
              {
                snippet: {
                  topLevelComment: {
                    snippet: {
                      textDisplay:
                        'Zutaten: 500 g Hähnchen, 200 ml Sahne, 1 Paprika.\nZubereitung:\n1. Hähnchen anbraten.\n2. Mit Sahne ablöschen und köcheln lassen.',
                      authorChannelId: { value: 'UC_CREATOR_1' },
                    },
                  },
                },
              },
            ],
          },
        } as any);

      (aiServiceMock.parseRecipeFromSocialMedia as jest.Mock).mockResolvedValueOnce(
        VALID_RECIPE,
      );

      const res = await service.extractRecipe(
        'https://www.youtube.com/shorts/6wPljCnk-O4',
      );

      expect(res.stageUsed).toBe('comments');
      expect(ytDlpSpy).not.toHaveBeenCalled();
      const passedText = (aiServiceMock.parseRecipeFromSocialMedia as jest.Mock).mock
        .calls[0][1] as string;
      expect(passedText).toContain('500 g Hähnchen');
      expect(passedText).toContain('Kommentare:');
    });

    it('S11: falls back to yt-dlp (with YTDLP_COOKIES_FILE & --get-comments) and then Apify YouTube scraper when YouTube API is absent and yt-dlp fails', async () => {
      process.env.APIFY_API_TOKEN = 'apify-test-token';
      jest
        .spyOn(service as any, 'runYtDlpJson')
        .mockRejectedValueOnce(new Error('Sign in to confirm you are not a bot'));
      mockedAxios.post.mockResolvedValueOnce({
        data: [
          {
            title: 'Apify YT Rezept',
            text: 'Zutaten: 300 g Nudeln. Zubereitung: Nudeln kochen und servieren.',
            thumbnailUrl: 'https://i.ytimg.com/vi/xyz/hqdefault.jpg',
            duration: '01:15',
            comments: [
              {
                text: 'Tipp vom Creator: 1 EL Butter unterrühren.',
                isPinned: true,
                isAuthor: true,
              },
            ],
          },
        ],
      } as any);

      const payload = await service.fetchPayload(
        'https://www.youtube.com/watch?v=xyz123',
      );

      expect(payload.title).toBe('Apify YT Rezept');
      expect(payload.description).toContain('300 g Nudeln');
      expect(payload.commentsText).toContain('1 EL Butter');
      expect(payload.durationSeconds).toBe(75);
      expect(mockedAxios.post).toHaveBeenCalledWith(
        expect.stringContaining('streamers~youtube-scraper/run-sync-get-dataset-items'),
        expect.any(Object),
        expect.any(Object),
      );
    });

    it('S03 & S05: passes Instagram Apify firstComment/latestComments + 6 keyframes (0.06..0.94) + subtitleText + transcriptText into Stage 5', async () => {
      process.env.APIFY_API_TOKEN = 'apify-test-token';
      // 1. Instagram embed + html meta + yt-dlp fail -> Apify succeeds with comments + video
      mockedAxios.get.mockRejectedValue(new Error('HTTP 429'));
      jest.spyOn(service as any, 'runYtDlpJson').mockRejectedValue(new Error('429'));
      mockedAxios.post.mockResolvedValueOnce({
        data: [
          {
            caption: 'Lazy Sushi #food',
            ownerUsername: 'chef_insta',
            firstComment: 'Zutaten im Video: 200 g Reis, 150 g Lachs, Nori',
            latestComments: [
              { ownerUsername: 'fan', text: 'Mega!' },
              {
                ownerUsername: 'chef_insta',
                text: 'Bei 180 Grad 15 Minuten backen.',
              },
            ],
            displayUrl: 'https://scontent.cdninstagram.com/poster.jpg',
            videoUrl: 'https://scontent.cdninstagram.com/lazy_sushi.mp4',
            videoDuration: 25,
          },
        ],
      } as any);

      jest.spyOn(service, 'hasFfmpeg').mockResolvedValue(true);
      jest
        .spyOn(service as any, 'downloadMediaToFile')
        .mockImplementation(async (_url: string, targetPath: string) => {
          const fs = await import('node:fs');
          await fs.promises.writeFile(targetPath, Buffer.from('mp4'));
          return true;
        });
      const ffmpegArgs: string[][] = [];
      jest
        .spyOn(service as any, 'runFfmpeg')
        .mockImplementation(async (args: string[]) => {
          ffmpegArgs.push(args);
          const fs = await import('node:fs');
          await fs.promises.writeFile(args[args.length - 1], Buffer.from('frame-or-mp3'));
        });

      (aiServiceMock.transcribeAudio as jest.Mock).mockResolvedValueOnce(
        'Background music only',
      );
      (aiServiceMock.parseRecipeFromSocialMedia as jest.Mock).mockResolvedValueOnce({
        isRecipe: false,
      });
      (aiServiceMock.parseRecipeFromImages as jest.Mock).mockResolvedValueOnce(
        VALID_RECIPE,
      );

      const res = await service.extractRecipe(
        'https://www.instagram.com/reel/DbSIECEKAoo/?jplx=123',
      );

      expect(res.stageUsed).toBe('keyframes');
      const [frames, opts] = (aiServiceMock.parseRecipeFromImages as jest.Mock).mock.calls[0];
      expect(frames).toHaveLength(6);
      expect(opts.contextText).toContain('200 g Reis');
      expect(opts.contextText).toContain('Background music only');
      // Verify 6 seek timestamps correspond to [0.06, 0.22, 0.42, 0.62, 0.80, 0.94] of 25s
      const seekTimes = ffmpegArgs
        .filter((a) => a.includes('-ss'))
        .map((a) => a[a.indexOf('-ss') + 1]);
      expect(seekTimes).toEqual(['1.50', '5.50', '10.50', '15.50', '20.00', '23.50']);
    });

    it('S09: Stage 1c follows non-blocked recipe blog links, ignores shop/affiliate/social/private-IP links, and is NOT preempted by teaser captions', async () => {
      const payload: SocialMediaPayload = {
        platform: 'youtube',
        title: 'Klassische Lasagne',
        description: [
          'Die genaue Zubereitung und 500 g Hackfleisch findet ihr auf meinem Blog!',
          'Affiliate-Topf: https://www.amazon.de/dp/B000123',
          'Shortlink: https://amzn.to/3xyz',
          'Linktree: https://linktr.ee/emmi',
          'Insta: https://www.instagram.com/emmi/',
          'Localhost: http://127.0.0.1/admin',
          'LAN: http://192.168.1.5/test',
          'Rezept: https://emmikochteinfach.de/klassische-lasagne/',
        ].join('\n'),
        commentsText: null,
        imageUrl: 'https://i.ytimg.com/vi/0mdnCM2MpdQ/hqdefault.jpg',
        carouselImageUrls: [],
        subtitleText: null,
        subtitleUrl: null,
        videoUrl: null,
        audioUrl: null,
        durationSeconds: 300,
      };
      jest.spyOn(service, 'fetchPayload').mockResolvedValueOnce(payload);

      const links = service.extractExternalBlogLinks(payload);
      expect(links).toEqual(['https://emmikochteinfach.de/klassische-lasagne/']);

      const fetchExternalRecipe = jest.fn().mockResolvedValueOnce(VALID_RECIPE);

      const res = await service.extractRecipe(
        'https://www.youtube.com/watch?v=0mdnCM2MpdQ',
        undefined,
        { fetchExternalRecipe },
      );

      expect(res.stageUsed).toBe('blog-link');
      expect(fetchExternalRecipe).toHaveBeenCalledWith(
        'https://emmikochteinfach.de/klassische-lasagne/',
        undefined,
      );
      // Stage 1 did not preempt Stage 1c
      expect(aiServiceMock.parseRecipeFromSocialMedia).not.toHaveBeenCalled();
    });

    it('S09 regression: blocks bracketed IPv6 loopback and private IPv6 hosts in extractExternalBlogLinks', () => {
      const payload: SocialMediaPayload = {
        platform: 'youtube',
        title: 'SSRF Test',
        description: [
          'http://[::1]:3000/admin',
          'http://[::ffff:127.0.0.1]/secret',
          'http://[::ffff:10.0.0.1]/internal',
          'http://[::ffff:192.168.1.10]/router',
          'http://[::ffff:169.254.169.254]/latest/meta-data',
          'http://[fe80::1]/metadata',
          'http://[fd00::1]/ula',
          'https://mein-kochblog.de/pasta-rezept/',
        ].join('\n'),
        commentsText: null,
        imageUrl: null,
        carouselImageUrls: [],
        subtitleText: null,
        subtitleUrl: null,
        videoUrl: null,
        audioUrl: null,
        durationSeconds: null,
      };

      expect(service.extractExternalBlogLinks(payload)).toEqual([
        'https://mein-kochblog.de/pasta-rezept/',
      ]);
      expect(service.detectPlatform('https://instagr.am/p/ABC123/')).toBe('instagram');
    });

    it('S06: resolves TikTok shortlink, rewrites /photo/ -> /video/, parses up to 24 slides from __UNIVERSAL_DATA_FOR_REHYDRATION__, and uses detail: low for > 6 slides', async () => {
      const slideUrls = Array.from(
        { length: 23 },
        (_, i) => `https://p16-sign.tiktokcdn.com/slide_${i}.jpg`,
      );
      const rehydrationJson = JSON.stringify({
        __DEFAULT_SCOPE__: {
          'webapp.video-detail': {
            itemInfo: {
              itemStruct: {
                desc: 'Crispy Waffles Recipe #waffles',
                imagePost: {
                  images: slideUrls.map((u) => ({ imageURL: { urlList: [u] } })),
                },
              },
            },
          },
        },
      });
      const html = `<html><head><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">${rehydrationJson}</script></head><body></body></html>`;

      mockedAxios.head.mockResolvedValueOnce({
        request: {
          res: {
            responseUrl:
              'https://www.tiktok.com/@recipeheaven/photo/7500000000000000001?is_from_webapp=1',
          },
        },
      } as any);
      // First axios.get: rehydrated /video/<id> HTML; next 23 axios.get calls: slides
      mockedAxios.get.mockResolvedValueOnce({ data: html } as any);
      for (let i = 0; i < 23; i++) {
        mockedAxios.get.mockResolvedValueOnce({
          data: Buffer.from(`slide-bytes-${i}`),
          headers: { 'content-type': 'image/jpeg' },
        } as any);
      }

      jest.spyOn(service, 'hasFfmpeg').mockResolvedValue(false);
      (aiServiceMock.parseRecipeFromImages as jest.Mock).mockResolvedValueOnce(
        VALID_RECIPE,
      );

      const res = await service.extractRecipe('https://vm.tiktok.com/ZGdVByoxH/');

      expect(res.stageUsed).toBe('carousel');
      expect(mockedAxios.get).toHaveBeenNthCalledWith(
        1,
        'https://www.tiktok.com/@recipeheaven/video/7500000000000000001',
        expect.any(Object),
      );
      const [images, opts] = (aiServiceMock.parseRecipeFromImages as jest.Mock).mock.calls[0];
      expect(images).toHaveLength(23);
      expect(opts.detail).toBe('low');
    });

    it('S07: sends Instagram /p/ single-image post without video into Stage 2 carousel analysis', async () => {
      process.env.APIFY_API_TOKEN = 'apify-test-token';
      mockedAxios.get
        // Embed fails
        .mockRejectedValueOnce(new Error('429'))
        // HTML meta fails
        .mockRejectedValueOnce(new Error('429'))
        // Stage 2 downloads the 1 infographic image
        .mockResolvedValueOnce({
          data: Buffer.from('infographic-img'),
          headers: { 'content-type': 'image/jpeg' },
        } as any);
      jest.spyOn(service as any, 'runYtDlpJson').mockRejectedValueOnce(new Error('429'));
      mockedAxios.post.mockResolvedValueOnce({
        data: [
          {
            caption: 'Rezept auf dem Bild!',
            displayUrl: 'https://scontent.cdninstagram.com/single_card.jpg',
          },
        ],
      } as any);
      (aiServiceMock.parseRecipeFromImages as jest.Mock).mockResolvedValueOnce(
        VALID_RECIPE,
      );

      const res = await service.extractRecipe('https://www.instagram.com/p/SINGLE01/');

      expect(res.stageUsed).toBe('carousel');
      expect(aiServiceMock.parseRecipeFromImages).toHaveBeenCalledTimes(1);
      expect((aiServiceMock.parseRecipeFromImages as jest.Mock).mock.calls[0][0]).toHaveLength(1);
    });

    it('S10: allows Stage 4 audio-only Mono 32k up to 25 min (1500s) while skipping Stage 5 keyframes for > 240s videos', async () => {
      const payload: SocialMediaPayload = {
        platform: 'youtube',
        title: 'Langes Kochvideo',
        description: 'Schaut euch die Zubereitung im Video an.',
        commentsText: null,
        imageUrl: 'https://i.ytimg.com/vi/long123/hqdefault.jpg',
        carouselImageUrls: [],
        subtitleText: null,
        subtitleUrl: null,
        videoUrl: 'https://rr.googlevideo.com/long.mp4',
        audioUrl: 'https://rr.googlevideo.com/long_audio.m4a',
        durationSeconds: 1200, // 20 minutes
      };
      jest.spyOn(service, 'fetchPayload').mockResolvedValueOnce(payload);
      jest.spyOn(service, 'hasFfmpeg').mockResolvedValue(true);

      const downloadSpy = jest
        .spyOn(service as any, 'downloadMediaToFile')
        .mockImplementation(async (_url: string, targetPath: string) => {
          const fs = await import('node:fs');
          await fs.promises.writeFile(targetPath, Buffer.from('fake-audio'));
          return true;
        });
      const ffmpegCalls: string[][] = [];
      jest
        .spyOn(service as any, 'runFfmpeg')
        .mockImplementation(async (args: string[]) => {
          ffmpegCalls.push(args);
          const fs = await import('node:fs');
          await fs.promises.writeFile(args[args.length - 1], Buffer.from('fake-mp3'));
        });

      (aiServiceMock.transcribeAudio as jest.Mock).mockResolvedValueOnce(
        'Hier nehmen wir 800 g Zwiebeln und schmoren sie mit 600 g Schweinenacken.',
      );
      (aiServiceMock.parseRecipeFromSocialMedia as jest.Mock).mockResolvedValueOnce(
        VALID_RECIPE,
      );

      const res = await service.extractRecipe('https://www.youtube.com/watch?v=GkvIRuO9sRg');

      expect(res.stageUsed).toBe('audio');
      // Downloaded audioUrl directly, not full video
      expect(downloadSpy).toHaveBeenCalledWith(
        'https://rr.googlevideo.com/long_audio.m4a',
        expect.any(String),
        expect.any(String),
        undefined,
      );
      // ffmpeg used Mono 32k up to 1500s
      expect(ffmpegCalls[0]).toEqual(
        expect.arrayContaining(['-t', '1500', '-ac', '1', '-b:a', '32k']),
      );
      expect(aiServiceMock.parseRecipeFromImages).not.toHaveBeenCalled();
    });

    it('YouTube Apify passes subtitlesLanguage: any, preferAutoGeneratedSubtitles: true (without maxComments) and cleans SRT subtitles for Stage 3', async () => {
      process.env.APIFY_API_TOKEN = 'apify-test-token';
      jest
        .spyOn(service as any, 'runYtDlpJson')
        .mockRejectedValueOnce(new Error('Sign in to confirm you are not a bot'));
      mockedAxios.post.mockResolvedValueOnce({
        data: [
          {
            title: 'One Pot Lasagne',
            text: 'Leckere Lasagne aus einer Pfanne!',
            thumbnailUrl: 'https://i.ytimg.com/vi/UaHkj07IsKY/hqdefault.jpg',
            duration: '08:12',
            subtitles: [
              {
                srt: [
                  '1',
                  '00:00:01,000 --> 00:00:04,500',
                  'Heute kochen wir 500 g Hackfleisch mit Nudeln.',
                  '',
                  '2',
                  '00:00:05,000 --> 00:00:08,000',
                  'Mit 400 g passierten Tomaten 15 Minuten köcheln.',
                ].join('\n'),
              },
            ],
          },
        ],
      } as any);
      (aiServiceMock.parseRecipeFromSocialMedia as jest.Mock).mockResolvedValueOnce(
        VALID_RECIPE,
      );

      const res = await service.extractRecipe(
        'https://www.youtube.com/watch?v=UaHkj07IsKY',
      );

      expect(res.stageUsed).toBe('subtitles');
      const [, apifyPayload] = mockedAxios.post.mock.calls[0];
      expect(apifyPayload).toMatchObject({
        subtitlesLanguage: 'any',
        preferAutoGeneratedSubtitles: true,
      });
      expect(apifyPayload).not.toHaveProperty('maxComments');

      const combinedText = (aiServiceMock.parseRecipeFromSocialMedia as jest.Mock).mock
        .calls[0][1] as string;
      expect(combinedText).toContain('Heute kochen wir 500 g Hackfleisch mit Nudeln.');
      expect(combinedText).not.toContain('00:00:01,000 --> 00:00:04,500');
    });

    it('S08: hasExplicitInstructionSignals matches expanded cooking verbs like mix + fold', () => {
      const caption = [
        'Fluffy Pancakes in 60s',
        '1 1/2 cups flour, 2 tbsp sugar, 1 cup milk, 1 egg',
        'mix and fold until no more flour is visible, then let sit for 5 minutes',
      ].join('\n');

      expect(service.hasRecipeSignals(caption)).toBe(true);
      expect(service.hasExplicitInstructionSignals(caption)).toBe(true);
      expect(
        service.hasExplicitInstructionSignals(
          'Mehl und Zucker in einer Schüssel schichten und danach kurz ruhen lassen.',
        ),
      ).toBe(true);
    });

    it('S16: throws 502 BadGatewayException on invalid YouTube video shell page with playabilityStatus ERROR', async () => {
      jest
        .spyOn(service as any, 'runYtDlpJson')
        .mockRejectedValueOnce(new Error('Video unavailable'));

      const invalidShellHtml = `
        <html>
          <head>
            <title>- YouTube</title>
            <meta name="description" content="Auf YouTube findest du die angesagtesten Videos und Tracks. Außerdem kannst du eigene Inhalte hochladen und mit Freunden oder der ganzen Welt teilen." />
          </head>
          <body>
            <script>var ytInitialPlayerResponse = {"playabilityStatus":{"status":"ERROR","reason":"Video unavailable"}};</script>
          </body>
        </html>
      `;

      mockedAxios.get
        // oEmbed 404
        .mockRejectedValueOnce(new Error('Request failed with status code 404'))
        // YouTube HTML shell
        .mockResolvedValueOnce({ data: invalidShellHtml } as any);

      await expect(
        service.extractRecipe('https://www.youtube.com/watch?v=INVALID0000'),
      ).rejects.toBeInstanceOf(BadGatewayException);
    });

    it('harvests videoDetails from ytInitialPlayerResponse when playabilityStatus is OK and yt-dlp failed', async () => {
      jest
        .spyOn(service as any, 'runYtDlpJson')
        .mockRejectedValueOnce(new Error('Sign in to confirm you are not a bot'));

      const okHtml = `
        <html>
          <head><title>- YouTube</title></head>
          <body>
            <script>
              var ytInitialPlayerResponse = {
                "playabilityStatus": {"status": "OK"},
                "videoDetails": {
                  "title": "Pfannenlasagne",
                  "shortDescription": "Zutaten: 400 g Hackfleisch. Zubereitung: Anbraten und 10 Min köcheln.",
                  "lengthSeconds": "420",
                  "thumbnail": {"thumbnails": [{"url": "https://i.ytimg.com/vi/8l9RdtMuUkI/hqdefault.jpg"}]}
                }
              };
            </script>
          </body>
        </html>
      `;

      mockedAxios.get
        .mockRejectedValueOnce(new Error('oEmbed timeout'))
        .mockResolvedValueOnce({ data: okHtml } as any);

      const payload = await service.fetchPayload(
        'https://www.youtube.com/watch?v=8l9RdtMuUkI',
      );
      expect(payload.title).toBe('Pfannenlasagne');
      expect(payload.description).toContain('400 g Hackfleisch');
      expect(payload.durationSeconds).toBe(420);
      expect(payload.imageUrl).toBe('https://i.ytimg.com/vi/8l9RdtMuUkI/hqdefault.jpg');
    });

    it('S10/S01 regression: lazily fetches YouTube subtitles via Apify in Stage 3 when YouTube Data API v3 returns ingredient-only description + comments without steps', async () => {
      process.env.YOUTUBE_API_KEY = 'yt-api-test-key';
      process.env.APIFY_API_TOKEN = 'apify-test-token';
      jest
        .spyOn(service as any, 'runYtDlpJson')
        .mockRejectedValue(new Error('Sign in to confirm you are not a bot'));

      mockedAxios.get
        // videos.list
        .mockResolvedValueOnce({
          data: {
            items: [
              {
                snippet: {
                  title: 'Zwiebelfleisch Rezept mit Gelinggarantie',
                  description:
                    'Zutaten für 8 Personen:\n1,6 kg Schweinenacken\n5 Gemüsezwiebeln\n400 ml Rinderfond\nWerbung: https://wm-bbq.de/',
                  channelId: 'UC_BBQ',
                  thumbnails: {
                    high: { url: 'https://i.ytimg.com/vi/GkvIRuO9sRg/hqdefault.jpg' },
                  },
                },
                contentDetails: { duration: 'PT17M53S' },
              },
            ],
          },
        } as any)
        // commentThreads.list (non-recipe fan comment)
        .mockResolvedValueOnce({
          data: {
            items: [
              {
                snippet: {
                  topLevelComment: {
                    snippet: {
                      textDisplay: 'Mega Video, habe ich direkt nachgemacht!',
                      authorChannelId: { value: 'UC_FAN' },
                    },
                  },
                },
              },
            ],
          },
        } as any);

      // Stage 3 lazy Apify subtitle fetch
      mockedAxios.post.mockResolvedValueOnce({
        data: [
          {
            title: 'Zwiebelfleisch Rezept mit Gelinggarantie',
            subtitles: [
              {
                text: 'Zuerst den Schweinenacken in dicke Scheiben schneiden, mit BBQ Rub würzen, Zwiebeln schichten und bei 160 Grad drei Stunden schmoren.',
              },
            ],
          },
        ],
      } as any);

      // Stage 1b comments (no recipe) -> Stage 3 subtitles (success!)
      (aiServiceMock.parseRecipeFromSocialMedia as jest.Mock)
        .mockResolvedValueOnce({ isRecipe: false, reason: 'Nur Zutaten ohne Schritte' })
        .mockResolvedValueOnce(VALID_RECIPE);

      const res = await service.extractRecipe(
        'https://www.youtube.com/watch?v=GkvIRuO9sRg&t=586s',
      );

      expect(res.stageUsed).toBe('subtitles');
      expect(mockedAxios.post).toHaveBeenCalledTimes(1);
      const lastCallArgs = (aiServiceMock.parseRecipeFromSocialMedia as jest.Mock).mock
        .calls.at(-1);
      expect(lastCallArgs[1]).toContain('1,6 kg Schweinenacken');
      expect(lastCallArgs[1]).toContain('drei Stunden schmoren');
    });

    it('S16 fast-fail: throws 502 immediately without calling yt-dlp or Apify when YouTube Data API v3 returns items: []', async () => {
      process.env.YOUTUBE_API_KEY = 'yt-api-test-key';
      process.env.APIFY_API_TOKEN = 'apify-test-token';
      const ytDlpSpy = jest.spyOn(service as any, 'runYtDlpJson');

      mockedAxios.get.mockResolvedValueOnce({
        data: { items: [] },
      } as any);

      await expect(
        service.extractRecipe('https://www.youtube.com/watch?v=INVALID0000'),
      ).rejects.toBeInstanceOf(BadGatewayException);

      expect(ytDlpSpy).not.toHaveBeenCalled();
      expect(mockedAxios.post).not.toHaveBeenCalled();
    });
  });
});
