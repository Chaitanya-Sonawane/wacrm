-- ============================================================
-- Amit Bakery WhatsApp Bot — Supabase Setup (Fixed)
-- Compatible with current Supabase versions
-- ============================================================

-- Required for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================
-- 1. Sessions Table
-- ============================================================

CREATE TABLE IF NOT EXISTS wa_sessions (
  phone TEXT PRIMARY KEY,
  step TEXT NOT NULL DEFAULT 'FRESH',
  data JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- 2. Orders Table
-- ============================================================

CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  order_id TEXT UNIQUE NOT NULL,

  phone TEXT NOT NULL,

  customer_name TEXT,
  occasion TEXT,
  cake_type TEXT,
  size TEXT,

  delivery_datetime TEXT,
  delivery_mode TEXT,
  delivery_address TEXT,

  cake_message TEXT,

  -- Pricing
  subtotal NUMERIC(10,2),
  gst NUMERIC(10,2),
  discount NUMERIC(10,2) DEFAULT 0,
  total NUMERIC(10,2),
  advance NUMERIC(10,2),
  balance NUMERIC(10,2),

  -- Status
  status TEXT NOT NULL DEFAULT 'pending_review',
  payment_status TEXT DEFAULT 'unpaid',
  advance_paid_amount NUMERIC(10,2) DEFAULT 0,

  payment_screenshot_media_id TEXT,

  -- Documents
  bill_url TEXT,

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS orders_phone_idx
ON orders(phone);

CREATE INDEX IF NOT EXISTS orders_status_idx
ON orders(status);

-- ============================================================
-- 3. WhatsApp Contacts
-- ============================================================

CREATE TABLE IF NOT EXISTS wa_contacts (
  phone TEXT PRIMARY KEY,

  name TEXT,

  tags TEXT[] DEFAULT '{}',

  first_seen TIMESTAMPTZ DEFAULT NOW(),

  last_seen TIMESTAMPTZ DEFAULT NOW(),

  order_count INT DEFAULT 0
);

-- ============================================================
-- 4. Storage Bucket for Bills
-- ============================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('cake-bills', 'cake-bills', true)
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- 5. Order ID Generator
-- ============================================================

CREATE OR REPLACE FUNCTION generate_order_id()
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  d TEXT;
  n TEXT;
BEGIN

  d := TO_CHAR(NOW(), 'YYYYMMDD');

  SELECT LPAD((COUNT(*) + 1)::TEXT, 4, '0')
  INTO n
  FROM orders
  WHERE DATE(created_at) = CURRENT_DATE;

  RETURN 'CS-' || d || '-' || n;

END;
$$;

-- ============================================================
-- 6. Auto Update updated_at
-- ============================================================

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_updated_at ON orders;

CREATE TRIGGER orders_updated_at
BEFORE UPDATE ON orders
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS sessions_updated_at ON wa_sessions;

CREATE TRIGGER sessions_updated_at
BEFORE UPDATE ON wa_sessions
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

-- ============================================================
-- 7. Row Level Security
-- ============================================================

ALTER TABLE wa_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE wa_contacts ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- 8. Block Public Access
-- Backend should use SERVICE ROLE KEY
-- ============================================================

DO $$
BEGIN

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE policyname = 'deny_all_orders'
  ) THEN
    CREATE POLICY deny_all_orders
    ON orders
    FOR ALL
    USING (false);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE policyname = 'deny_all_sessions'
  ) THEN
    CREATE POLICY deny_all_sessions
    ON wa_sessions
    FOR ALL
    USING (false);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE policyname = 'deny_all_contacts'
  ) THEN
    CREATE POLICY deny_all_contacts
    ON wa_contacts
    FOR ALL
    USING (false);
  END IF;

END;
$$;

-- ============================================================
-- 9. Cleanup Old Sessions Function
-- ============================================================

CREATE OR REPLACE FUNCTION cleanup_old_sessions()
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN

  DELETE FROM wa_sessions
  WHERE updated_at < NOW() - INTERVAL '24 hours';

END;
$$;

-- ============================================================
-- Setup Complete
-- ============================================================