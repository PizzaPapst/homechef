import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import axios from 'axios';
import * as cheerio from 'cheerio';
// @ts-ignore
import youtubedl from 'youtube-dl-exec';
import { AiService, ParsedRecipeShape, isAbortError } from '../ai/ai.service';
import { decodeHtmlEntities } from '../common/recipe-text-cleaner';
import { isShortlinkUrl, resolveShortlinkUrl } from '../common/url-normalizer';

export type SocialPlatform = 'youtube' | 'tiktok' | 'instagram' | 'other';

export interface SocialMediaPayload {
  platform: SocialPlatform;
  title: string;
  description: string;
  commentsText?: string | null;
  imageUrl: string | null;
  carouselImageUrls: string[];
  subtitleText: string | null;
  subtitleUrl: string | null;
  videoUrl: string | null;
  audioUrl: string | null;
  durationSeconds: number | null;
  needsYtDlpMediaFallback?: boolean;
  apifyAttempted?: boolean;
}

export interface SocialExtractionResult {
  parsed: ParsedRecipeShape;
  imageUrl: string | null;
  stageUsed:
    | 'caption'
    | 'comments'
    | 'blog-link'
    | 'carousel'
    | 'subtitles'
    | 'audio'
    | 'keyframes';
}

export interface SocialExtractOptions {
  fetchExternalRecipe?: (
    blogUrl: string,
    signal?: AbortSignal,
  ) => Promise<(ParsedRecipeShape & { imageUrl?: string | null }) | null>;
  existingIngredients?: string[];
}

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const MAX_CAROUSEL_IMAGES = 24;
const MAX_MEDIA_BYTES = 40 * 1024 * 1024; // 40 MB
const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
const MAX_MEDIA_DURATION_SECONDS = 240;
const MAX_AUDIO_DURATION_SECONDS = 1500;
const CAROUSEL_CONCURRENCY = 4;
const MAX_BLOG_LINK_ATTEMPTS = 2;

const BLOCKED_BLOG_DOMAINS = [
  'amazon.',
  'amzn.to',
  'amzn.eu',
  'ebay.',
  'awin1.com',
  'rstyle.me',
  'linktr.ee',
  'beacons.ai',
  'bio.link',
  'stan.store',
  'koji.to',
  'tap.bio',
  'geni.us',
  'go.magik.ly',
  'shopstyle.com',
  'liketoknow.it',
  'shopltk.com',
  'temu.com',
  'shein.com',
  'aliexpress.com',
  'otto.de',
  'zalando.',
  'mediamarkt.',
  'idealo.',
  'youtube.com',
  'youtu.be',
  'instagram.com',
  'instagr.am',
  'tiktok.com',
  'facebook.com',
  'fb.com',
  'twitter.com',
  'x.com',
  'pinterest.',
  'threads.net',
  'whatsapp.com',
  't.me',
  'paypal.',
  'patreon.com',
  'ko-fi.com',
  'buymeacoffee.com',
  'steadyhq.com',
  'spotify.com',
  'apple.com',
  'googlevideo.com',
  'ytimg.com',
  'cdninstagram.com',
  'fbcdn.net',
  'tiktokcdn.com',
];

const SOCIAL_FETCH_ERROR_MESSAGE =
  'Social-Media-Beitrag konnte nicht abgerufen werden. Bitte Link prüfen oder das Rezept per Screenshot importieren.';

const NON_RECIPE_SOCIAL_MESSAGE =
  'In diesem Social-Media-Beitrag wurde kein vollständiges Rezept erkannt. Bitte prüfe den Link oder importiere das Rezept per Screenshot.';

function createAbortError(message = 'Social-Media-Import abgebrochen.'): Error {
  const err = new Error(message);
  err.name = 'AbortError';
  return err;
}

@Injectable()
export class SocialMediaService {
  private readonly logger = new Logger(SocialMediaService.name);
  private ffmpegAvailableCache: boolean | null = null;
  private ytDlpRunnerCache: { exec: typeof youtubedl.exec } | null = null;
  private missingCookiesLogged = false;

  constructor(private readonly aiService: AiService) {}

  detectPlatform(url: string): SocialPlatform {
    const lower = url.toLowerCase();
    if (lower.includes('youtube.com') || lower.includes('youtu.be')) {
      return 'youtube';
    }
    if (lower.includes('tiktok.com')) {
      return 'tiktok';
    }
    if (lower.includes('instagram.com') || lower.includes('instagr.am')) {
      return 'instagram';
    }
    return 'other';
  }

  getFfmpegPath(): string {
    return process.env.FFMPEG_PATH?.trim() || 'ffmpeg';
  }

  protected probeBinary(binary: string, args: string[]): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      try {
        const cp = spawn(binary, args, {
          stdio: 'ignore',
        });
        const timer = setTimeout(() => {
          try {
            cp.kill();
          } catch {
            // ignore
          }
          resolve(false);
        }, 3000);
        cp.once('error', () => {
          clearTimeout(timer);
          resolve(false);
        });
        cp.once('exit', (code) => {
          clearTimeout(timer);
          resolve(code === 0);
        });
      } catch {
        resolve(false);
      }
    });
  }

  protected resolveYtDlpCookiesPath(): string | null {
    const raw = process.env.YTDLP_COOKIES_FILE?.trim();
    if (!raw) return null;

    const candidates = path.isAbsolute(raw)
      ? [raw]
      : [
          path.resolve(process.cwd(), raw),
          path.resolve(process.cwd(), '..', raw),
        ];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }

    if (!this.missingCookiesLogged) {
      this.missingCookiesLogged = true;
      this.logger.warn(
        `YTDLP_COOKIES_FILE konfiguriert, aber Datei nicht gefunden: ${raw}`,
      );
    }
    return null;
  }

  protected async resolveYtDlpPath(): Promise<string | null> {
    const candidates: string[] = [];
    const envPath = process.env.YTDLP_PATH?.trim();
    if (envPath) {
      candidates.push(envPath);
    }
    if (process.platform !== 'win32' && fs.existsSync('/usr/local/bin/yt-dlp')) {
      candidates.push('/usr/local/bin/yt-dlp');
    }
    candidates.push('yt-dlp');

    for (const candidate of candidates) {
      if (await this.probeBinary(candidate, ['--version'])) {
        return candidate;
      }
    }
    return null;
  }

  protected async getYtDlpRunner(): Promise<{ exec: typeof youtubedl.exec }> {
    if (this.ytDlpRunnerCache) {
      return this.ytDlpRunnerCache;
    }

    const resolvedPath = await this.resolveYtDlpPath();
    if (resolvedPath && typeof youtubedl.create === 'function') {
      this.logger.log(`Verwende System-yt-dlp: ${resolvedPath}`);
      this.ytDlpRunnerCache = youtubedl.create(resolvedPath);
      return this.ytDlpRunnerCache;
    }

    this.ytDlpRunnerCache = youtubedl;
    return this.ytDlpRunnerCache;
  }

  async hasFfmpeg(): Promise<boolean> {
    if (this.ffmpegAvailableCache !== null) {
      return this.ffmpegAvailableCache;
    }

    const available = await this.probeBinary(this.getFfmpegPath(), ['-version']);
    this.ffmpegAvailableCache = available;
    return available;
  }

  private throwIfAborted(signal?: AbortSignal): void {
    if (signal?.aborted) {
      throw createAbortError();
    }
  }

  private isFatalOrAbort(err: unknown, signal?: AbortSignal): boolean {
    if (signal?.aborted || isAbortError(err)) return true;
    if (err instanceof ServiceUnavailableException) return true;
    return false;
  }

  private isCompleteRecipe(parsed: ParsedRecipeShape | null | undefined): boolean {
    if (!parsed || parsed.isRecipe === false) return false;
    const validIngredients = (parsed.ingredients ?? []).filter(
      (i) => i?.name && i.name.trim().length > 0,
    );
    const validInstructions = (parsed.instructions ?? []).filter(
      (i) => i?.text && i.text.trim().length > 0,
    );
    return validIngredients.length >= 1 && validInstructions.length >= 1;
  }

  hasRecipeSignals(text: string): boolean {
    const trimmed = text.trim();
    if (trimmed.length < 30) return false;

    const hasUnitOrQuantity =
      /\b\d+(?:[.,]\d+)?\s*(?:g|kg|ml|l|el|tl|cup|cups|tbsp|tsp|oz|lb|lbs|stk|stück|prise|zehe|zehen|dose|dosen|bund|pck)\b/i.test(
        trimmed,
      ) || /\d+\s*°\s*[cf]\b/i.test(trimmed);

    const hasSectionCue =
      /\b(?:zutaten|ingredients|zubereitung|instructions|schritt\s*\d|step\s*\d)\b/i.test(
        trimmed,
      );

    const hasMultiLineList =
      trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0).length >= 3 &&
      /\d/.test(trimmed);

    const hasProseRecipeCue =
      /\d/.test(trimmed) &&
      /\b(?:kochen|braten|backen|mischen|verrühren|schneiden|köcheln|erhitzen|anbraten|abschmecken|servieren|mix|bake|cook|boil|simmer)\b/i.test(
        trimmed,
      );

    return hasUnitOrQuantity || hasSectionCue || hasMultiLineList || hasProseRecipeCue;
  }

  hasExplicitInstructionSignals(text: string): boolean {
    const trimmed = (text || '').trim();
    if (trimmed.length < 25) return false;

    // Genuine instruction section heading (requires colon/newline, not prose like "die Zubereitung ist einfach")
    const hasInstructionHeader =
      /(?:^|\n|\.\s+)(?:zubereitung|anleitung|instructions|directions|method|schritt\s*1|step\s*1)\s*(?::|\n)/i.test(
        trimmed,
      );

    // Numbered steps (e.g. "1. ... 2. ...")
    const hasNumberedSteps =
      /(?:^|\n)\s*1[.)]\s+\S+/.test(trimmed) && /(?:^|\n)\s*2[.)]\s+\S+/.test(trimmed);

    // Concrete cooking action verbs (at least 1 with header, or 2+ distinct verbs in prose)
    const verbMatches = new Set(
      (
        trimmed
          .toLowerCase()
          .match(
            /\b(?:kochen|anbraten|braten|backen|überbacken|ueberbacken|mischen|verrühren|verruehren|vermengen|schneiden|würfeln|wuerfeln|köcheln|koecheln|erhitzen|erwärmen|erwaermen|dünsten|duensten|abschmecken|servieren|pürieren|puerieren|zerdrücken|zerdruecken|marinieren|garen|dazugeben|hinzugeben|aufschlagen|unterheben|kneten|schmelzen|gießen|giessen|wenden|bestreuen|würzen|wuerzen|verstreichen|schichten|vorheizen|abgießen|abgiessen|ruhen|cook|bake|boil|simmer|fry|roast|chop|stir|whisk|saute|mix|serve|fold|melt|pour|heat|preheat|knead|chill|drain|toss|flip|season|garnish|blend|whip|sprinkle|spread|slice|dice|peel|grate|reduce|glaze|brush|layer|combine)\b/g,
          ) || []
      ),
    );

    if (hasInstructionHeader && verbMatches.size >= 1) return true;
    if (hasNumberedSteps) return true;
    return verbMatches.size >= 2;
  }

  private hasAnyPayloadContent(payload: SocialMediaPayload): boolean {
    return Boolean(
      (payload.description && payload.description.trim().length >= 5) ||
        (payload.commentsText && payload.commentsText.trim().length >= 5) ||
        payload.carouselImageUrls.length > 0 ||
        (payload.subtitleText && payload.subtitleText.trim().length >= 10) ||
        payload.subtitleUrl ||
        payload.videoUrl ||
        payload.audioUrl ||
        payload.needsYtDlpMediaFallback,
    );
  }

  private isPrivateOrLoopbackIpv4(ip: string): boolean {
    const match = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (!match) return false;
    const a = Number(match[1]);
    const b = Number(match[2]);
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    return false;
  }

  private isBlockedBlogHost(hostname: string): boolean {
    const host = hostname
      .toLowerCase()
      .replace(/^\[|\]$/g, '')
      .split('%')[0]
      .replace(/^www\./, '');
    if (!host) return true;

    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      this.isPrivateOrLoopbackIpv4(host) ||
      host === '::1' ||
      host === '::' ||
      /^0{1,4}(?::0{1,4}){6}:0{0,3}[01]$/.test(host) ||
      /^fe[89ab][0-9a-f]?:/i.test(host) ||
      /^f[cd][0-9a-f]{2}:/i.test(host)
    ) {
      return true;
    }

    const mappedMatch = host.match(/^(?:::ffff:|0{1,4}(?::0{1,4}){4}:ffff:)(.+)$/i);
    if (mappedMatch?.[1]) {
      const tail = mappedMatch[1];
      if (this.isPrivateOrLoopbackIpv4(tail)) {
        return true;
      }
      const hexPair = tail.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
      if (hexPair) {
        const hi = parseInt(hexPair[1], 16);
        const lo = parseInt(hexPair[2], 16);
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        if (this.isPrivateOrLoopbackIpv4(ipv4)) {
          return true;
        }
      }
    }

    return BLOCKED_BLOG_DOMAINS.some((pattern) => {
      if (pattern.endsWith('.')) {
        return host === pattern.slice(0, -1) || host.includes(`.${pattern}`) || host.startsWith(pattern);
      }
      return host === pattern || host.endsWith(`.${pattern}`);
    });
  }

  extractExternalBlogLinks(payload: SocialMediaPayload): string[] {
    const text = [payload.description, payload.commentsText]
      .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      .join('\n');
    if (!text) return [];

    const matches = text.match(/https?:\/\/[^\s<>"'`]+/gi) || [];
    const seen = new Set<string>();
    const recipePriority: string[] = [];
    const otherCandidates: string[] = [];

    for (const rawMatch of matches) {
      const cleaned = rawMatch.replace(/[),.;!?\]"'>]+$/g, '');
      try {
        const parsed = new URL(cleaned);
        if (!/^https?:$/i.test(parsed.protocol)) continue;
        if (this.isBlockedBlogHost(parsed.hostname)) continue;
        if (/\.(?:jpg|jpeg|png|webp|gif|mp4|mov|mp3|pdf|zip)$/i.test(parsed.pathname)) {
          continue;
        }
        const canonical = parsed.toString();
        if (seen.has(canonical)) continue;
        seen.add(canonical);

        if (/(?:rezept|recipe|kochen|backen|blog)/i.test(canonical)) {
          recipePriority.push(canonical);
        } else if (parsed.pathname && parsed.pathname !== '/') {
          otherCandidates.push(canonical);
        }
      } catch {
        // ignore invalid URL
      }
    }

    return [...recipePriority, ...otherCandidates];
  }

  async fetchMetadata(
    url: string,
    signal?: AbortSignal,
  ): Promise<{
    title: string;
    description: string;
    imageUrl: string | null;
  }> {
    const payload = await this.fetchPayload(url, signal);
    if (!this.hasAnyPayloadContent(payload) && !payload.title) {
      throw new BadGatewayException(SOCIAL_FETCH_ERROR_MESSAGE);
    }
    return {
      title: payload.title || 'Social Media Rezept',
      description: payload.description || '',
      imageUrl: payload.imageUrl,
    };
  }

  async extractRecipe(
    url: string,
    signal?: AbortSignal,
    options?: SocialExtractOptions,
  ): Promise<SocialExtractionResult> {
    this.throwIfAborted(signal);
    const payload = await this.fetchPayload(url, signal);

    if (!this.hasAnyPayloadContent(payload)) {
      throw new BadGatewayException(SOCIAL_FETCH_ERROR_MESSAGE);
    }

    const externalBlogLinks = this.extractExternalBlogLinks(payload);
    const hasComments = Boolean(
      payload.commentsText && payload.commentsText.trim().length >= 5,
    );

    // Stage 1: Caption / Description Fast-Path
    // When comments/blog-links/carousel/subtitles/video/audio are available, only fast-path on Caption
    // if it actually includes explicit cooking instructions.
    const hasMediaForDeeperStages = Boolean(
      hasComments ||
        externalBlogLinks.length > 0 ||
        payload.carouselImageUrls.length > 0 ||
        (payload.subtitleText && payload.subtitleText.trim().length >= 10) ||
        payload.subtitleUrl ||
        payload.videoUrl ||
        payload.audioUrl ||
        payload.needsYtDlpMediaFallback,
    );
    const canFastPathCaption =
      this.hasRecipeSignals(payload.description) &&
      (!hasMediaForDeeperStages ||
        this.hasExplicitInstructionSignals(payload.description));

    if (canFastPathCaption) {
      this.logger.log('Social Stage 1 (Caption) gestartet.');
      try {
        const parsed = await this.aiService.parseRecipeFromSocialMedia(
          payload.title,
          payload.description,
          signal,
          {
            requireExplicitInstructions: hasMediaForDeeperStages,
            ...(options?.existingIngredients?.length
              ? { existingIngredients: options.existingIngredients }
              : {}),
          },
        );
        if (this.isCompleteRecipe(parsed)) {
          return {
            parsed,
            imageUrl: parsed.imageUrl?.trim() || payload.imageUrl,
            stageUsed: 'caption',
          };
        }
      } catch (err) {
        if (this.isFatalOrAbort(err, signal)) throw err;
        this.logger.debug(
          `Stage 1 ergab kein vollständiges Rezept: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    } else if (this.hasRecipeSignals(payload.description) && hasMediaForDeeperStages) {
      this.logger.log(
        'Caption enthält noch keine vollständige Anleitung – prüfe Kommentare / Blog-Link / Medien.',
      );
    }

    // Stage 1b: Creator / Top Comments
    if (hasComments) {
      const combinedWithComments = [
        payload.description,
        `Kommentare:\n${payload.commentsText}`,
      ]
        .filter((s) => s && s.trim().length > 0)
        .join('\n\n');

      const hasMediaAfterComments = Boolean(
        externalBlogLinks.length > 0 ||
          payload.carouselImageUrls.length > 0 ||
          (payload.subtitleText && payload.subtitleText.trim().length >= 10) ||
          payload.subtitleUrl ||
          payload.videoUrl ||
          payload.audioUrl ||
          payload.needsYtDlpMediaFallback,
      );
      const canTryComments =
        this.hasRecipeSignals(combinedWithComments) &&
        (!hasMediaAfterComments ||
          this.hasExplicitInstructionSignals(combinedWithComments));

      if (canTryComments) {
        this.logger.log('Social Stage 1b (Kommentare) gestartet.');
        try {
          const parsed = await this.aiService.parseRecipeFromSocialMedia(
            payload.title,
            combinedWithComments,
            signal,
            {
              requireExplicitInstructions: hasMediaAfterComments,
              ...(options?.existingIngredients?.length
                ? { existingIngredients: options.existingIngredients }
                : {}),
            },
          );
          if (this.isCompleteRecipe(parsed)) {
            return {
              parsed,
              imageUrl: parsed.imageUrl?.trim() || payload.imageUrl,
              stageUsed: 'comments',
            };
          }
        } catch (err) {
          if (this.isFatalOrAbort(err, signal)) throw err;
          this.logger.debug(
            `Stage 1b ergab kein vollständiges Rezept: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    }

    // Stage 1c: External Recipe Blog-Link Follow (S09)
    if (options?.fetchExternalRecipe && externalBlogLinks.length > 0) {
      this.logger.log(
        `Social Stage 1c (Blog-Link, ${externalBlogLinks.length} Kandidaten) gestartet.`,
      );
      for (const blogUrl of externalBlogLinks.slice(0, MAX_BLOG_LINK_ATTEMPTS)) {
        this.throwIfAborted(signal);
        try {
          const blogParsed = await options.fetchExternalRecipe(blogUrl, signal);
          if (this.isCompleteRecipe(blogParsed)) {
            return {
              parsed: blogParsed!,
              imageUrl: blogParsed!.imageUrl?.trim() || payload.imageUrl,
              stageUsed: 'blog-link',
            };
          }
        } catch (err) {
          if (this.isFatalOrAbort(err, signal)) throw err;
          this.logger.debug(
            `Stage 1c Blog-Link übersprungen (${blogUrl}): ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    }

    // Stage 2: Carousel Slides
    if (payload.carouselImageUrls.length > 0) {
      this.logger.log(
        `Social Stage 2 (Carousel, ${payload.carouselImageUrls.length} Bilder) gestartet.`,
      );
      try {
        const rawImages = await this.downloadCarouselImages(
          payload.carouselImageUrls.slice(0, MAX_CAROUSEL_IMAGES),
          signal,
        );
        if (rawImages.length > 0) {
          const images =
            rawImages.length > 6
              ? await this.downscaleCarouselImagesIfNeeded(rawImages, signal)
              : rawImages;
          const contextParts = [
            payload.description,
            payload.commentsText ? `Kommentare:\n${payload.commentsText}` : '',
          ]
            .filter((s) => s && s.trim().length > 0)
            .join('\n\n');
          const parsed = await this.aiService.parseRecipeFromImages(images, {
            contextText: contextParts || undefined,
            signal,
            detail: images.length > 6 ? 'low' : undefined,
            ...(options?.existingIngredients?.length
              ? { existingIngredients: options.existingIngredients }
              : {}),
          });
          if (this.isCompleteRecipe(parsed)) {
            return {
              parsed,
              imageUrl:
                parsed.imageUrl?.trim() ||
                payload.imageUrl ||
                payload.carouselImageUrls[0] ||
                null,
              stageUsed: 'carousel',
            };
          }
        }
      } catch (err) {
        if (this.isFatalOrAbort(err, signal)) throw err;
        this.logger.debug(
          `Stage 2 ergab kein vollständiges Rezept: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // Stage 3: Subtitles / Auto-Captions (not blocked by duration)
    let subtitleText = payload.subtitleText;
    if (!subtitleText && payload.subtitleUrl) {
      try {
        subtitleText = await this.fetchAndParseSubtitle(
          payload.subtitleUrl,
          signal,
        );
      } catch (err) {
        if (this.isFatalOrAbort(err, signal)) throw err;
        this.logger.debug(
          `Untertitel-Abruf übersprungen: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // Lazy YouTube Apify subtitle fetch: when YouTube Data API v3 returned description/comments
    // (skipping Apify in fetchYouTubePayload), but Stages 1/1b/1c did not yield a complete recipe
    // (e.g. ingredient-only description with steps spoken in a 3–20 min video), fetch subtitles now.
    if (
      !subtitleText &&
      payload.platform === 'youtube' &&
      !payload.apifyAttempted &&
      process.env.APIFY_API_TOKEN?.trim()
    ) {
      payload.apifyAttempted = true;
      try {
        const apifyData = await this.fetchYouTubeViaApify(url, signal);
        if (apifyData?.subtitleText) {
          subtitleText = apifyData.subtitleText;
        }
        if (
          apifyData?.description &&
          apifyData.description.length > payload.description.length
        ) {
          payload.description = apifyData.description;
        }
        if (!payload.commentsText && apifyData?.commentsText) {
          payload.commentsText = apifyData.commentsText;
        }
      } catch (err) {
        if (this.isFatalOrAbort(err, signal)) throw err;
        this.logger.warn(
          `YouTube Stage-3 Apify-Untertitel fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    if (subtitleText && subtitleText.trim().length >= 20) {
      this.logger.log('Social Stage 3 (Untertitel) gestartet.');
      try {
        const combined = [
          payload.description,
          payload.commentsText ? `Kommentare:\n${payload.commentsText}` : '',
          `Untertitel:\n${subtitleText}`,
        ]
          .filter((s) => s && s.trim().length > 0)
          .join('\n\n');
        const parsed = options?.existingIngredients?.length
          ? await this.aiService.parseRecipeFromSocialMedia(
              payload.title,
              combined,
              signal,
              { existingIngredients: options.existingIngredients },
            )
          : await this.aiService.parseRecipeFromSocialMedia(
              payload.title,
              combined,
              signal,
            );
        if (this.isCompleteRecipe(parsed)) {
          return {
            parsed,
            imageUrl: parsed.imageUrl?.trim() || payload.imageUrl,
            stageUsed: 'subtitles',
          };
        }
      } catch (err) {
        if (this.isFatalOrAbort(err, signal)) throw err;
        this.logger.debug(
          `Stage 3 ergab kein vollständiges Rezept: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // Stages 4 & 5: Media Download + ffmpeg Audio Transcription & Keyframes
    const ffmpegAvailable = await this.hasFfmpeg();
    const audioDurationAllowed =
      payload.durationSeconds == null ||
      payload.durationSeconds <= MAX_AUDIO_DURATION_SECONDS;
    const keyframesDurationAllowed =
      payload.durationSeconds == null ||
      payload.durationSeconds <= MAX_MEDIA_DURATION_SECONDS;
    const hasMediaCandidate = Boolean(
      payload.audioUrl || payload.videoUrl || payload.needsYtDlpMediaFallback,
    );

    if (ffmpegAvailable && audioDurationAllowed && hasMediaCandidate) {
      const tmpDir = await fs.promises.mkdtemp(
        path.join(os.tmpdir(), 'rezeptbuch-social-'),
      );
      try {
        let localVideoPath: string | null = null;
        let localAudioSourcePath: string | null = null;
        const isLongVideo = !keyframesDurationAllowed;

        // Download video once for short/medium videos (serves both Stage 4 audio & Stage 5 keyframes)
        if (!isLongVideo && payload.videoUrl) {
          const targetVideo = path.join(tmpDir, 'media_video.mp4');
          const ok = await this.downloadMediaToFile(
            payload.videoUrl,
            targetVideo,
            url,
            signal,
          );
          if (ok) {
            localVideoPath = targetVideo;
            localAudioSourcePath = targetVideo;
          }
        }

        // Audio-only source (also preferred for long videos > 240s)
        if (!localAudioSourcePath && payload.audioUrl) {
          const targetAudio = path.join(tmpDir, 'media_audio.m4a');
          const ok = await this.downloadMediaToFile(
            payload.audioUrl,
            targetAudio,
            url,
            signal,
          );
          if (ok) {
            localAudioSourcePath = targetAudio;
          }
        }

        if (
          !localAudioSourcePath &&
          (payload.needsYtDlpMediaFallback ||
            payload.platform === 'tiktok' ||
            payload.platform === 'youtube' ||
            payload.platform === 'instagram')
        ) {
          const ytdlpPath = await this.downloadWithYtDlp(
            url,
            tmpDir,
            'media_ytdlp',
            signal,
            isLongVideo,
          );
          if (ytdlpPath) {
            if (!isLongVideo) {
              localVideoPath = ytdlpPath;
            }
            localAudioSourcePath = ytdlpPath;
          }
        }

        if (!localAudioSourcePath && isLongVideo && payload.videoUrl) {
          const targetAudioVideo = path.join(tmpDir, 'media_long_fallback.mp4');
          const ok = await this.downloadMediaToFile(
            payload.videoUrl,
            targetAudioVideo,
            url,
            signal,
          );
          if (ok) {
            localAudioSourcePath = targetAudioVideo;
          }
        }

        // Stage 4: Audio Transcription (Mono 32k up to 25 min / 1500s)
        let transcriptText = '';
        if (localAudioSourcePath) {
          this.logger.log('Social Stage 4 (Audio-Transkription) gestartet.');
          const mp3Path = path.join(tmpDir, 'audio_mono.mp3');
          try {
            await this.runFfmpeg(
              [
                '-y',
                '-i',
                localAudioSourcePath,
                '-t',
                String(MAX_AUDIO_DURATION_SECONDS),
                '-vn',
                '-ac',
                '1',
                '-ar',
                '16000',
                '-b:a',
                '32k',
                mp3Path,
              ],
              signal,
              45_000,
            );

            if (fs.existsSync(mp3Path) && fs.statSync(mp3Path).size > 0) {
              transcriptText = await this.aiService.transcribeAudio(
                { filePath: mp3Path },
                signal,
              );
              if (transcriptText.trim().length >= 15) {
                const combined = [
                  payload.description,
                  payload.commentsText
                    ? `Kommentare:\n${payload.commentsText}`
                    : '',
                  subtitleText ? `Untertitel:\n${subtitleText}` : '',
                  `Gesprochener Text:\n${transcriptText}`,
                ]
                  .filter((s) => s && s.trim().length > 0)
                  .join('\n\n');

                const parsed = options?.existingIngredients?.length
                  ? await this.aiService.parseRecipeFromSocialMedia(
                      payload.title,
                      combined,
                      signal,
                      { existingIngredients: options.existingIngredients },
                    )
                  : await this.aiService.parseRecipeFromSocialMedia(
                      payload.title,
                      combined,
                      signal,
                    );
                if (this.isCompleteRecipe(parsed)) {
                  return {
                    parsed,
                    imageUrl: parsed.imageUrl?.trim() || payload.imageUrl,
                    stageUsed: 'audio',
                  };
                }
              }
            }
          } catch (err) {
            if (this.isFatalOrAbort(err, signal)) throw err;
            this.logger.debug(
              `Stage 4 ergab kein vollständiges Rezept: ${err instanceof Error ? err.message : String(err)}`,
            );
          }
        }

        // Stage 5: Keyframe Analysis (only up to MAX_MEDIA_DURATION_SECONDS = 240s)
        if (keyframesDurationAllowed) {
          if (!localVideoPath && payload.needsYtDlpMediaFallback) {
            const ytdlpVideo = await this.downloadWithYtDlp(
              url,
              tmpDir,
              'video_ytdlp',
              signal,
              false,
            );
            if (ytdlpVideo) {
              localVideoPath = ytdlpVideo;
            }
          }

          if (localVideoPath) {
            this.logger.log('Social Stage 5 (Keyframe-Analyse) gestartet.');
            try {
              const frames = await this.extractKeyframes(
                localVideoPath,
                tmpDir,
                payload.durationSeconds,
                signal,
              );
              if (frames.length > 0) {
                const contextParts = [
                  payload.description,
                  payload.commentsText
                    ? `Kommentare:\n${payload.commentsText}`
                    : '',
                  subtitleText ? `Untertitel:\n${subtitleText}` : '',
                  transcriptText ? `Gesprochener Text:\n${transcriptText}` : '',
                ]
                  .filter((s) => s && s.trim().length > 0)
                  .join('\n\n');
                const parsed = await this.aiService.parseRecipeFromImages(
                  frames,
                  {
                    contextText: contextParts || undefined,
                    signal,
                    ...(options?.existingIngredients?.length
                      ? { existingIngredients: options.existingIngredients }
                      : {}),
                  },
                );
                if (this.isCompleteRecipe(parsed)) {
                  return {
                    parsed,
                    imageUrl: parsed.imageUrl?.trim() || payload.imageUrl,
                    stageUsed: 'keyframes',
                  };
                }
              }
            } catch (err) {
              if (this.isFatalOrAbort(err, signal)) throw err;
              this.logger.debug(
                `Stage 5 ergab kein vollständiges Rezept: ${err instanceof Error ? err.message : String(err)}`,
              );
            }
          }
        }
      } finally {
        await fs.promises
          .rm(tmpDir, { recursive: true, force: true })
          .catch(() => undefined);
      }
    }

    throw new UnprocessableEntityException(NON_RECIPE_SOCIAL_MESSAGE);
  }

  async fetchPayload(
    url: string,
    signal?: AbortSignal,
  ): Promise<SocialMediaPayload> {
    this.throwIfAborted(signal);
    const platform = this.detectPlatform(url);

    if (platform === 'tiktok') {
      return this.fetchTikTokPayload(url, signal);
    }
    if (platform === 'instagram') {
      return this.fetchInstagramPayload(url, signal);
    }
    if (platform === 'youtube') {
      return this.fetchYouTubePayload(url, signal);
    }
    return this.fetchGenericYtDlpPayload(url, platform, signal);
  }

  private extractYouTubeVideoId(rawUrl: string): string | null {
    try {
      const parsed = new URL(rawUrl);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      const pathname = parsed.pathname.replace(/\/+$/, '');
      if (host === 'youtu.be') {
        const id = pathname.replace(/^\/+/, '').split('/')[0];
        return id || null;
      }
      if (
        host === 'youtube.com' ||
        host === 'm.youtube.com' ||
        host === 'music.youtube.com'
      ) {
        const match = pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/i);
        if (match?.[1]) return match[1];
        if (pathname === '/watch') {
          return parsed.searchParams.get('v')?.trim() || null;
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  private parseIsoDurationSeconds(iso: unknown): number | null {
    if (typeof iso !== 'string' || !iso.trim()) return null;
    const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
    if (!match) return null;
    const h = Number(match[1] || 0);
    const m = Number(match[2] || 0);
    const s = Number(match[3] || 0);
    const total = h * 3600 + m * 60 + s;
    return Number.isFinite(total) && total > 0 ? total : null;
  }

  private parseDurationFlexible(val: unknown): number | null {
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val !== 'string') return null;
    const trimmed = val.trim();
    if (!trimmed) return null;
    if (/^PT/i.test(trimmed)) return this.parseIsoDurationSeconds(trimmed);
    const parts = trimmed.split(':').map((p) => Number(p));
    if (parts.every((n) => Number.isFinite(n))) {
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      if (parts.length === 1) return parts[0];
    }
    return null;
  }

  private pickBestYouTubeThumbnail(thumbnails: any): string | null {
    if (!thumbnails || typeof thumbnails !== 'object') return null;
    for (const key of ['maxres', 'standard', 'high', 'medium', 'default']) {
      const url = thumbnails[key]?.url;
      if (typeof url === 'string' && url.startsWith('http')) {
        return url;
      }
    }
    return null;
  }

  private selectPrioritizedComments(
    entries: Array<{
      text: string;
      isCreator?: boolean;
      isPinned?: boolean;
    }>,
    maxCount = 5,
  ): string | null {
    if (entries.length === 0) return null;
    const seen = new Set<string>();
    const scored: Array<{ text: string; score: number; idx: number }> = [];

    entries.forEach((entry, idx) => {
      const clean = (entry.text || '').trim();
      if (!clean || clean.length < 10) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);

      let score = 0;
      if (entry.isPinned) score += 100;
      if (entry.isCreator) score += 50;
      if (this.hasRecipeSignals(clean)) score += 30;
      if (this.hasExplicitInstructionSignals(clean)) score += 20;
      scored.push({ text: clean, score, idx });
    });

    if (scored.length === 0) return null;
    scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx));
    return scored
      .slice(0, maxCount)
      .map((item) => item.text)
      .join('\n\n');
  }

  private async fetchYouTubeViaDataApi(
    videoId: string,
    signal?: AbortSignal,
  ): Promise<{
    notFound?: boolean;
    title: string | null;
    description: string;
    imageUrl: string | null;
    durationSeconds: number | null;
    commentsText: string | null;
  } | null> {
    const apiKey = process.env.YOUTUBE_API_KEY?.trim();
    if (!apiKey || !videoId) return null;

    this.throwIfAborted(signal);
    const videosRes = await axios.get<any>(
      'https://www.googleapis.com/youtube/v3/videos',
      {
        params: {
          part: 'snippet,contentDetails',
          id: videoId,
          key: apiKey,
        },
        timeout: 5000,
        signal,
      },
    );

    const items = Array.isArray(videosRes.data?.items) ? videosRes.data.items : null;
    if (items && items.length === 0) {
      return {
        notFound: true,
        title: null,
        description: '',
        imageUrl: null,
        durationSeconds: null,
        commentsText: null,
      };
    }
    const videoItem = items ? items[0] : null;
    if (!videoItem) {
      return null;
    }

    const snippet = videoItem.snippet || {};
    const channelId =
      typeof snippet.channelId === 'string' ? snippet.channelId : null;
    const title =
      typeof snippet.title === 'string' && snippet.title.trim()
        ? snippet.title.trim()
        : null;
    const description =
      typeof snippet.description === 'string' ? snippet.description.trim() : '';
    const imageUrl = this.pickBestYouTubeThumbnail(snippet.thumbnails);
    const durationSeconds = this.parseIsoDurationSeconds(
      videoItem.contentDetails?.duration,
    );

    let commentsText: string | null = null;
    try {
      const commentsRes = await axios.get<any>(
        'https://www.googleapis.com/youtube/v3/commentThreads',
        {
          params: {
            part: 'snippet',
            videoId,
            order: 'relevance',
            maxResults: 10,
            textFormat: 'plainText',
            key: apiKey,
          },
          timeout: 5000,
          signal,
        },
      );
      const threads = Array.isArray(commentsRes.data?.items)
        ? commentsRes.data.items
        : [];
      const commentEntries = threads
        .map((thread: any) => {
          const topSnippet = thread?.snippet?.topLevelComment?.snippet;
          if (!topSnippet || typeof topSnippet.textDisplay !== 'string') {
            return null;
          }
          return {
            text: topSnippet.textDisplay,
            isCreator: Boolean(
              channelId && topSnippet.authorChannelId?.value === channelId,
            ),
          };
        })
        .filter(
          (e): e is { text: string; isCreator: boolean } => e !== null,
        );

      commentsText = this.selectPrioritizedComments(commentEntries, 5);
    } catch (err) {
      if (this.isFatalOrAbort(err, signal)) throw err;
      this.logger.debug(
        `YouTube Data API commentThreads übersprungen: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    return {
      title,
      description,
      imageUrl,
      durationSeconds,
      commentsText,
    };
  }

  private async fetchYouTubeViaApify(
    rawUrl: string,
    signal?: AbortSignal,
  ): Promise<{
    title: string | null;
    description: string;
    imageUrl: string | null;
    durationSeconds: number | null;
    commentsText: string | null;
    subtitleText: string | null;
  } | null> {
    const token = process.env.APIFY_API_TOKEN?.trim();
    if (!token) return null;

    this.throwIfAborted(signal);
    const actorId =
      process.env.APIFY_YOUTUBE_ACTOR?.trim() || 'streamers~youtube-scraper';
    const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&timeout=60`;

    this.logger.log(
      `YouTube Apify-Fallback (${actorId}) gestartet für ${rawUrl}`,
    );

    const res = await axios.post<any[]>(
      endpoint,
      {
        startUrls: [{ url: rawUrl }],
        maxResults: 1,
        maxResultsShorts: 1,
        maxResultStreams: 0,
        downloadSubtitles: true,
        subtitlesLanguage: 'any',
        preferAutoGeneratedSubtitles: true,
      },
      {
        headers: { 'Content-Type': 'application/json' },
        timeout: 70_000,
        signal,
      },
    );

    const items = Array.isArray(res.data) ? res.data : [];
    const item = items.find(
      (entry) => entry && typeof entry === 'object' && !entry.error,
    );
    if (!item) return null;

    const title =
      typeof item.title === 'string' && item.title.trim()
        ? item.title.trim()
        : null;
    const description =
      (typeof item.text === 'string' && item.text.trim()) ||
      (typeof item.description === 'string' && item.description.trim()) ||
      '';
    const imageUrl =
      (typeof item.thumbnailUrl === 'string' && item.thumbnailUrl.startsWith('http')
        ? item.thumbnailUrl
        : null) ||
      (typeof item.thumbnail === 'string' && item.thumbnail.startsWith('http')
        ? item.thumbnail
        : null);
    const durationSeconds = this.parseDurationFlexible(item.duration);

    let commentsText: string | null = null;
    if (Array.isArray(item.comments)) {
      const commentEntries = item.comments
        .map((c: any) => {
          if (typeof c === 'string') {
            return { text: c };
          }
          if (c && typeof c === 'object') {
            const text = String(c.comment || c.text || c.content || '').trim();
            if (!text) return null;
            return {
              text,
              isPinned: Boolean(c.isPinned || c.pinned),
              isCreator: Boolean(
                c.isAuthor ||
                  c.isUploader ||
                  (item.channelName &&
                    c.author &&
                    String(c.author).toLowerCase() ===
                      String(item.channelName).toLowerCase()),
              ),
            };
          }
          return null;
        })
        .filter((e: any) => e !== null);
      commentsText = this.selectPrioritizedComments(commentEntries, 5);
    }

    let subtitleText: string | null = null;
    const rawSubs = item.subtitles || item.captions;
    if (typeof rawSubs === 'string' && rawSubs.trim()) {
      const parsedSub = this.parseSubtitleContent(rawSubs);
      subtitleText = parsedSub || null;
    } else if (Array.isArray(rawSubs)) {
      const parts = rawSubs
        .map((s: any) => {
          const raw =
            typeof s === 'string'
              ? s
              : typeof s?.srt === 'string'
                ? s.srt
                : typeof s?.text === 'string'
                  ? s.text
                  : '';
          return raw.trim() ? this.parseSubtitleContent(raw) : '';
        })
        .filter((s: string) => s.trim().length > 0);
      if (parts.length > 0) {
        subtitleText = parts.join(' ').replace(/\s+/g, ' ').trim();
      }
    }

    return {
      title,
      description,
      imageUrl,
      durationSeconds,
      commentsText,
      subtitleText,
    };
  }

  private async fetchYouTubePayload(
    url: string,
    signal?: AbortSignal,
  ): Promise<SocialMediaPayload> {
    const payload: SocialMediaPayload = {
      platform: 'youtube',
      title: 'YouTube Rezept',
      description: '',
      commentsText: null,
      imageUrl: null,
      carouselImageUrls: [],
      subtitleText: null,
      subtitleUrl: null,
      videoUrl: null,
      audioUrl: null,
      durationSeconds: null,
      needsYtDlpMediaFallback: false,
    };

    const videoId = this.extractYouTubeVideoId(url);
    let youtubeApiSucceeded = false;
    let youtubeApiFastPath = false;

    // 1. Official YouTube Data API v3 (optional via YOUTUBE_API_KEY)
    if (process.env.YOUTUBE_API_KEY?.trim() && videoId) {
      try {
        const apiData = await this.fetchYouTubeViaDataApi(videoId, signal);
        if (apiData?.notFound) {
          throw new BadGatewayException(SOCIAL_FETCH_ERROR_MESSAGE);
        }
        if (apiData) {
          youtubeApiSucceeded = true;
          if (apiData.title) payload.title = apiData.title;
          if (apiData.description) payload.description = apiData.description;
          payload.imageUrl = apiData.imageUrl || payload.imageUrl;
          payload.durationSeconds =
            apiData.durationSeconds ?? payload.durationSeconds;
          if (apiData.commentsText) {
            payload.commentsText = apiData.commentsText;
          }

          const hasCompleteCaption =
            this.hasRecipeSignals(payload.description) &&
            this.hasExplicitInstructionSignals(payload.description);
          const hasCompleteComments = Boolean(
            payload.commentsText &&
              this.hasRecipeSignals(payload.commentsText) &&
              this.hasExplicitInstructionSignals(payload.commentsText),
          );
          const hasBlogLink = this.extractExternalBlogLinks(payload).length > 0;

          if (hasCompleteCaption || hasCompleteComments || hasBlogLink) {
            youtubeApiFastPath = true;
            this.logger.log(
              'YouTube Data API v3 lieferte vollständige Daten – überspringe yt-dlp.',
            );
          }
        }
      } catch (err) {
        if (this.isFatalOrAbort(err, signal)) throw err;
        if (err instanceof BadGatewayException) throw err;
        this.logger.warn(
          `YouTube Data API v3 fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // 2. yt-dlp (with optional YTDLP_COOKIES_FILE and --get-comments when needed)
    let ytDlpSucceeded = false;
    if (!youtubeApiFastPath) {
      const wantsCommentsFromYtDlp =
        !payload.commentsText &&
        !(
          this.hasRecipeSignals(payload.description) &&
          this.hasExplicitInstructionSignals(payload.description)
        );
      try {
        const info = await this.runYtDlpJson(
          url,
          ['referer:https://www.youtube.com/', `user-agent:${DEFAULT_USER_AGENT}`],
          signal,
          15_000,
          wantsCommentsFromYtDlp,
        );
        if (info) {
          ytDlpSucceeded = true;
          if (payload.title === 'YouTube Rezept' && info.title) {
            payload.title = String(info.title);
          } else if (!youtubeApiSucceeded && info.title) {
            payload.title = String(info.title);
          }
          payload.description = payload.description || String(info.description || '');
          payload.imageUrl =
            payload.imageUrl ||
            (typeof info.thumbnail === 'string' ? info.thumbnail : null);
          payload.durationSeconds =
            payload.durationSeconds ??
            (typeof info.duration === 'number' && Number.isFinite(info.duration)
              ? info.duration
              : null);
          payload.subtitleUrl = payload.subtitleUrl || this.pickYtDlpSubtitleUrl(info);

          if (!payload.commentsText && Array.isArray(info.comments)) {
            const entries = info.comments
              .map((c: any) =>
                c && typeof c.text === 'string'
                  ? {
                      text: c.text,
                      isPinned: Boolean(c.is_pinned),
                      isCreator: Boolean(c.author_is_uploader),
                    }
                  : null,
              )
              .filter(
                (
                  e,
                ): e is { text: string; isPinned: boolean; isCreator: boolean } =>
                  e !== null,
              );
            payload.commentsText = this.selectPrioritizedComments(entries, 5);
          }

          const streams = this.extractYtDlpStreams(info);
          payload.audioUrl = payload.audioUrl || streams.audioUrl;
          payload.videoUrl = payload.videoUrl || streams.videoUrl;
          payload.needsYtDlpMediaFallback =
            payload.needsYtDlpMediaFallback || streams.needsYtDlpMediaFallback;
        }
      } catch (err) {
        if (this.isFatalOrAbort(err, signal)) throw err;
        this.logger.warn(
          `YouTube yt-dlp Metadaten fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // 3. Apify YouTube fallback (optional via APIFY_API_TOKEN) when YouTube API & yt-dlp both failed or yielded no usable content
    const hasUsableContent = Boolean(
      this.hasRecipeSignals(payload.description) ||
        payload.commentsText ||
        payload.subtitleUrl ||
        payload.videoUrl ||
        payload.audioUrl ||
        this.extractExternalBlogLinks(payload).length > 0,
    );

    let apifySucceeded = false;
    if (
      !youtubeApiFastPath &&
      !ytDlpSucceeded &&
      !hasUsableContent &&
      process.env.APIFY_API_TOKEN?.trim()
    ) {
      payload.apifyAttempted = true;
      try {
        const apifyData = await this.fetchYouTubeViaApify(url, signal);
        if (apifyData) {
          apifySucceeded = true;
          if (payload.title === 'YouTube Rezept' && apifyData.title) {
            payload.title = apifyData.title;
          }
          if (
            apifyData.description &&
            apifyData.description.length > payload.description.length
          ) {
            payload.description = apifyData.description;
          }
          payload.imageUrl = payload.imageUrl || apifyData.imageUrl;
          payload.durationSeconds =
            payload.durationSeconds ?? apifyData.durationSeconds;
          payload.commentsText = payload.commentsText || apifyData.commentsText;
          payload.subtitleText = payload.subtitleText || apifyData.subtitleText;
        }
      } catch (err) {
        if (this.isFatalOrAbort(err, signal)) throw err;
        this.logger.warn(
          `YouTube Apify-Fallback fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // 4. Public oEmbed + HTML meta fallback (incl. ytInitialPlayerResponse check for S16)
    if ((!youtubeApiSucceeded && !ytDlpSucceeded && !apifySucceeded) || !payload.description) {
      const [oembed, htmlMeta] = await Promise.all([
        this.fetchOembed(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
          signal,
        ),
        this.fetchHtmlMeta(url, signal),
      ]);

      if (
        htmlMeta?.youtubePlayabilityError &&
        !youtubeApiSucceeded &&
        !ytDlpSucceeded &&
        !apifySucceeded &&
        !oembed
      ) {
        throw new BadGatewayException(SOCIAL_FETCH_ERROR_MESSAGE);
      }

      if (oembed) {
        if (
          (!ytDlpSucceeded && !youtubeApiSucceeded && !apifySucceeded) ||
          payload.title === 'YouTube Rezept'
        ) {
          payload.title = oembed.title || payload.title;
        }
        payload.imageUrl = payload.imageUrl || oembed.thumbnail_url || null;
      }
      if (htmlMeta) {
        if (!payload.title || payload.title === 'YouTube Rezept') {
          payload.title = htmlMeta.title || payload.title;
        }
        if (!payload.description) {
          payload.description = htmlMeta.description || '';
        }
        payload.imageUrl = payload.imageUrl || htmlMeta.imageUrl || null;
        payload.durationSeconds =
          payload.durationSeconds ?? htmlMeta.durationSeconds ?? null;
      }
      const hasUsefulHtmlMeta = Boolean(
        htmlMeta &&
          (htmlMeta.title ||
            htmlMeta.description ||
            htmlMeta.imageUrl ||
            htmlMeta.videoUrl ||
            htmlMeta.youtubePlayabilityOk),
      );
      if (!ytDlpSucceeded && !youtubeApiFastPath && (oembed || hasUsefulHtmlMeta)) {
        payload.needsYtDlpMediaFallback = true;
      }
    }

    if (
      !youtubeApiSucceeded &&
      !ytDlpSucceeded &&
      !apifySucceeded &&
      !this.hasAnyPayloadContent(payload)
    ) {
      throw new BadGatewayException(SOCIAL_FETCH_ERROR_MESSAGE);
    }

    return payload;
  }

  private async fetchTikTokPhotoRehydration(
    videoUrl: string,
    signal?: AbortSignal,
  ): Promise<{
    description: string;
    title: string | null;
    slides: string[];
  } | null> {
    try {
      const res = await axios.get<string>(videoUrl, {
        headers: {
          'User-Agent': DEFAULT_USER_AGENT,
          'Accept-Language': 'de-DE,de;q=0.9,en;q=0.8',
        },
        timeout: 8000,
        responseType: 'text',
        signal,
      });
      const html = typeof res.data === 'string' ? res.data : '';
      if (!html) return null;

      const $ = cheerio.load(html);
      const rawJson = $('#__UNIVERSAL_DATA_FOR_REHYDRATION__').html()?.trim();
      if (!rawJson) return null;

      const parsed = JSON.parse(rawJson);
      const itemStruct =
        parsed?.__DEFAULT_SCOPE__?.['webapp.video-detail']?.itemInfo?.itemStruct;
      if (!itemStruct || typeof itemStruct !== 'object') return null;

      const desc =
        typeof itemStruct.desc === 'string' ? itemStruct.desc.trim() : '';
      const title =
        desc.split(/\r?\n/)[0]?.slice(0, 120) || null;

      const rawImages = Array.isArray(itemStruct.imagePost?.images)
        ? itemStruct.imagePost.images
        : [];
      const slides: string[] = [];
      for (const entry of rawImages) {
        const candidate =
          entry?.imageURL?.urlList?.[0] || entry?.displayImage?.urlList?.[0];
        if (typeof candidate === 'string' && candidate.startsWith('http')) {
          slides.push(candidate);
        }
      }

      if (!desc && slides.length === 0) return null;
      return {
        description: desc,
        title,
        slides: slides.slice(0, MAX_CAROUSEL_IMAGES),
      };
    } catch (err) {
      if (this.isFatalOrAbort(err, signal)) throw err;
      this.logger.debug(
        `TikTok Rehydration-Abruf fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
  }

  private async fetchTikTokPayload(
    url: string,
    signal?: AbortSignal,
  ): Promise<SocialMediaPayload> {
    const payload: SocialMediaPayload = {
      platform: 'tiktok',
      title: 'TikTok Rezept',
      description: '',
      commentsText: null,
      imageUrl: null,
      carouselImageUrls: [],
      subtitleText: null,
      subtitleUrl: null,
      videoUrl: null,
      audioUrl: null,
      durationSeconds: null,
      needsYtDlpMediaFallback: false,
    };

    let effectiveUrl = url;
    if (isShortlinkUrl(url)) {
      effectiveUrl = await resolveShortlinkUrl(url, signal);
    }

    let anyProviderSucceeded = false;
    let rehydrationSlides: string[] = [];

    // 0. TikTok /photo/<id> -> /video/<id> HTML Rehydration (S06)
    const isPhotoPost = /\/photo\/\d+/i.test(effectiveUrl);
    if (isPhotoPost) {
      const rewrittenVideoUrl = effectiveUrl
        .replace(/\/photo\/(\d+)/i, '/video/$1')
        .split('?')[0];
      effectiveUrl = rewrittenVideoUrl;

      const rehydrated = await this.fetchTikTokPhotoRehydration(
        rewrittenVideoUrl,
        signal,
      );
      if (rehydrated) {
        anyProviderSucceeded = true;
        if (rehydrated.description) {
          payload.description = rehydrated.description;
        }
        if (rehydrated.title) {
          payload.title = rehydrated.title;
        }
        if (rehydrated.slides.length > 0) {
          rehydrationSlides = rehydrated.slides;
          payload.carouselImageUrls = rehydrationSlides;
          payload.imageUrl = rehydrationSlides[0];
        }
      }
    }

    // 1. Free public tikwm.com API
    if (!isPhotoPost || rehydrationSlides.length === 0) {
      try {
        const res = await axios.get('https://www.tikwm.com/api/', {
          params: { url: effectiveUrl },
          headers: {
            'User-Agent': DEFAULT_USER_AGENT,
            Accept: 'application/json',
          },
          timeout: 8000,
          signal,
        });

        const data = res.data?.code === 0 ? res.data?.data : null;
        if (data && typeof data === 'object') {
          anyProviderSucceeded = true;
          const caption = typeof data.title === 'string' ? data.title.trim() : '';
          if (caption && !payload.description) {
            payload.title = caption.split(/\r?\n/)[0].slice(0, 120) || payload.title;
            payload.description = caption;
          }
          payload.imageUrl =
            payload.imageUrl ||
            (typeof data.cover === 'string' && data.cover) ||
            (typeof data.origin_cover === 'string' && data.origin_cover) ||
            null;
          if (Array.isArray(data.images) && payload.carouselImageUrls.length === 0) {
            payload.carouselImageUrls = data.images
              .filter((img: unknown): img is string => typeof img === 'string' && img.startsWith('http'))
              .slice(0, MAX_CAROUSEL_IMAGES);
          }
          payload.videoUrl =
            (typeof data.play === 'string' && data.play) ||
            (typeof data.wmplay === 'string' && data.wmplay) ||
            null;
          payload.durationSeconds =
            typeof data.duration === 'number' && Number.isFinite(data.duration)
              ? data.duration
              : null;
        }
      } catch (err) {
        if (this.isFatalOrAbort(err, signal)) throw err;
        this.logger.warn(
          `tikwm.com Abruf fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // 2. yt-dlp fallback/enrichment when tikwm missed caption or video/carousel
    if (
      !anyProviderSucceeded ||
      (!payload.description && !payload.videoUrl && payload.carouselImageUrls.length === 0)
    ) {
      try {
        const info = await this.runYtDlpJson(
          effectiveUrl,
          ['referer:https://www.tiktok.com/', `user-agent:${DEFAULT_USER_AGENT}`],
          signal,
        );
        if (info) {
          anyProviderSucceeded = true;
          payload.title = String(info.title || payload.title);
          payload.description = payload.description || String(info.description || '');
          payload.imageUrl =
            payload.imageUrl ||
            (typeof info.thumbnail === 'string' ? info.thumbnail : null);
          payload.durationSeconds =
            payload.durationSeconds ??
            (typeof info.duration === 'number' && Number.isFinite(info.duration)
              ? info.duration
              : null);
          payload.subtitleUrl = payload.subtitleUrl || this.pickYtDlpSubtitleUrl(info);
          const streams = this.extractYtDlpStreams(info);
          payload.videoUrl = payload.videoUrl || streams.videoUrl;
          payload.audioUrl = payload.audioUrl || streams.audioUrl;
          payload.needsYtDlpMediaFallback =
            payload.needsYtDlpMediaFallback || streams.needsYtDlpMediaFallback;
        }
      } catch (err) {
        if (this.isFatalOrAbort(err, signal)) throw err;
        this.logger.warn(
          `TikTok yt-dlp Fallback fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // 3. Official TikTok oEmbed fallback
    if (!anyProviderSucceeded || !payload.description) {
      const oembed = await this.fetchOembed(
        `https://www.tiktok.com/oembed?url=${encodeURIComponent(effectiveUrl)}`,
        signal,
      );
      if (oembed) {
        anyProviderSucceeded = true;
        if (oembed.title && !payload.description) {
          payload.description = oembed.title;
          payload.title = oembed.title.split(/\r?\n/)[0].slice(0, 120) || payload.title;
        }
        payload.imageUrl = payload.imageUrl || oembed.thumbnail_url || null;
      }
    }

    if (payload.carouselImageUrls.length === 0 && rehydrationSlides.length > 0) {
      payload.carouselImageUrls = rehydrationSlides;
      payload.imageUrl = payload.imageUrl || rehydrationSlides[0];
    }

    if (!anyProviderSucceeded) {
      throw new BadGatewayException(SOCIAL_FETCH_ERROR_MESSAGE);
    }

    return payload;
  }

  private buildInstagramEmbedUrl(rawUrl: string): string | null {
    try {
      const parsed = new URL(rawUrl);
      const match = parsed.pathname.match(/^\/(?:reels?|p|tv)\/([^/?#]+)/i);
      if (!match) return null;
      const segment = parsed.pathname.toLowerCase().includes('/p/') ? 'p' : 'reel';
      return `https://www.instagram.com/${segment}/${match[1]}/embed/captioned/`;
    } catch {
      return null;
    }
  }

  private normalizeInstagramDirectUrl(rawUrl: string): string {
    try {
      const parsed = new URL(rawUrl);
      const match = parsed.pathname.match(/^\/(reels?|p|tv)\/([^/?#]+)/i);
      if (!match) return rawUrl;
      const segment = match[1].toLowerCase() === 'reels' ? 'reel' : match[1].toLowerCase();
      return `https://www.instagram.com/${segment}/${match[2]}/`;
    } catch {
      return rawUrl;
    }
  }

  private async fetchInstagramViaApify(
    rawUrl: string,
    signal?: AbortSignal,
  ): Promise<{
    title: string | null;
    description: string;
    commentsText: string | null;
    imageUrl: string | null;
    carouselImageUrls: string[];
    videoUrl: string | null;
    durationSeconds: number | null;
  } | null> {
    const token = process.env.APIFY_API_TOKEN?.trim();
    if (!token) return null;

    this.throwIfAborted(signal);
    const actorId =
      process.env.APIFY_INSTAGRAM_ACTOR?.trim() || 'apify~instagram-scraper';
    const cleanUrl = this.normalizeInstagramDirectUrl(rawUrl);
    const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&timeout=45`;

    this.logger.log(
      `Instagram Apify-Fallback (${actorId}) gestartet für ${cleanUrl}`,
    );

    const res = await axios.post<any[]>(
      endpoint,
      {
        directUrls: [cleanUrl],
        resultsType: 'posts',
        resultsLimit: 1,
        addParentData: false,
      },
      {
        headers: { 'Content-Type': 'application/json' },
        timeout: 55_000,
        signal,
      },
    );

    const items = Array.isArray(res.data) ? res.data : [];
    const item = items.find(
      (entry) => entry && typeof entry === 'object' && !entry.error,
    );
    if (!item) {
      const errEntry = items.find((entry) => entry?.error);
      if (errEntry?.error) {
        this.logger.warn(
          `Apify Instagram-Scraper lieferte Fehler: ${String(errEntry.errorDescription || errEntry.error)}`,
        );
      }
      return null;
    }

    const description =
      typeof item.caption === 'string' ? item.caption.trim() : '';
    const title =
      description.split(/\r?\n/).find((l: string) => l.trim().length > 0)?.slice(0, 120) ||
      (typeof item.ownerFullName === 'string' && item.ownerFullName.trim()
        ? `Instagram Rezept (${item.ownerFullName.trim()})`
        : null);

    const ownerUsername =
      typeof item.ownerUsername === 'string'
        ? item.ownerUsername.toLowerCase()
        : null;
    const commentEntries: Array<{ text: string; isCreator?: boolean; isPinned?: boolean }> = [];
    if (typeof item.firstComment === 'string' && item.firstComment.trim()) {
      commentEntries.push({
        text: item.firstComment.trim(),
        isPinned: true,
        isCreator: true,
      });
    } else if (item.firstComment && typeof item.firstComment === 'object' && typeof item.firstComment.text === 'string') {
      commentEntries.push({
        text: item.firstComment.text.trim(),
        isPinned: true,
        isCreator: Boolean(
          ownerUsername &&
            typeof item.firstComment.ownerUsername === 'string' &&
            item.firstComment.ownerUsername.toLowerCase() === ownerUsername,
        ),
      });
    }

    if (Array.isArray(item.latestComments)) {
      for (const c of item.latestComments) {
        if (!c || typeof c.text !== 'string') continue;
        commentEntries.push({
          text: c.text.trim(),
          isCreator: Boolean(
            ownerUsername &&
              typeof c.ownerUsername === 'string' &&
              c.ownerUsername.toLowerCase() === ownerUsername,
          ),
        });
      }
    }

    const commentsText = this.selectPrioritizedComments(commentEntries, 5);

    const imageSet = new Set<string>();
    if (typeof item.displayUrl === 'string' && item.displayUrl.startsWith('http')) {
      imageSet.add(item.displayUrl);
    }
    if (Array.isArray(item.images)) {
      for (const img of item.images) {
        if (typeof img === 'string' && img.startsWith('http')) {
          imageSet.add(img);
        }
      }
    }
    if (Array.isArray(item.childPosts)) {
      for (const child of item.childPosts) {
        if (typeof child?.displayUrl === 'string' && child.displayUrl.startsWith('http')) {
          imageSet.add(child.displayUrl);
        }
      }
    }

    const imgList = Array.from(imageSet);
    const videoUrl =
      typeof item.videoUrl === 'string' && item.videoUrl.startsWith('http')
        ? item.videoUrl
        : null;
    const durationSeconds =
      typeof item.videoDuration === 'number' && Number.isFinite(item.videoDuration)
        ? item.videoDuration
        : null;

    const carouselImageUrls =
      imgList.length > 1 || (imgList.length === 1 && !videoUrl)
        ? imgList.slice(0, MAX_CAROUSEL_IMAGES)
        : [];

    return {
      title,
      description,
      commentsText,
      imageUrl: imgList[0] ?? null,
      carouselImageUrls,
      videoUrl,
      durationSeconds,
    };
  }

  private async fetchInstagramPayload(
    url: string,
    signal?: AbortSignal,
  ): Promise<SocialMediaPayload> {
    const payload: SocialMediaPayload = {
      platform: 'instagram',
      title: 'Instagram Rezept',
      description: '',
      commentsText: null,
      imageUrl: null,
      carouselImageUrls: [],
      subtitleText: null,
      subtitleUrl: null,
      videoUrl: null,
      audioUrl: null,
      durationSeconds: null,
      needsYtDlpMediaFallback: false,
    };

    let anyProviderSucceeded = false;
    const isSingleOrCarouselPostUrl = /\/p\//i.test(url);

    // 1. Official public /embed/captioned/ HTML endpoint
    const embedUrl = this.buildInstagramEmbedUrl(url);
    if (embedUrl) {
      try {
        const res = await axios.get<string>(embedUrl, {
          headers: {
            'User-Agent': DEFAULT_USER_AGENT,
            'Accept-Language': 'de-DE,de;q=0.9,en;q=0.8',
          },
          timeout: 8000,
          responseType: 'text',
          signal,
        });
        const html = typeof res.data === 'string' ? res.data : '';
        if (html) {
          anyProviderSucceeded = true;
          const $ = cheerio.load(html);

          const captionEl = $('.Caption').first();
          if (captionEl.length > 0) {
            captionEl.find('.CaptionUsername, .CaptionComments').remove();
            const captionText = decodeHtmlEntities(captionEl.text()).trim();
            if (captionText) {
              payload.description = captionText;
              payload.title =
                captionText.split(/\r?\n/)[0].slice(0, 120) || payload.title;
            }
          }

          const embedImgs = new Set<string>();
          $('img.EmbeddedMediaImage, .EmbedFrame img').each((_, el) => {
            const src = $(el).attr('src');
            if (src && src.startsWith('http') && !src.includes('profile_pic')) {
              embedImgs.add(decodeHtmlEntities(src));
            }
          });

          // Extract carousel slide URLs or video_url embedded in script JSON if present
          const scriptText = $('script').text();
          const videoMatch = scriptText.match(/"video_url"\s*:\s*"([^"]+)"/);
          if (videoMatch?.[1]) {
            payload.videoUrl = videoMatch[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/');
          }

          const displayUrlMatches = scriptText.matchAll(/"display_url"\s*:\s*"([^"]+)"/g);
          for (const m of displayUrlMatches) {
            const candidate = m[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/');
            if (candidate.startsWith('http')) {
              embedImgs.add(candidate);
            }
          }

          const imgList = Array.from(embedImgs);
          if (imgList.length > 0) {
            payload.imageUrl = imgList[0];
            if (imgList.length > 1) {
              payload.carouselImageUrls = imgList.slice(0, MAX_CAROUSEL_IMAGES);
            }
          }
        }
      } catch (err) {
        if (this.isFatalOrAbort(err, signal)) throw err;
        this.logger.warn(
          `Instagram Embed-Abruf fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // 2. Public HTML og:* meta tags fallback
    if (!payload.description || !payload.imageUrl) {
      const meta = await this.fetchHtmlMeta(url, signal);
      if (meta) {
        anyProviderSucceeded = true;
        if (!payload.description && meta.description) {
          payload.description = meta.description;
        }
        if (payload.title === 'Instagram Rezept' && meta.title) {
          payload.title = meta.title;
        }
        payload.imageUrl = payload.imageUrl || meta.imageUrl;
        payload.videoUrl = payload.videoUrl || meta.videoUrl || null;
      }
    }

    // 3. yt-dlp fallback when caption lacks recipe signals or no videoUrl yet
    if (!this.hasRecipeSignals(payload.description) && !payload.videoUrl && payload.carouselImageUrls.length === 0) {
      try {
        const info = await this.runYtDlpJson(
          url,
          ['referer:https://www.instagram.com/', `user-agent:${DEFAULT_USER_AGENT}`],
          signal,
        );
        if (info) {
          anyProviderSucceeded = true;
          payload.title =
            payload.title === 'Instagram Rezept' && info.title
              ? String(info.title)
              : payload.title;
          payload.description =
            payload.description || String(info.description || '');
          payload.imageUrl =
            payload.imageUrl ||
            (typeof info.thumbnail === 'string' ? info.thumbnail : null);
          payload.durationSeconds =
            payload.durationSeconds ??
            (typeof info.duration === 'number' && Number.isFinite(info.duration)
              ? info.duration
              : null);
          const streams = this.extractYtDlpStreams(info);
          payload.videoUrl = payload.videoUrl || streams.videoUrl;
          payload.audioUrl = payload.audioUrl || streams.audioUrl;
          payload.needsYtDlpMediaFallback =
            payload.needsYtDlpMediaFallback || streams.needsYtDlpMediaFallback;
        }
      } catch (err) {
        if (this.isFatalOrAbort(err, signal)) throw err;
        this.logger.debug(
          `Instagram yt-dlp Fallback fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // 4. Apify fallback (optional via APIFY_API_TOKEN) when Embed + yt-dlp yielded no complete recipe or video
    const needsApifyFallback =
      (!this.hasRecipeSignals(payload.description) ||
        !this.hasExplicitInstructionSignals(payload.description)) &&
      !payload.videoUrl &&
      payload.carouselImageUrls.length === 0;

    if (needsApifyFallback && process.env.APIFY_API_TOKEN?.trim()) {
      try {
        const apifyData = await this.fetchInstagramViaApify(url, signal);
        if (apifyData) {
          anyProviderSucceeded = true;
          if (payload.title === 'Instagram Rezept' && apifyData.title) {
            payload.title = apifyData.title;
          }
          if (
            apifyData.description &&
            apifyData.description.length > payload.description.length
          ) {
            payload.description = apifyData.description;
          }
          if (apifyData.commentsText && !payload.commentsText) {
            payload.commentsText = apifyData.commentsText;
          }
          payload.imageUrl = payload.imageUrl || apifyData.imageUrl;
          if (
            payload.carouselImageUrls.length === 0 &&
            apifyData.carouselImageUrls.length > 0
          ) {
            payload.carouselImageUrls = apifyData.carouselImageUrls;
          }
          payload.videoUrl = payload.videoUrl || apifyData.videoUrl;
          payload.durationSeconds =
            payload.durationSeconds ?? apifyData.durationSeconds;
        }
      } catch (err) {
        if (this.isFatalOrAbort(err, signal)) throw err;
        this.logger.warn(
          `Instagram Apify-Fallback fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    // S07: Single-image /p/ post without video should still enter Stage 2
    if (
      isSingleOrCarouselPostUrl &&
      !payload.videoUrl &&
      payload.carouselImageUrls.length === 0 &&
      payload.imageUrl
    ) {
      payload.carouselImageUrls = [payload.imageUrl];
    }

    if (!anyProviderSucceeded) {
      throw new BadGatewayException(SOCIAL_FETCH_ERROR_MESSAGE);
    }

    return payload;
  }

  private async fetchGenericYtDlpPayload(
    url: string,
    platform: SocialPlatform,
    signal?: AbortSignal,
  ): Promise<SocialMediaPayload> {
    try {
      const info = await this.runYtDlpJson(
        url,
        [`user-agent:${DEFAULT_USER_AGENT}`],
        signal,
      );
      if (!info) {
        throw new BadGatewayException(SOCIAL_FETCH_ERROR_MESSAGE);
      }
      const streams = this.extractYtDlpStreams(info);
      return {
        platform,
        title: String(info.title || 'Social Media Rezept'),
        description: String(info.description || ''),
        imageUrl: typeof info.thumbnail === 'string' ? info.thumbnail : null,
        carouselImageUrls: [],
        subtitleText: null,
        subtitleUrl: this.pickYtDlpSubtitleUrl(info),
        videoUrl: streams.videoUrl,
        audioUrl: streams.audioUrl,
        durationSeconds:
          typeof info.duration === 'number' && Number.isFinite(info.duration)
            ? info.duration
            : null,
        needsYtDlpMediaFallback: streams.needsYtDlpMediaFallback,
      };
    } catch (err) {
      if (this.isFatalOrAbort(err, signal)) throw err;
      throw new BadGatewayException(SOCIAL_FETCH_ERROR_MESSAGE);
    }
  }

  private async runYtDlpJson(
    url: string,
    headers: string[],
    signal?: AbortSignal,
    timeoutMs = 15_000,
    withComments = false,
  ): Promise<Record<string, any> | null> {
    this.throwIfAborted(signal);
    const runner = await this.getYtDlpRunner();
    const cookiesPath = this.resolveYtDlpCookiesPath();
    const cp = runner.exec(url, {
      dumpSingleJson: true,
      noCheckCertificates: true,
      noWarnings: true,
      noPlaylist: true,
      addHeader: headers,
      ...(withComments
        ? {
            getComments: true,
            extractorArgs: 'youtube:comment_sort=top;max_comments=5,all,0,0',
          }
        : {}),
      ...(cookiesPath ? { cookies: cookiesPath } : {}),
    });
    void Promise.resolve(cp).catch(() => undefined);

    let timedOut = false;

    const killChild = () => {
      try {
        cp.kill('SIGKILL');
      } catch {
        try {
          cp.kill();
        } catch {
          // ignore
        }
      }
    };

    const onAbort = () => {
      killChild();
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        killChild();
        reject(new Error(`yt-dlp Zeitüberschreitung (${timeoutMs}ms)`));
      }, timeoutMs);
    });

    try {
      const result: any = await Promise.race([cp, timeoutPromise]);
      if (signal?.aborted) {
        throw createAbortError();
      }
      const stdout =
        typeof result === 'string'
          ? result
          : typeof result?.stdout === 'string'
            ? result.stdout
            : '';
      if (!stdout.trim().startsWith('{')) {
        return typeof result === 'object' && result !== null && !('stdout' in result)
          ? (result as Record<string, any>)
          : null;
      }
      return JSON.parse(stdout) as Record<string, any>;
    } catch (err) {
      if (signal?.aborted || (!timedOut && isAbortError(err))) {
        throw createAbortError();
      }
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
    }
  }

  extractYtDlpStreams(info: Record<string, any>): {
    videoUrl: string | null;
    audioUrl: string | null;
    needsYtDlpMediaFallback: boolean;
  } {
    let videoUrl: string | null = null;
    let audioUrl: string | null = null;
    let needsYtDlpMediaFallback = false;

    if (typeof info.url === 'string' && info.url.startsWith('http')) {
      videoUrl = info.url;
      audioUrl = info.url;
    }

    const requestedFormats = Array.isArray(info.requested_formats)
      ? info.requested_formats
      : [];
    if (requestedFormats.length > 0) {
      needsYtDlpMediaFallback = true;
      for (const fmt of requestedFormats) {
        if (!fmt || typeof fmt.url !== 'string') continue;
        const hasAudio = fmt.acodec && fmt.acodec !== 'none';
        const hasVideo = fmt.vcodec && fmt.vcodec !== 'none';
        if (hasAudio && !hasVideo && !audioUrl) {
          audioUrl = fmt.url;
        } else if (hasVideo && !videoUrl) {
          videoUrl = fmt.url;
        }
      }
    }

    if (!audioUrl && !videoUrl && Array.isArray(info.formats)) {
      const muxed = info.formats.find(
        (f: any) =>
          typeof f?.url === 'string' &&
          f.vcodec &&
          f.vcodec !== 'none' &&
          f.acodec &&
          f.acodec !== 'none',
      );
      if (muxed?.url) {
        videoUrl = muxed.url;
        audioUrl = muxed.url;
      } else {
        const audioOnly = info.formats.find(
          (f: any) =>
            typeof f?.url === 'string' &&
            f.acodec &&
            f.acodec !== 'none' &&
            (!f.vcodec || f.vcodec === 'none'),
        );
        if (audioOnly?.url) {
          audioUrl = audioOnly.url;
          needsYtDlpMediaFallback = true;
        }
      }
    }

    return { videoUrl, audioUrl, needsYtDlpMediaFallback };
  }

  pickYtDlpSubtitleUrl(info: Record<string, any>): string | null {
    const sources = [info.subtitles, info.automatic_captions];
    const preferredLangs = ['de', 'de-DE', 'en', 'en-US'];
    const preferredExts = ['json3', 'vtt', 'srv1'];

    for (const source of sources) {
      if (!source || typeof source !== 'object') continue;
      const keys = Object.keys(source);
      const orderedLangs = [
        ...preferredLangs.filter((l) => keys.includes(l)),
        ...keys.filter((k) => k.startsWith('de') && !preferredLangs.includes(k)),
        ...keys.filter((k) => k.startsWith('en') && !preferredLangs.includes(k)),
      ];
      for (const lang of orderedLangs) {
        const tracks = Array.isArray(source[lang]) ? source[lang] : [];
        for (const ext of preferredExts) {
          const match = tracks.find(
            (t: any) => t?.ext === ext && typeof t?.url === 'string',
          );
          if (match?.url) return match.url;
        }
        const firstValid = tracks.find((t: any) => typeof t?.url === 'string');
        if (firstValid?.url) return firstValid.url;
      }
    }

    return null;
  }

  private async fetchOembed(
    oembedUrl: string,
    signal?: AbortSignal,
  ): Promise<{ title?: string; thumbnail_url?: string } | null> {
    try {
      const res = await axios.get(oembedUrl, {
        headers: { 'User-Agent': DEFAULT_USER_AGENT },
        timeout: 5000,
        signal,
      });
      return res.data && typeof res.data === 'object' ? res.data : null;
    } catch (err) {
      if (this.isFatalOrAbort(err, signal)) throw err;
      return null;
    }
  }

  private extractEmbeddedJsonObject(
    html: string,
    markerRegex: RegExp,
  ): Record<string, any> | null {
    const match = markerRegex.exec(html);
    if (!match) return null;
    const startIdx = html.indexOf('{', match.index + match[0].length);
    if (startIdx < 0) return null;

    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = startIdx; i < html.length; i++) {
      const ch = html[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0) {
          try {
            return JSON.parse(html.slice(startIdx, i + 1)) as Record<string, any>;
          } catch {
            return null;
          }
        }
      }
    }
    return null;
  }

  private async fetchHtmlMeta(
    url: string,
    signal?: AbortSignal,
  ): Promise<{
    title: string | null;
    description: string | null;
    imageUrl: string | null;
    videoUrl?: string | null;
    durationSeconds?: number | null;
    youtubePlayabilityError?: boolean;
    youtubePlayabilityOk?: boolean;
  } | null> {
    try {
      const res = await axios.get<string>(url, {
        headers: {
          'User-Agent': DEFAULT_USER_AGENT,
          'Accept-Language': 'de-DE,de;q=0.9,en;q=0.8',
        },
        timeout: 6000,
        responseType: 'text',
        signal,
      });
      const html = typeof res.data === 'string' ? res.data : '';
      if (!html) return null;

      const $ = cheerio.load(html);
      let title =
        $('meta[property="og:title"]').attr('content') ||
        $('title').text() ||
        null;
      let description =
        $('meta[property="og:description"]').attr('content') ||
        $('meta[name="description"]').attr('content') ||
        null;
      let imageUrl =
        $('meta[property="og:image"]').attr('content') ||
        $('meta[name="twitter:image"]').attr('content') ||
        null;
      const videoUrl =
        $('meta[property="og:video"]').attr('content') ||
        $('meta[property="og:video:secure_url"]').attr('content') ||
        null;

      if (title && /^(?:-\s*)?YouTube$/i.test(title.trim())) {
        title = null;
      }
      if (
        description &&
        /Auf YouTube findest du die angesagtesten Videos|Enjoy the videos and music you love/i.test(
          description,
        )
      ) {
        description = null;
      }

      let durationSeconds: number | null = null;
      let youtubePlayabilityError = false;
      let youtubePlayabilityOk = false;

      if (this.detectPlatform(url) === 'youtube') {
        const playerResponse = this.extractEmbeddedJsonObject(
          html,
          /(?:var\s+ytInitialPlayerResponse|window\[["']ytInitialPlayerResponse["']\])\s*=/,
        );
        if (playerResponse) {
          const playabilityStatus = String(
            playerResponse.playabilityStatus?.status || '',
          ).toUpperCase();
          if (playabilityStatus === 'ERROR') {
            youtubePlayabilityError = true;
          } else if (
            playabilityStatus === 'OK' &&
            playerResponse.videoDetails &&
            typeof playerResponse.videoDetails === 'object'
          ) {
            youtubePlayabilityOk = true;
            const vd = playerResponse.videoDetails;
            if (!title && typeof vd.title === 'string' && vd.title.trim()) {
              title = vd.title.trim();
            }
            if (
              !description &&
              typeof vd.shortDescription === 'string' &&
              vd.shortDescription.trim()
            ) {
              description = vd.shortDescription.trim();
            }
            const lenSec = Number(vd.lengthSeconds);
            if (Number.isFinite(lenSec) && lenSec > 0) {
              durationSeconds = lenSec;
            }
            if (!imageUrl && Array.isArray(vd.thumbnail?.thumbnails)) {
              const lastThumb =
                vd.thumbnail.thumbnails[vd.thumbnail.thumbnails.length - 1];
              if (
                typeof lastThumb?.url === 'string' &&
                lastThumb.url.startsWith('http')
              ) {
                imageUrl = lastThumb.url;
              }
            }
          }
        }
      }

      return {
        title: title ? decodeHtmlEntities(title) : null,
        description: description ? decodeHtmlEntities(description) : null,
        imageUrl: imageUrl ? decodeHtmlEntities(imageUrl) : null,
        videoUrl: videoUrl ? decodeHtmlEntities(videoUrl) : null,
        durationSeconds,
        youtubePlayabilityError,
        youtubePlayabilityOk,
      };
    } catch (err) {
      if (this.isFatalOrAbort(err, signal)) throw err;
      return null;
    }
  }

  private async downloadCarouselImages(
    urls: string[],
    signal?: AbortSignal,
  ): Promise<Array<{ buffer: Buffer; mimeType: string }>> {
    const ordered: Array<{ buffer: Buffer; mimeType: string } | null> = new Array(
      urls.length,
    ).fill(null);

    for (let start = 0; start < urls.length; start += CAROUSEL_CONCURRENCY) {
      this.throwIfAborted(signal);
      const batch = urls.slice(start, start + CAROUSEL_CONCURRENCY);
      await Promise.all(
        batch.map(async (imgUrl, offset) => {
          this.throwIfAborted(signal);
          try {
            const res = await axios.get<ArrayBuffer>(imgUrl, {
              responseType: 'arraybuffer',
              timeout: 8000,
              maxContentLength: MAX_IMAGE_BYTES,
              headers: { 'User-Agent': DEFAULT_USER_AGENT },
              signal,
            });
            const contentType = String(res.headers?.['content-type'] || 'image/jpeg')
              .split(';')[0]
              .trim()
              .toLowerCase();
            const mimeType = contentType.startsWith('image/')
              ? contentType
              : 'image/jpeg';
            const buffer = Buffer.from(res.data);
            if (buffer.length > 0) {
              ordered[start + offset] = { buffer, mimeType };
            }
          } catch (err) {
            if (this.isFatalOrAbort(err, signal)) throw err;
            this.logger.debug(`Carousel-Bild übersprungen: ${imgUrl}`);
          }
        }),
      );
    }

    return ordered.filter(
      (item): item is { buffer: Buffer; mimeType: string } => item !== null,
    );
  }

  private async downscaleCarouselImagesIfNeeded(
    images: Array<{ buffer: Buffer; mimeType: string }>,
    signal?: AbortSignal,
  ): Promise<Array<{ buffer: Buffer; mimeType: string }>> {
    if (images.length <= 6 || !(await this.hasFfmpeg())) {
      return images;
    }

    const tmpDir = await fs.promises.mkdtemp(
      path.join(os.tmpdir(), 'rezeptbuch-slides-'),
    );
    try {
      const optimized: Array<{ buffer: Buffer; mimeType: string }> = [];
      for (let i = 0; i < images.length; i++) {
        this.throwIfAborted(signal);
        const img = images[i];
        if (img.buffer.length <= 180 * 1024) {
          optimized.push(img);
          continue;
        }
        const ext = img.mimeType.includes('png')
          ? 'png'
          : img.mimeType.includes('webp')
            ? 'webp'
            : 'jpg';
        const inPath = path.join(tmpDir, `in_${i}.${ext}`);
        const outPath = path.join(tmpDir, `out_${i}.jpg`);
        try {
          await fs.promises.writeFile(inPath, img.buffer);
          await this.runFfmpeg(
            [
              '-y',
              '-i',
              inPath,
              '-frames:v',
              '1',
              '-vf',
              "scale='min(1024,iw)':-2",
              '-q:v',
              '4',
              outPath,
            ],
            signal,
            8_000,
          );
          if (fs.existsSync(outPath)) {
            const outBuf = await fs.promises.readFile(outPath);
            if (outBuf.length > 0 && outBuf.length < img.buffer.length) {
              optimized.push({ buffer: outBuf, mimeType: 'image/jpeg' });
              continue;
            }
          }
        } catch (err) {
          if (this.isFatalOrAbort(err, signal)) throw err;
        }
        optimized.push(img);
      }
      return optimized;
    } finally {
      await fs.promises
        .rm(tmpDir, { recursive: true, force: true })
        .catch(() => undefined);
    }
  }

  async fetchAndParseSubtitle(
    subtitleUrl: string,
    signal?: AbortSignal,
  ): Promise<string> {
    this.throwIfAborted(signal);
    const res = await axios.get<string | Record<string, any>>(subtitleUrl, {
      timeout: 5000,
      headers: { 'User-Agent': DEFAULT_USER_AGENT },
      signal,
    });

    return this.parseSubtitleContent(res.data);
  }

  parseSubtitleContent(data: string | Record<string, any>): string {
    if (data && typeof data === 'object' && Array.isArray((data as any).events)) {
      return this.parseJson3Subtitles(data as { events: any[] });
    }

    const raw = typeof data === 'string' ? data : JSON.stringify(data ?? '');
    const trimmed = raw.trim();
    if (!trimmed) return '';

    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed?.events)) {
          return this.parseJson3Subtitles(parsed);
        }
      } catch {
        // fall through
      }
    }

    if (trimmed.includes('WEBVTT') || trimmed.includes('-->')) {
      return this.parseVttSubtitles(trimmed);
    }

    // XML / srv1 fallback
    return decodeHtmlEntities(trimmed.replace(/<[^>]+>/g, ' '))
      .replace(/\s+/g, ' ')
      .trim();
  }

  private parseJson3Subtitles(json3: { events: any[] }): string {
    const parts: string[] = [];
    for (const ev of json3.events) {
      if (!Array.isArray(ev?.segs)) continue;
      const line = ev.segs
        .map((s: any) => (typeof s?.utf8 === 'string' ? s.utf8 : ''))
        .join('')
        .replace(/\n/g, ' ')
        .trim();
      if (line) parts.push(line);
    }
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }

  private parseVttSubtitles(vtt: string): string {
    const lines = vtt.split(/\r?\n/);
    const kept: string[] = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line === 'WEBVTT' || line.startsWith('Kind:') || line.startsWith('Language:')) {
        continue;
      }
      if (/^\d+$/.test(line)) continue;
      if (/^\d{1,2}:\d{2}(?::\d{2})?[.,]\d{3}\s+-->/.test(line)) continue;
      const clean = decodeHtmlEntities(line.replace(/<[^>]+>/g, ' ')).trim();
      if (clean && kept[kept.length - 1] !== clean) {
        kept.push(clean);
      }
    }
    return kept.join(' ').replace(/\s+/g, ' ').trim();
  }

  private async downloadMediaToFile(
    mediaUrl: string,
    targetPath: string,
    refererUrl: string,
    signal?: AbortSignal,
  ): Promise<boolean> {
    this.throwIfAborted(signal);
    try {
      const res = await axios.get(mediaUrl, {
        responseType: 'stream',
        timeout: 15_000,
        maxContentLength: MAX_MEDIA_BYTES,
        headers: {
          'User-Agent': DEFAULT_USER_AGENT,
          Referer: refererUrl,
        },
        signal,
      });

      await new Promise<void>((resolve, reject) => {
        let totalBytes = 0;
        const stream = res.data as NodeJS.ReadableStream;
        const writer = fs.createWriteStream(targetPath);

        const cleanupOnError = (err: unknown) => {
          try {
            writer.destroy();
          } catch {
            // ignore
          }
          reject(err);
        };

        const onAbort = () => cleanupOnError(createAbortError());
        signal?.addEventListener('abort', onAbort, { once: true });

        stream.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > MAX_MEDIA_BYTES) {
            cleanupOnError(new Error('Mediendatei überschreitet Größenlimit.'));
          }
        });
        stream.on('error', cleanupOnError);
        writer.on('error', cleanupOnError);
        writer.on('finish', () => {
          signal?.removeEventListener('abort', onAbort);
          resolve();
        });

        stream.pipe(writer);
      });

      return fs.existsSync(targetPath) && fs.statSync(targetPath).size > 0;
    } catch (err) {
      if (this.isFatalOrAbort(err, signal)) throw err;
      this.logger.debug(
        `Direkter Medien-Download fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
      );
      return false;
    }
  }

  private async downloadWithYtDlp(
    url: string,
    tmpDir: string,
    baseName: string,
    signal?: AbortSignal,
    audioOnly = false,
  ): Promise<string | null> {
    this.throwIfAborted(signal);
    const runner = await this.getYtDlpRunner();
    const outputTemplate = path.join(tmpDir, `${baseName}.%(ext)s`);
    const cookiesPath = this.resolveYtDlpCookiesPath();

    const cp = runner.exec(url, {
      output: outputTemplate,
      format: audioOnly
        ? 'bestaudio[filesize<35M]/bestaudio/best[height<=480]'
        : 'best[height<=720][ext=mp4]/best[height<=720]/bestaudio/best',
      maxFilesize: '40M',
      noCheckCertificates: true,
      noWarnings: true,
      noPlaylist: true,
      ...(cookiesPath ? { cookies: cookiesPath } : {}),
    });

    const onAbort = () => {
      try {
        cp.kill('SIGKILL');
      } catch {
        try {
          cp.kill();
        } catch {
          // ignore
        }
      }
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    try {
      await cp;
      if (signal?.aborted) throw createAbortError();
      const files = await fs.promises.readdir(tmpDir);
      const match = files.find((f) => f.startsWith(`${baseName}.`));
      return match ? path.join(tmpDir, match) : null;
    } catch (err) {
      if (signal?.aborted || isAbortError(err)) {
        throw createAbortError();
      }
      this.logger.debug(
        `yt-dlp Mediendownload fehlgeschlagen: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    } finally {
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
    }
  }

  protected async runFfmpeg(
    args: string[],
    signal?: AbortSignal,
    timeoutMs = 20_000,
  ): Promise<void> {
    this.throwIfAborted(signal);

    await new Promise<void>((resolve, reject) => {
      const cp = spawn(this.getFfmpegPath(), args, {
        stdio: ['ignore', 'ignore', 'pipe'],
      });
      let stderr = '';
      cp.stderr?.on('data', (chunk) => {
        if (stderr.length < 2000) stderr += String(chunk);
      });

      let settled = false;
      const finish = (err?: unknown) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        if (err) reject(err);
        else resolve();
      };

      const killChild = () => {
        try {
          cp.kill('SIGKILL');
        } catch {
          try {
            cp.kill();
          } catch {
            // ignore
          }
        }
      };

      const onAbort = () => {
        killChild();
        finish(createAbortError());
      };

      const timer = setTimeout(() => {
        killChild();
        finish(new Error('ffmpeg Zeitüberschreitung.'));
      }, timeoutMs);

      signal?.addEventListener('abort', onAbort, { once: true });

      cp.once('error', (err) => finish(err));
      cp.once('exit', (code) => {
        if (signal?.aborted) {
          finish(createAbortError());
        } else if (code === 0) {
          finish();
        } else {
          finish(new Error(`ffmpeg exited with code ${code}: ${stderr.trim()}`));
        }
      });
    });
  }

  private async extractKeyframes(
    videoPath: string,
    tmpDir: string,
    durationSeconds: number | null,
    signal?: AbortSignal,
  ): Promise<Array<{ buffer: Buffer; mimeType: string }>> {
    this.throwIfAborted(signal);
    const frames: Array<{ buffer: Buffer; mimeType: string }> = [];

    if (durationSeconds && durationSeconds > 2) {
      const percentages = [0.06, 0.22, 0.42, 0.62, 0.80, 0.94];
      for (let i = 0; i < percentages.length; i++) {
        this.throwIfAborted(signal);
        const seekSec = Math.max(0.2, durationSeconds * percentages[i]).toFixed(2);
        const outPath = path.join(tmpDir, `keyframe_${i}.jpg`);
        try {
          await this.runFfmpeg(
            [
              '-y',
              '-ss',
              seekSec,
              '-i',
              videoPath,
              '-frames:v',
              '1',
              '-vf',
              "scale='min(1024,iw)':-2",
              '-q:v',
              '3',
              outPath,
            ],
            signal,
            10_000,
          );
          if (fs.existsSync(outPath)) {
            const buf = await fs.promises.readFile(outPath);
            if (buf.length > 0) {
              frames.push({ buffer: buf, mimeType: 'image/jpeg' });
            }
          }
        } catch (err) {
          if (this.isFatalOrAbort(err, signal)) throw err;
        }
      }
      return frames;
    }

    // Unknown duration: sample up to 5 frames via fps filter
    const pattern = path.join(tmpDir, 'keyframe_%02d.jpg');
    await this.runFfmpeg(
      [
        '-y',
        '-i',
        videoPath,
        '-vf',
        "fps=1/4,scale='min(1024,iw)':-2",
        '-frames:v',
        '5',
        '-q:v',
        '3',
        pattern,
      ],
      signal,
      15_000,
    );

    let files = (await fs.promises.readdir(tmpDir))
      .filter((f) => /^keyframe_\d+\.jpg$/.test(f))
      .sort();

    if (files.length === 0) {
      await this.runFfmpeg(
        [
          '-y',
          '-i',
          videoPath,
          '-vf',
          "fps=1,scale='min(1024,iw)':-2",
          '-frames:v',
          '5',
          '-q:v',
          '3',
          pattern,
        ],
        signal,
        15_000,
      );
      files = (await fs.promises.readdir(tmpDir))
        .filter((f) => /^keyframe_\d+\.jpg$/.test(f))
        .sort();
    }

    for (const file of files.slice(0, 6)) {
      const buf = await fs.promises.readFile(path.join(tmpDir, file));
      if (buf.length > 0) {
        frames.push({ buffer: buf, mimeType: 'image/jpeg' });
      }
    }

    return frames;
  }
}
