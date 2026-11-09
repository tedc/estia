ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'circular_sheet';--> statement-breakpoint
CREATE TABLE "communication_paper_reads" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"communication_id" text NOT NULL,
	"user_id" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "communication_paper_reads_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
ALTER TABLE "communication_adhesions" ADD COLUMN "recorded_by" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "circular_acknowledgement" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "circular_adhesion" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "communication_paper_reads" ADD CONSTRAINT "communication_paper_reads_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "communication_paper_reads" ADD CONSTRAINT "communication_paper_reads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "communication_paper_reads" ADD CONSTRAINT "communication_paper_reads_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "communication_paper_reads" ADD CONSTRAINT "communication_paper_reads_communication_fk" FOREIGN KEY ("school_id","communication_id") REFERENCES "public"."communications"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "communication_paper_reads" ADD CONSTRAINT "communication_paper_reads_recipient_fk" FOREIGN KEY ("communication_id","user_id") REFERENCES "public"."communication_recipients"("communication_id","user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "communication_paper_reads_standing_unique" ON "communication_paper_reads" USING btree ("school_id","communication_id","user_id") WHERE "communication_paper_reads"."cancelled_at" is null;--> statement-breakpoint
ALTER TABLE "communication_adhesions" ADD CONSTRAINT "communication_adhesions_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;