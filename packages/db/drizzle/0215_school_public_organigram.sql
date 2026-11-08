ALTER TABLE "schools" ADD COLUMN "public_organigram" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "public_organigram_leadership" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "public_organigram_kinds" "staff_assignment_kind"[] DEFAULT '{deputy,site_head,strategic_function,referent,digital_animator,safety}' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "public_organigram_section" text DEFAULT 'organizzazione/articolazione-uffici' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_public_organigram_section_check" CHECK ("schools"."public_organigram_section" ~ '^[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*){0,2}$');