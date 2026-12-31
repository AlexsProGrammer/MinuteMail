import { AccountEmail } from '../../../common/account-rules';

export class ChangeEmailDto {
  @AccountEmail()
  newEmail: string;
}
