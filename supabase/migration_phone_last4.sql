-- ============================================================================
-- Migrasi Aman: Tambah kolom buyer_phone_last4 untuk fitur Auto-Klaim (?klaim=1)
-- Jalankan script ini di Supabase SQL Editor (aman dijalankan berulang kali).
-- ============================================================================

ALTER TABLE public.licenses
  ADD COLUMN IF NOT EXISTS buyer_phone_last4 text;

CREATE INDEX IF NOT EXISTS idx_licenses_email_phone4
  ON public.licenses(lower(buyer_email), buyer_phone_last4)
  WHERE buyer_email IS NOT NULL AND buyer_phone_last4 IS NOT NULL;
