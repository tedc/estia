CREATE TABLE "staff_decrees" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"staff_request_id" text NOT NULL,
	"protocol_entry_id" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" text NOT NULL,
	"storage_key" text NOT NULL,
	"issued_by" text NOT NULL,
	CONSTRAINT "staff_decrees_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "staff_decrees_request_unique" UNIQUE("school_id","staff_request_id"),
	CONSTRAINT "staff_decrees_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "staff_decrees_size_check" CHECK ("staff_decrees"."size_bytes" > 0),
	CONSTRAINT "staff_decrees_sha256_check" CHECK ("staff_decrees"."sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "staff_decrees_key_check" CHECK ("staff_decrees"."storage_key" ~ '^[a-z0-9_/]+$')
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_absence_rules" jsonb;--> statement-breakpoint
ALTER TABLE "staff_decrees" ADD CONSTRAINT "staff_decrees_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_decrees" ADD CONSTRAINT "staff_decrees_issued_by_users_id_fk" FOREIGN KEY ("issued_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_decrees" ADD CONSTRAINT "staff_decrees_request_fk" FOREIGN KEY ("school_id","staff_request_id") REFERENCES "public"."staff_requests"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_decrees" ADD CONSTRAINT "staff_decrees_protocol_fk" FOREIGN KEY ("school_id","protocol_entry_id") REFERENCES "public"."protocol_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_staff_absence_rules_check" CHECK ("schools"."staff_absence_rules" is null or jsonb_typeof("schools"."staff_absence_rules") = 'object');