import { Module } from '@nestjs/common';
import { AdminModule } from './admin/admin.module';
import { AiModule } from './ai/ai.module';
import { HealthModule } from './health/health.module';
import { ImportModule } from './import/import.module';
import { NotesModule } from './notes/notes.module';
import { PrismaModule } from './prisma/prisma.module';
import { RecipesModule } from './recipes/recipes.module';
import { SettingsModule } from './settings/settings.module';
import { ShoppingModule } from './shopping/shopping.module';
import { SubstitutesModule } from './substitutes/substitutes.module';

@Module({
  imports: [
    PrismaModule,
    AiModule,
    HealthModule,
    SettingsModule,
    RecipesModule,
    NotesModule,
    ImportModule,
    SubstitutesModule,
    ShoppingModule,
    AdminModule,
  ],
})
export class AppModule {}
