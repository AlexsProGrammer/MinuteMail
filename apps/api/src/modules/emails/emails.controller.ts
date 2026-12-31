import { Controller, Get, Delete, Patch, Param, Request, ParseUUIDPipe, Body, Res } from '@nestjs/common';
import { Response } from 'express';
import { EmailsService } from './emails.service';
import { DeleteEmailsDto, MarkReadDto } from './dto/emails.dto';
import { AuthenticatedRequest } from '../../common/request-user';

@Controller()
export class EmailsController {
  constructor(private readonly emailsService: EmailsService) {}

  @Get('aliases/:aliasId/emails')
  async findAll(@Request() req: AuthenticatedRequest, @Param('aliasId', ParseUUIDPipe) aliasId: string) {
    return this.emailsService.findAllByAlias(aliasId, req.user.id);
  }

  @Get('emails/:id')
  async findOne(@Request() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.emailsService.findOne(id, req.user.id);
  }

  @Patch('emails/:id/read')
  async markRead(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { isRead }: MarkReadDto,
  ) {
    return this.emailsService.markRead(id, req.user.id, isRead);
  }

  @Get('emails/:id/download')
  async download(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const { filename, content } = await this.emailsService.generateEmlContent(id, req.user.id);
    res.setHeader('Content-Type', 'message/rfc822');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(content);
  }

  @Delete('emails/:id')
  async delete(@Request() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.emailsService.delete(id, req.user.id);
  }

  @Delete('emails')
  async deleteMany(@Request() req: AuthenticatedRequest, @Body() { ids }: DeleteEmailsDto) {
    return this.emailsService.deleteMany(ids, req.user.id);
  }
}
