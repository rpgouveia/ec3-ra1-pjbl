\set ON_ERROR_ROLLBACK on
\set VERBOSITY verbose
begin;

insert into auth.users (id) values ('11111111-1111-1111-1111-111111111111');

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111"}', true);
set local role authenticated;
select current_user, auth.uid();

-- T1: livro normal (esperado: funciona, user_id preenchido pelo default)
insert into public.books (title, system, edition)
values ('Tormenta20', 'Tormenta', '1a')
returning id, user_id, title, created_at;

-- T2: alterar created_at (esperado: 42501)
update public.books set created_at = '2001-01-01' where title = 'Tormenta20';

-- T3: inserir enviando user_id, mesmo o proprio (esperado: 42501)
insert into public.books (user_id, title, system, edition)
values ('11111111-1111-1111-1111-111111111111', 'Ordem Paranormal', 'OP', '1a');

-- T4: titulo so com tab (esperado: 23514)
insert into public.books (title, system, edition)
values (E'\t', 'Tormenta', '1a');

-- T5: "Tormenta " com espaco no fim (esperado: 23514)
insert into public.books (title, system, edition)
values ('Tormenta ', 'Tormenta', '1a');

-- conferencia: so o livro do T1 deve existir
select count(*) as livros_no_fim from public.books;

rollback;
