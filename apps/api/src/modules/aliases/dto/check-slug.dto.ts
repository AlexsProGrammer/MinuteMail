import { IsSlug } from './slug';

export class CheckSlugDto {
  @IsSlug()
  slug: string;
}
