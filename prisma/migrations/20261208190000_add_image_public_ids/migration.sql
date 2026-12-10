ALTER TABLE "User" ADD COLUMN "avatarPublicId" TEXT;

ALTER TABLE "Recipe"
    ADD COLUMN "thumbPublicId" TEXT,
    ADD COLUMN "previewPublicId" TEXT;
