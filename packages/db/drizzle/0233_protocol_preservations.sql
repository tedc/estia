CREATE TABLE "protocol_preservations" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"date" date NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"sha256" text NOT NULL,
	"entry_count" integer NOT NULL,
	"channel" text NOT NULL,
	"package_id" text,
	"failure_reason" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"requested_by" text NOT NULL,
	CONSTRAINT "protocol_preservations_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "protocol_preservations_status_check" CHECK ("protocol_preservations"."status" in ('pending', 'sent', 'failed')),
	CONSTRAINT "protocol_preservations_sha256_check" CHECK ("protocol_preservations"."sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "protocol_preservations_count_check" CHECK ("protocol_preservations"."entry_count" >= 0 and "protocol_preservations"."attempts" >= 0),
	CONSTRAINT "protocol_preservations_channel_check" CHECK (btrim("protocol_preservations"."channel") <> ''),
	CONSTRAINT "protocol_preservations_sent_check" CHECK (("protocol_preservations"."status" = 'sent') = ("protocol_preservations"."sent_at" is not null and "protocol_preservations"."package_id" is not null)),
	CONSTRAINT "protocol_preservations_failed_check" CHECK (("protocol_preservations"."status" = 'failed') = ("protocol_preservations"."failure_reason" is not null))
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "preservation_mode" text DEFAULT 'service' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "preservation_sends_empty_days" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "preservation_deadline_days" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "preservation_working_saturday" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "protocol_preservations" ADD CONSTRAINT "protocol_preservations_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_preservations" ADD CONSTRAINT "protocol_preservations_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "protocol_preservations_date_unique" ON "protocol_preservations" USING btree ("school_id","date");--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_preservation_check" CHECK ("schools"."preservation_mode" in ('service', 'manual') and "schools"."preservation_deadline_days" between 1 and 10);