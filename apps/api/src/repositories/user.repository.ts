import { prisma } from '../config/database.js';
import type { PrismaClient } from '../generated/prisma/client.js';

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
}

export interface UserCredentials {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
}

export interface UserRepository {
  emailExists(email: string): Promise<boolean>;
  create(input: CreateUserInput): Promise<UserProfile>;
  findForLogin(email: string): Promise<UserCredentials | null>;
  findById(id: string): Promise<UserProfile | null>;
  updateName(id: string, name: string): Promise<UserProfile | null>;
}

export class DuplicateEmailError extends Error {
  constructor() {
    super('A user with this email address already exists.');
    this.name = 'DuplicateEmailError';
    Error.captureStackTrace(this, DuplicateEmailError);
  }
}

const userProfileSelect = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
} as const;

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2002'
  );
}

function isRecordNotFoundError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2025'
  );
}

export function createUserRepository(client: PrismaClient = prisma): UserRepository {
  return {
    async emailExists(email) {
      const user = await client.user.findUnique({
        where: { email },
        select: { id: true },
      });

      return user !== null;
    },

    async create(input) {
      try {
        return await client.user.create({
          data: input,
          select: userProfileSelect,
        });
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new DuplicateEmailError();
        }

        throw error;
      }
    },

    async findForLogin(email) {
      return client.user.findUnique({
        where: { email },
        select: {
          id: true,
          name: true,
          email: true,
          passwordHash: true,
        },
      });
    },

    async findById(id) {
      return client.user.findUnique({
        where: { id },
        select: userProfileSelect,
      });
    },

    async updateName(id, name) {
      try {
        return await client.user.update({
          where: { id },
          data: { name },
          select: userProfileSelect,
        });
      } catch (error) {
        if (isRecordNotFoundError(error)) {
          return null;
        }

        throw error;
      }
    },
  };
}

export const userRepository = createUserRepository();
