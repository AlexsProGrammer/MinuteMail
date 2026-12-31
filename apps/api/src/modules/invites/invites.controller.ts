import { Controller, Get, Post, Delete, Body, Param, ParseUUIDPipe, Request, UseGuards } from '@nestjs/common';
import { Public } from '../../common/public.decorator';
import { MasterAdminGuard } from '../../guards/master-admin.guard';
import { TokenDto } from '../../common/token.dto';
import { InvitesService } from './invites.service';
import { CreateInviteDto } from './dto/create-invite.dto';

@Controller('invites')
export class InvitesController {
  constructor(private invitesService: InvitesService) {}

  @UseGuards(MasterAdminGuard)
  @Post()
  async createInvite(@Request() req, @Body() dto: CreateInviteDto) {
    return this.invitesService.createInvite(req.user.id, dto.email, dto.expiresInDays);
  }

  @UseGuards(MasterAdminGuard)
  @Get()
  async listInvites() {
    return this.invitesService.listInvites();
  }

  @UseGuards(MasterAdminGuard)
  @Delete(':id')
  async revokeInvite(@Param('id', ParseUUIDPipe) id: string) {
    return this.invitesService.revokeInvite(id);
  }

  // Public endpoint to validate invite token
  @Public()
  @Get('validate/:token')
  async validateToken(@Param() { token }: TokenDto) {
    return this.invitesService.validateToken(token);
  }
}
