import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { SubstitutesDto } from './dto/substitutes.dto';
import { SubstitutesService } from './substitutes.service';

@Controller('substitutes')
export class SubstitutesController {
  constructor(private readonly substitutesService: SubstitutesService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  findSubstitutes(@Body() dto: SubstitutesDto) {
    return this.substitutesService.findSubstitutes(dto);
  }
}
