import { AppError } from '@/server/errors/app-error';
import {
  DuplicateUserEmailError,
  type User,
  type UserRepository,
} from '@/server/repositories/user-repository';

export interface RegisterUserCommand {
  email: string;
  password: string;
}

export interface LoginUserCommand {
  email: string;
  password: string;
}

interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(passwordHash: string, password: string): Promise<boolean>;
  invalidHash: string;
}

export class AuthService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async register(command: RegisterUserCommand): Promise<User> {
    const passwordHash = await this.passwordHasher.hash(command.password);

    try {
      return await this.userRepository.create({
        email: command.email,
        passwordHash,
      });
    } catch (error) {
      if (error instanceof DuplicateUserEmailError) {
        throw new AppError({
          code: 'EMAIL_ALREADY_REGISTERED',
          message: '该邮箱已注册',
          status: 409,
        });
      }

      throw error;
    }
  }

  async login(command: LoginUserCommand): Promise<User> {
    const user = await this.userRepository.findByEmail(command.email);
    const passwordMatches = await this.passwordHasher.verify(
      user?.passwordHash ?? this.passwordHasher.invalidHash,
      command.password,
    );

    if (user === null || !passwordMatches) {
      throw new AppError({
        code: 'INVALID_CREDENTIALS',
        message: '邮箱或密码错误',
        status: 401,
      });
    }

    return user;
  }
}
