begin;

-- dono (1111...) com um livro
insert into auth.users (id) values ('11111111-1111-1111-1111-111111111111');
insert into public.books (user_id, title, system, edition)
values ('11111111-1111-1111-1111-111111111111', 'Tormenta20', 'Tormenta', '1a');

-- caso 1: dono logado, com politica
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
set local role authenticated;
select count(*) as com_politica from public.books;

-- caso 2: mesmo dono, sem politica de leitura
reset role;
drop policy "books_select_own" on public.books;
set local role authenticated;
select count(*) as sem_politica from public.books;

-- caso 3: outro usuario (2222...), RLS desligado
reset role;
alter table public.books disable row level security;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222"}', true);
set local role authenticated;
select count(*) as rls_desligado from public.books;

rollback;
