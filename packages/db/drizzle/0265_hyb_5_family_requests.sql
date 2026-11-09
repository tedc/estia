ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'pickup_delegation';--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'standing_permission_request';--> statement-breakpoint
ALTER TYPE "public"."attachment_owner_kind" ADD VALUE 'early_exit_request';--> statement-breakpoint
CREATE TABLE "early_exit_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"date" date NOT NULL,
	"clock_time" time NOT NULL,
	"note" text,
	"requested_by" text NOT NULL,
	"recorded_by" text NOT NULL,
	"signed_on" date,
	"decision" text,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "early_exit_requests_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "early_exit_requests_decision_check" CHECK (("early_exit_requests"."decision" is null) = ("early_exit_requests"."decided_by" is null) and ("early_exit_requests"."decision" is null) = ("early_exit_requests"."decided_at" is null))
);
--> statement-breakpoint
CREATE TABLE "standing_permission_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"kind" "standing_permission_kind" NOT NULL,
	"weekdays" smallint[] NOT NULL,
	"clock_time" time NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"reason" text NOT NULL,
	"requested_by" text NOT NULL,
	"recorded_by" text NOT NULL,
	"signed_on" date,
	"decision" text,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"decision_note" text,
	"standing_permission_id" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "standing_permission_requests_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "standing_permission_requests_dates_check" CHECK ("standing_permission_requests"."starts_on" <= "standing_permission_requests"."ends_on"),
	CONSTRAINT "standing_permission_requests_weekdays_check" CHECK (cardinality("standing_permission_requests"."weekdays") > 0 and "standing_permission_requests"."weekdays" <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]),
	CONSTRAINT "standing_permission_requests_reason_check" CHECK (btrim("standing_permission_requests"."reason") <> ''),
	CONSTRAINT "standing_permission_requests_decision_check" CHECK (("standing_permission_requests"."decision" is null) = ("standing_permission_requests"."decided_by" is null) and ("standing_permission_requests"."decision" is null) = ("standing_permission_requests"."decided_at" is null)),
	CONSTRAINT "standing_permission_requests_permission_check" CHECK ("standing_permission_requests"."standing_permission_id" is null or "standing_permission_requests"."decision" = 'granted')
);
--> statement-breakpoint
ALTER TABLE "pickup_delegations" ADD COLUMN "signed_by" text;--> statement-breakpoint
ALTER TABLE "pickup_delegations" ADD COLUMN "signed_on" date;--> statement-breakpoint
ALTER TABLE "attendance_events" ADD COLUMN "early_exit_request_id" text;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "pickup_delegation_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "standing_permission_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "early_exit_channel" text DEFAULT 'both' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "early_exit_deciders" text DEFAULT 'class_teachers' NOT NULL;--> statement-breakpoint
ALTER TABLE "early_exit_requests" ADD CONSTRAINT "early_exit_requests_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "early_exit_requests" ADD CONSTRAINT "early_exit_requests_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "early_exit_requests" ADD CONSTRAINT "early_exit_requests_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "early_exit_requests" ADD CONSTRAINT "early_exit_requests_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "early_exit_requests" ADD CONSTRAINT "early_exit_requests_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standing_permission_requests" ADD CONSTRAINT "standing_permission_requests_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standing_permission_requests" ADD CONSTRAINT "standing_permission_requests_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standing_permission_requests" ADD CONSTRAINT "standing_permission_requests_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standing_permission_requests" ADD CONSTRAINT "standing_permission_requests_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standing_permission_requests" ADD CONSTRAINT "standing_permission_requests_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standing_permission_requests" ADD CONSTRAINT "standing_permission_requests_permission_fk" FOREIGN KEY ("school_id","standing_permission_id") REFERENCES "public"."standing_permissions"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "early_exit_requests_student_date_idx" ON "early_exit_requests" USING btree ("student_id","date");--> statement-breakpoint
CREATE INDEX "standing_permission_requests_student_idx" ON "standing_permission_requests" USING btree ("student_id");--> statement-breakpoint
ALTER TABLE "pickup_delegations" ADD CONSTRAINT "pickup_delegations_signed_by_users_id_fk" FOREIGN KEY ("signed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_events" ADD CONSTRAINT "attendance_events_exit_request_fk" FOREIGN KEY ("school_id","early_exit_request_id") REFERENCES "public"."early_exit_requests"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "attendance_events_exit_request_idx" ON "attendance_events" USING btree ("school_id","early_exit_request_id") WHERE "attendance_events"."early_exit_request_id" is not null and "attendance_events"."cancelled_at" is null;--> statement-breakpoint
ALTER TABLE "pickup_delegations" ADD CONSTRAINT "pickup_delegations_paper_check" CHECK (("pickup_delegations"."signed_by" is null) = ("pickup_delegations"."signed_on" is null));--> statement-breakpoint
ALTER TABLE "attendance_events" ADD CONSTRAINT "attendance_events_exit_request_check" CHECK ("attendance_events"."early_exit_request_id" is null or "attendance_events"."kind" = 'early_exit');