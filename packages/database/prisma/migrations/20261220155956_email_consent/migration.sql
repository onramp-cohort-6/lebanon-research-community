SET lock_timeout = '5s';

-- CreateTable
CREATE TABLE "email_preference" (
    "user_id" UUID NOT NULL,
    "notifications" BOOLEAN NOT NULL DEFAULT false,
    "club_updates" BOOLEAN NOT NULL DEFAULT false,
    "news" BOOLEAN NOT NULL DEFAULT false,
    "agreed_at" TIMESTAMPTZ(3),
    "prompted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "email_preference_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "email_consent_event" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "category" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "source" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_consent_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_consent_event_user_id_created_at_idx" ON "email_consent_event"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "email_preference" ADD CONSTRAINT "email_preference_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_consent_event" ADD CONSTRAINT "email_consent_event_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Raw SQL Prisma cannot express (task-77)
ALTER TABLE "email_consent_event"
  ADD CONSTRAINT "email_consent_event_category_check"
    CHECK ("category" IN ('NOTIFICATIONS', 'CLUB_UPDATES', 'NEWS')),
  ADD CONSTRAINT "email_consent_event_source_check"
    CHECK ("source" IN ('POPOVER', 'SETTINGS', 'UNSUBSCRIBE'));
