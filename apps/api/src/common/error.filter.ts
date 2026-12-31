import { ArgumentsHost, Catch, HttpException, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Response } from 'express';
import { logFailure } from './log-failure';

/** Keeps internal details out of error responses. */
@Catch()
export class ErrorFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(ErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    if (exception instanceof HttpException) return super.catch(exception, host);

    // Errors of Express middleware, such as invalid JSON, carry a 4xx status.
    const status = (exception as { statusCode?: number })?.statusCode;
    const clientError = status >= 400 && status < 500;
    if (!clientError) {
      logFailure(this.logger, 'Unhandled error', exception);
    }

    const response = host.switchToHttp().getResponse<Response>();
    if (response.headersSent) return response.end();
    response.status(clientError ? status : 500).json({
      statusCode: clientError ? status : 500,
      message: clientError ? 'Invalid request' : 'Internal server error',
    });
  }
}
