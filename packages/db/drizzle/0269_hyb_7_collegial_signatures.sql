ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'meeting_attendance_sheet';--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'meeting_minutes_paper';--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'scrutiny_minutes_paper';--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'scrutiny_board_paper';--> statement-breakpoint
CREATE TABLE "meeting_minutes_paper_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"minutes_id" text NOT NULL,
	"signed_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "meeting_minutes_paper_signatures_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "meeting_minutes_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"minutes_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	CONSTRAINT "meeting_minutes_signatures_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "meeting_minutes_signatures_user_unique" UNIQUE("minutes_id","user_id"),
	CONSTRAINT "meeting_minutes_signatures_role_unique" UNIQUE("minutes_id","role"),
	CONSTRAINT "meeting_minutes_signatures_role_check" CHECK ("meeting_minutes_signatures"."role" in ('chair', 'secretary'))
);
--> statement-breakpoint
CREATE TABLE "scrutiny_board_paper_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scrutiny_id" text NOT NULL,
	"signed_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "scrutiny_board_paper_signatures_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "scrutiny_board_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"scrutiny_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	CONSTRAINT "scrutiny_board_signatures_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "scrutiny_board_signatures_user_unique" UNIQUE("scrutiny_id","user_id"),
	CONSTRAINT "scrutiny_board_signatures_role_check" CHECK ("scrutiny_board_signatures"."role" in ('chair', 'secretary', 'teacher'))
);
--> statement-breakpoint
CREATE TABLE "scrutiny_minutes_paper_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"minutes_id" text NOT NULL,
	"signed_on" date NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "scrutiny_minutes_paper_signatures_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "scrutiny_minutes_signatures" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"minutes_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text NOT NULL,
	CONSTRAINT "scrutiny_minutes_signatures_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "scrutiny_minutes_signatures_user_unique" UNIQUE("minutes_id","user_id"),
	CONSTRAINT "scrutiny_minutes_signatures_role_unique" UNIQUE("minutes_id","role"),
	CONSTRAINT "scrutiny_minutes_signatures_role_check" CHECK ("scrutiny_minutes_signatures"."role" in ('chair', 'secretary'))
);
--> statement-breakpoint
ALTER TABLE "meeting_attendance" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "body_attendance_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "body_minutes_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "scrutiny_board_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "scrutiny_board_teachers_sign" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "meeting_minutes_paper_signatures" ADD CONSTRAINT "meeting_minutes_paper_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_minutes_paper_signatures" ADD CONSTRAINT "meeting_minutes_paper_signatures_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_minutes_paper_signatures" ADD CONSTRAINT "meeting_minutes_paper_signatures_minutes_fk" FOREIGN KEY ("school_id","minutes_id") REFERENCES "public"."meeting_minutes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_minutes_signatures" ADD CONSTRAINT "meeting_minutes_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_minutes_signatures" ADD CONSTRAINT "meeting_minutes_signatures_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meeting_minutes_signatures" ADD CONSTRAINT "meeting_minutes_signatures_minutes_fk" FOREIGN KEY ("school_id","minutes_id") REFERENCES "public"."meeting_minutes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_board_paper_signatures" ADD CONSTRAINT "scrutiny_board_paper_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_board_paper_signatures" ADD CONSTRAINT "scrutiny_board_paper_signatures_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_board_paper_signatures" ADD CONSTRAINT "scrutiny_board_paper_signatures_scrutiny_fk" FOREIGN KEY ("school_id","scrutiny_id") REFERENCES "public"."scrutinies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_board_signatures" ADD CONSTRAINT "scrutiny_board_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_board_signatures" ADD CONSTRAINT "scrutiny_board_signatures_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_board_signatures" ADD CONSTRAINT "scrutiny_board_signatures_scrutiny_fk" FOREIGN KEY ("school_id","scrutiny_id") REFERENCES "public"."scrutinies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_minutes_paper_signatures" ADD CONSTRAINT "scrutiny_minutes_paper_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_minutes_paper_signatures" ADD CONSTRAINT "scrutiny_minutes_paper_signatures_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_minutes_paper_signatures" ADD CONSTRAINT "scrutiny_minutes_paper_signatures_minutes_fk" FOREIGN KEY ("school_id","minutes_id") REFERENCES "public"."scrutiny_minutes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_minutes_signatures" ADD CONSTRAINT "scrutiny_minutes_signatures_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_minutes_signatures" ADD CONSTRAINT "scrutiny_minutes_signatures_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scrutiny_minutes_signatures" ADD CONSTRAINT "scrutiny_minutes_signatures_minutes_fk" FOREIGN KEY ("school_id","minutes_id") REFERENCES "public"."scrutiny_minutes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "meeting_minutes_paper_signatures_standing_unique" ON "meeting_minutes_paper_signatures" USING btree ("school_id","minutes_id") WHERE "meeting_minutes_paper_signatures"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "scrutiny_board_paper_signatures_standing_unique" ON "scrutiny_board_paper_signatures" USING btree ("school_id","scrutiny_id") WHERE "scrutiny_board_paper_signatures"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "scrutiny_board_signatures_scrutiny_idx" ON "scrutiny_board_signatures" USING btree ("scrutiny_id");--> statement-breakpoint
CREATE UNIQUE INDEX "scrutiny_minutes_paper_signatures_standing_unique" ON "scrutiny_minutes_paper_signatures" USING btree ("school_id","minutes_id") WHERE "scrutiny_minutes_paper_signatures"."cancelled_at" is null;