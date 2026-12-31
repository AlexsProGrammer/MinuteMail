import { Controller, Get, Param } from '@nestjs/common';
import { Public } from '../../common/public.decorator';
import { LegalService } from './legal.service';

@Public()
@Controller('legal')
export class LegalController {
  constructor(private legal: LegalService) {}

  @Get(':page')
  async read(@Param('page') page: string) {
    return { markdown: await this.legal.read(page) };
  }
}
