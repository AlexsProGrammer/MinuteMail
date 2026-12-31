import { ArgumentsHost, Catch, HttpException, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Response } from 'express';
import { codeForStatus } from './error-codes';
import { logFailure } from './log-failure';

/**
 * Answers every failed request with a code, which the client translates, and keeps
 * internal details out.
 */
@Catch()
export class ErrorFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(ErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse() as string | { code?: string; message?: unknown };
      // A body of its own without a message, such as that of the status check.
      if (typeof body === 'object' && !body.code && body.message === undefined) {
        return super.catch(exception, host);
      }
      // Texts of the framework and of its pipes are replaced by the code of the status.
      const coded = typeof body === 'object' && body.code ? body : { code: codeForStatus(status) };
      response.status(status).json({ statusCode: status, ...coded });
      return;
    }

    // Errors of Express middleware, such as invalid JSON, carry a 4xx status.
    const status = (exception as { statusCode?: number })?.statusCode;
    const clientError = status >= 400 && status < 500;
    if (!clientError) {
      logFailure(this.logger, 'Unhandled error', exception);
    }

    if (response.headersSent) return response.end();
    const answer = clientError ? status : 500;
    response.status(answer).json({ statusCode: answer, code: codeForStatus(answer) });
  }
}
