-- Skema Database PostgreSQL untuk Kedai Jajanan Kayyisa
-- Mendukung inisialisasi otomatis, trigger updated_at, dan sinkronisasi inkremental (?since=<timestamp>)

CREATE OR REPLACE FUNCTION trigger_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Tabel Produk (products)
CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(128) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  category VARCHAR(20) NOT NULL CHECK (category IN ('Makanan', 'Minuman')),
  description TEXT NOT NULL DEFAULT '',
  price NUMERIC(14, 2) NOT NULL CHECK (price >= 0),
  cost_price NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
  price_options JSONB NOT NULL DEFAULT '[]'::jsonb,
  variations JSONB NOT NULL DEFAULT '[]'::jsonb,
  available BOOLEAN NOT NULL DEFAULT TRUE,
  image_url TEXT,
  artwork_id VARCHAR(40),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_updated_at ON products (updated_at);
CREATE INDEX IF NOT EXISTS idx_products_category_available ON products (category, available);

DROP TRIGGER IF EXISTS set_products_updated_at ON products;
CREATE TRIGGER set_products_updated_at
  BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- 2. Tabel Pesanan (orders)
CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(128) PRIMARY KEY,
  order_number VARCHAR(64) NOT NULL,
  customer_id VARCHAR(128),
  customer_uid VARCHAR(128),
  customer_name VARCHAR(100) NOT NULL,
  customer_whatsapp VARCHAR(20) NOT NULL DEFAULT '',
  order_type VARCHAR(32) NOT NULL CHECK (order_type IN ('Ambil di Tempat', 'Antar ke Alamat')),
  delivery_address TEXT NOT NULL DEFAULT '',
  payment_method VARCHAR(20) NOT NULL CHECK (payment_method IN ('Tunai', 'Transfer', 'QRIS')),
  notes TEXT NOT NULL DEFAULT '',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  total_cost NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
  status VARCHAR(32) NOT NULL CHECK (status IN ('Menunggu Konfirmasi', 'Diproses', 'Selesai', 'Dibatalkan')),
  source VARCHAR(16) NOT NULL CHECK (source IN ('Online', 'Kasir')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_order_number_unique ON orders (order_number);
CREATE INDEX IF NOT EXISTS idx_orders_updated_at ON orders (updated_at);
CREATE INDEX IF NOT EXISTS idx_orders_status_created_at ON orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders (customer_id);

DROP TRIGGER IF EXISTS set_orders_updated_at ON orders;
CREATE TRIGGER set_orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- 3. Tabel Akun Pelanggan (customers)
CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(128) PRIMARY KEY,
  uid VARCHAR(128),
  username VARCHAR(64),
  name VARCHAR(100) NOT NULL,
  address TEXT NOT NULL,
  phone VARCHAR(20) NOT NULL,
  password_hash VARCHAR(255) NOT NULL DEFAULT '',
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_username_unique
  ON customers (LOWER(username))
  WHERE username IS NOT NULL AND username <> '';
CREATE INDEX IF NOT EXISTS idx_customers_updated_at ON customers (updated_at);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers (phone);
CREATE INDEX IF NOT EXISTS idx_customers_uid ON customers (uid);

DROP TRIGGER IF EXISTS set_customers_updated_at ON customers;
CREATE TRIGGER set_customers_updated_at
  BEFORE UPDATE ON customers
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- 4. Tabel Pengeluaran Keuangan (expenses)
CREATE TABLE IF NOT EXISTS expenses (
  id VARCHAR(128) PRIMARY KEY,
  title VARCHAR(140) NOT NULL,
  category VARCHAR(80) NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  expense_date DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expenses_updated_at ON expenses (updated_at);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses (expense_date DESC);

DROP TRIGGER IF EXISTS set_expenses_updated_at ON expenses;
CREATE TRIGGER set_expenses_updated_at
  BEFORE UPDATE ON expenses
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- 5. Tabel Klaim Reward (reward_claims)
CREATE TABLE IF NOT EXISTS reward_claims (
  id VARCHAR(128) PRIMARY KEY,
  month_key CHAR(7) NOT NULL,
  rank INTEGER NOT NULL CHECK (rank >= 1 AND rank <= 20),
  customer_id VARCHAR(128) NOT NULL,
  customer_uid VARCHAR(128),
  customer_name VARCHAR(100) NOT NULL,
  customer_phone VARCHAR(20) NOT NULL,
  prize_title VARCHAR(160) NOT NULL,
  voucher_code VARCHAR(40) NOT NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reward_claims_voucher_unique ON reward_claims (voucher_code);
CREATE INDEX IF NOT EXISTS idx_reward_claims_updated_at ON reward_claims (updated_at);
CREATE INDEX IF NOT EXISTS idx_reward_claims_month_rank ON reward_claims (month_key, rank);

DROP TRIGGER IF EXISTS set_reward_claims_updated_at ON reward_claims;
CREATE TRIGGER set_reward_claims_updated_at
  BEFORE UPDATE ON reward_claims
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- 6. Tabel Pengaturan Toko & Pengumuman (settings)
CREATE TABLE IF NOT EXISTS settings (
  id VARCHAR(64) PRIMARY KEY DEFAULT 'store',
  store_name VARCHAR(100) NOT NULL DEFAULT 'Kedai Jajanan Kayyisa',
  tagline VARCHAR(200) NOT NULL DEFAULT '',
  address VARCHAR(250) NOT NULL DEFAULT '',
  whatsapp_number VARCHAR(20) NOT NULL DEFAULT '',
  custom_logo_url TEXT NOT NULL DEFAULT '',
  wa_opening_template VARCHAR(300) NOT NULL DEFAULT '',
  wa_closing_template VARCHAR(300) NOT NULL DEFAULT '',
  reward_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  spreadsheet_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  announcements JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_settings_updated_at ON settings (updated_at);

DROP TRIGGER IF EXISTS set_settings_updated_at ON settings;
CREATE TRIGGER set_settings_updated_at
  BEFORE UPDATE ON settings
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- 7. Tabel Penghapusan / Tombstones (untuk menyebarkan operasi DELETE saat ?since=...)
CREATE TABLE IF NOT EXISTS tombstones (
  id VARCHAR(128) PRIMARY KEY,
  entity_type VARCHAR(32) NOT NULL,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tombstones_updated_at ON tombstones (updated_at);
