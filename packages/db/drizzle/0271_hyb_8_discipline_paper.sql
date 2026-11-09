ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'disciplinary_measure_delivery';--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'disciplinary_appeal';--> statement-breakpoint
CREATE TABLE "disciplinary_measure_deliveries" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"measure_id" text NOT NULL,
	"delivered_on" date NOT NULL,
	"signer_name" text NOT NULL,
	"guardian_user_id" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "disciplinary_measure_deliveries_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "disciplinary_measure_deliveries_signer_check" CHECK (btrim("disciplinary_measure_deliveries"."signer_name") <> '')
);
--> statement-breakpoint
CREATE TABLE "disciplinary_measure_views" (
	"school_id" text NOT NULL,
	"measure_id" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "disciplinary_measure_views_measure_id_user_id_pk" PRIMARY KEY("measure_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "note_paper_acknowledgements" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"note_id" text NOT NULL,
	"student_id" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "note_paper_acknowledgements_school_id_id_unique" UNIQUE("school_id","id")
);
--> statement-breakpoint
CREATE TABLE "note_views" (
	"school_id" text NOT NULL,
	"note_id" text NOT NULL,
	"student_id" text NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "note_views_note_id_student_id_user_id_pk" PRIMARY KEY("note_id","student_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "disciplinary_appeals" ADD COLUMN "via" text DEFAULT 'register' NOT NULL;--> statement-breakpoint
ALTER TABLE "disciplinary_appeals" ADD COLUMN "signer_name" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "discipline_measure_notice" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "discipline_appeal" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "note_acknowledgement" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "note_acknowledgement_scope" text DEFAULT 'disciplinary' NOT NULL;--> statement-breakpoint
ALTER TABLE "disciplinary_measure_deliveries" ADD CONSTRAINT "disciplinary_measure_deliveries_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measure_deliveries" ADD CONSTRAINT "disciplinary_measure_deliveries_guardian_user_id_users_id_fk" FOREIGN KEY ("guardian_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measure_deliveries" ADD CONSTRAINT "disciplinary_measure_deliveries_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measure_deliveries" ADD CONSTRAINT "disciplinary_measure_deliveries_measure_fk" FOREIGN KEY ("school_id","measure_id") REFERENCES "public"."disciplinary_measures"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measure_views" ADD CONSTRAINT "disciplinary_measure_views_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measure_views" ADD CONSTRAINT "disciplinary_measure_views_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_measure_views" ADD CONSTRAINT "disciplinary_measure_views_measure_fk" FOREIGN KEY ("school_id","measure_id") REFERENCES "public"."disciplinary_measures"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_paper_acknowledgements" ADD CONSTRAINT "note_paper_acknowledgements_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_paper_acknowledgements" ADD CONSTRAINT "note_paper_acknowledgements_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_paper_acknowledgements" ADD CONSTRAINT "note_paper_acknowledgements_note_fk" FOREIGN KEY ("school_id","note_id") REFERENCES "public"."notes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_paper_acknowledgements" ADD CONSTRAINT "note_paper_acknowledgements_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_views" ADD CONSTRAINT "note_views_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_views" ADD CONSTRAINT "note_views_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_views" ADD CONSTRAINT "note_views_note_fk" FOREIGN KEY ("school_id","note_id") REFERENCES "public"."notes"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_views" ADD CONSTRAINT "note_views_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "disciplinary_measure_deliveries_standing_unique" ON "disciplinary_measure_deliveries" USING btree ("school_id","measure_id") WHERE "disciplinary_measure_deliveries"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "note_paper_acknowledgements_standing_unique" ON "note_paper_acknowledgements" USING btree ("school_id","note_id","student_id") WHERE "note_paper_acknowledgements"."cancelled_at" is null;--> statement-breakpoint
ALTER TABLE "disciplinary_appeals" ADD CONSTRAINT "disciplinary_appeals_via_check" CHECK (("disciplinary_appeals"."via" = 'register' and "disciplinary_appeals"."signer_name" is null) or ("disciplinary_appeals"."via" in ('paper', 'pec') and "disciplinary_appeals"."signer_name" is not null and btrim("disciplinary_appeals"."signer_name") <> ''));