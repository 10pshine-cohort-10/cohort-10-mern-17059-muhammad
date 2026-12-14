import { prisma } from '../config/database.js';
import type { PrismaClient } from '../generated/prisma/client.js';

export interface CreateRefreshTokenSessionInput {
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface RotateRefreshTokenInput {
  tokenHash: string;
  replacementTokenHash: string;
  replacementExpiresAt: Date;
}

export type RefreshTokenRotationOutcome =
  | { status: 'rotated'; userId: string; familyId: string }
  | { status: 'invalid' }
  | { status: 'reused' };

export interface RefreshTokenSessionRepository {
  create(input: CreateRefreshTokenSessionInput): Promise<void>;
  rotate(input: RotateRefreshTokenInput): Promise<RefreshTokenRotationOutcome>;
  revokeFamilyByTokenHash(tokenHash: string): Promise<void>;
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

    async rotate(input) {
      const now = new Date();

      return client.$transaction(async (transaction) => {
        const presented = await transaction.refreshTokenSession.findUnique({
          where: { tokenHash: input.tokenHash },
          select: {
            id: true,
            userId: true,
            familyId: true,
            expiresAt: true,
            revokedAt: true,
          },
        });

        if (presented === null) {
          return { status: 'invalid' };
        }

        // Serialize every rotation and revocation within this token family.
        // Without this lock, two concurrent refreshes of the same token could
        // both rotate it, or a reuse revocation could race a replacement insert.
        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${presented.familyId}))`;

        const current = await transaction.refreshTokenSession.findUnique({
          where: { id: presented.id },
          select: {
            id: true,
            userId: true,
            familyId: true,
            expiresAt: true,
            revokedAt: true,
          },
        });

        if (current === null) {
          return { status: 'invalid' };
        }

        if (current.revokedAt !== null) {
          // A rotated or revoked token was presented again. Revoke every active
          // token in the family so neither the legitimate holder nor an attacker
          // can continue refreshing with a sibling token.
          await transaction.refreshTokenSession.updateMany({
            where: { familyId: current.familyId, revokedAt: null },
            data: { revokedAt: now },
          });

          return { status: 'reused' };
        }

        if (current.expiresAt.getTime() <= now.getTime()) {
          return { status: 'invalid' };
        }

        const revoked = await transaction.refreshTokenSession.updateMany({
          where: {
            id: current.id,
            revokedAt: null,
            expiresAt: { gt: now },
          },
          data: { revokedAt: now },
        });

        if (revoked.count !== 1) {
          await transaction.refreshTokenSession.updateMany({
            where: { familyId: current.familyId, revokedAt: null },
            data: { revokedAt: now },
          });

          return { status: 'reused' };
        }

        await transaction.refreshTokenSession.create({
          data: {
            userId: current.userId,
            familyId: current.familyId,
            tokenHash: input.replacementTokenHash,
            expiresAt: input.replacementExpiresAt,
          },
          select: { id: true },
        });

        return {
          status: 'rotated',
          userId: current.userId,
          familyId: current.familyId,
        };
      });
    },

    async revokeFamilyByTokenHash(tokenHash) {
      await client.$transaction(async (transaction) => {
        const presented = await transaction.refreshTokenSession.findUnique({
          where: { tokenHash },
          select: { familyId: true },
        });

        if (presented === null) {
          return;
        }

        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${presented.familyId}))`;

        await transaction.refreshTokenSession.updateMany({
          where: { familyId: presented.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      });
    },
  };
}

export const refreshTokenSessionRepository = createRefreshTokenSessionRepository();
