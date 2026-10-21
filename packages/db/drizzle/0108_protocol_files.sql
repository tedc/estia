CREATE TABLE "protocol_file_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"file_id" text NOT NULL,
	"entry_id" text NOT NULL,
	"added_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "protocol_file_entries_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "protocol_files" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"class_id" text NOT NULL,
	"year" smallint NOT NULL,
	"number" integer NOT NULL,
	"subject" text NOT NULL,
	"opened_by" text NOT NULL,
	"closed_at" timestamp with time zone,
	"closed_by" text,
	CONSTRAINT "protocol_files_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "protocol_files_number_check" CHECK ("protocol_files"."number" > 0),
	CONSTRAINT "protocol_files_subject_check" CHECK (btrim("protocol_files"."subject") <> ''),
	CONSTRAINT "protocol_files_closed_check" CHECK (("protocol_files"."closed_at" is null) = ("protocol_files"."closed_by" is null))
);
--> statement-breakpoint
ALTER TABLE "protocol_file_entries" ADD CONSTRAINT "protocol_file_entries_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_file_entries" ADD CONSTRAINT "protocol_file_entries_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_file_entries" ADD CONSTRAINT "protocol_file_entries_file_fk" FOREIGN KEY ("school_id","file_id") REFERENCES "public"."protocol_files"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_file_entries" ADD CONSTRAINT "protocol_file_entries_entry_fk" FOREIGN KEY ("school_id","entry_id") REFERENCES "public"."protocol_entries"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_files" ADD CONSTRAINT "protocol_files_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_files" ADD CONSTRAINT "protocol_files_opened_by_users_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_files" ADD CONSTRAINT "protocol_files_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protocol_files" ADD CONSTRAINT "protocol_files_class_fk" FOREIGN KEY ("school_id","class_id") REFERENCES "public"."protocol_classes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "protocol_file_entries_unique" ON "protocol_file_entries" USING btree ("file_id","entry_id") WHERE "protocol_file_entries"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "protocol_files_number_unique" ON "protocol_files" USING btree ("school_id","class_id","year","number");