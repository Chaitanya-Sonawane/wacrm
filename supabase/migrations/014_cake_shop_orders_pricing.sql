-- ============================================================
-- 014_cake_shop_orders_pricing.sql
-- Adds pricing fields and payment screenshot URL to cake_shop_orders.
-- Idempotent — safe to run multiple times.
-- ============================================================

ALTER TABLE cake_shop_orders
  ADD COLUMN IF NOT EXISTS total_amount          NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS advance_amount        NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS remaining_amount      NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS payment_screenshot_url TEXT;
