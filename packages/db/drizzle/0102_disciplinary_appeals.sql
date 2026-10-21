CREATE TABLE "disciplinary_appeals" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"measure_id" text NOT NULL,
	"filed_on" date NOT NULL,
	"filed_by" text NOT NULL,
	"grounds" text NOT NULL,
	"outcome" text,
	"decided_on" date,
	"decided_by" text,
	"decision_reason" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "disciplinary_appeals_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "disciplinary_appeals_grounds_check" CHECK (btrim("disciplinary_appeals"."grounds") <> ''),
	CONSTRAINT "disciplinary_appeals_decision_check" CHECK (("disciplinary_appeals"."outcome" is null and "disciplinary_appeals"."decided_on" is null and "disciplinary_appeals"."decided_by" is null and "disciplinary_appeals"."decision_reason" is null) or ("disciplinary_appeals"."outcome" in ('accepted', 'rejected') and "disciplinary_appeals"."decided_on" is not null and "disciplinary_appeals"."decided_by" is not null and "disciplinary_appeals"."decision_reason" is not null and btrim("disciplinary_appeals"."decision_reason") <> ''))
);
--> statement-breakpoint
ALTER TABLE "disciplinary_appeals" ADD CONSTRAINT "disciplinary_appeals_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_appeals" ADD CONSTRAINT "disciplinary_appeals_filed_by_users_id_fk" FOREIGN KEY ("filed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_appeals" ADD CONSTRAINT "disciplinary_appeals_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disciplinary_appeals" ADD CONSTRAINT "disciplinary_appeals_measure_fk" FOREIGN KEY ("school_id","measure_id") REFERENCES "public"."disciplinary_measures"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "disciplinary_appeals_measure_idx" ON "disciplinary_appeals" USING btree ("measure_id");