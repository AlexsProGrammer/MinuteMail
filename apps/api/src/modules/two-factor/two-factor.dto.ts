import { IsByteLength, IsString } from 'class-validator';
import { MAX_PASSWORD_BYTES } from '../../common/account-rules';

export class SetupDto {
  @IsString()
  @IsByteLength(1, MAX_PASSWORD_BYTES)
  password: string;
}

export class EnableDto {
  @IsString()
  @IsByteLength(1, 64)
  code: string;
}

export class DisableDto extends SetupDto {
  @IsString()
  @IsByteLength(1, 64)
  code: string;
}
