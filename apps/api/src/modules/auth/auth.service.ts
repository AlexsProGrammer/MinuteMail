import { Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { UsersService } from '../users/users.service';

@Injectable()
export class AuthService {
  // Compared for unknown addresses, so that the answer takes the same time.
  private readonly dummyHash = bcrypt.hash(randomBytes(32).toString('hex'), 10);

  constructor(private usersService: UsersService) {}

  /** The user with this password. Every failure gives the same answer. */
  async validateUser(email: string, password: string) {
    const user = await this.usersService.findByEmail(email);
    const matches = await bcrypt.compare(password, user?.password ?? (await this.dummyHash));
    if (!user || !matches || !user.isActive) {
      throw new UnauthorizedException('Email or password is incorrect');
    }
    const { id, isMasterAdmin, emailVerified } = user;
    return { id, email: user.email, isMasterAdmin, emailVerified };
  }
}
