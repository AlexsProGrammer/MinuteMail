import { applyDecorators, BadRequestException } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsByteLength, IsEmail, IsString, MinLength } from 'class-validator';

export const MIN_PASSWORD_LENGTH = 10;
// bcrypt ignores everything after 72 bytes.
export const MAX_PASSWORD_BYTES = 72;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** An account address. It is stored and compared in lower case. */
export const AccountEmail = () =>
  applyDecorators(
    Transform(({ value }) => (typeof value === 'string' ? normalizeEmail(value) : value)),
    IsEmail(),
  );

/** A password that is being set. Logging in accepts shorter ones of earlier versions. */
export const NewPassword = () =>
  applyDecorators(
    IsString(),
    MinLength(MIN_PASSWORD_LENGTH),
    IsByteLength(0, MAX_PASSWORD_BYTES, {
      message: ({ property }) => `${property} must not be longer than ${MAX_PASSWORD_BYTES} bytes`,
    }),
  );

/** Whether the address belongs to this service, where it would be disposable. */
export const isOwnAddress = (email: string, domain: string | undefined) =>
  !!domain && normalizeEmail(email).endsWith(`@${domain.toLowerCase()}`);

export function assertNotOwnAddress(email: string, domain: string | undefined) {
  if (isOwnAddress(email, domain)) {
    throw new BadRequestException('A temporary address of this service cannot be used for an account');
  }
}
