import { Controller, Get, Post, Delete, Body, Param, ParseUUIDPipe, Request } from '@nestjs/common';
import { Public } from '../../common/public.decorator';
import { TokenDto } from '../../common/token.dto';
import { InvitesService } from './invites.service';
import { CreateInviteDto } from './dto/create-invite.dto';

@Controller('invites')
export class InvitesController {
  constructor(private invitesService: InvitesService) {}

  @Post()
  async createInvite(@Request() req, @Body() dto: CreateInviteDto) {
    return this.invitesService.createInvite(req.user.id, dto.email, dto.expiresInDays);
  }

  @Get()
  async listInvites(@Request() req) {
    return this.invitesService.listInvites(req.user.id);
  }

  @Delete(':id')
  async revokeInvite(@Request() req, @Param('id', ParseUUIDPipe) id: string) {
    return this.invitesService.revokeInvite(req.user.id, id);
  }

  // Public endpoint to validate invite token
  @Public()
  @Get('validate/:token')
  async validateToken(@Param() { token }: TokenDto) {
    return this.invitesService.validateToken(token);
  }
}
