import { IsNote } from './note';

export class UpdateAliasDto {
  /** Empty removes it. */
  @IsNote()
  note: string;
}
