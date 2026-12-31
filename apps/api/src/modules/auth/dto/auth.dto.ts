import { IsByteLength, IsEmail, IsNotEmpty, IsOptional, IsString, Matches, MinLength } from 'class-validator';

// bcrypt ignores everything after 72 bytes.
const MAX_PASSWORD = { message: 'password must not be longer than 72 bytes' };

export class AuthDto {
  @IsEmail()
  email: string;

  @IsNotEmpty()
  @MinLength(6)
  @IsByteLength(0, 72, MAX_PASSWORD)
  password: string;
}

export class LoginDto {
  @IsString()
  email: string;

  @IsString()
  @IsByteLength(0, 72, MAX_PASSWORD)
  password: string;
}

export class RegisterQueryDto {
  @IsOptional()
  @Matches(/^[a-f0-9]{64}$/, { message: 'Invalid invite token' })
  invite?: string;
}
