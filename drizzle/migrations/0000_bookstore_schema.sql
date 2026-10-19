-- Roles
create type public.app_role as enum ('admin', 'user');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create policy "Users can read own roles" on public.user_roles
  for select to authenticated using (user_id = auth.uid());

-- First account to sign up becomes the store admin
create or replace function public.assign_first_admin()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.user_roles where role = 'admin') then
    insert into public.user_roles (user_id, role) values (new.id, 'admin');
  end if;
  return new;
end;
$$;
create trigger on_auth_user_created_assign_admin
  after insert on auth.users for each row execute function public.assign_first_admin();

-- Categories
create table public.categories (
  slug text primary key,
  name text not null,
  description text not null default '',
  sort_order int not null default 0
);
grant select on public.categories to anon, authenticated;
grant insert, update, delete on public.categories to authenticated;
grant all on public.categories to service_role;
alter table public.categories enable row level security;
create policy "Anyone can view categories" on public.categories for select to anon, authenticated using (true);
create policy "Admins manage categories" on public.categories for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

-- Books
create table public.books (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  author text not null default '',
  category_slug text not null references public.categories(slug) on update cascade,
  description text not null default '',
  price numeric(10,2) not null check (price >= 0),
  mrp numeric(10,2),
  stock int not null default 0 check (stock >= 0),
  image_url text,
  featured boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.books to anon, authenticated;
grant insert, update, delete on public.books to authenticated;
grant all on public.books to service_role;
alter table public.books enable row level security;
create policy "Anyone can view books" on public.books for select to anon, authenticated using (true);
create policy "Admins insert books" on public.books for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins update books" on public.books for update to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins delete books" on public.books for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end; $$;
create trigger books_touch before update on public.books for each row execute function public.touch_updated_at();

-- Store settings (single row)
create table public.store_settings (
  id int primary key default 1 check (id = 1),
  whatsapp_number text not null default '',
  phone text not null default '',
  address text not null default '',
  updated_at timestamptz not null default now()
);
grant select on public.store_settings to anon, authenticated;
grant update on public.store_settings to authenticated;
grant all on public.store_settings to service_role;
alter table public.store_settings enable row level security;
create policy "Anyone can view settings" on public.store_settings for select to anon, authenticated using (true);
create policy "Admins update settings" on public.store_settings for update to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

-- Orders (Cash on Delivery)
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity (start with 1001),
  customer_name text not null,
  phone text not null,
  address text not null,
  city text not null default '',
  pincode text not null default '',
  notes text not null default '',
  items jsonb not null,
  total numeric(10,2) not null,
  payment_method text not null default 'cod',
  status text not null default 'pending',
  created_at timestamptz not null default now()
);
grant select, update, delete on public.orders to authenticated;
grant all on public.orders to service_role;
alter table public.orders enable row level security;
create policy "Admins view orders" on public.orders for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy "Admins update orders" on public.orders for update to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins delete orders" on public.orders for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

-- Place a COD order: prices come from the database, stock is reduced atomically
create or replace function public.place_order(
  _name text, _phone text, _address text, _city text, _pincode text, _notes text, _items jsonb
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  _item jsonb;
  _book public.books%rowtype;
  _qty int;
  _total numeric(10,2) := 0;
  _lines jsonb := '[]'::jsonb;
  _order_number bigint;
begin
  if coalesce(length(trim(_name)), 0) < 2 or length(_name) > 100 then raise exception 'Please enter your name'; end if;
  if _phone !~ '^[0-9+ ]{10,15}$' then raise exception 'Please enter a valid phone number'; end if;
  if coalesce(length(trim(_address)), 0) < 5 or length(_address) > 500 then raise exception 'Please enter your full address'; end if;
  if length(coalesce(_city,'')) > 100 or length(coalesce(_pincode,'')) > 10 or length(coalesce(_notes,'')) > 500 then raise exception 'Some details are too long'; end if;
  if jsonb_typeof(_items) <> 'array' or jsonb_array_length(_items) = 0 or jsonb_array_length(_items) > 50 then raise exception 'Your cart is empty'; end if;

  for _item in select * from jsonb_array_elements(_items) loop
    _qty := (_item->>'quantity')::int;
    if _qty is null or _qty < 1 or _qty > 100 then raise exception 'Invalid quantity'; end if;
    select * into _book from public.books where id = (_item->>'book_id')::uuid for update;
    if not found then raise exception 'A book in your cart is no longer available'; end if;
    if _book.stock < _qty then raise exception 'Only % left of "%"', _book.stock, _book.title; end if;
    update public.books set stock = stock - _qty where id = _book.id;
    _total := _total + _book.price * _qty;
    _lines := _lines || jsonb_build_object('book_id', _book.id, 'title', _book.title, 'price', _book.price, 'quantity', _qty);
  end loop;

  insert into public.orders (customer_name, phone, address, city, pincode, notes, items, total)
  values (trim(_name), trim(_phone), trim(_address), trim(coalesce(_city,'')), trim(coalesce(_pincode,'')), trim(coalesce(_notes,'')), _lines, _total)
  returning order_number into _order_number;

  return jsonb_build_object('order_number', _order_number, 'total', _total);
end;
$$;
grant execute on function public.place_order(text, text, text, text, text, text, jsonb) to anon, authenticated;

-- Storage policies for book images (bucket created separately)
create policy "Admins upload book images" on storage.objects for insert to authenticated
  with check (bucket_id = 'book-images' and public.has_role(auth.uid(), 'admin'));
create policy "Admins update book images" on storage.objects for update to authenticated
  using (bucket_id = 'book-images' and public.has_role(auth.uid(), 'admin'));
create policy "Admins delete book images" on storage.objects for delete to authenticated
  using (bucket_id = 'book-images' and public.has_role(auth.uid(), 'admin'));

-- Seed data
insert into public.categories (slug, name, description, sort_order) values
  ('school-textbooks', 'School Textbooks', 'Class 1 to 12, all boards', 1),
  ('competitive-exams', 'Competitive Exams', 'UPSC, SSC, Banking & more', 2),
  ('engineering', 'Engineering', 'JEE & B.Tech essentials', 3),
  ('medical', 'Medical', 'NEET & MBBS preparation', 4),
  ('children', 'Children''s Books', 'Stories & early learning', 5),
  ('literature', 'Novels & Literature', 'Fiction, classics & more', 6);

insert into public.store_settings (id, whatsapp_number, phone, address) values (1, '919000000000', '+91 90000 00000', 'Kolkata, West Bengal');

insert into public.books (title, author, category_slug, description, price, mrp, stock, image_url, featured) values
  ('Mathematics for Class 10', 'R. K. Sharma', 'school-textbooks', 'Complete syllabus coverage with solved examples, practice exercises and previous year board questions.', 425, 499, 40, '/images/books/mathematics.jpg', true),
  ('Science for Class 9', 'Anita Verma', 'school-textbooks', 'Physics, chemistry and biology explained with clear diagrams and activity-based learning.', 380, 450, 35, '/images/books/science.jpg', false),
  ('English Grammar & Composition', 'S. C. Gupta', 'school-textbooks', 'Grammar rules, usage, letter and essay writing for middle and high school students.', 275, 320, 50, '/images/books/english-grammar.jpg', true),
  ('General Knowledge 2026', 'Editorial Board', 'competitive-exams', 'Latest edition with current affairs, history, polity, economy and practice questions for all competitive exams.', 299, 350, 60, '/images/books/general-knowledge.jpg', true),
  ('Engineering Physics', 'Dr. M. N. Rao', 'engineering', 'Core physics concepts for first-year B.Tech students with numerical problems and lab basics.', 540, 620, 20, '/images/books/engineering-physics.jpg', false),
  ('Biology for NEET', 'Dr. Priya Sen', 'medical', 'Chapter-wise theory, diagrams and MCQs covering plant, animal and human biology for NEET.', 650, 795, 25, '/images/books/biology-neet.jpg', true),
  ('The Curious Elephant', 'Meera Das', 'children', 'A warm picture-book story about a little elephant who loves to read under the banyan tree.', 199, 250, 30, '/images/books/curious-elephant.jpg', true),
  ('River of Dawn', 'Arjun Mitra', 'literature', 'A quiet, beautiful novel about family, memory and a boatman''s life on the river.', 349, 399, 15, '/images/books/river-of-dawn.jpg', false);