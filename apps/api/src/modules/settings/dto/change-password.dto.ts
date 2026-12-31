import { IsByteLength, IsString, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  currentPassword: string;

  @IsString()
  @MinLength(6)
  @IsByteLength(0, 72, { message: 'newPassword must not be longer than 72 bytes' })
  newPassword: string;
}
