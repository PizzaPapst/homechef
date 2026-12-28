import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class NotesService {
  constructor(private readonly prisma: PrismaService) {}

  async createNote(recipeId: number, text: string) {
    const trimmed = text.trim();
    if (!trimmed) {
      throw new BadRequestException('Notiztext darf nicht leer sein.');
    }

    const recipe = await this.prisma.recipe.findUnique({
      where: { id: recipeId },
      select: { id: true },
    });
    if (!recipe) {
      throw new NotFoundException(`Rezept mit ID ${recipeId} wurde nicht gefunden.`);
    }

    return this.prisma.recipeNote.create({
      data: {
        recipeId,
        text: trimmed,
      },
    });
  }

  async updateNote(recipeId: number, noteId: number, text: string) {
    const trimmed = text.trim();
    if (!trimmed) {
      throw new BadRequestException('Notiztext darf nicht leer sein.');
    }

    const note = await this.prisma.recipeNote.findUnique({
      where: { id: noteId },
    });
    if (!note || note.recipeId !== recipeId) {
      throw new NotFoundException(
        `Notiz ${noteId} für Rezept ${recipeId} wurde nicht gefunden.`,
      );
    }

    return this.prisma.recipeNote.update({
      where: { id: noteId },
      data: { text: trimmed },
    });
  }

  async deleteNote(recipeId: number, noteId: number) {
    const note = await this.prisma.recipeNote.findUnique({
      where: { id: noteId },
    });
    if (!note || note.recipeId !== recipeId) {
      throw new NotFoundException(
        `Notiz ${noteId} für Rezept ${recipeId} wurde nicht gefunden.`,
      );
    }

    await this.prisma.recipeNote.delete({
      where: { id: noteId },
    });

    return { deleted: true, id: noteId };
  }
}
