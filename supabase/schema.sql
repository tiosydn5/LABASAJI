-- ============================================================================
-- LabaSaji License & Multi-Device Schema (Supabase PostgreSQL)
-- Jalankan script ini di Supabase SQL Editor milik Owner.
-- Keamanan: RLS diaktifkan TANPA policy publik/anon.
-- Hanya Vercel Serverless Functions (menggunakan SUPABASE_SERVICE_ROLE_KEY)
-- yang memiliki akses baca/tulis ke kedua tabel ini.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tabel Master Lisensi
CREATE TABLE IF NOT EXISTS public.licenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL CHECK (code ~ '^LSJ-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$'),
  plan text NOT NULL DEFAULT 'lifetime',
  max_devices integer NOT NULL DEFAULT 8 CHECK (max_devices > 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  buyer_name text,
  buyer_email text,
  buyer_phone_last4 text,
  mayar_tx_id text UNIQUE,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Tabel Perangkat Terdaftar per Lisensi (Maks. 8 Perangkat default)
CREATE TABLE IF NOT EXISTS public.license_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  license_id uuid NOT NULL REFERENCES public.licenses(id) ON DELETE CASCADE,
  device_id text NOT NULL,
  device_name text NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_license_device UNIQUE (license_id, device_id)
);

-- Indeks untuk query cepat di Serverless API
CREATE INDEX IF NOT EXISTS idx_licenses_code ON public.licenses(code);
CREATE INDEX IF NOT EXISTS idx_licenses_buyer_email_lower ON public.licenses(lower(buyer_email)) WHERE buyer_email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_licenses_email_phone4 ON public.licenses(lower(buyer_email), buyer_phone_last4) WHERE buyer_email IS NOT NULL AND buyer_phone_last4 IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_licenses_mayar_tx_id ON public.licenses(mayar_tx_id) WHERE mayar_tx_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_license_devices_license_id ON public.license_devices(license_id);

-- 3. Aktifkan Row Level Security (RLS) TANPA policy anon/authenticated
-- Akses publik ditolak total; hanya Service Role Key di backend yang diizinkan.
ALTER TABLE public.licenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.license_devices ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.licenses FROM anon, authenticated;
REVOKE ALL ON TABLE public.license_devices FROM anon, authenticated;

GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL ON TABLE public.licenses TO service_role;
GRANT ALL ON TABLE public.license_devices TO service_role;
