-- Add shop ownership and member-scoped access to the five core Takes Credit tables.
create table if not exists public.shops (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null,
 shop_type text not null default '',
 language text not null default 'auto',
 service_mode text not null default 'KHATA' check (service_mode in ('KHATA','DHABA')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);

create table if not exists public.shop_members (
 id uuid primary key default gen_random_uuid(),
 shop_id uuid not null references public.shops(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 role text not null check (role in ('OWNER','HELPER')),
 created_at timestamptz not null default now(),
 unique (shop_id,user_id)
);

alter table public.products add column if not exists shop_id uuid references public.shops(id) on delete cascade;
alter table public.khata_customers add column if not exists shop_id uuid references public.shops(id) on delete cascade;
alter table public.bills add column if not exists shop_id uuid references public.shops(id) on delete cascade;
alter table public.bill_items add column if not exists shop_id uuid references public.shops(id) on delete cascade;
alter table public.audit_logs add column if not exists shop_id uuid references public.shops(id) on delete cascade;

create or replace function public.is_shop_member(p_shop_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.shop_members m where m.shop_id = p_shop_id and m.user_id = auth.uid()) $$;

create or replace function public.is_shop_owner(p_shop_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.shop_members m where m.shop_id = p_shop_id and m.user_id = auth.uid() and m.role = 'OWNER') $$;

create or replace function public.add_shop_creator_as_owner()
returns trigger language plpgsql security definer set search_path = public
as $$ begin
 insert into public.shop_members (shop_id,user_id,role) values (new.id,new.owner_id,'OWNER') on conflict (shop_id,user_id) do nothing;
 return new;
end $$;

drop trigger if exists shop_creator_membership on public.shops;
create trigger shop_creator_membership after insert on public.shops for each row execute function public.add_shop_creator_as_owner();
revoke all on function public.add_shop_creator_as_owner() from public;

alter table public.shops enable row level security;
alter table public.shop_members enable row level security;
alter table public.products enable row level security;
alter table public.khata_customers enable row level security;
alter table public.bills enable row level security;
alter table public.bill_items enable row level security;
alter table public.audit_logs enable row level security;

revoke all on function public.is_shop_member(uuid) from public;
revoke all on function public.is_shop_owner(uuid) from public;
grant execute on function public.is_shop_member(uuid) to authenticated;
grant execute on function public.is_shop_owner(uuid) to authenticated;

drop policy if exists shops_member_select on public.shops;
create policy shops_member_select on public.shops for select to authenticated using (public.is_shop_member(id));
drop policy if exists shops_owner_insert on public.shops;
create policy shops_owner_insert on public.shops for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists shops_owner_update on public.shops;
create policy shops_owner_update on public.shops for update to authenticated using (public.is_shop_owner(id)) with check (public.is_shop_owner(id) and owner_id = auth.uid());
drop policy if exists shops_owner_delete on public.shops;
create policy shops_owner_delete on public.shops for delete to authenticated using (public.is_shop_owner(id) and owner_id = auth.uid());

drop policy if exists shop_members_member_select on public.shop_members;
create policy shop_members_member_select on public.shop_members for select to authenticated using (public.is_shop_member(shop_id));
drop policy if exists shop_members_owner_insert on public.shop_members;
create policy shop_members_owner_insert on public.shop_members for insert to authenticated with check (public.is_shop_owner(shop_id));
drop policy if exists shop_members_owner_update on public.shop_members;
create policy shop_members_owner_update on public.shop_members for update to authenticated using (public.is_shop_owner(shop_id)) with check (public.is_shop_owner(shop_id));
drop policy if exists shop_members_owner_delete on public.shop_members;
create policy shop_members_owner_delete on public.shop_members for delete to authenticated using (public.is_shop_owner(shop_id) and user_id <> auth.uid());

drop policy if exists products_member_select on public.products;
create policy products_member_select on public.products for select to authenticated using (public.is_shop_member(shop_id));
drop policy if exists products_owner_insert on public.products;
create policy products_owner_insert on public.products for insert to authenticated with check (public.is_shop_owner(shop_id));
drop policy if exists products_owner_update on public.products;
create policy products_owner_update on public.products for update to authenticated using (public.is_shop_owner(shop_id)) with check (public.is_shop_owner(shop_id));
drop policy if exists products_owner_delete on public.products;
create policy products_owner_delete on public.products for delete to authenticated using (public.is_shop_owner(shop_id));

drop policy if exists customers_member_select on public.khata_customers;
create policy customers_member_select on public.khata_customers for select to authenticated using (public.is_shop_member(shop_id));
drop policy if exists customers_member_insert on public.khata_customers;
create policy customers_member_insert on public.khata_customers for insert to authenticated with check (public.is_shop_member(shop_id));
drop policy if exists customers_member_update on public.khata_customers;
create policy customers_member_update on public.khata_customers for update to authenticated using (public.is_shop_member(shop_id)) with check (public.is_shop_member(shop_id));
drop policy if exists customers_owner_delete on public.khata_customers;
create policy customers_owner_delete on public.khata_customers for delete to authenticated using (public.is_shop_owner(shop_id));

drop policy if exists bills_member_select on public.bills;
create policy bills_member_select on public.bills for select to authenticated using (public.is_shop_member(shop_id));
drop policy if exists bills_member_insert on public.bills;
create policy bills_member_insert on public.bills for insert to authenticated with check (public.is_shop_member(shop_id) and (customer_id is null or exists (select 1 from public.khata_customers c where c.id = customer_id and c.shop_id = public.bills.shop_id)));
drop policy if exists bills_owner_update on public.bills;
create policy bills_owner_update on public.bills for update to authenticated using (public.is_shop_owner(shop_id)) with check (public.is_shop_owner(shop_id));
drop policy if exists bills_owner_delete on public.bills;
create policy bills_owner_delete on public.bills for delete to authenticated using (public.is_shop_owner(shop_id));

drop policy if exists bill_items_member_select on public.bill_items;
create policy bill_items_member_select on public.bill_items for select to authenticated using (public.is_shop_member(shop_id));
drop policy if exists bill_items_member_insert on public.bill_items;
create policy bill_items_member_insert on public.bill_items for insert to authenticated with check (public.is_shop_member(shop_id) and exists (select 1 from public.bills b where b.id = bill_id and b.shop_id = public.bill_items.shop_id) and (product_id is null or exists (select 1 from public.products p where p.id = product_id and p.shop_id = public.bill_items.shop_id)));
drop policy if exists bill_items_owner_update on public.bill_items;
create policy bill_items_owner_update on public.bill_items for update to authenticated using (public.is_shop_owner(shop_id)) with check (public.is_shop_owner(shop_id));
drop policy if exists bill_items_owner_delete on public.bill_items;
create policy bill_items_owner_delete on public.bill_items for delete to authenticated using (public.is_shop_owner(shop_id));

drop policy if exists audit_logs_owner_select on public.audit_logs;
create policy audit_logs_owner_select on public.audit_logs for select to authenticated using (public.is_shop_owner(shop_id));
drop policy if exists audit_logs_owner_insert on public.audit_logs;
create policy audit_logs_owner_insert on public.audit_logs for insert to authenticated with check (public.is_shop_owner(shop_id));
