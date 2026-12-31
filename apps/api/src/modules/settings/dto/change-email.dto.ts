import { IsByteLength, IsString } from 'class-validator';
import { AccountEmail, MAX_PASSWORD_BYTES } from '../../../common/account-rules';

export class ChangeEmailDto {
  @AccountEmail()
  newEmail: string;

  // The current password, which may be shorter than new ones have to be.
  @IsString()
  @IsByteLength(0, MAX_PASSWORD_BYTES)
  password: string;
}
