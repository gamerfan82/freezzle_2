
import 'reflect-metadata';
import { Algorithm, hash } from '@node-rs/argon2';
import { PrismaClient, UserRole, UserStatus } from '@prisma/client';
import * as readline from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { randomUUID } from 'node:crypto';

async function main() {
  const rl = readline.createInterface({ input: stdin, output: stdout });
  const prisma = new PrismaClient();

  try {
    const email = (await rl.question('Admin email: ')).trim().toLowerCase();
    const password = await rl.question('Temporary password: ');

    if (!email || !email.includes('@')) {
      throw new Error('Invalid email');
    }

    if (password.length < 8 || password.length > 128 || password === email) {
      throw new Error('Password must be 8-128 characters and different from email');
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new Error('This email already exists. No account was changed.');
    }

    const passwordHash = await hash(password, {
      algorithm: Algorithm.Argon2id,
      memoryCost: Number(process.env.ARGON2_MEMORY_KIB ?? 19456),
      timeCost: Number(process.env.ARGON2_TIME_COST ?? 2),
      parallelism: Number(process.env.ARGON2_PARALLELISM ?? 1),
    });

    const user = await prisma.user.create({
      data: {
        id: randomUUID(),
        email,
        passwordHash,
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
      },
      select: { id: true, email: true, role: true, status: true },
    });

    console.log('Admin created:', user);
  } finally {
    rl.close();
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error('Admin creation failed:', error.message);
  process.exitCode = 1;
});