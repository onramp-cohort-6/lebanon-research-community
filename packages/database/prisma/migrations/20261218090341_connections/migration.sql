SET lock_timeout = '5s';

-- CreateTable
CREATE TABLE "connection" (
    "id" UUID NOT NULL,
    "user_low_id" UUID NOT NULL,
    "user_high_id" UUID NOT NULL,
    "requester_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "responded_at" TIMESTAMPTZ(3),
    "withdrawn_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "connection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "connection_user_high_id_status_idx" ON "connection"("user_high_id", "status");

-- CreateIndex
CREATE INDEX "connection_requester_id_status_idx" ON "connection"("requester_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "connection_user_low_id_user_high_id_key" ON "connection"("user_low_id", "user_high_id");

-- AddForeignKey
ALTER TABLE "connection" ADD CONSTRAINT "connection_user_low_id_fkey" FOREIGN KEY ("user_low_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connection" ADD CONSTRAINT "connection_user_high_id_fkey" FOREIGN KEY ("user_high_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "connection" ADD CONSTRAINT "connection_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (AGENTS.md: appended, needs a reviewer's
-- approval). Rules from PROJECT_CONTEXT.md 4.1 and docs/schema-review.md
-- section 5 (task-11).
ALTER TABLE "connection"
  ADD CONSTRAINT "connection_status_check"
    CHECK ("status" IN ('PENDING', 'ACCEPTED', 'DECLINED')),
  -- The pair is stored sorted: this blocks connecting to yourself, and with
  -- the unique key on (user_low_id, user_high_id), requests in both directions
  ADD CONSTRAINT "connection_pair_order_check"
    CHECK ("user_low_id" < "user_high_id"),
  ADD CONSTRAINT "connection_requester_in_pair_check"
    CHECK ("requester_id" IN ("user_low_id", "user_high_id")),
  -- An answer carries its time; a waiting request has none
  ADD CONSTRAINT "connection_responded_check"
    CHECK (("status" = 'PENDING') = ("responded_at" IS NULL)),
  -- Only a declined request can be withdrawn and still kept (the 30-day wait)
  ADD CONSTRAINT "connection_withdrawn_check"
    CHECK ("withdrawn_at" IS NULL OR "status" = 'DECLINED');
