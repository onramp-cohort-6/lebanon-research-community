-- AlterTable
ALTER TABLE "user_account" ADD COLUMN     "avatar_file_id" UUID;

-- CreateTable
CREATE TABLE "stored_file" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "purpose" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "object_key" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "original_name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "uploaded_at" TIMESTAMPTZ(3),

    CONSTRAINT "stored_file_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "stored_file_object_key_key" ON "stored_file"("object_key");

-- CreateIndex
CREATE INDEX "stored_file_owner_id_idx" ON "stored_file"("owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_account_avatar_file_id_key" ON "user_account"("avatar_file_id");

-- AddForeignKey
ALTER TABLE "user_account" ADD CONSTRAINT "user_account_avatar_file_id_fkey" FOREIGN KEY ("avatar_file_id") REFERENCES "stored_file"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stored_file" ADD CONSTRAINT "stored_file_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Raw SQL that Prisma cannot express (docs/DATABASE_DESIGN.md §10, §11).
-- Appended to the generated migration; needs a reviewer's approval in the PR.
-- ---------------------------------------------------------------------------

ALTER TABLE "stored_file"
  ADD CONSTRAINT "stored_file_purpose_check"
    CHECK ("purpose" IN ('AVATAR', 'POST_ATTACHMENT', 'PAPER_PDF')),
  ADD CONSTRAINT "stored_file_status_check" CHECK ("status" IN ('PENDING', 'READY')),
  ADD CONSTRAINT "stored_file_size_check" CHECK ("size_bytes" > 0),
  ADD CONSTRAINT "stored_file_ready_check" CHECK (("status" = 'READY') = ("uploaded_at" IS NOT NULL));

-- The cleanup job deletes uploads never completed; READY rows are not indexed
CREATE INDEX "stored_file_pending_created_at_idx"
  ON "stored_file" ("created_at") WHERE "status" = 'PENDING';
