import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { AddFromRecipeDto } from './dto/add-from-recipe.dto';
import { AddShoppingItemDto } from './dto/add-shopping-item.dto';
import { RemoveRecipeShoppingDto } from './dto/remove-recipe-shopping.dto';
import { UpdateShoppingItemDto } from './dto/update-shopping-item.dto';
import { ShoppingService } from './shopping.service';

@Controller('shopping')
export class ShoppingController {
  constructor(private readonly shoppingService: ShoppingService) {}

  @Get()
  getList() {
    return this.shoppingService.getList();
  }

  @Get('bring-export')
  @Header('Content-Type', 'text/html; charset=utf-8')
  bringExport(@Req() req: Request) {
    return this.shoppingService.buildBringExportHtml(req);
  }

  @Post('from-recipe')
  addFromRecipe(@Body() dto: AddFromRecipeDto) {
    return this.shoppingService.addFromRecipe(dto);
  }

  @Post('remove-recipe')
  @HttpCode(HttpStatus.OK)
  removeRecipe(@Body() dto: RemoveRecipeShoppingDto) {
    return this.shoppingService.removeRecipe(dto);
  }

  @Post()
  addSingle(@Body() dto: AddShoppingItemDto) {
    return this.shoppingService.addSingle(dto);
  }

  @Delete('checked')
  removeChecked() {
    return this.shoppingService.removeChecked();
  }

  @Patch(':id')
  updateItem(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateShoppingItemDto,
  ) {
    return this.shoppingService.updateItem(id, dto);
  }

  @Delete(':id')
  removeItem(@Param('id', ParseIntPipe) id: number) {
    return this.shoppingService.removeItem(id);
  }
}
