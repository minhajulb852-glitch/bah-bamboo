create table profiles(id uuid primary key references auth.users on delete cascade,is_admin boolean not null default false);
create table categories(id uuid primary key default gen_random_uuid(),name text not null unique,sort int not null default 0);
create table menu_items(id uuid primary key default gen_random_uuid(),category_id uuid references categories on delete set null,name text not null,description text not null default '',full_price numeric check(full_price>=0),half_price numeric check(half_price>=0),veg boolean not null default true,available boolean not null default true,featured boolean not null default false,sort int not null default 0,image_url text);
create table restaurant_settings(id int primary key check(id=1),name text not null,logo_url text,banner_url text,whatsapp text not null,phone text not null default '',hours text not null default '',address text not null default '',delivery_charge numeric not null default 0 check(delivery_charge>=0),currency text not null default '₹',is_open boolean not null default true);
create table orders(id uuid primary key default gen_random_uuid(),customer_name text not null,phone text,order_type text not null check(order_type in('Delivery','Takeaway')),address text,subtotal numeric not null default 0,delivery_charge numeric not null default 0,total numeric not null default 0,status text not null default 'Pending' check(status in('Pending','Accepted','Preparing','Completed','Cancelled')),created_at timestamptz not null default now());
create table order_items(id uuid primary key default gen_random_uuid(),order_id uuid not null references orders on delete cascade,name text not null,portion text not null,qty int not null,amount numeric not null);

create function is_admin() returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from profiles where id=auth.uid() and is_admin)$$;
create function new_user() returns trigger language plpgsql security definer set search_path=public as $$begin insert into profiles(id) values(new.id);return new;end$$;
create trigger on_user after insert on auth.users for each row execute function new_user();

do $$declare t text;begin
 foreach t in array array['profiles','categories','menu_items','restaurant_settings','orders','order_items'] loop execute format('alter table %I enable row level security',t);end loop;
 foreach t in array array['categories','menu_items','restaurant_settings'] loop
  execute format('create policy read on %I for select using(true)',t);
  execute format('create policy admin on %I for all using(is_admin()) with check(is_admin())',t);
 end loop;
 foreach t in array array['orders','order_items'] loop execute format('create policy admin on %I for all using(is_admin()) with check(is_admin())',t);end loop;
end$$;
create policy own on profiles for select using(id=auth.uid());

-- Customers can only order through this function; prices come from the database.
create function place_order(p_name text,p_phone text,p_type text,p_address text,p_items jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare o uuid;x jsonb;m menu_items;v numeric;q int;s numeric:=0;d numeric:=0;l jsonb:='[]';st restaurant_settings;
begin
 select * into st from restaurant_settings where id=1;
 if not st.is_open then raise exception 'Restaurant is closed';end if;
 if coalesce(trim(p_name),'')='' or length(p_name)>60 or length(coalesce(p_phone,''))>60 or length(coalesce(p_address,''))>300 then raise exception 'Check your details';end if;
 if p_type='Delivery' then if coalesce(trim(p_address),'')='' then raise exception 'Address required';end if;d:=st.delivery_charge;end if;
 if jsonb_array_length(p_items) not between 1 and 50 then raise exception 'Invalid cart';end if;
 insert into orders(customer_name,phone,order_type,address) values(p_name,p_phone,p_type,case when p_type='Delivery' then p_address end) returning id into o;
 for x in select * from jsonb_array_elements(p_items) loop
  select * into m from menu_items where id=(x->>'id')::uuid and available;
  v:=case x->>'portion' when 'full' then m.full_price when 'half' then m.half_price end;
  q:=(x->>'qty')::int;
  if v is null or q is null or q not between 1 and 50 then raise exception 'An item is unavailable. Refresh the menu.';end if;
  insert into order_items(order_id,name,portion,qty,amount) values(o,m.name,initcap(x->>'portion'),q,v*q);
  s:=s+v*q;l:=l||jsonb_build_object('name',m.name,'portion',initcap(x->>'portion'),'qty',q,'amount',v*q);
 end loop;
 update orders set subtotal=s,delivery_charge=d,total=s+d where id=o;
 return jsonb_build_object('lines',l,'subtotal',s,'delivery',d,'total',s+d);
end$$;
grant execute on function place_order to anon,authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('food','food',true,5242880,array['image/jpeg','image/png','image/webp']);
create policy food_admin on storage.objects for all to authenticated using(bucket_id='food' and public.is_admin()) with check(bucket_id='food' and public.is_admin());

insert into restaurant_settings(id,name,whatsapp,phone) values(1,'BAH BAMBOO RESTAURANT','918876189625','+91 8876189625');
insert into categories(name,sort) values('Chowmin & Roll',0),('Roll, Momo & Rice',1),('Fried Rice & Others',2);
insert into menu_items(sort,name,full_price,half_price,veg,category_id)
select v.n,v.name,v.f::numeric,v.h::numeric,v.veg,c.id from(values
(1,'Veg Chowmin',50,30,true,0),(2,'Egg Chowmin',60,40,false,0),(3,'Chicken Chowmin',80,50,false,0),(4,'Veg Roll',40,null,true,0),(5,'Tea',null,null,true,0),
(6,'Egg Roll',50,null,false,1),(7,'Chicken Roll',70,null,false,1),(8,'Chicken Momo',100,50,false,1),(9,'Chicken Dum Biryani',130,70,false,1),(10,'Rice',null,null,true,1),
(11,'Chicken Fried Rice',90,50,false,2),(12,'Chicken Pokara',100,50,false,2),(13,'Chicken Mughlai Paratha',70,null,false,2),(14,'Egg Mughlai Paratha',60,null,false,2),(15,'Puri Sabji',20,null,true,2),(16,'Paratha Sabji',30,null,true,2)
)v(n,name,f,h,veg,cs) join categories c on c.sort=v.cs;
