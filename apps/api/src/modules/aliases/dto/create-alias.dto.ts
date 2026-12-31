import { IsOptional } from 'class-validator';
import { IsSlug } from './slug';

export class CreateAliasDto {
  @IsOptional()
  @IsSlug()
  slug?: string;
}
