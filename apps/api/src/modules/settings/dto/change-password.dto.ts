import { IsString } from 'class-validator';
import { NewPassword } from '../../../common/account-rules';

export class ChangePasswordDto {
  @IsString()
  currentPassword: string;

  @NewPassword()
  newPassword: string;
}
