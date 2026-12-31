import { BadRequestException } from '@nestjs/common';

/** A place in the list: the email after which the next page starts. */
export interface Position {
  receivedAt: Date;
  id: string;
}

export const encodeCursor = ({ receivedAt, id }: Position) =>
  Buffer.from(`${receivedAt.toISOString()}|${id}`).toString('base64url');

export function decodeCursor(cursor: string): Position {
  const [time, id] = Buffer.from(cursor, 'base64url').toString().split('|');
  const receivedAt = new Date(time);
  if (!id || Number.isNaN(receivedAt.getTime())) throw new BadRequestException({ code: 'invalid_cursor' });
  return { receivedAt, id };
}
