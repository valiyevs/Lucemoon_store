-- Seller terms chosen on 19 Dec 2026: a store's place among the first ones, and free delivery from 150 AZN for stores that apply from now on.
-- Two new empty columns and a new default; no existing row changes.
ALTER TABLE lucemoon.sellers ADD COLUMN IF NOT EXISTS pilot_no INTEGER UNIQUE;
ALTER TABLE lucemoon.sellers ADD COLUMN IF NOT EXISTS pilot_from TEXT;
ALTER TABLE lucemoon.sellers ALTER COLUMN free_delivery_from_qepik SET DEFAULT 15000;
