import { IsByteLength, IsOptional, IsString, Matches } from 'class-validator';
import { TokenDto } from '../../../common/token.dto';
import { AccountEmail, MAX_PASSWORD_BYTES, NewPassword } from '../../../common/account-rules';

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
  @IsByteLength(0, MAX_PASSWORD_BYTES)
  password: string;
}

export class ForgotPasswordDto {
  @AccountEmail()
  email: string;
}

export class ResetPasswordDto extends TokenDto {
  @NewPassword()
  password: string;
}

export class RegisterQueryDto {
  @IsOptional()
  @Matches(/^[a-f0-9]{64}$/)
  invite?: string;
}

export class CodeDto {
  // Six digits of an authenticator app, or a recovery code.
  @IsString()
  @IsByteLength(1, 64)
  code: string;
}
