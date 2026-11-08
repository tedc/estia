CREATE TYPE "public"."textbook_aid_kind" AS ENUM('contribution', 'voucher');--> statement-breakpoint
CREATE TYPE "public"."textbook_copy_condition" AS ENUM('new', 'good', 'worn', 'damaged', 'lost');--> statement-breakpoint
CREATE TYPE "public"."textbook_loan_request_status" AS ENUM('submitted', 'granted', 'refused');--> statement-breakpoint
CREATE TABLE "textbook_aids" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"kind" textbook_aid_kind NOT NULL,
	"amount_cents" integer NOT NULL,
	"source" text NOT NULL,
	"received_on" date NOT NULL,
	"reference" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "textbook_aids_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "textbook_aids_amount_check" CHECK ("textbook_aids"."amount_cents" > 0),
	CONSTRAINT "textbook_aids_source_check" CHECK (btrim("textbook_aids"."source") <> '')
);
--> statement-breakpoint
CREATE TABLE "textbook_copies" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"isbn" text NOT NULL,
	"title" text NOT NULL,
	"inventory_number" text NOT NULL,
	"condition" textbook_copy_condition DEFAULT 'good' NOT NULL,
	"notes" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "textbook_copies_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "textbook_copies_isbn_check" CHECK ("textbook_copies"."isbn" ~ '^97[89][0-9]{10}$'),
	CONSTRAINT "textbook_copies_inventory_check" CHECK (btrim("textbook_copies"."inventory_number") <> '')
);
--> statement-breakpoint
CREATE TABLE "textbook_loan_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"student_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"isee_cents" integer,
	"dependent_children" smallint,
	"notes" text,
	"submitted_by" text NOT NULL,
	"status" textbook_loan_request_status DEFAULT 'submitted' NOT NULL,
	"decision_note" text,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "textbook_loan_requests_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "textbook_loan_requests_values_check" CHECK (("textbook_loan_requests"."isee_cents" is null or "textbook_loan_requests"."isee_cents" >= 0) and ("textbook_loan_requests"."dependent_children" is null or "textbook_loan_requests"."dependent_children" >= 0)),
	CONSTRAINT "textbook_loan_requests_decision_check" CHECK (("textbook_loan_requests"."status" = 'submitted' and "textbook_loan_requests"."decided_at" is null) or ("textbook_loan_requests"."status" <> 'submitted' and "textbook_loan_requests"."decided_at" is not null and "textbook_loan_requests"."decided_by" is not null))
);
--> statement-breakpoint
CREATE TABLE "textbook_loans" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"copy_id" text NOT NULL,
	"student_id" text NOT NULL,
	"school_year_id" text NOT NULL,
	"request_id" text,
	"delivered_on" date NOT NULL,
	"condition_out" textbook_copy_condition NOT NULL,
	"due_on" date NOT NULL,
	"delivered_by" text NOT NULL,
	"returned_on" date,
	"condition_in" textbook_copy_condition,
	"return_notes" text,
	"returned_recorded_by" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "textbook_loans_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "textbook_loans_due_check" CHECK ("textbook_loans"."due_on" >= "textbook_loans"."delivered_on"),
	CONSTRAINT "textbook_loans_return_check" CHECK (("textbook_loans"."returned_on" is null and "textbook_loans"."condition_in" is null and "textbook_loans"."returned_recorded_by" is null) or ("textbook_loans"."returned_on" >= "textbook_loans"."delivered_on" and "textbook_loans"."condition_in" is not null and "textbook_loans"."returned_recorded_by" is not null))
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_loan_criteria" text[] DEFAULT '{isee,submitted_at}' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_loan_isee_max_cents" integer;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_loan_missing_isee" text DEFAULT 'exclude' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_loan_return_by" text DEFAULT '06-30' NOT NULL;--> statement-breakpoint
ALTER TABLE "textbook_aids" ADD CONSTRAINT "textbook_aids_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_aids" ADD CONSTRAINT "textbook_aids_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_aids" ADD CONSTRAINT "textbook_aids_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_aids" ADD CONSTRAINT "textbook_aids_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_copies" ADD CONSTRAINT "textbook_copies_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_copies" ADD CONSTRAINT "textbook_copies_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loan_requests" ADD CONSTRAINT "textbook_loan_requests_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loan_requests" ADD CONSTRAINT "textbook_loan_requests_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loan_requests" ADD CONSTRAINT "textbook_loan_requests_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loan_requests" ADD CONSTRAINT "textbook_loan_requests_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loan_requests" ADD CONSTRAINT "textbook_loan_requests_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loans" ADD CONSTRAINT "textbook_loans_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loans" ADD CONSTRAINT "textbook_loans_delivered_by_users_id_fk" FOREIGN KEY ("delivered_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loans" ADD CONSTRAINT "textbook_loans_returned_recorded_by_users_id_fk" FOREIGN KEY ("returned_recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loans" ADD CONSTRAINT "textbook_loans_copy_fk" FOREIGN KEY ("school_id","copy_id") REFERENCES "public"."textbook_copies"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loans" ADD CONSTRAINT "textbook_loans_student_fk" FOREIGN KEY ("school_id","student_id") REFERENCES "public"."students"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loans" ADD CONSTRAINT "textbook_loans_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "textbook_loans" ADD CONSTRAINT "textbook_loans_request_fk" FOREIGN KEY ("school_id","request_id") REFERENCES "public"."textbook_loan_requests"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "textbook_aids_student_idx" ON "textbook_aids" USING btree ("school_id","student_id");--> statement-breakpoint
CREATE UNIQUE INDEX "textbook_copies_inventory_unique" ON "textbook_copies" USING btree ("school_id","inventory_number") WHERE "textbook_copies"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "textbook_copies_isbn_idx" ON "textbook_copies" USING btree ("school_id","isbn");--> statement-breakpoint
CREATE UNIQUE INDEX "textbook_loan_requests_unique" ON "textbook_loan_requests" USING btree ("school_id","student_id","school_year_id") WHERE "textbook_loan_requests"."cancelled_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "textbook_loans_open_unique" ON "textbook_loans" USING btree ("school_id","copy_id") WHERE "textbook_loans"."returned_on" is null and "textbook_loans"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX "textbook_loans_student_idx" ON "textbook_loans" USING btree ("school_id","student_id");--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_textbook_loan_check" CHECK ("schools"."textbook_loan_return_by" ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' and ("schools"."textbook_loan_isee_max_cents" is null or "schools"."textbook_loan_isee_max_cents" > 0) and "schools"."textbook_loan_missing_isee" in ('exclude', 'last'));