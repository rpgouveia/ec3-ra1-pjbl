-- RPG Shelf: tabela books (MySQL -> Postgres/Supabase)

create table public.books (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid()
             references auth.users (id) on delete cascade,
  title      text not null check (char_length(trim(title))   between 1 and 255),
  system     text not null check (char_length(trim(system))  between 1 and 100),
  publisher  text check (char_length(publisher) <= 255),
  author     text check (char_length(author) <= 255),
  edition    text not null check (char_length(trim(edition)) between 1 and 50),
  status     text not null default 'Quero'
             check (status in ('Quero', 'Tenho', 'Lendo', 'Lido')),
  notes      text check (char_length(notes) <= 5000),
  created_at timestamptz not null default now()
);

-- Duplicidade vale por usuario. O lower() mantem o comportamento do MySQL,
-- que por padrao nao diferencia maiusculas de minusculas.
-- Comecar por user_id tambem acelera o filtro das politicas de RLS.
create unique index books_unique_per_user
  on public.books (user_id, lower(title), lower(system), lower(edition));

-- Camada 1: GRANT decide quais papeis alcancam a tabela pela API.
-- "anon" (visitante sem login) nao recebe nada.
revoke all on public.books from anon, authenticated;
grant select, insert, update, delete on public.books to authenticated;

-- Camada 2: RLS decide quais linhas cada usuario enxerga e altera.
alter table public.books enable row level security;

create policy "books_select_own" on public.books
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "books_insert_own" on public.books
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "books_update_own" on public.books
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "books_delete_own" on public.books
  for delete to authenticated
  using ((select auth.uid()) = user_id);
