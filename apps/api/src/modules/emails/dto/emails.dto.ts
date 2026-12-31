import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
// Postgres cannot take a zero byte.
const NO_ZERO_BYTE = /^[^\0]*$/;

class PageDto {
  @IsOptional()
  @IsIn(['true', 'false'])
  unread?: 'true' | 'false';

  @IsOptional()
  @IsIn(['true', 'false'])
  hasAttachments?: 'true' | 'false';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 50;
}

export class ListEmailsDto extends PageDto {
  /** Text to find in the sender, the subject or the text. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  @Matches(NO_ZERO_BYTE)
  q?: string;
}

/** A search across all addresses: there has to be something to look for. */
export class SearchEmailsDto extends PageDto {
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @Matches(NO_ZERO_BYTE)
  q: string;
}

export class EmailIdsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID(undefined, { each: true })
  ids: string[];
}

export class MarkReadDto {
  @IsBoolean()
  isRead: boolean;
}
