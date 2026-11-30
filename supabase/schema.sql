-- Takes Credit: requested five-table schema (PostgreSQL / Supabase)
create extension if not exists pgcrypto;
create table if not exists products (
 id uuid primary key default gen_random_uuid(), name text not null, aliases jsonb not null default '[]'::jsonb,
 base_unit text not null default 'piece', price_per_unit numeric(12,2) not null default 0,
 stock_qty numeric(12,3) not null default 0, low_stock_threshold numeric(12,3) not null default 0,
 is_active boolean not null default true, updated_at timestamptz not null default now()
);
create table if not exists khata_customers (
 id uuid primary key default gen_random_uuid(), name text not null, phone text, upi_id text,
 current_balance numeric(12,2) not null default 0, updated_at timestamptz not null default now()
);
create table if not exists bills (
 id uuid primary key default gen_random_uuid(), service_mode text not null check(service_mode in ('KHATA','DHABA')),
 customer_id uuid references khata_customers(id), token_or_table text, total_amount numeric(12,2) not null default 0,
 payment_status text not null default 'UNPAID', payment_method text, created_by_role text not null default 'OWNER',
 sync_status text not null default 'PENDING', created_at timestamptz not null default now()
);
create table if not exists bill_items (
 id uuid primary key default gen_random_uuid(), bill_id uuid not null references bills(id) on delete cascade,
 product_id uuid references products(id), spoken_text text not null, pricing_mode text not null default 'QUANTITY',
 quantity numeric(12,3) not null default 1, unit_price numeric(12,2) not null default 0,
 line_total numeric(12,2) not null default 0, confidence_score numeric(4,3) not null default 1,
 needs_review boolean not null default false
);
create table if not exists audit_logs (
 id uuid primary key default gen_random_uuid(), actor_role text not null, action_type text not null,
 target_table text not null, target_id uuid, old_value_json jsonb, new_value_json jsonb,
 pin_verified boolean not null default false, created_at timestamptz not null default now()
);
-- Deny API reads/writes by default until a real auth identity and shop tenancy policy are configured.
alter table products enable row level security;
alter table khata_customers enable row level security;
alter table bills enable row level security;
alter table bill_items enable row level security;
alter table audit_logs enable row level security;
-- Follow with supabase/tenancy.sql to add shops, shop_members, tenant columns, and member-scoped RLS policies.
