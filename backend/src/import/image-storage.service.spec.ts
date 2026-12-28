import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { SourceType } from '@prisma/client';
import axios from 'axios';
import {
  ImageStorageService,
  isExpiringSocialImageUrl,
  resolveUploadsDir,
} from './image-storage.service';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('ImageStorageService (S15)', () => {
  let service: ImageStorageService;
  let tmpUploadsDir: string;
  const prevUploadsDir = process.env.UPLOADS_DIR;

  beforeEach(async () => {
    jest.resetAllMocks();
    tmpUploadsDir = await fs.promises.mkdtemp(
      path.join(os.tmpdir(), 'rezeptbuch-uploads-test-'),
    );
    process.env.UPLOADS_DIR = tmpUploadsDir;
    service = new ImageStorageService();
  });

  afterEach(async () => {
    if (prevUploadsDir === undefined) {
      delete process.env.UPLOADS_DIR;
    } else {
      process.env.UPLOADS_DIR = prevUploadsDir;
    }
    await fs.promises
      .rm(tmpUploadsDir, { recursive: true, force: true })
      .catch(() => undefined);
  });

  it('detects expiring Instagram/TikTok CDN URLs', () => {
    expect(
      isExpiringSocialImageUrl(
        'https://scontent-fra3-1.cdninstagram.com/v/t51.2885-15/123.jpg?oe=6789ABCD',
      ),
    ).toBe(true);
    expect(
      isExpiringSocialImageUrl(
        'https://p16-sign-va.tiktokcdn.com/obj/abc?x-expires=1735000000&x-signature=xyz',
      ),
    ).toBe(true);
    expect(
      isExpiringSocialImageUrl('https://i.ytimg.com/vi/UaHkj07IsKY/hqdefault.jpg'),
    ).toBe(false);
  });

  it('keeps stable YouTube i.ytimg.com thumbnails and non-SOCIAL URLs untouched', async () => {
    const ytUrl = 'https://i.ytimg.com/vi/UaHkj07IsKY/hqdefault.jpg';
    await expect(
      service.persistImageIfNeeded(ytUrl, SourceType.SOCIAL),
    ).resolves.toBe(ytUrl);

    const webUrl = 'https://scontent.cdninstagram.com/food.jpg';
    await expect(
      service.persistImageIfNeeded(webUrl, SourceType.WEB),
    ).resolves.toBe(webUrl);

    await expect(
      service.persistImageIfNeeded('/api/uploads/existing.jpg', SourceType.SOCIAL),
    ).resolves.toBe('/api/uploads/existing.jpg');

    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  it('downloads and persists expiring CDN image with deterministic filename via raw fallback when ffmpeg is absent', async () => {
    jest.spyOn(service, 'hasFfmpeg').mockResolvedValue(false);
    mockedAxios.get.mockResolvedValueOnce({
      data: Buffer.from('png-image-bytes'),
      headers: { 'content-type': 'image/png' },
    } as any);

    const url = 'https://scontent.cdninstagram.com/v/dish.png?oe=12345';
    const result = await service.persistImageIfNeeded(url, SourceType.SOCIAL);

    expect(result).toMatch(/^\/api\/uploads\/social-[a-f0-9]{16}\.png$/);
    const filename = result!.replace('/api/uploads/', '');
    const saved = await fs.promises.readFile(path.join(resolveUploadsDir(), filename));
    expect(saved.toString()).toBe('png-image-bytes');

    // Deterministic filename for same URL
    mockedAxios.get.mockResolvedValueOnce({
      data: Buffer.from('png-image-bytes'),
      headers: { 'content-type': 'image/png' },
    } as any);
    const result2 = await service.persistImageIfNeeded(url, SourceType.SOCIAL);
    expect(result2).toBe(result);
  });

  it('optimizes social image with ffmpeg when available', async () => {
    jest.spyOn(service, 'hasFfmpeg').mockResolvedValue(true);
    const resizeSpy = jest
      .spyOn(service as any, 'runFfmpegResize')
      .mockImplementation(async (_inPath: string, outPath: string) => {
        await fs.promises.writeFile(outPath, Buffer.from('optimized-jpeg-bytes'));
      });
    mockedAxios.get.mockResolvedValueOnce({
      data: Buffer.from('raw-webp-bytes'),
      headers: { 'content-type': 'image/webp' },
    } as any);

    const result = await service.persistImageIfNeeded(
      'https://p16-sign-va.tiktokcdn.com/thumb.webp?x-expires=999999',
      SourceType.SOCIAL,
    );

    expect(resizeSpy).toHaveBeenCalledTimes(1);
    expect(result).toMatch(/^\/api\/uploads\/social-[a-f0-9]{16}\.jpg$/);
    const filename = result!.replace('/api/uploads/', '');
    const saved = await fs.promises.readFile(path.join(resolveUploadsDir(), filename));
    expect(saved.toString()).toBe('optimized-jpeg-bytes');
  });

  it('falls back gracefully to original URL on download error or non-image content-type', async () => {
    const cdnUrl = 'https://scontent.cdninstagram.com/v/expired.jpg?oe=1';
    mockedAxios.get.mockRejectedValueOnce(new Error('HTTP 403'));
    await expect(
      service.persistImageIfNeeded(cdnUrl, SourceType.SOCIAL),
    ).resolves.toBe(cdnUrl);

    mockedAxios.get.mockResolvedValueOnce({
      data: Buffer.from('<html>denied</html>'),
      headers: { 'content-type': 'text/html' },
    } as any);
    await expect(
      service.persistImageIfNeeded(cdnUrl, SourceType.SOCIAL),
    ).resolves.toBe(cdnUrl);
  });

  it('downloads and persists SourceType.WEB image with Referer & browser headers when forcePersist is true, and falls back on error', async () => {
    jest.spyOn(service, 'hasFfmpeg').mockResolvedValue(false);
    const webUrl =
      'https://www.netto-online.de/media/contents/5/59/23695/images/72dpi_Burrata_Tannenbaum_1050x650px_sRGB.webp';
    const refererUrl =
      'https://www.netto-online.de/rezeptwelt/burrata-tannenbaum.chtm';

    mockedAxios.get.mockResolvedValueOnce({
      data: Buffer.from('webp-image-bytes'),
      headers: { 'content-type': 'image/webp' },
    } as any);

    const persisted = await service.persistImageIfNeeded(
      webUrl,
      SourceType.WEB,
      undefined,
      { forcePersist: true, refererUrl },
    );

    expect(persisted).toMatch(/^\/api\/uploads\/web-[a-f0-9]{16}\.webp$/);
    expect(mockedAxios.get).toHaveBeenCalledWith(
      webUrl,
      expect.objectContaining({
        headers: expect.objectContaining({
          Accept: expect.stringContaining('image/webp'),
          Referer: refererUrl,
          'Sec-Fetch-Dest': 'image',
        }),
      }),
    );

    const filename = persisted!.replace('/api/uploads/', '');
    const saved = await fs.promises.readFile(path.join(resolveUploadsDir(), filename));
    expect(saved.toString()).toBe('webp-image-bytes');

    // Graceful fallback to original URL on download error
    mockedAxios.get.mockRejectedValueOnce(new Error('HTTP 403'));
    await expect(
      service.persistImageIfNeeded(webUrl, SourceType.WEB, undefined, {
        forcePersist: true,
        refererUrl,
      }),
    ).resolves.toBe(webUrl);
  });
});
