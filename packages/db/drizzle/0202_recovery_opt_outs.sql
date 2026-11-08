CREATE TABLE "recovery_opt_outs" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"debt_id" text NOT NULL,
	"declared_on" date NOT NULL,
	"declarer" text NOT NULL,
	"declared_by" text NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "recovery_opt_outs_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "recovery_opt_outs_declarer_check" CHECK ("recovery_opt_outs"."declarer" in ('guardian', 'student', 'office'))
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "recovery_opt_out_by_adult_student" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "recovery_opt_out_deadline_days" smallint;--> statement-breakpoint
ALTER TABLE "recovery_opt_outs" ADD CONSTRAINT "recovery_opt_outs_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recovery_opt_outs" ADD CONSTRAINT "recovery_opt_outs_declared_by_users_id_fk" FOREIGN KEY ("declared_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recovery_opt_outs" ADD CONSTRAINT "recovery_opt_outs_debt_fk" FOREIGN KEY ("school_id","debt_id") REFERENCES "public"."scrutiny_debts"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "recovery_opt_outs_debt_unique" ON "recovery_opt_outs" USING btree ("debt_id") WHERE "recovery_opt_outs"."cancelled_at" is null;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_recovery_opt_out_deadline_check" CHECK ("schools"."recovery_opt_out_deadline_days" is null or "schools"."recovery_opt_out_deadline_days" between 1 and 120);