CREATE TABLE "cover_sheet_links" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"campus_id" text NOT NULL,
	"code_hash" text NOT NULL,
	"created_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "cover_sheet_links_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "cover_sheet_links_code_hash_check" CHECK ("cover_sheet_links"."code_hash" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "cover_supervisions" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"class_group_id" text NOT NULL,
	"teaching_id" text NOT NULL,
	"date" date NOT NULL,
	"slot" smallint NOT NULL,
	"supervised_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "cover_supervisions_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "cover_supervisions_slot_check" CHECK ("cover_supervisions"."slot" between 1 and 12)
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "cover_sheet_profiles" "role"[] DEFAULT '{school_assistant,dsga}' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "cover_sheet_scope" text DEFAULT 'campus' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "cover_sheet_supervision" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "cover_sheet_public_links" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "cover_sheet_links" ADD CONSTRAINT "cover_sheet_links_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_sheet_links" ADD CONSTRAINT "cover_sheet_links_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_sheet_links" ADD CONSTRAINT "cover_sheet_links_campus_fk" FOREIGN KEY ("school_id","campus_id") REFERENCES "public"."campuses"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_supervisions" ADD CONSTRAINT "cover_supervisions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_supervisions" ADD CONSTRAINT "cover_supervisions_supervised_by_users_id_fk" FOREIGN KEY ("supervised_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_supervisions" ADD CONSTRAINT "cover_supervisions_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cover_supervisions" ADD CONSTRAINT "cover_supervisions_teaching_fk" FOREIGN KEY ("school_id","teaching_id","class_group_id") REFERENCES "public"."teachings"("school_id","id","class_group_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cover_sheet_links_standing_unique" ON "cover_sheet_links" USING btree ("school_id","campus_id") WHERE "cover_sheet_links"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "cover_sheet_links_code_hash_unique" ON "cover_sheet_links" USING btree ("code_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "cover_supervisions_standing_unique" ON "cover_supervisions" USING btree ("school_id","teaching_id","date","slot") WHERE "cover_supervisions"."cancelled_at" is null;