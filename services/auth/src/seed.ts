import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { UserRole } from '@reservo/contracts';
import { z } from 'zod';
import { AppModule } from './app.module.js';
import { loadConfig, type AuthConfig } from './config.js';
import { UsersService } from './users/users.service.js';

const seedPasswords = z.object({
  SEED_CLIENT_PASSWORD: z.string().min(10),
  SEED_OWNER_PASSWORD: z.string().min(10),
  SEED_OPERATOR_PASSWORD: z.string().min(10),
  SEED_SUPERADMIN_PASSWORD: z.string().min(10),
});

export const SEED_USERS: {
  email: string;
  role: UserRole;
  passwordVar: keyof z.infer<typeof seedPasswords>;
}[] = [
  { email: 'client@reservo.local', role: 'client', passwordVar: 'SEED_CLIENT_PASSWORD' },
  { email: 'owner@reservo.local', role: 'owner', passwordVar: 'SEED_OWNER_PASSWORD' },
  { email: 'operator@reservo.local', role: 'operator', passwordVar: 'SEED_OPERATOR_PASSWORD' },
  // The only way a superadmin is created.
  {
    email: 'superadmin@reservo.local',
    role: 'superadmin',
    passwordVar: 'SEED_SUPERADMIN_PASSWORD',
  },
];

/** Creates one user per role; existing users are left untouched. Returns the emails created. */
export async function seed(
  config: AuthConfig,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string[]> {
  const parsed = seedPasswords.safeParse(env);
  if (!parsed.success) {
    throw new Error(
      `invalid or missing environment variables: ${parsed.error.issues.map((i) => String(i.path[0])).join(', ')}`,
    );
  }
  const app = await NestFactory.createApplicationContext(
    AppModule.forRoot({ config, relay: false }),
    {
      logger: false,
    },
  );
  try {
    const users = app.get(UsersService);
    const created: string[] = [];
    for (const { email, role, passwordVar } of SEED_USERS) {
      const user = await users.create(email, parsed.data[passwordVar], role, 'skip');
      if (user) created.push(user.email);
    }
    return created;
  } finally {
    await app.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const created = await seed(loadConfig());
    console.log(created.length ? `seeded: ${created.join(', ')}` : 'seed users already exist');
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
