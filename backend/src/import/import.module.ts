import { Module } from '@nestjs/common';
import { RecipesModule } from '../recipes/recipes.module';
import { SettingsModule } from '../settings/settings.module';
import { ImageStorageService } from './image-storage.service';
import { ImportController } from './import.controller';
import { ImportService } from './import.service';
import { ScraperService } from './scraper.service';
import { SocialMediaService } from './social-media.service';

@Module({
  imports: [SettingsModule, RecipesModule],
  controllers: [ImportController],
  providers: [
    ImportService,
    ScraperService,
    SocialMediaService,
    ImageStorageService,
  ],
})
export class ImportModule {}
