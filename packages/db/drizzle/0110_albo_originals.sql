ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'public_notice_original';--> statement-breakpoint
ALTER TABLE "public_notices" ADD COLUMN "original_sha256" text;--> statement-breakpoint
ALTER TABLE "public_notices" ADD CONSTRAINT "public_notices_original_check" CHECK ("original_sha256" is null or ("original_sha256" ~ '^[0-9a-f]{64}$' and "document_sha256" is not null and "original_sha256" <> "document_sha256")) NOT VALID;--> statement-breakpoint
-- One original per act, also for two uploads at the same moment.
CREATE UNIQUE INDEX "attachments_public_notice_original_unique" ON "attachments" USING btree ("owner_id") WHERE "owner_kind" = 'public_notice_original';
