-- ============================================================
-- 013_cake_shop_bot.sql
-- Tables required by the cake_shop_bot automation step type.
-- Safe to run multiple times (idempotent).
-- ============================================================

-- Per-user, per-contact conversation state for the ordering flow
CREATE TABLE IF NOT EXISTS cake_shop_sessions (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_id  UUID NOT NULL REFERENCES contacts(id)  ON DELETE CASCADE,
  step        TEXT NOT NULL DEFAULT 'FRESH',
  data        JSONB NOT NULL DEFAULT '{}',
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, contact_id)
);

CREATE INDEX IF NOT EXISTS idx_cake_shop_sessions_user_contact
  ON cake_shop_sessions(user_id, contact_id);

ALTER TABLE cake_shop_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own cake sessions" ON cake_shop_sessions;
CREATE POLICY "Users manage own cake sessions" ON cake_shop_sessions
  FOR ALL USING (auth.uid() = user_id);

-- Orders placed through the bot
CREATE TABLE IF NOT EXISTS cake_shop_orders (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id           UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_id        UUID REFERENCES contacts(id) ON DELETE SET NULL,
  order_id          TEXT UNIQUE NOT NULL,
  occasion          TEXT,
  cake_type         TEXT,
  delivery_datetime TEXT,
  delivery_mode     TEXT,
  address           TEXT,
  cake_message      TEXT,
  customer_name     TEXT,
  status            TEXT NOT NULL DEFAULT 'pending_review',
  payment_status    TEXT NOT NULL DEFAULT 'unpaid',
  bill_url          TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cake_shop_orders_user_id
  ON cake_shop_orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cake_shop_orders_status
  ON cake_shop_orders(user_id, status);

ALTER TABLE cake_shop_orders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own cake orders" ON cake_shop_orders;
CREATE POLICY "Users manage own cake orders" ON cake_shop_orders
  FOR ALL USING (auth.uid() = user_id);

DROP TRIGGER IF EXISTS cake_shop_orders_updated_at ON cake_shop_orders;
CREATE TRIGGER cake_shop_orders_updated_at
  BEFORE UPDATE ON cake_shop_orders
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Storage bucket for generated PDF bills (skip if already exists)
INSERT INTO storage.buckets (id, name, public)
VALUES ('cake-bills', 'cake-bills', true)
ON CONFLICT (id) DO NOTHING;
