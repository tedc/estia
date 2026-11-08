-- A certificate request (PERS-11) is approved when the office issues the certificate: it records
-- no staff absence. Every row already present satisfies the new check (no certificate rows yet).
ALTER TABLE "staff_requests" DROP CONSTRAINT "staff_requests_absence_check";--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_absence_check" CHECK (("staff_requests"."status" = 'recorded' or ("staff_requests"."status" = 'approved' and "staff_requests"."kind"::text <> 'certificate')) = ("staff_requests"."staff_absence_id" is not null));