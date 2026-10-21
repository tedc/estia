CREATE TYPE "public"."body_kind" AS ENUM('class_council', 'teachers_board', 'department', 'school_council', 'executive_board', 'guarantee_body', 'committee');--> statement-breakpoint
CREATE TYPE "public"."body_member_role" AS ENUM('chair', 'secretary', 'teacher', 'parent_rep', 'student_rep', 'staff_rep', 'member');--> statement-breakpoint
CREATE TYPE "public"."electoral_category" AS ENUM('parent', 'student', 'teacher', 'staff');--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'school_document';--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'meeting_minutes';--> statement-breakpoint
CREATE TABLE "agenda_items" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"meeting_id" text NOT NULL,
	"position" smallint NOT NULL,
	"title" text NOT NULL,
	CONSTRAINT "agenda_items_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "agenda_items_position_unique" UNIQUE("meeting_id","position"),
	CONSTRAINT "agenda_items_title_check" CHECK (btrim("agenda_items"."title") <> '')
);
--> statement-breakpoint
CREATE TABLE "body_meetings" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"body_id" text NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"place" text NOT NULL,
	"urgent_reason" text,
	"convened_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "body_meetings_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "body_members" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"body_id" text NOT NULL,
	"user_id" text,
	"display_name" text NOT NULL,
	"role" "body_member_role" NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "body_members_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "body_members_dates_check" CHECK ("body_members"."ends_on" is null or "body_members"."ends_on" >= "body_members"."starts_on")
);
--> statement-breakpoint
CREATE TABLE "collegial_bodies" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"kind" "body_kind" NOT NULL,
	"name" text NOT NULL,
	"class_group_id" text,
	"created_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "collegial_bodies_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "collegial_bodies_class_check" CHECK (("collegial_bodies"."kind" = 'class_council') = ("collegial_bodies"."class_group_id" is not null)),
	CONSTRAINT "collegial_bodies_name_check" CHECK (btrim("collegial_bodies"."name") <> '')
);
--> statement-breakpoint
CREATE TABLE "election_candidates" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"election_id" text NOT NULL,
	"display_name" text NOT NULL,
	"student_id" text,
	"user_id" text,
	"votes" integer NOT NULL,
	"elected" boolean NOT NULL,
	CONSTRAINT "election_candidates_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "election_candidates_votes_check" CHECK ("election_candidates"."votes" >= 0)
);
--> statement-breakpoint
CREATE TABLE "elections" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"body_kind" "body_kind" NOT NULL,
	"class_group_id" text,
	"category" "electoral_category" NOT NULL,
	"seats" smallint NOT NULL,
	"held_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "elections_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "elections_seats_check" CHECK ("elections"."seats" between 1 and 30),
	CONSTRAINT "elections_class_check" CHECK (("elections"."body_kind" = 'class_council') = ("elections"."class_group_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "meeting_attendance" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"meeting_id" text NOT NULL,
	"user_id" text,
	"display_name" text NOT NULL,
	"role" "body_member_role" NOT NULL,
	"present" boolean,
	"justified" boolean DEFAULT false NOT NULL,
	"recorded_by" text,
	"recorded_at" timestamp with time zone,
	CONSTRAINT "meeting_attendance_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "meeting_attendance_justified_check" CHECK (not "meeting_attendance"."justified" or "meeting_attendance"."present" = false)
);
--> statement-breakpoint
CREATE TABLE "meeting_minutes" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"meeting_id" text NOT NULL,
	"version" smallint NOT NULL,
	"body" text NOT NULL,
	"created_by" text NOT NULL,
	"approved_at" timestamp with time zone,
	"approved_by" text,
	CONSTRAINT "meeting_minutes_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "meeting_minutes_version_unique" UNIQUE("meeting_id","version"),
	CONSTRAINT "meeting_minutes_body_check" CHECK (btrim("meeting_minutes"."body") <> '')
);
--> statement-breakpoint
ALTER TABLE "agenda_items" ADD CONSTRAINT "agenda_items_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agenda_items" ADD CONSTRAINT "agenda_items_meeting_fk" FOREIGN KEY ("school_id","meeting_id") REFERENCES "public"."body_meetings"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "body_meetings" ADD CONSTRAINT "body_meetings_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "body_meetings" ADD CONSTRAINT "body_meetings_convened_by_users_id_fk" FOREIGN KEY ("convened_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "body_meetings" ADD CONSTRAINT "body_meetings_body_fk" FOREIGN KEY ("school_id","body_id") REFERENCES "public"."collegial_bodies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "body_members" ADD CONSTRAINT "body_members_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "body_members" ADD CONSTRAINT "body_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "body_members" ADD CONSTRAINT "body_members_body_fk" FOREIGN KEY ("school_id","body_id") REFERENCES "public"."collegial_bodies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collegial_bodies" ADD CONSTRAINT "collegial_bodies_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collegial_bodies" ADD CONSTRAINT "collegial_bodies_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collegial_bodies" ADD CONSTRAINT "collegial_bodies_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collegial_bodies" ADD CONSTRAINT "collegial_bodies_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "election_candidates" ADD CONSTRAINT "election_candidates_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "election_candidates" ADD CONSTRAINT "election_candidates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "election_candidates" ADD CONSTRAINT "election_candidates_election_fk" FOREIGN KEY ("school_id","election_id") REFERENCES "public"."elections"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "election_candidates" ADD CONSTRAINT "election_candidates_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "elections" ADD CONSTRAINT "elections_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "elections" ADD CONSTRAINT "elections_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "elections" ADD CONSTRAINT "elections_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "elections" ADD CONSTRAINT "elections_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_attendance" ADD CONSTRAINT "meeting_attendance_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_attendance" ADD CONSTRAINT "meeting_attendance_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_attendance" ADD CONSTRAINT "meeting_attendance_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_attendance" ADD CONSTRAINT "meeting_attendance_meeting_fk" FOREIGN KEY ("school_id","meeting_id") REFERENCES "public"."body_meetings"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_minutes" ADD CONSTRAINT "meeting_minutes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_minutes" ADD CONSTRAINT "meeting_minutes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_minutes" ADD CONSTRAINT "meeting_minutes_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_minutes" ADD CONSTRAINT "meeting_minutes_meeting_fk" FOREIGN KEY ("school_id","meeting_id") REFERENCES "public"."body_meetings"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "body_meetings_body_idx" ON "body_meetings" USING btree ("body_id");--> statement-breakpoint
CREATE INDEX "body_members_body_idx" ON "body_members" USING btree ("body_id");--> statement-breakpoint
CREATE UNIQUE INDEX "collegial_bodies_class_unique" ON "collegial_bodies" USING btree ("class_group_id") WHERE "collegial_bodies"."class_group_id" is not null and "collegial_bodies"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "election_candidates_election_idx" ON "election_candidates" USING btree ("election_id");--> statement-breakpoint
CREATE INDEX "meeting_attendance_meeting_idx" ON "meeting_attendance" USING btree ("meeting_id");--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_minutes_approved_unique" ON "meeting_minutes" USING btree ("meeting_id") WHERE "meeting_minutes"."approved_at" is not null;