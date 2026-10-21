CREATE TYPE "public"."field_trip_kind" AS ENUM('outing', 'study_trip');--> statement-breakpoint
ALTER TYPE "public"."out_of_class_kind" ADD VALUE 'field_trip';--> statement-breakpoint
CREATE TABLE "field_trip_classes" (
	"school_id" text NOT NULL,
	"trip_id" text NOT NULL,
	"class_group_id" text NOT NULL,
	CONSTRAINT "field_trip_classes_trip_id_class_group_id_pk" PRIMARY KEY("trip_id","class_group_id")
);
--> statement-breakpoint
CREATE TABLE "field_trips" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"kind" "field_trip_kind" NOT NULL,
	"title" text NOT NULL,
	"destination" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"from_slot" smallint,
	"to_slot" smallint,
	"organiser_id" text NOT NULL,
	"consent_form_id" text,
	"approved_at" timestamp with time zone,
	"approved_by" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "field_trips_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "field_trips_dates_check" CHECK ("field_trips"."ends_on" >= "field_trips"."starts_on"),
	CONSTRAINT "field_trips_slots_check" CHECK (("field_trips"."from_slot" is null and "field_trips"."to_slot" is null) or ("field_trips"."from_slot" is not null and "field_trips"."to_slot" is not null and "field_trips"."from_slot" <= "field_trips"."to_slot" and "field_trips"."starts_on" = "field_trips"."ends_on")),
	CONSTRAINT "field_trips_approval_check" CHECK (("field_trips"."approved_at" is null) = ("field_trips"."approved_by" is null)),
	CONSTRAINT "field_trips_text_check" CHECK (btrim("field_trips"."title") <> '' and btrim("field_trips"."destination") <> '')
);
--> statement-breakpoint
CREATE TABLE "trip_companions" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"trip_id" text NOT NULL,
	"teacher_id" text NOT NULL,
	"added_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "trip_companions_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "trip_participants" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"trip_id" text NOT NULL,
	"student_id" text NOT NULL,
	"added_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "trip_participants_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "students_per_companion" smallint DEFAULT 15 NOT NULL;--> statement-breakpoint
ALTER TABLE "field_trip_classes" ADD CONSTRAINT "field_trip_classes_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_trip_classes" ADD CONSTRAINT "field_trip_classes_trip_fk" FOREIGN KEY ("school_id","trip_id") REFERENCES "public"."field_trips"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_trip_classes" ADD CONSTRAINT "field_trip_classes_class_group_fk" FOREIGN KEY ("school_id","class_group_id") REFERENCES "public"."class_groups"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_trips" ADD CONSTRAINT "field_trips_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_trips" ADD CONSTRAINT "field_trips_organiser_id_users_id_fk" FOREIGN KEY ("organiser_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_trips" ADD CONSTRAINT "field_trips_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_trips" ADD CONSTRAINT "field_trips_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_trips" ADD CONSTRAINT "field_trips_consent_form_fk" FOREIGN KEY ("school_id","consent_form_id") REFERENCES "public"."consent_forms"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_companions" ADD CONSTRAINT "trip_companions_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_companions" ADD CONSTRAINT "trip_companions_teacher_id_users_id_fk" FOREIGN KEY ("teacher_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_companions" ADD CONSTRAINT "trip_companions_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_companions" ADD CONSTRAINT "trip_companions_trip_fk" FOREIGN KEY ("school_id","trip_id") REFERENCES "public"."field_trips"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_participants" ADD CONSTRAINT "trip_participants_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_participants" ADD CONSTRAINT "trip_participants_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_participants" ADD CONSTRAINT "trip_participants_trip_fk" FOREIGN KEY ("school_id","trip_id") REFERENCES "public"."field_trips"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_participants" ADD CONSTRAINT "trip_participants_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "field_trip_classes_class_idx" ON "field_trip_classes" USING btree ("class_group_id");--> statement-breakpoint
CREATE INDEX "field_trips_year_idx" ON "field_trips" USING btree ("school_year_id");--> statement-breakpoint
CREATE UNIQUE INDEX "trip_companions_unique" ON "trip_companions" USING btree ("trip_id","teacher_id") WHERE "trip_companions"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "trip_participants_unique" ON "trip_participants" USING btree ("trip_id","student_id") WHERE "trip_participants"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "trip_participants_student_idx" ON "trip_participants" USING btree ("student_id");--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_students_per_companion_check" CHECK ("schools"."students_per_companion" > 0);