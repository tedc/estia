ALTER TABLE "staff_requests" DROP CONSTRAINT "staff_requests_decider_check";--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_ata_decider" text DEFAULT 'dsga' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_teacher_decider" text DEFAULT 'principal' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "staff_dsga_roles" "role"[] DEFAULT '{secretary,admin_assistant_students,admin_assistant_staff,technical_assistant,school_assistant}' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_staff_ata_decider_check" CHECK ("schools"."staff_ata_decider" in ('dsga', 'principal'));--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_staff_teacher_decider_check" CHECK ("schools"."staff_teacher_decider" in ('principal', 'deputy'));--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_decider_check" CHECK ("staff_requests"."decider_role" in ('principal', 'dsga', 'vice_principal'));