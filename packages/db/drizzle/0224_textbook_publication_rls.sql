-- The school's choices on publishing its adopted books (TXT-4): changed by the presidenza
-- (POST /school/textbook-publication-settings), every change in audit_log. The public page reads
-- them under the tenant policies of the school found by registro_public_school.
GRANT UPDATE (textbook_public_lists, textbook_public_prices, textbook_public_recommended, textbook_export_separator) ON schools TO registro_app;
