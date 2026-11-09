ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'justification';--> statement-breakpoint
ALTER TABLE "justifications" ADD COLUMN "channel" text DEFAULT 'register' NOT NULL;--> statement-breakpoint
ALTER TABLE "justifications" ADD COLUMN "paper_document" text;--> statement-breakpoint
ALTER TABLE "justifications" ADD COLUMN "signed_by_guardian_id" text;--> statement-breakpoint
ALTER TABLE "justifications" ADD COLUMN "signed_by_student" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "justifications" ADD COLUMN "signed_on" date;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "justification_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "justifications" ADD CONSTRAINT "justifications_signed_by_guardian_fk" FOREIGN KEY ("school_id","signed_by_guardian_id") REFERENCES "public"."guardianships"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "justifications" ADD CONSTRAINT "justifications_signer_check" CHECK (not ("justifications"."signed_by_student" and "justifications"."signed_by_guardian_id" is not null));