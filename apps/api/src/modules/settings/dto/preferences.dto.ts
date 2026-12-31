import { IsIn, ValidateIf } from 'class-validator';
import { LANGUAGES, Language } from '../../../common/language';

export class PreferencesDto {
  /** Null goes back to the language of the browser. */
  @ValidateIf((dto: PreferencesDto) => dto.language !== null)
  @IsIn(LANGUAGES)
  language: Language | null;
}
