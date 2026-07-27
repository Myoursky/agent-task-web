import { eq } from 'drizzle-orm';

import type { Database } from '@/server/db/client';
import { users } from '@/server/db/schema';

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
}

export interface CreateUser {
  email: string;
  passwordHash: string;
}

export interface UserRepository {
  create(input: CreateUser): Promise<User>;
  findByEmail(email: string): Promise<User | null>;
}

export class DuplicateUserEmailError extends Error {
  constructor() {
    super('User email already exists');
    this.name = 'DuplicateUserEmailError';
  }
}

function isUniqueViolation(error: unknown): boolean {
  let currentError = error;

  for (let depth = 0; depth < 4; depth += 1) {
    if (typeof currentError !== 'object' || currentError === null) {
      return false;
    }

    if ('code' in currentError && currentError.code === '23505') {
      return true;
    }

    if (!('cause' in currentError)) {
      return false;
    }

    currentError = currentError.cause;
  }

  return false;
}

export class DrizzleUserRepository implements UserRepository {
  constructor(private readonly database: Database) {}

  async create(input: CreateUser): Promise<User> {
    try {
      const [user] = await this.database
        .insert(users)
        .values(input)
        .returning();

      if (user === undefined) {
        throw new Error('User insert returned no row');
      }

      return user;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DuplicateUserEmailError();
      }

      throw error;
    }
  }

  async findByEmail(email: string): Promise<User | null> {
    const [user] = await this.database
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    return user ?? null;
  }
}

export class InMemoryUserRepository implements UserRepository {
  private readonly usersByEmail = new Map<string, User>();

  constructor(
    private readonly createId: () => string,
    private readonly now: () => Date,
  ) {}

  create(input: CreateUser): Promise<User> {
    if (this.usersByEmail.has(input.email)) {
      return Promise.reject(new DuplicateUserEmailError());
    }

    const user: User = {
      id: this.createId(),
      email: input.email,
      passwordHash: input.passwordHash,
      createdAt: this.now(),
    };
    this.usersByEmail.set(user.email, user);

    return Promise.resolve({ ...user, createdAt: new Date(user.createdAt) });
  }

  findByEmail(email: string): Promise<User | null> {
    const user = this.usersByEmail.get(email);

    return Promise.resolve(
      user === undefined
        ? null
        : { ...user, createdAt: new Date(user.createdAt) },
    );
  }
}
