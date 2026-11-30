-- SQLite mirror. The browser prototype persists locally in IndexedDB; this schema is for a trusted sync service.
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS shops (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, name TEXT NOT NULL, shop_type TEXT NOT NULL DEFAULT '',
 language TEXT NOT NULL DEFAULT 'auto', service_mode TEXT NOT NULL DEFAULT 'KHATA' CHECK(service_mode IN ('KHATA','DHABA')),
 created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shop_members (
 id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('OWNER','HELPER')),
 created_at TEXT NOT NULL, UNIQUE(shop_id,user_id)
);
CREATE TABLE IF NOT EXISTS products (
 id TEXT PRIMARY KEY, shop_id TEXT REFERENCES shops(id) ON DELETE CASCADE,
 name TEXT NOT NULL, aliases TEXT NOT NULL DEFAULT '[]', base_unit TEXT NOT NULL,
 price_per_unit NUMERIC NOT NULL DEFAULT 0, stock_qty NUMERIC NOT NULL DEFAULT 0,
 low_stock_threshold NUMERIC NOT NULL DEFAULT 0, is_active INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS khata_customers (
 id TEXT PRIMARY KEY, shop_id TEXT REFERENCES shops(id) ON DELETE CASCADE,
 name TEXT NOT NULL, phone TEXT, upi_id TEXT, current_balance NUMERIC NOT NULL DEFAULT 0, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS bills (
 id TEXT PRIMARY KEY, shop_id TEXT REFERENCES shops(id) ON DELETE CASCADE,
 service_mode TEXT NOT NULL CHECK(service_mode IN ('KHATA','DHABA')),
 customer_id TEXT REFERENCES khata_customers(id), token_or_table TEXT, total_amount NUMERIC NOT NULL DEFAULT 0,
 payment_status TEXT NOT NULL DEFAULT 'UNPAID', payment_method TEXT, created_by_role TEXT NOT NULL DEFAULT 'OWNER',
 sync_status TEXT NOT NULL DEFAULT 'PENDING', created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS bill_items (
 id TEXT PRIMARY KEY, shop_id TEXT REFERENCES shops(id) ON DELETE CASCADE,
 bill_id TEXT NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
 product_id TEXT REFERENCES products(id), spoken_text TEXT NOT NULL, pricing_mode TEXT NOT NULL DEFAULT 'QUANTITY',
 quantity NUMERIC NOT NULL DEFAULT 1, unit_price NUMERIC NOT NULL DEFAULT 0, line_total NUMERIC NOT NULL DEFAULT 0,
 confidence_score NUMERIC NOT NULL DEFAULT 1, needs_review INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id TEXT PRIMARY KEY, shop_id TEXT REFERENCES shops(id) ON DELETE CASCADE,
 actor_role TEXT NOT NULL, action_type TEXT NOT NULL, target_table TEXT NOT NULL,
 target_id TEXT, old_value_json TEXT, new_value_json TEXT, pin_verified INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
