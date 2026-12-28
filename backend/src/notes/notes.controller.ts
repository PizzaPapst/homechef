import {
  Body,
  Controller,
  Delete,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { NotesService } from './notes.service';
import { NoteDto } from './dto/note.dto';

@Controller('recipes/:id/notes')
export class NotesController {
  constructor(private readonly notesService: NotesService) {}

  @Post()
  create(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: NoteDto,
  ) {
    return this.notesService.createNote(id, dto.text);
  }

  @Patch(':noteId')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Param('noteId', ParseIntPipe) noteId: number,
    @Body() dto: NoteDto,
  ) {
    return this.notesService.updateNote(id, noteId, dto.text);
  }

  @Delete(':noteId')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @Param('noteId', ParseIntPipe) noteId: number,
  ) {
    return this.notesService.deleteNote(id, noteId);
  }
}
