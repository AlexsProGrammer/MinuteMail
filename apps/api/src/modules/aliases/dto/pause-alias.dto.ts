import { IsBoolean } from 'class-validator';

export class PauseAliasDto {
  @IsBoolean()
  paused: boolean;
}
