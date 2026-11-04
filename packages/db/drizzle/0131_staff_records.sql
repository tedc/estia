CREATE TYPE "public"."employment_kind" AS ENUM('permanent', 'fixed_term_august', 'fixed_term_june', 'short_term', 'other');--> statement-breakpoint
CREATE TYPE "public"."staff_qualification" AS ENUM('teacher', 'religion_teacher', 'principal', 'dsga', 'admin_assistant', 'technical_assistant', 'school_assistant', 'cook', 'nurse', 'wardrobe_keeper', 'farm_worker', 'other');--> statement-breakpoint
CREATE TABLE "staff_degrees" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"user_id" text NOT NULL,
	"title" text NOT NULL,
	"institution" text,
	"year" smallint,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "staff_degrees_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "staff_degrees_title_check" CHECK (btrim("staff_degrees"."title") <> ''),
	CONSTRAINT "staff_degrees_year_check" CHECK ("staff_degrees"."year" is null or "staff_degrees"."year" between 1940 and 2100)
);
--> statement-breakpoint
ALTER TABLE "protocol_files" ADD COLUMN "staff_user_id" text;--> statement-breakpoint
ALTER TABLE "staff_contracts" ADD COLUMN "qualification" "staff_qualification";--> statement-breakpoint
ALTER TABLE "staff_contracts" ADD COLUMN "employment_kind" "employment_kind";--> statement-breakpoint
ALTER TABLE "staff_contracts" ADD COLUMN "competition_class" text;--> statement-breakpoint
ALTER TABLE "staff_contracts" ADD COLUMN "campus_id" text;--> statement-breakpoint
ALTER TABLE "staff_contracts" ADD COLUMN "service_end_on" date;--> statement-breakpoint
ALTER TABLE "staff_contracts" ADD COLUMN "end_reason" text;--> statement-breakpoint
ALTER TABLE "staff_degrees" ADD CONSTRAINT "staff_degrees_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_degrees" ADD CONSTRAINT "staff_degrees_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_degrees" ADD CONSTRAINT "staff_degrees_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "staff_degrees_user_idx" ON "staff_degrees" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "protocol_files" ADD CONSTRAINT "protocol_files_staff_user_id_users_id_fk" FOREIGN KEY ("staff_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_contracts" ADD CONSTRAINT "staff_contracts_campus_fk" FOREIGN KEY ("school_id","campus_id") REFERENCES "public"."campuses"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "protocol_files_staff_user_unique" ON "protocol_files" USING btree ("school_id","staff_user_id") WHERE "protocol_files"."staff_user_id" is not null;--> statement-breakpoint
ALTER TABLE "staff_contracts" ADD CONSTRAINT "staff_contracts_service_end_check" CHECK ("staff_contracts"."service_end_on" is null or "staff_contracts"."service_start_on" is null or "staff_contracts"."service_end_on" >= "staff_contracts"."service_start_on");