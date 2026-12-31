import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { normalizeAddress } from '../../../common/address';

export const SLUG_MIN = 3;
export const SLUG_MAX = 20;

/** A name chosen for an address: the part before the "@". */
export const IsSlug = () =>
  applyDecorators(
    Transform(({ value }) => (typeof value === 'string' ? normalizeAddress(value) : value)),
    IsString(),
    MinLength(SLUG_MIN),
    MaxLength(SLUG_MAX),
    Matches(/^[a-z0-9._-]+$/, { message: 'Slug can only contain alphanumeric characters, dots, dashes, and underscores' }),
    Matches(/^(?!\.)(?!.*\.\.)(?!.*\.$)/, { message: 'Slug cannot start or end with a dot, or contain two dots in a row' }),
  );
