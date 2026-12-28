import { spawn } from 'node:child_process';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Injectable, Logger } from '@nestjs/common';
import { SourceType } from '@prisma/client';
import axios from 'axios';
import { isAbortError } from '../ai/ai.service';

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export function resolveUploadsDir(): string {
  const dir =
    process.env.UPLOADS_DIR?.trim() || path.resolve(process.cwd(), 'uploads');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function isExpiringSocialImageUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  if (
    /scontent|cdninstagram|fbcdn\.net|tiktokcdn|tikwm|muscdn|ibytedtos/i.test(
      url,
    )
  ) {
    return true;
  }
  return /[?&](?:x-expires|oe|oh|signature|expires)=/i.test(url);
}

function isStableYouTubeImageUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return (
      host === 'i.ytimg.com' ||
      host.endsWith('.ytimg.com') ||
      host === 'img.youtube.com'
    );
  } catch {
    return false;
  }
}

function extensionFromMimeType(contentType: string): string {
  const lower = contentType.toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('avif')) return 'avif';
  return 'jpg';
}

export interface PersistImageOptions {
  forcePersist?: boolean;
  refererUrl?: string;
}

function createAbortError(message = 'Bild-Speicherung abgebrochen.'): Error {
  const err = new Error(message);
  err.name = 'AbortError';
  return err;
}

@Injectable()
export class ImageStorageService {
  private readonly logger = new Logger(ImageStorageService.name);
  private ffmpegAvailableCache: boolean | null = null;

  getFfmpegPath(): string {
    return process.env.FFMPEG_PATH?.trim() || 'ffmpeg';
  }

  protected probeFfmpeg(): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      try {
        const cp = spawn(this.getFfmpegPath(), ['-version'], {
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

  async hasFfmpeg(): Promise<boolean> {
    if (this.ffmpegAvailableCache !== null) {
      return this.ffmpegAvailableCache;
    }
    const available = await this.probeFfmpeg();
    this.ffmpegAvailableCache = available;
    return available;
  }

  protected async runFfmpegResize(
    inputPath: string,
    outputPath: string,
    signal?: AbortSignal,
  ): Promise<void> {
    if (signal?.aborted) throw createAbortError();

    await new Promise<void>((resolve, reject) => {
      const cp = spawn(
        this.getFfmpegPath(),
        [
          '-y',
          '-i',
          inputPath,
          '-frames:v',
          '1',
          '-vf',
          "scale='min(800,iw)':-2",
          '-q:v',
          '4',
          outputPath,
        ],
        { stdio: ['ignore', 'ignore', 'pipe'] },
      );

      let stderr = '';
      cp.stderr?.on('data', (chunk) => {
        if (stderr.length < 1000) stderr += String(chunk);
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
        finish(new Error('ffmpeg resize timeout'));
      }, 10_000);

      signal?.addEventListener('abort', onAbort, { once: true });

      cp.once('error', (err) => finish(err));
      cp.once('exit', (code) => {
        if (signal?.aborted) {
          finish(createAbortError());
        } else if (code === 0) {
          finish();
        } else {
          finish(new Error(`ffmpeg exited ${code}: ${stderr.trim()}`));
        }
      });
    });
  }

  async persistImageIfNeeded(
    imageUrl: string | null,
    sourceType: SourceType,
    signal?: AbortSignal,
    options?: PersistImageOptions,
  ): Promise<string | null> {
    if (!imageUrl || !/^https?:\/\//i.test(imageUrl.trim())) {
      return imageUrl;
    }

    const forceWebPersist =
      sourceType === SourceType.WEB && Boolean(options?.forcePersist);

    if (sourceType !== SourceType.SOCIAL && !forceWebPersist) {
      return imageUrl;
    }

    const trimmedUrl = imageUrl.trim();
    if (
      sourceType === SourceType.SOCIAL &&
      !isExpiringSocialImageUrl(trimmedUrl) &&
      isStableYouTubeImageUrl(trimmedUrl)
    ) {
      return trimmedUrl;
    }

    if (signal?.aborted) {
      throw createAbortError();
    }

    const hash = crypto
      .createHash('sha256')
      .update(trimmedUrl)
      .digest('hex')
      .slice(0, 16);
    const filePrefix = sourceType === SourceType.WEB ? 'web' : 'social';

    const requestHeaders: Record<string, string> =
      sourceType === SourceType.WEB
        ? {
            'User-Agent': DEFAULT_USER_AGENT,
            Accept:
              'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
            'Accept-Language': 'de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7',
            'Sec-Fetch-Dest': 'image',
            'Sec-Fetch-Mode': 'no-cors',
            'Sec-Fetch-Site': 'same-origin',
            ...(options?.refererUrl ? { Referer: options.refererUrl } : {}),
          }
        : { 'User-Agent': DEFAULT_USER_AGENT };

    try {
      const uploadsDir = resolveUploadsDir();
      const res = await axios.get<ArrayBuffer>(trimmedUrl, {
        responseType: 'arraybuffer',
        timeout: 8000,
        maxContentLength: MAX_IMAGE_BYTES,
        headers: requestHeaders,
        signal,
      });

      const contentType = String(res.headers?.['content-type'] || '')
        .split(';')[0]
        .trim()
        .toLowerCase();

      if (!contentType.startsWith('image/')) {
        this.logger.warn(
          `Bild hatte keinen Bild-Content-Type (${contentType || 'leer'}), behalte Original-URL.`,
        );
        return trimmedUrl;
      }

      const rawBuffer = Buffer.from(res.data);
      if (rawBuffer.length === 0) {
        return trimmedUrl;
      }

      const rawExt = extensionFromMimeType(contentType);
      const ffmpegAvailable = await this.hasFfmpeg();

      if (ffmpegAvailable) {
        const tmpDir = await fs.promises.mkdtemp(
          path.join(os.tmpdir(), 'rezeptbuch-img-'),
        );
        try {
          const tmpIn = path.join(tmpDir, `in.${rawExt}`);
          const outFilename = `${filePrefix}-${hash}.jpg`;
          const finalPath = path.join(uploadsDir, outFilename);
          await fs.promises.writeFile(tmpIn, rawBuffer);
          await this.runFfmpegResize(tmpIn, finalPath, signal);
          if (fs.existsSync(finalPath) && fs.statSync(finalPath).size > 0) {
            return `/api/uploads/${outFilename}`;
          }
        } catch (ffmpegErr) {
          if (signal?.aborted || isAbortError(ffmpegErr)) {
            throw ffmpegErr;
          }
          this.logger.debug(
            `ffmpeg Bild-Optimierung fehlgeschlagen, speichere Original-Buffer: ${ffmpegErr instanceof Error ? ffmpegErr.message : String(ffmpegErr)}`,
          );
        } finally {
          await fs.promises
            .rm(tmpDir, { recursive: true, force: true })
            .catch(() => undefined);
        }
      }

      const rawFilename = `${filePrefix}-${hash}.${rawExt}`;
      const rawFinalPath = path.join(uploadsDir, rawFilename);
      await fs.promises.writeFile(rawFinalPath, rawBuffer);
      return `/api/uploads/${rawFilename}`;
    } catch (err) {
      if (signal?.aborted || isAbortError(err)) {
        throw isAbortError(err) ? err : createAbortError();
      }
      this.logger.warn(
        `Persistente Speicherung des Bildes fehlgeschlagen (${trimmedUrl}): ${err instanceof Error ? err.message : String(err)}`,
      );
      return trimmedUrl;
    }
  }
}
