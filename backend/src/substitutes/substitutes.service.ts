import { Injectable } from '@nestjs/common';
import { AiService, SubstituteSuggestion } from '../ai/ai.service';
import { normalizeIngredientName } from '../common/ingredient-normalizer';
import { SubstitutesDto } from './dto/substitutes.dto';

const SWEET_KEYWORDS = [
  'pancake',
  'chocolate',
  'schoko',
  'sweet',
  'apfel',
  'zimt',
  'banane',
  'crepe',
  'crêpe',
  'kaiserschmarrn',
  'pfannkuchen',
  'kuchen',
  'waffel',
  'muffin',
  'süß',
  'cookie',
  'brownie',
  'tiramisu',
  'milchreis',
  'dessert',
  'pudding',
  'strudel',
  'vanille',
  'mousse',
];

@Injectable()
export class SubstitutesService {
  constructor(private readonly aiService: AiService) {}

  resolveDishContext(
    recipeTitle?: string,
    explicitContext?: 'sweet' | 'savory',
  ): 'sweet' | 'savory' {
    if (explicitContext === 'sweet' || explicitContext === 'savory') {
      return explicitContext;
    }
    const lowerTitle = (recipeTitle ?? '').toLowerCase();
    if (SWEET_KEYWORDS.some((kw) => lowerTitle.includes(kw))) {
      return 'sweet';
    }
    return 'savory';
  }

  async findSubstitutes(dto: SubstitutesDto): Promise<{
    ingredient: string;
    dishContext: 'sweet' | 'savory';
    source: 'curated' | 'ai';
    substitutes: SubstituteSuggestion[];
  }> {
    const ingredientClean = dto.ingredient.trim();
    const dishContext = this.resolveDishContext(dto.recipeTitle, dto.dishContext);
    const normalized = normalizeIngredientName(ingredientClean);

    const curated = this.getCuratedSubstitutes(normalized, dishContext);
    if (curated) {
      return {
        ingredient: ingredientClean,
        dishContext,
        source: 'curated',
        substitutes: curated,
      };
    }

    const aiSubstitutes = await this.aiService.getSubstitutes(
      ingredientClean,
      dto.recipeTitle,
      dishContext,
    );

    return {
      ingredient: ingredientClean,
      dishContext,
      source: 'ai',
      substitutes: aiSubstitutes,
    };
  }

  private getCuratedSubstitutes(
    normalized: string,
    dishContext: 'sweet' | 'savory',
  ): SubstituteSuggestion[] | null {
    if (normalized === 'ei' || normalized === 'eier') {
      if (dishContext === 'sweet') {
        return [
          {
            name: 'Apfelmus',
            ratio: '60 g pro Ei',
            hint: 'Bindet den Teig und passt ideal zu süßen Pfannkuchen und Backrezepten.',
          },
          {
            name: 'Reife zerdrückte Banane',
            ratio: '1/2 Banane pro Ei',
            hint: 'Sorgt für natürliche Süße und gute Bindung im Teig.',
          },
          {
            name: 'Sprudelwasser + Backpulver',
            ratio: '50 ml + 1/2 TL pro Ei',
            hint: 'Macht Pfannkuchen und Rührteige besonders locker und luftig.',
          },
        ];
      }

      return [
        {
          name: 'Kichererbsenmehl + Wasser',
          ratio: '2 EL + 3 EL Wasser pro Ei',
          hint: 'Bindet herzhafte Pfannen, Omelett-Alternativen und Bratlinge zuverlässig.',
        },
        {
          name: 'Seidentofu püriert',
          ratio: '50 g pro Ei',
          hint: 'Sorgt für cremige Konsistenz in herzhaften Aufläufen und Bauernpfannen.',
        },
        {
          name: 'Geschrotete Leinsamen + Wasser',
          ratio: '1 EL + 3 EL Wasser pro Ei',
          hint: 'Kurz quellen lassen – bindet herzhafte Teige und Gemüsepfannen geschmacksneutral.',
        },
      ];
    }

    if (normalized === 'milch') {
      return [
        {
          name: 'Haferdrink',
          ratio: '1:1 (gleiche Menge)',
          hint: 'Neutral-mild im Geschmack, funktioniert beim Kochen wie Backen direkt 1:1.',
        },
        {
          name: 'Sojadrink (ungesüßt)',
          ratio: '1:1 (gleiche Menge)',
          hint: 'Ähnlicher Eiweißgehalt wie Kuhmilch, ideal für Teige und Soßen.',
        },
      ];
    }

    if (normalized === 'sahne') {
      return [
        {
          name: 'Kokosmilch',
          ratio: '1:1',
          hint: 'Macht die Soße genauso cremig und bringt eine milde, leicht süße Note mit.',
        },
        {
          name: 'Hafer-Kochcreme',
          ratio: '1:1 (gleiche Menge)',
          hint: 'Rein pflanzlich, flockt beim Köcheln in Tomaten- oder Nudelsoßen nicht aus.',
        },
        {
          name: 'Schmand oder Crème fraîche',
          ratio: '1:1 (mit etwas Kochwasser verdünnen)',
          hint: 'Macht Soßen ähnlich sämig und rundet aromatisch ab.',
        },
      ];
    }

    if (normalized === 'butter') {
      return [
        {
          name: 'Pflanzenmargarine',
          ratio: '1:1 (gleiche Menge)',
          hint: 'Direkter Ersatz zum Braten und Backen ohne Rezeptanpassung.',
        },
        {
          name: 'Neutrales Speiseöl (z. B. Rapsöl)',
          ratio: '80 ml pro 100 g Butter',
          hint: 'Ideal für Pfannkuchenteig und zum Anbraten.',
        },
      ];
    }

    if (normalized === 'feta') {
      return [
        {
          name: 'Hirtenkäse (aus Kuhmilch)',
          ratio: '1:1 (gleiche Menge)',
          hint: 'Milder im Geschmack, schmilzt und bröckelt im Ofen sehr ähnlich.',
        },
        {
          name: 'Gewürzter Tofu mit Zitronensaft & Salz',
          ratio: '1:1 (gleiche Menge)',
          hint: 'Vegane Alternative mit ähnlicher, würfelbarer Konsistenz für Ofengemüse.',
        },
      ];
    }

    if (normalized === 'knoblauch') {
      return [
        {
          name: 'Knoblauchgranulat',
          ratio: '1/4 TL pro Zehe',
          hint: 'Lässt sich direkt in Soßen, Pfannen oder Marinaden einrühren.',
        },
        {
          name: 'Bärlauch oder Frühlingszwiebel',
          ratio: '1 TL gehackt pro Zehe',
          hint: 'Bringt milde, frische Würze ohne scharfe Knoblauchnote.',
        },
      ];
    }

    return null;
  }
}
