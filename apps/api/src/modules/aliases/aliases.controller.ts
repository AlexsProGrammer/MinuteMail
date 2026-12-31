import { Controller, Post, Get, Patch, Delete, Request, Body, Param, ParseUUIDPipe } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AliasesService } from './aliases.service';
import { UpdateAliasDto } from './dto/update-alias.dto';
import { PauseAliasDto } from './dto/pause-alias.dto';
import { CreateAliasDto } from './dto/create-alias.dto';
import { ExtendAliasDto } from './dto/extend-alias.dto';
import { AuthenticatedRequest } from '../../common/request-user';

@Controller('aliases')
export class AliasesController {
  constructor(private readonly aliasesService: AliasesService) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  async create(@Request() req: AuthenticatedRequest, @Body() createAliasDto: CreateAliasDto) {
    return this.aliasesService.create(req.user, createAliasDto);
  }

  @Get()
  async findAll(@Request() req: AuthenticatedRequest) {
    // Returns aliases with unread count
    return this.aliasesService.findAllWithUnreadCount(req.user.id);
  }

  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Get('check/:slug')
  // Not validated by a pipe: an invalid name is an answer, not an error.
  async checkSlug(@Param('slug') slug: string) {
    return this.aliasesService.checkSlugAvailability(slug);
  }

  @Patch(':id')
  async update(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { note }: UpdateAliasDto,
  ) {
    return this.aliasesService.setNote(id, req.user.id, note);
  }

  @Patch(':id/extend')
  async extend(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() extendDto: ExtendAliasDto,
  ) {
    return this.aliasesService.extend(id, req.user, extendDto.duration);
  }

  @Patch(':id/pause')
  async setPaused(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { paused }: PauseAliasDto,
  ) {
    return this.aliasesService.setPaused(id, req.user.id, paused);
  }

  @Get(':id/unread-count')
  async getUnreadCount(@Request() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.aliasesService.getUnreadCount(id, req.user.id);
  }

  @Get(':id')
  async findOne(@Request() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.aliasesService.getWithState(id, req.user.id);
  }

  @Delete(':id')
  async delete(@Request() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.aliasesService.delete(id, req.user.id);
  }
}
