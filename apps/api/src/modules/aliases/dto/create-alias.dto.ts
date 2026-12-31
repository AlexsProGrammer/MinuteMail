import { IsIn, IsOptional } from 'class-validator';
import { IsNote } from './note';
import { IsSlug } from './slug';

export const CREATE_DURATIONS = ['10min', '1hour', '1day', '1week'] as const;
export type CreateDuration = (typeof CREATE_DURATIONS)[number];

export class CreateAliasDto {
  @IsOptional()
  @IsSlug()
  slug?: string;

  @IsOptional()
  @IsIn(CREATE_DURATIONS)
  duration?: CreateDuration;

  @IsOptional()
  @IsNote()
  note?: string;
}
