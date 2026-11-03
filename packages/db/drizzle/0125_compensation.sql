CREATE TYPE "public"."compensation_basis" AS ENUM('hourly', 'lump_sum');--> statement-breakpoint
CREATE TYPE "public"."mof_fund_kind" AS ENUM('school_fund', 'strategic_functions', 'ata_specific_tasks', 'extra_hours', 'sports', 'risk_areas', 'staff_valorisation', 'other');--> statement-breakpoint
CREATE TABLE "compensation_funds" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"school_year_id" text NOT NULL,
	"kind" "mof_fund_kind" NOT NULL,
	"title" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"reference" text,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "compensation_funds_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "compensation_funds_title_check" CHECK (btrim("compensation_funds"."title") <> ''),
	CONSTRAINT "compensation_funds_amount_check" CHECK ("compensation_funds"."amount_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "compensation_lines" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"fund_id" text NOT NULL,
	"title" text NOT NULL,
	"basis" "compensation_basis" NOT NULL,
	"hours" integer,
	"hourly_rate_cents" integer,
	"amount_cents" integer NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "compensation_lines_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "compensation_lines_title_check" CHECK (btrim("compensation_lines"."title") <> ''),
	CONSTRAINT "compensation_lines_amount_check" CHECK (("compensation_lines"."basis" = 'hourly' and "compensation_lines"."hours" > 0 and "compensation_lines"."hourly_rate_cents" > 0 and "compensation_lines"."amount_cents" = "compensation_lines"."hours" * "compensation_lines"."hourly_rate_cents") or ("compensation_lines"."basis" = 'lump_sum' and "compensation_lines"."hours" is null and "compensation_lines"."hourly_rate_cents" is null and "compensation_lines"."amount_cents" > 0))
);
--> statement-breakpoint
CREATE TABLE "compensation_variations" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"fund_id" text NOT NULL,
	"delta_cents" integer NOT NULL,
	"reason" text NOT NULL,
	"recorded_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "compensation_variations_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "compensation_variations_delta_check" CHECK ("compensation_variations"."delta_cents" <> 0),
	CONSTRAINT "compensation_variations_reason_check" CHECK (btrim("compensation_variations"."reason") <> '')
);
--> statement-breakpoint
ALTER TABLE "compensation_funds" ADD CONSTRAINT "compensation_funds_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compensation_funds" ADD CONSTRAINT "compensation_funds_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compensation_funds" ADD CONSTRAINT "compensation_funds_school_year_fk" FOREIGN KEY ("school_id","school_year_id") REFERENCES "public"."school_years"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compensation_lines" ADD CONSTRAINT "compensation_lines_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compensation_lines" ADD CONSTRAINT "compensation_lines_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compensation_lines" ADD CONSTRAINT "compensation_lines_fund_fk" FOREIGN KEY ("school_id","fund_id") REFERENCES "public"."compensation_funds"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compensation_variations" ADD CONSTRAINT "compensation_variations_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compensation_variations" ADD CONSTRAINT "compensation_variations_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "compensation_variations" ADD CONSTRAINT "compensation_variations_fund_fk" FOREIGN KEY ("school_id","fund_id") REFERENCES "public"."compensation_funds"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "compensation_funds_year_idx" ON "compensation_funds" USING btree ("school_year_id");--> statement-breakpoint
CREATE INDEX "compensation_lines_fund_idx" ON "compensation_lines" USING btree ("fund_id");--> statement-breakpoint
CREATE INDEX "compensation_variations_fund_idx" ON "compensation_variations" USING btree ("fund_id");