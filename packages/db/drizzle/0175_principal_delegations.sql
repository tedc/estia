CREATE TABLE "principal_delegations" (
	"id" text PRIMARY KEY NOT NULL,
	"school_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"principal_id" text NOT NULL,
	"delegate_id" text NOT NULL,
	"capability" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"protocol_signature" text,
	"cancelled_at" timestamp with time zone,
	"cancelled_by" text,
	"cancellation_reason" text,
	CONSTRAINT "principal_delegations_school_id_id_unique" UNIQUE("school_id","id"),
	CONSTRAINT "principal_delegations_dates_check" CHECK ("principal_delegations"."ends_on" >= "principal_delegations"."starts_on"),
	CONSTRAINT "principal_delegations_capability_check" CHECK ("principal_delegations"."capability" in ('staff_requests.decide_teachers')),
	CONSTRAINT "principal_delegations_self_check" CHECK ("principal_delegations"."delegate_id" <> "principal_delegations"."principal_id"),
	CONSTRAINT "principal_delegations_protocol_check" CHECK ("principal_delegations"."protocol_signature" is null or btrim("principal_delegations"."protocol_signature") <> '')
);
--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "delegate_roles" "role"[] DEFAULT '{vice_principal}' NOT NULL;--> statement-breakpoint
ALTER TABLE "schools" ADD COLUMN "delegation_protocol_required" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD COLUMN "decision_ground" text;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD COLUMN "decision_delegation_id" text;--> statement-breakpoint
ALTER TABLE "principal_delegations" ADD CONSTRAINT "principal_delegations_school_id_schools_id_fk" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "principal_delegations" ADD CONSTRAINT "principal_delegations_principal_id_users_id_fk" FOREIGN KEY ("principal_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "principal_delegations" ADD CONSTRAINT "principal_delegations_delegate_id_users_id_fk" FOREIGN KEY ("delegate_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "principal_delegations_delegate_idx" ON "principal_delegations" USING btree ("delegate_id","capability");--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_delegation_fk" FOREIGN KEY ("school_id","decision_delegation_id") REFERENCES "public"."principal_delegations"("school_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schools" ADD CONSTRAINT "schools_delegate_roles_check" CHECK ("schools"."delegate_roles" <@ '{vice_principal,ds_collaborator}'::role[]);--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_decision_ground_check" CHECK (("staff_requests"."decision_delegation_id" is null and ("staff_requests"."decision_ground" is null or "staff_requests"."decision_ground" in ('own', 'standing')))
        or ("staff_requests"."decision_delegation_id" is not null and "staff_requests"."decision_ground" = 'delegation'));