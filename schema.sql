-- Run in Supabase SQL Editor. This schema enforces admin-only card creation on the server.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'user' check (role in ('user','admin'))
);
create table if not exists public.flashcards (
  id uuid primary key default gen_random_uuid(),
  word text not null,
  book text not null check (book in ('Word Smart 1','Word Smart 2')),
  section text not null,
  back_image_url text,
  created_at timestamptz not null default now()
);
create table if not exists public.user_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  card_id uuid not null references public.flashcards(id) on delete cascade,
  status text not null check (status in ('mastered','again')),
  updated_at timestamptz not null default now(),
  primary key(user_id,card_id)
);
create table if not exists public.bookmarks (
  user_id uuid not null references auth.users(id) on delete cascade,
  card_id uuid not null references public.flashcards(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,card_id)
);
create table if not exists public.custom_sections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.custom_section_cards (
  section_id uuid not null references public.custom_sections(id) on delete cascade,
  card_id uuid not null references public.flashcards(id) on delete cascade,
  position int not null default 0,
  primary key(section_id,card_id),
  unique(card_id)
);
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin'); $$;
alter table public.profiles enable row level security;
alter table public.flashcards enable row level security;
alter table public.user_progress enable row level security;
alter table public.bookmarks enable row level security;
alter table public.custom_sections enable row level security;
alter table public.custom_section_cards enable row level security;
create policy "read own profile" on public.profiles for select using (id=auth.uid());
create policy "read cards signed in" on public.flashcards for select to authenticated using (true);
create policy "admin insert cards" on public.flashcards for insert to authenticated with check (public.is_admin());
create policy "admin update cards" on public.flashcards for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin delete cards" on public.flashcards for delete to authenticated using (public.is_admin());
create policy "own progress all" on public.user_progress for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "own bookmarks all" on public.bookmarks for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "own custom sections all" on public.custom_sections for all to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
create policy "own custom cards" on public.custom_section_cards for all to authenticated using (exists(select 1 from public.custom_sections s where s.id=section_id and s.user_id=auth.uid())) with check (exists(select 1 from public.custom_sections s where s.id=section_id and s.user_id=auth.uid()));
-- Prevent users from changing their own role: no insert/update/delete policy on profiles.
insert into storage.buckets(id,name,public) values('flashcard-backs','flashcard-backs',true) on conflict(id) do nothing;
create policy "read back images" on storage.objects for select using (bucket_id='flashcard-backs');
create policy "admin upload back images" on storage.objects for insert to authenticated with check (bucket_id='flashcard-backs' and public.is_admin());
create policy "admin update back images" on storage.objects for update to authenticated using (bucket_id='flashcard-backs' and public.is_admin()) with check (bucket_id='flashcard-backs' and public.is_admin());
create policy "admin delete back images" on storage.objects for delete to authenticated using (bucket_id='flashcard-backs' and public.is_admin());
-- After creating your account, replace YOUR_AUTH_USER_UUID with the user's auth.users id:
-- insert into public.profiles(id,role) values('YOUR_AUTH_USER_UUID','admin')
-- on conflict(id) do update set role='admin';
