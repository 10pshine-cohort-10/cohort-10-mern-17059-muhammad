-- Add a token-family identifier so a refresh-token lineage can be revoked as a unit.
-- Existing sessions become their own single-token family.
ALTER TABLE "RefreshTokenSession" ADD COLUMN "familyId" UUID;

UPDATE "RefreshTokenSession"
SET "familyId" = "id"
WHERE "familyId" IS NULL;

ALTER TABLE "RefreshTokenSession" ALTER COLUMN "familyId" SET NOT NULL;

CREATE INDEX "RefreshTokenSession_familyId_idx" ON "RefreshTokenSession"("familyId");
