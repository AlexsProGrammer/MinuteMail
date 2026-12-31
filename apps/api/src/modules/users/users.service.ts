import { Injectable, ConflictException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { User } from '@prisma/client';
import { normalizeEmail } from '../../common/account-rules';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) { }

  async create(email: string, pass: string): Promise<User> {
    // Hashed first, so that a taken address takes as long to answer as a free one.
    const salt = await bcrypt.genSalt();
    const password = await bcrypt.hash(pass, salt);

    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new ConflictException('User already exists');
    }

    return this.prisma.user.create({
      data: {
        email,
        password,
      },
    });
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