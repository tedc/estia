ALTER TABLE "schools" ADD COLUMN "textbook_public_lists" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_public_prices" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_public_recommended" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "textbook_export_separator" text DEFAULT 'semicolon' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_textbook_export_separator_check" CHECK ("schools"."textbook_export_separator" in ('semicolon', 'comma', 'tab'));