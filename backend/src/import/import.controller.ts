import {
  Body,
  Controller,
  GatewayTimeoutException,
  HttpCode,
  HttpStatus,
  Post,
  RequestTimeoutException,
  Res,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import { isAbortError } from '../ai/ai.service';
import { ImportScreenshotDto } from './dto/import-screenshot.dto';
import { ImportUrlDto } from './dto/import-url.dto';
import { ImportService } from './import.service';

const IMPORT_TIMEOUT_MS = 85_000;

@Controller('import')
export class ImportController {
  constructor(private readonly importService: ImportService) {}

  @Post('url')
  @HttpCode(HttpStatus.OK)
  importUrl(
    @Body() dto: ImportUrlDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.runWithAbortSignal(res, (signal) =>
      this.importService.importFromUrl(dto.url, dto.targetUnitSystem, signal),
    );
  }

  @Post('screenshot')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'files', maxCount: 8 },
        { name: 'file', maxCount: 1 },
      ],
      { limits: { fileSize: 10 * 1024 * 1024 } },
    ),
  )
  importScreenshot(
    @UploadedFiles()
    uploaded:
      | {
          files?: Express.Multer.File[];
          file?: Express.Multer.File[];
        }
      | undefined,
    @Body() body: ImportScreenshotDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const files = [...(uploaded?.files ?? []), ...(uploaded?.file ?? [])];
    return this.runWithAbortSignal(res, (signal) =>
      this.importService.importFromScreenshot(
        files,
        body?.demoKey,
        body?.targetUnitSystem,
        signal,
      ),
    );
  }

  private async runWithAbortSignal<T>(
    res: Response,
    task: (signal: AbortSignal) => Promise<T>,
  ): Promise<T> {
    const ac = new AbortController();
    let timedOut = false;

    const onClose = () => {
      if (!res.writableEnded) {
        ac.abort();
      }
    };
    res.on('close', onClose);

    const timer = setTimeout(() => {
      timedOut = true;
      ac.abort();
    }, IMPORT_TIMEOUT_MS);

    try {
      return await task(ac.signal);
    } catch (err) {
      if (isAbortError(err) || ac.signal.aborted) {
        if (timedOut) {
          throw new GatewayTimeoutException(
            'Der Import hat zu lange gedauert. Bitte Link prüfen oder das Rezept per Screenshot importieren.',
          );
        }
        throw new RequestTimeoutException('Import wurde abgebrochen.');
      }
      throw err;
    } finally {
      clearTimeout(timer);
      res.off('close', onClose);
    }
  }
}
