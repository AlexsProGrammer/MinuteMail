import { Body, Controller, Delete, Get, Headers, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthenticatedRequest } from '../../common/request-user';
import { MasterAdminGuard } from '../../guards/master-admin.guard';
import { ListUsersDto, UpdateUserDto } from './admin.dto';
import { AdminService } from './admin.service';

@UseGuards(MasterAdminGuard)
@Controller('admin')
export class AdminController {
  constructor(private admin: AdminService) {}

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('users')
  listUsers(@Query() query: ListUsersDto) {
    return this.admin.listUsers(query);
  }

  @Patch('users/:id')
  updateUser(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.admin.updateUser(req.user.id, id, dto);
  }

  @HttpCode(204)
  @Delete('users/:id')
  async deleteUser(@Req() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    await this.admin.deleteUser(req.user.id, id);
  }

  @HttpCode(204)
  @Post('users/:id/end-sessions')
  async endSessions(@Param('id', ParseUUIDPipe) id: string) {
    await this.admin.endSessions(id);
  }

  @HttpCode(202)
  @Post('users/:id/reset-link')
  async sendResetLink(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    await this.admin.sendResetLink(id, acceptLanguage);
  }
}
