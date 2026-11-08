ALTER TABLE "schools" ADD COLUMN "publish_school_rule" text DEFAULT 'admin' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "publish_campus_rule" text DEFAULT 'admin' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "publish_class_rule" text DEFAULT 'class_teachers' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "publish_people_rule" text DEFAULT 'staff' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_publish_rules_check" CHECK ("schools"."publish_school_rule" in ('admin', 'staff') and "schools"."publish_campus_rule" in ('admin', 'site_head', 'staff') and "schools"."publish_class_rule" in ('admin', 'coordinator', 'class_teachers') and "schools"."publish_people_rule" in ('admin', 'staff'));