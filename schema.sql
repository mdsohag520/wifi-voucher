create table public.profiles(id uuid primary key references auth.users on delete cascade, email text, name text,
  role text not null default 'customer' check (role in ('superadmin','admin','customer')));
create table public.routers(id uuid primary key default gen_random_uuid(), name text not null,
  admin_id uuid references public.profiles on delete set null);
create table public.router_secrets(router_id uuid primary key references public.routers on delete cascade,
  token text not null default replace(gen_random_uuid()::text,'-',''));
create table public.packages(id uuid primary key default gen_random_uuid(),
  router_id uuid not null references public.routers on delete cascade, name text not null,
  minutes int not null check (minutes>0), speed_kbps int not null default 0 check (speed_kbps>=0),
  price numeric not null default 0 check (price>=0));
create table public.vouchers(id uuid primary key default gen_random_uuid(),
  router_id uuid not null references public.routers on delete cascade, customer_id uuid references public.profiles on delete set null,
  package_name text not null, minutes int not null, speed_kbps int not null, price numeric not null,
  code text unique, status text not null check (status in ('pending','approved','rejected')),
  synced boolean not null default false, used_at timestamptz, created_at timestamptz not null default now());

create function public.new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into profiles(id,email,name) values(new.id,new.email,new.raw_user_meta_data->>'name'); return new; end $$;
create trigger on_new_user after insert on auth.users for each row execute function public.new_user();
create function public.new_router() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into router_secrets(router_id) values(new.id); return new; end $$;
create trigger on_new_router after insert on public.routers for each row execute function public.new_router();

create function public.is_super() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from profiles where id=auth.uid() and role='superadmin') $$;
create function public.manages(r uuid) returns boolean language sql stable security definer set search_path=public as
$$ select is_super() or exists(select 1 from routers where id=r and admin_id=auth.uid()) $$;

alter table public.profiles enable row level security;
alter table public.routers enable row level security;
alter table public.router_secrets enable row level security;
alter table public.packages enable row level security;
alter table public.vouchers enable row level security;
create policy p_read on public.profiles for select to authenticated using (id=auth.uid() or is_super()
  or exists(select 1 from vouchers v where v.customer_id=profiles.id and manages(v.router_id)));
create policy r_read on public.routers for select to authenticated using (true);
create policy r_super on public.routers for all to authenticated using (is_super()) with check (is_super());
create policy s_read on public.router_secrets for select to authenticated using (manages(router_id));
create policy k_read on public.packages for select to authenticated using (true);
create policy k_write on public.packages for all to authenticated using (manages(router_id)) with check (manages(router_id));
create policy v_read on public.vouchers for select to authenticated using (customer_id=auth.uid() or manages(router_id));

create function public.new_code() returns text language sql volatile as
$$ select substr(x,1,4)||'-'||substr(x,5,4) from (select upper(replace(gen_random_uuid()::text,'-','')) x) t $$;

create function public.set_router_admin(p_router uuid, p_email text) returns void language plpgsql security definer set search_path=public as $$
declare u uuid; old uuid;
begin
  if not is_super() then raise exception 'অনুমতি নেই'; end if;
  select id into u from profiles where lower(email)=lower(trim(p_email));
  if u is null then raise exception 'এই ইমেইলে কেউ সাইনআপ করেনি'; end if;
  select admin_id into old from routers where id=p_router;
  update routers set admin_id=u where id=p_router;
  update profiles set role='admin' where id=u and role='customer';
  update profiles set role='customer' where id=old and role='admin' and not exists(select 1 from routers where admin_id=old);
end $$;

create function public.order_voucher(p_package uuid) returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'লগইন করুন'; end if;
  if (select count(*) from vouchers where customer_id=auth.uid() and status='pending')>=3 then raise exception 'আগের অর্ডারগুলো অনুমোদনের অপেক্ষায় আছে'; end if;
  insert into vouchers(router_id,customer_id,package_name,minutes,speed_kbps,price,status)
  select router_id,auth.uid(),name,minutes,speed_kbps,price,'pending' from packages where id=p_package;
end $$;

create function public.decide_order(p_id uuid, p_ok boolean) returns void language plpgsql security definer set search_path=public as $$
begin
  update vouchers set status=case when p_ok then 'approved' else 'rejected' end, code=case when p_ok then new_code() end
  where id=p_id and status='pending' and manages(router_id);
  if not found then raise exception 'অর্ডার পাওয়া যায়নি'; end if;
end $$;

create function public.make_vouchers(p_package uuid, p_qty int) returns void language plpgsql security definer set search_path=public as $$
declare k packages;
begin
  select * into k from packages where id=p_package;
  if k.id is null or not manages(k.router_id) then raise exception 'অনুমতি নেই'; end if;
  insert into vouchers(router_id,package_name,minutes,speed_kbps,price,code,status)
  select k.router_id,k.name,k.minutes,k.speed_kbps,k.price,new_code(),'approved' from generate_series(1,least(greatest(p_qty,1),100));
end $$;

-- router functions (token based)
create function public.router_pull(p_token text) returns json language sql security definer set search_path=public as $$
  select json_build_object('v', coalesce(string_agg(concat_ws(',',v.code,v.speed_kbps,v.speed_kbps,0,0,v.minutes,0), E'\n'),''))
  from vouchers v join router_secrets s using(router_id) where s.token=p_token and v.status='approved' and not v.synced $$;
create function public.router_ack(p_token text, p_codes text) returns void language sql security definer set search_path=public as $$
  update vouchers v set synced=true from router_secrets s where s.router_id=v.router_id and s.token=p_token and v.code=any(string_to_array(p_codes,',')) $$;
create function public.router_used(p_token text, p_codes text) returns void language sql security definer set search_path=public as $$
  update vouchers v set used_at=now() from router_secrets s where s.router_id=v.router_id and s.token=p_token and v.used_at is null and v.code=any(string_to_array(p_codes,',')) $$;

revoke execute on function public.set_router_admin(uuid,text), public.order_voucher(uuid), public.decide_order(uuid,boolean), public.make_vouchers(uuid,int) from public, anon;
grant execute on function public.set_router_admin(uuid,text), public.order_voucher(uuid), public.decide_order(uuid,boolean), public.make_vouchers(uuid,int) to authenticated;
