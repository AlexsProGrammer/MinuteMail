import { Matches } from 'class-validator';

// Invite and verification tokens: 32 random bytes in hex.
const TOKEN = /^[a-f0-9]{64}$/;

export class TokenDto {
  @Matches(TOKEN, { message: 'Invalid token' })
  token: string;
}
