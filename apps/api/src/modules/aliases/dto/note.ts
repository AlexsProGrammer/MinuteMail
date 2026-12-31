import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsString, MaxLength } from 'class-validator';

export const NOTE_MAX = 60;

/** What the owner wrote down about an address. */
export const IsNote = () =>
  applyDecorators(
    Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)),
    IsString(),
    MaxLength(NOTE_MAX),
  );
