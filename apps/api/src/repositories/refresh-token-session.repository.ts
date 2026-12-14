import { prisma } from '../config/database.js';
import type { PrismaClient } from '../generated/prisma/client.js';

export interface CreateRefreshTokenSessionInput {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface RefreshTokenSessionRepository {
  create(input: CreateRefreshTokenSessionInput): Promise<void>;
}

export function createRefreshTokenSessionRepository(
  client: PrismaClient = prisma,
): RefreshTokenSessionRepository {
  return {
    async create(input) {
      await client.refreshTokenSession.create({
        data: input,
        select: { id: true },
      });
    },
  };
}

export const refreshTokenSessionRepository = createRefreshTokenSessionRepository();
