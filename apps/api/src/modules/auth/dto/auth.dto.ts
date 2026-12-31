import { IsByteLength, IsOptional, IsString, Matches } from 'class-validator';
import { AccountEmail, MAX_PASSWORD_BYTES, NewPassword } from '../../../common/account-rules';

const MAX_PASSWORD = { message: `password must not be longer than ${MAX_PASSWORD_BYTES} bytes` };

export class AuthDto {
  @AccountEmail()
  email: string;

  @NewPassword()
  password: string;
}

export class LoginDto {
  @IsString()
  email: string;

  @IsString()
  @IsByteLength(0, MAX_PASSWORD_BYTES, MAX_PASSWORD)
  password: string;
}

export class RegisterQueryDto {
  @IsOptional()
  @Matches(/^[a-f0-9]{64}$/, { message: 'Invalid invite token' })
  invite?: string;
}
