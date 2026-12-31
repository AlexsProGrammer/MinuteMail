import { Injectable, ConflictException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { Prisma, User } from '@prisma/client';
import { normalizeEmail } from '../../common/account-rules';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) { }

  /**
   * Creates an account. `redeem` runs in the same transaction, for the invite that
   * allows it; it returns what else to store.
   */
  async create(
    email: string,
    pass: string,
    invite?: {
      redeem: (tx: Prisma.TransactionClient) => Promise<{ verified: boolean }>;
      used: (tx: Prisma.TransactionClient, userId: string) => Promise<unknown>;
    },
  ): Promise<User> {
    // Hashed first, so that a taken address takes as long to answer as a free one.
    const salt = await bcrypt.genSalt();
    const password = await bcrypt.hash(pass, salt);

    const insert = async (db: Prisma.TransactionClient, emailVerified?: boolean) => {
      if (await db.user.findUnique({ where: { email } })) {
        throw new ConflictException({ code: 'user_exists' });
      }
      return db.user.create({ data: { email, password, emailVerified } });
    };

    try {
      if (!invite) return await insert(this.prisma);
      return await this.prisma.$transaction(async (tx) => {
        const { verified } = await invite.redeem(tx);
        const user = await insert(tx, verified);
        await invite.used(tx, user.id);
        return user;
      });
    } catch (error) {
      // Taken by another request at the same moment.
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException({ code: 'user_exists' });
      }
      throw error;
    }
  }

  async findByEmail(email: string): Promise<User | undefined> {
    const user = await this.prisma.user.findUnique({ where: { email: normalizeEmail(email) } });
    return user || undefined;
  }

  async findById(id: string): Promise<User | undefined> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    return user || undefined;
  }

  async update(id: string, data: Partial<User>): Promise<User> {
    return this.prisma.user.update({
      where: { id },
      data,
    });
  }
}