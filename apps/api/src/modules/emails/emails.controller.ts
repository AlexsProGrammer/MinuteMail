import { Controller, Get, Post, HttpCode, Delete, Patch, Param, Request, ParseUUIDPipe, Body, Res, Query } from '@nestjs/common';
import { Response } from 'express';
import { pipeline } from 'stream';
import { EmailsService } from './emails.service';
import { EmailIdsDto, ListEmailsDto, MarkReadDto, SearchEmailsDto } from './dto/emails.dto';
import { AuthenticatedRequest } from '../../common/request-user';
import { contentDisposition } from '../../common/content-disposition';

/** Content of a sender must never run or open as a page under the address of the app. */
function protect(res: Response) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
  res.setHeader('Cache-Control', 'private, no-store');
}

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

  // Before "emails/:id", which would take "search" for an ID.
  @Get('emails/search')
  async search(@Request() req: AuthenticatedRequest, @Query() query: SearchEmailsDto) {
    return this.emailsService.search(req.user.id, query);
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

  /** Waits for a free place, and keeps it until the answer is sent or given up. */
  private async reading<T>(userId: string, res: Response, read: () => Promise<T>): Promise<T> {
    const release = await this.emailsService.reads.acquire(userId);
    // Already closed: there will be no event anymore.
    if (res.destroyed) release();
    else res.once('close', release);
    return read();
  }

  @Get('emails/:id/attachments/:attachmentId')
  async attachment(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Res() res: Response,
  ) {
    const { filename, content } = await this.reading(req.user.id, res, () =>
      this.emailsService.getAttachment(id, attachmentId, req.user.id),
    );
    protect(res);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', contentDisposition(filename));
    res.send(content);
  }

  @Get('emails/:id/attachments.zip')
  async attachmentZip(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const zip = await this.reading(req.user.id, res, () => this.emailsService.getAttachmentZip(id, req.user.id));
    protect(res);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', contentDisposition('attachments.zip'));
    pipeline(zip, res, () => {});
  }

  @Get('emails/:id/source')
  async source(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const content = await this.reading(req.user.id, res, () => this.emailsService.getSource(id, req.user.id));
    protect(res);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(content);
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
