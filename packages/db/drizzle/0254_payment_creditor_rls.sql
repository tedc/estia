-- The school as creditor on its pagoPA notices (PAG-3): four columns of schools, written by the
-- DSGA and the dirigente through the API (every change in audit_log as school.payment_settings).
GRANT UPDATE (payment_creditor_name, payment_creditor_tax_code, payment_cbill_code, payment_creditor_info) ON schools TO registro_app;
