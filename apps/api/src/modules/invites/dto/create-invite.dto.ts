import { IsOptional, IsNumber, Min, Max } from 'class-validator';
import { AccountEmail } from '../../../common/account-rules';

export class CreateInviteDto {
  @IsOptional()
  @AccountEmail()
  email?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(30)
  expiresInDays?: number;
}
