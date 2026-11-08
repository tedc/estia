-- RLS and grants for the motivated deliberations of the textbook caps (TXT-1): recorded by the
-- presidenza, annulled with a reason, never rewritten nor deleted. The format of a book is set
-- when proposed and not changed afterwards; the reductions of the cap are columns of schools.
SELECT registro_enable_tenant_rls('textbook_cap_motivations'::regclass);--> statement-breakpoint
GRANT SELECT, INSERT ON textbook_cap_motivations TO registro_app;--> statement-breakpoint
GRANT UPDATE (cancelled_at, cancelled_by, cancellation_reason) ON textbook_cap_motivations TO registro_app;--> statement-breakpoint
GRANT UPDATE (textbook_mixed_reduction_percent, textbook_digital_reduction_percent) ON schools TO registro_app;
