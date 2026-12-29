import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ShoppingItem } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { normalizeIngredientName } from '../common/ingredient-normalizer';
import {
  normalizeShoppingUnit,
  tryMergeAmounts,
} from '../common/shopping-aggregator';
import { AddFromRecipeDto } from './dto/add-from-recipe.dto';
import { AddShoppingItemDto } from './dto/add-shopping-item.dto';
import { RemoveRecipeShoppingDto } from './dto/remove-recipe-shopping.dto';
import { UpdateShoppingItemDto } from './dto/update-shopping-item.dto';

export const MANUAL_CONTRIBUTION_TITLE = '__manual__';
const MAX_RECENTLY_CHECKED = 8;
const MAX_NOTE_LENGTH = 40;

export interface SourceContribution {
  recipeId: number | null;
  recipeTitle: string;
  imageUrl?: string | null;
  amount: number | null;
  unit: string | null;
  note?: string | null;
}

export interface ShoppingRecipeSource {
  recipeId: number | null;
  recipeTitle: string;
  imageUrl: string | null;
}

export interface ShoppingListPayload {
  items: ShoppingItem[];
  recentlyChecked: ShoppingItem[];
  recipes: ShoppingRecipeSource[];
  lastUpdated: string;
}

export interface BringExportRequest {
  headers?: Record<string, string | string[] | undefined>;
  protocol?: string;
}

function firstHeaderValue(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string') return '';
  return raw.split(',')[0].trim();
}

function resolveRequestOrigin(req?: BringExportRequest): string {
  const rawProto = (
    firstHeaderValue(req?.headers?.['x-forwarded-proto']) ||
    (typeof req?.protocol === 'string' ? req.protocol.trim() : '') ||
    'https'
  ).toLowerCase();
  const proto = rawProto === 'http' || rawProto === 'https' ? rawProto : 'https';

  const rawHost =
    firstHeaderValue(req?.headers?.['x-forwarded-host']) ||
    firstHeaderValue(req?.headers?.['host']) ||
    'localhost:8080';

  try {
    return new URL(`${proto}://${rawHost}`).origin;
  } catch {
    return 'https://localhost:8080';
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatAmountForNote(amount: number): string {
  const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
  if (Number.isInteger(rounded)) {
    return String(rounded);
  }
  return rounded.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
}

export function formatNeededNote(
  amount: number | null | undefined,
  unit: string | null | undefined,
): string | null {
  const hasAmount = amount != null && Number.isFinite(amount);
  const cleanUnit = unit ? unit.trim() : '';
  if (!hasAmount && !cleanUnit) return null;

  const parts: string[] = [];
  if (hasAmount) parts.push(formatAmountForNote(amount as number));
  if (cleanUnit) parts.push(cleanUnit);
  return `Benötigt: ${parts.join(' ')}`.slice(0, MAX_NOTE_LENGTH);
}

@Injectable()
export class ShoppingService {
  constructor(private readonly prisma: PrismaService) {}

  async getList(): Promise<ShoppingListPayload> {
    const [items, recentlyChecked] = await Promise.all([
      this.prisma.shoppingItem.findMany({
        where: { checked: false },
        orderBy: [{ id: 'asc' }],
      }),
      this.prisma.shoppingItem.findMany({
        where: { checked: true },
        orderBy: [{ checkedAt: 'desc' }, { id: 'desc' }],
        take: MAX_RECENTLY_CHECKED,
      }),
    ]);

    const recipes = await this.buildActiveRecipeSources(items);

    const latestMs = [...items, ...recentlyChecked].reduce((max, item) => {
      const t = item.updatedAt.getTime();
      return t > max ? t : max;
    }, 0);

    return {
      items,
      recentlyChecked,
      recipes,
      lastUpdated:
        latestMs > 0
          ? new Date(latestMs).toISOString()
          : new Date().toISOString(),
    };
  }

  async addFromRecipe(dto: AddFromRecipeDto) {
    const recipeTitle = dto.recipeTitle.trim();
    const recipeId = dto.recipeId ?? null;
    let imageUrl = dto.imageUrl?.trim() || null;

    if (!imageUrl) {
      const matchedRecipe =
        recipeId != null
          ? await this.prisma.recipe.findUnique({
              where: { id: recipeId },
              select: { imageUrl: true },
            })
          : await this.prisma.recipe.findFirst({
              where: { title: recipeTitle },
              select: { imageUrl: true },
            });
      imageUrl = matchedRecipe?.imageUrl ?? null;
    }

    let addedCount = 0;
    let mergedCount = 0;

    for (const input of dto.items) {
      const name = input.name.trim();
      if (!name) continue;

      const normalizedName = (
        input.normalizedName?.trim() || normalizeIngredientName(name)
      ).toLowerCase();
      const incomingUnit = normalizeShoppingUnit(input.unit);
      const incomingAmount =
        input.amount != null && Number.isFinite(input.amount)
          ? input.amount
          : null;
      const fallbackNote = input.note?.trim().slice(0, MAX_NOTE_LENGTH) || null;

      await this.prisma.shoppingItem.deleteMany({
        where: { checked: true, normalizedName },
      });

      const result = await this.upsertSingleItem({
        name,
        normalizedName,
        amount: incomingAmount,
        unit: incomingUnit,
        recipeId,
        recipeTitle,
        imageUrl,
        fallbackNote,
      });

      if (result.merged) {
        mergedCount++;
      } else {
        addedCount++;
      }
    }

    const payload = await this.getList();
    return { addedCount, mergedCount, ...payload };
  }

  async addSingle(dto: AddShoppingItemDto) {
    const name = dto.name.trim();
    const normalizedName = normalizeIngredientName(name).toLowerCase();
    const unit = normalizeShoppingUnit(dto.unit);
    const amount =
      dto.amount != null && Number.isFinite(dto.amount) ? dto.amount : null;
    const customNote =
      dto.note !== undefined
        ? dto.note?.trim().slice(0, MAX_NOTE_LENGTH) || null
        : undefined;

    await this.prisma.shoppingItem.deleteMany({
      where: { checked: true, normalizedName },
    });

    const { item } = await this.upsertSingleItem({
      name,
      normalizedName,
      amount,
      unit,
      recipeId: null,
      recipeTitle: MANUAL_CONTRIBUTION_TITLE,
      imageUrl: null,
      customNote,
    });

    const payload = await this.getList();
    return { item, ...payload };
  }

  async updateItem(id: number, dto: UpdateShoppingItemDto) {
    const existing = await this.prisma.shoppingItem.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Einkaufsartikel ${id} wurde nicht gefunden.`);
    }

    const nextName = dto.name !== undefined ? dto.name.trim() : existing.name;
    const nextNormalized =
      dto.name !== undefined
        ? normalizeIngredientName(nextName).toLowerCase()
        : existing.normalizedName;
    const nextAmount = dto.amount !== undefined ? dto.amount : existing.amount;
    const nextUnit =
      dto.unit !== undefined
        ? normalizeShoppingUnit(dto.unit)
        : existing.unit;

    let nextNote = existing.note;
    let nextNoteIsCustom = existing.noteIsCustom;

    if (dto.note !== undefined) {
      const trimmed =
        dto.note === null ? '' : dto.note.trim().slice(0, MAX_NOTE_LENGTH);
      nextNote = trimmed || null;
      nextNoteIsCustom = Boolean(trimmed);
    } else if (
      (dto.amount !== undefined || dto.unit !== undefined) &&
      !existing.noteIsCustom
    ) {
      nextNote = formatNeededNote(nextAmount, nextUnit);
      nextNoteIsCustom = false;
    }

    let nextChecked = existing.checked;
    let nextCheckedAt = existing.checkedAt;
    if (dto.checked === true) {
      nextChecked = true;
      nextCheckedAt = new Date();
    } else if (dto.checked === false) {
      nextChecked = false;
      nextCheckedAt = null;
    }

    const updated = await this.prisma.shoppingItem.update({
      where: { id },
      data: {
        checked: nextChecked,
        checkedAt: nextCheckedAt,
        amount: nextAmount,
        unit: nextUnit,
        name: nextName,
        normalizedName: nextNormalized,
        note: nextNote,
        noteIsCustom: nextNoteIsCustom,
      },
    });

    if (dto.checked === true) {
      const toPrune = await this.prisma.shoppingItem.findMany({
        where: { checked: true },
        orderBy: [{ checkedAt: 'desc' }, { id: 'desc' }],
        skip: MAX_RECENTLY_CHECKED,
        select: { id: true },
      });
      if (toPrune.length > 0) {
        await this.prisma.shoppingItem.deleteMany({
          where: { id: { in: toPrune.map((row) => row.id) } },
        });
      }
    }

    const payload = await this.getList();
    return { item: updated, ...payload };
  }

  async removeRecipe(dto: RemoveRecipeShoppingDto) {
    const recipeTitle = dto.recipeTitle.trim();
    const recipeId = dto.recipeId ?? null;

    const openItems = await this.prisma.shoppingItem.findMany({
      where: { checked: false },
      orderBy: { id: 'asc' },
    });

    await this.prisma.$transaction(async (tx) => {
      for (const item of openItems) {
        const contributions = this.parseContributions(item.sourceContributions);

        if (contributions.length === 0) {
          if (!item.sourceRecipeTitles.includes(recipeTitle)) {
            continue;
          }
          const nextTitles = item.sourceRecipeTitles.filter(
            (t) => t !== recipeTitle,
          );
          if (nextTitles.length === 0) {
            await tx.shoppingItem.delete({ where: { id: item.id } });
          } else {
            await tx.shoppingItem.update({
              where: { id: item.id },
              data: { sourceRecipeTitles: nextTitles },
            });
          }
          continue;
        }

        const remaining = contributions.filter((c) => {
          if (c.recipeTitle === MANUAL_CONTRIBUTION_TITLE) return true;
          if (recipeId != null && c.recipeId === recipeId) return false;
          if (c.recipeTitle === recipeTitle) return false;
          return true;
        });

        if (remaining.length === contributions.length) {
          continue;
        }

        if (remaining.length === 0) {
          await tx.shoppingItem.delete({ where: { id: item.id } });
          continue;
        }

        let accAmount: number | null = remaining[0].amount ?? null;
        let accUnit: string | null = normalizeShoppingUnit(remaining[0].unit);

        for (let i = 1; i < remaining.length; i++) {
          const merged = tryMergeAmounts(
            accAmount,
            accUnit,
            remaining[i].amount ?? null,
            remaining[i].unit,
          );
          if (merged.compatible) {
            accAmount = merged.amount;
            accUnit = merged.unit;
          }
        }

        const nextTitles = this.extractRecipeTitles(remaining);
        const updateData: Prisma.ShoppingItemUpdateInput = {
          amount: accAmount,
          unit: accUnit,
          sourceRecipeTitles: nextTitles,
          sourceContributions: remaining as unknown as Prisma.InputJsonValue,
        };

        if (!item.noteIsCustom) {
          updateData.note =
            formatNeededNote(accAmount, accUnit) ??
            remaining.find((c) => c.note)?.note ??
            null;
        }

        await tx.shoppingItem.update({
          where: { id: item.id },
          data: updateData,
        });
      }
    });

    return this.getList();
  }

  async removeChecked() {
    const res = await this.prisma.shoppingItem.deleteMany({
      where: { checked: true },
    });
    const payload = await this.getList();
    return { deletedCount: res.count, ...payload };
  }

  async removeItem(id: number) {
    const existing = await this.prisma.shoppingItem.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Einkaufsartikel ${id} wurde nicht gefunden.`);
    }
    await this.prisma.shoppingItem.delete({ where: { id } });
    const payload = await this.getList();
    return { deleted: true, id, ...payload };
  }

  async buildBringExportHtml(req?: BringExportRequest): Promise<string> {
    const origin = resolveRequestOrigin(req);
    const openItems = await this.prisma.shoppingItem.findMany({
      where: { checked: false },
      orderBy: [{ id: 'asc' }],
    });
    const recipes = await this.buildActiveRecipeSources(openItems);

    const recipeIngredient = openItems.map((item) => {
      const parts: string[] = [];
      if (item.amount != null && Number.isFinite(item.amount)) {
        parts.push(String(item.amount));
      }
      if (item.unit && item.unit.trim().length > 0) {
        parts.push(item.unit.trim());
      }
      parts.push(item.name.trim());
      return parts.join(' ').trim();
    });

    const recipeName =
      recipes.length === 1 && recipes[0].recipeTitle
        ? recipes[0].recipeTitle
        : 'Rezeptbuch Einkaufsliste';

    let imageUrl = `${origin}/icons/icon-512.png`;
    if (recipes.length === 1 && recipes[0].imageUrl) {
      try {
        const resolved = new URL(recipes[0].imageUrl, origin);
        if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
          imageUrl = resolved.toString();
        }
      } catch {
        imageUrl = `${origin}/icons/icon-512.png`;
      }
    }

    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Recipe',
      name: recipeName,
      author: {
        '@type': 'Organization',
        name: 'Rezeptbuch',
      },
      image: imageUrl,
      recipeYield: '1',
      recipeIngredient,
      recipeInstructions: [
        {
          '@type': 'HowToStep',
          text: 'Zutaten laut Einkaufsliste einkaufen.',
        },
      ],
    };

    const serializedJsonLd = JSON.stringify(jsonLd).replace(/</g, '\\u003c');
    const escapedTitle = escapeHtml(recipeName);

    const listItemsHtml =
      recipeIngredient.length > 0
        ? recipeIngredient
            .map((line) => `      <li>${escapeHtml(line)}</li>`)
            .join('\n')
        : '      <li>Keine offenen Artikel</li>';

    return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapedTitle}</title>
  <script type="application/ld+json">${serializedJsonLd}</script>
</head>
<body>
  <main>
    <h1>${escapedTitle}</h1>
    <ul>
${listItemsHtml}
    </ul>
  </main>
</body>
</html>
`;
  }

  private async upsertSingleItem(params: {
    name: string;
    normalizedName: string;
    amount: number | null;
    unit: string | null;
    recipeId: number | null;
    recipeTitle: string;
    imageUrl: string | null;
    customNote?: string | null;
    fallbackNote?: string | null;
  }): Promise<{ item: ShoppingItem; merged: boolean }> {
    const openCandidates = await this.prisma.shoppingItem.findMany({
      where: {
        checked: false,
        normalizedName: params.normalizedName,
      },
      orderBy: { id: 'asc' },
    });

    for (const candidate of openCandidates) {
      const mergeResult = tryMergeAmounts(
        candidate.amount,
        candidate.unit,
        params.amount,
        params.unit,
      );

      if (mergeResult.compatible) {
        const existingContribs = this.parseContributions(
          candidate.sourceContributions,
        );
        const nextContribs = [...existingContribs];

        const existingIndex = nextContribs.findIndex((c) => {
          if (params.recipeTitle === MANUAL_CONTRIBUTION_TITLE) {
            return c.recipeTitle === MANUAL_CONTRIBUTION_TITLE;
          }
          if (c.recipeTitle === MANUAL_CONTRIBUTION_TITLE) return false;
          if (params.recipeId != null) {
            return (
              c.recipeId === params.recipeId ||
              (c.recipeId == null && c.recipeTitle === params.recipeTitle)
            );
          }
          return c.recipeTitle === params.recipeTitle;
        });

        if (existingIndex >= 0) {
          const prev = nextContribs[existingIndex];
          const contribMerge = tryMergeAmounts(
            prev.amount,
            prev.unit,
            params.amount,
            params.unit,
          );
          if (contribMerge.compatible) {
            nextContribs[existingIndex] = {
              ...prev,
              recipeId: params.recipeId ?? prev.recipeId,
              imageUrl: params.imageUrl ?? prev.imageUrl ?? null,
              amount: contribMerge.amount,
              unit: contribMerge.unit,
              note: prev.note ?? params.fallbackNote ?? null,
            };
          } else {
            nextContribs.push({
              recipeId: params.recipeId,
              recipeTitle: params.recipeTitle,
              imageUrl: params.imageUrl,
              amount: params.amount,
              unit: params.unit,
              ...(params.fallbackNote ? { note: params.fallbackNote } : {}),
            });
          }
        } else {
          nextContribs.push({
            recipeId: params.recipeId,
            recipeTitle: params.recipeTitle,
            imageUrl: params.imageUrl,
            amount: params.amount,
            unit: params.unit,
            ...(params.fallbackNote ? { note: params.fallbackNote } : {}),
          });
        }

        const nextTitles = this.extractRecipeTitles(nextContribs);

        let nextNote = candidate.note;
        let nextNoteIsCustom = candidate.noteIsCustom;
        if (params.customNote) {
          nextNote = params.customNote;
          nextNoteIsCustom = true;
        } else if (!candidate.noteIsCustom) {
          nextNote =
            formatNeededNote(mergeResult.amount, mergeResult.unit) ??
            params.fallbackNote ??
            candidate.note ??
            null;
          nextNoteIsCustom = false;
        }

        const updated = await this.prisma.shoppingItem.update({
          where: { id: candidate.id },
          data: {
            amount: mergeResult.amount,
            unit: mergeResult.unit,
            note: nextNote,
            noteIsCustom: nextNoteIsCustom,
            sourceRecipeTitles: nextTitles,
            sourceContributions: nextContribs as unknown as Prisma.InputJsonValue,
          },
        });
        return { item: updated, merged: true };
      }
    }

    const contributions: SourceContribution[] = [
      {
        recipeId: params.recipeId,
        recipeTitle: params.recipeTitle,
        imageUrl: params.imageUrl,
        amount: params.amount,
        unit: params.unit,
        ...(params.fallbackNote ? { note: params.fallbackNote } : {}),
      },
    ];
    const sourceRecipeTitles = this.extractRecipeTitles(contributions);
    const hasCustomNote = Boolean(params.customNote);
    const note = hasCustomNote
      ? (params.customNote ?? null)
      : (formatNeededNote(params.amount, params.unit) ??
        params.fallbackNote ??
        null);

    const created = await this.prisma.shoppingItem.create({
      data: {
        name: params.name,
        normalizedName: params.normalizedName,
        amount: params.amount,
        unit: params.unit,
        note,
        noteIsCustom: hasCustomNote,
        checked: false,
        checkedAt: null,
        sourceRecipeTitles,
        sourceContributions: contributions as unknown as Prisma.InputJsonValue,
      },
    });
    return { item: created, merged: false };
  }

  private parseContributions(raw: Prisma.JsonValue | null | undefined): SourceContribution[] {
    if (!Array.isArray(raw)) return [];
    const parsed: SourceContribution[] = [];
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const obj = entry as Record<string, unknown>;
      const recipeTitle =
        typeof obj.recipeTitle === 'string' ? obj.recipeTitle.trim() : '';
      if (!recipeTitle) continue;
      parsed.push({
        recipeId:
          typeof obj.recipeId === 'number' && Number.isFinite(obj.recipeId)
            ? obj.recipeId
            : null,
        recipeTitle,
        imageUrl: typeof obj.imageUrl === 'string' ? obj.imageUrl : null,
        amount:
          typeof obj.amount === 'number' && Number.isFinite(obj.amount)
            ? obj.amount
            : null,
        unit: typeof obj.unit === 'string' ? obj.unit : null,
        note: typeof obj.note === 'string' ? obj.note : null,
      });
    }
    return parsed;
  }

  private extractRecipeTitles(contributions: SourceContribution[]): string[] {
    const seen = new Set<string>();
    const titles: string[] = [];
    for (const c of contributions) {
      if (!c.recipeTitle || c.recipeTitle === MANUAL_CONTRIBUTION_TITLE) {
        continue;
      }
      if (seen.has(c.recipeTitle)) continue;
      seen.add(c.recipeTitle);
      titles.push(c.recipeTitle);
    }
    return titles;
  }

  private async buildActiveRecipeSources(
    openItems: ShoppingItem[],
  ): Promise<ShoppingRecipeSource[]> {
    const map = new Map<string, ShoppingRecipeSource>();

    for (const item of openItems) {
      const contribs = this.parseContributions(item.sourceContributions);
      if (contribs.length > 0) {
        for (const c of contribs) {
          if (!c.recipeTitle || c.recipeTitle === MANUAL_CONTRIBUTION_TITLE) {
            continue;
          }
          const key =
            c.recipeId != null
              ? `id:${c.recipeId}`
              : `title:${c.recipeTitle}`;
          const existing = map.get(key);
          if (!existing) {
            map.set(key, {
              recipeId: c.recipeId ?? null,
              recipeTitle: c.recipeTitle,
              imageUrl: c.imageUrl ?? null,
            });
          } else if (!existing.imageUrl && c.imageUrl) {
            existing.imageUrl = c.imageUrl;
          }
        }
      } else {
        for (const title of item.sourceRecipeTitles ?? []) {
          if (!title || title === MANUAL_CONTRIBUTION_TITLE) continue;
          const key = `title:${title}`;
          if (!map.has(key)) {
            map.set(key, {
              recipeId: null,
              recipeTitle: title,
              imageUrl: null,
            });
          }
        }
      }
    }

    const sources = Array.from(map.values());
    const needsLookup = sources.filter(
      (s) => !s.imageUrl || s.recipeId == null,
    );
    if (needsLookup.length > 0) {
      const ids = needsLookup
        .map((s) => s.recipeId)
        .filter((id): id is number => id != null);
      const titles = needsLookup.map((s) => s.recipeTitle);

      const orConditions: Prisma.RecipeWhereInput[] = [];
      if (ids.length > 0) orConditions.push({ id: { in: ids } });
      if (titles.length > 0) orConditions.push({ title: { in: titles } });

      if (orConditions.length > 0) {
        const dbRecipes = await this.prisma.recipe.findMany({
          where: { OR: orConditions },
          select: { id: true, title: true, imageUrl: true },
        });
        for (const src of sources) {
          const match =
            (src.recipeId != null
              ? dbRecipes.find((r) => r.id === src.recipeId)
              : undefined) ??
            dbRecipes.find((r) => r.title === src.recipeTitle);
          if (match) {
            if (src.recipeId == null) src.recipeId = match.id;
            if (!src.imageUrl) src.imageUrl = match.imageUrl ?? null;
          }
        }
      }
    }

    return sources;
  }
}
