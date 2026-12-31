import { Controller, Get, Post, HttpCode, Delete, Patch, Param, Request, ParseUUIDPipe, Body, Res, Query } from '@nestjs/common';
import { Response } from 'express';
import { pipeline } from 'stream';
import { EmailsService } from './emails.service';
import { EmailIdsDto, ListEmailsDto, MarkReadDto } from './dto/emails.dto';
import { AuthenticatedRequest } from '../../common/request-user';

@Controller()
export class EmailsController {
  constructor(private readonly emailsService: EmailsService) {}

  @Get('aliases/:aliasId/emails')
  async findAll(
    @Request() req: AuthenticatedRequest,
    @Param('aliasId', ParseUUIDPipe) aliasId: string,
    @Query() query: ListEmailsDto,
  ) {
    return this.emailsService.findAllByAlias(aliasId, req.user.id, query);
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
    const { filename, content } = await this.emailsService.getEml(id, req.user.id);
    res.setHeader('Content-Type', 'message/rfc822');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(content);
  }

  @Post('emails/download')
  @HttpCode(200)
  async downloadMany(
    @Request() req: AuthenticatedRequest,
    @Body() { ids }: EmailIdsDto,
    @Res() res: Response,
  ) {
    const zip = await this.emailsService.getZip(ids, req.user.id);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="emails.zip"');
    // Also ends the reading of emails when the client goes away. An error cuts
    // the answer off, so that the file is not taken for a complete one.
    pipeline(zip, res, () => {});
  }

  @Delete('emails/:id')
  async delete(@Request() req: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.emailsService.delete(id, req.user.id);
  }

  @Delete('emails')
  async deleteMany(@Request() req: AuthenticatedRequest, @Body() { ids }: EmailIdsDto) {
    return this.emailsService.deleteMany(ids, req.user.id);
  }

  @Post('emails/restore')
  @HttpCode(200)
  async restore(@Request() req: AuthenticatedRequest, @Body() { ids }: EmailIdsDto) {
    return this.emailsService.restore(ids, req.user.id);
  }
}
