ALTER TABLE "schools" ADD COLUMN "textbook_caps_cents" integer[] DEFAULT '{0,0,0,0,0}'::integer[] NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_cap_tolerance_percent" smallint DEFAULT 10 NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_textbook_caps_check" CHECK (cardinality("schools"."textbook_caps_cents") = 5 and 0 <= all("schools"."textbook_caps_cents") and "schools"."textbook_cap_tolerance_percent" between 0 and 100);--> statement-breakpoint
-- The presidenza sets the caps (POST /school/textbook-caps-settings).
GRANT UPDATE (textbook_caps_cents, textbook_cap_tolerance_percent) ON schools TO registro_app;
