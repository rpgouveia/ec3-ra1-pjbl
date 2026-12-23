-- Fase 4: ataques de autorizacao (IDOR) como testes pgTAP.
-- Rodar com: npm run db:test   (cada arquivo roda numa transacao com rollback)
-- Ataques na camada da API (token adulterado, chave como Bearer) ficam em docs/ATAQUES_FASE4.md.

begin;
-- No remoto, a CLI conecta com um papel temporario (cli_login_postgres) que e membro de
-- postgres, mas nao herda as permissoes dele. Assumir postgres explicitamente funciona
-- nos dois ambientes; por isso o arquivo usa "set local role postgres", e nao "reset role".
set local role postgres;
create extension if not exists pgtap with schema extensions;
-- No remoto, o pgTAP pode estar num schema fora do search_path do papel que a CLI usa.
-- Poe o schema onde ele estiver no search_path, so nesta transacao.
select set_config('search_path',
  (select quote_ident(n.nspname) from pg_extension e join pg_namespace n on n.oid = e.extnamespace
    where e.extname = 'pgtap') || ', public', true);
select plan(24);

-- ===== Dados de teste, inseridos como postgres (ignora GRANT e RLS) =====
-- ids fixos: se os testes de B buscassem os dados de A por titulo, o proprio RLS
-- esconderia a linha, a subconsulta viria vazia e o teste passaria sem testar nada.
insert into auth.users (id) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),  -- usuario A
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');  -- usuario B

insert into public.books (id, user_id, title, system, edition) overriding system value values
  (1001, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Numenera', 'Cypher System', '2a'),
  (1002, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Livro de B', 'Sistema B', '1a');

insert into public.authors (id, user_id, name) overriding system value values
  (2001, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Monte Cook'),
  (2002, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Autor de B');

insert into public.book_authors (book_id, author_id, user_id, position) values
  (1001, 2001, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 0),
  (1002, 2002, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 0);

-- ===== Controles positivos: sem eles, um banco que negasse tudo passaria em todos os ataques =====
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}', true);
set local role authenticated;

select isnt_empty($$ select id from public.books where id = 1001 $$,
  'controle: A ve o proprio livro');
select isnt_empty($$ update public.books set status = 'Lendo' where id = 1001 returning id $$,
  'controle: A edita o proprio livro');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"}', true);
select lives_ok($$ select public.save_book(p_title => 'Outro de B', p_system => 'S', p_edition => '1',
                                            p_status => 'Quero', p_authors => array['Autor de B']) $$,
  'controle: B cria o proprio livro pela save_book');

-- ===== Ataques de B contra A (tabela da Fase 4) =====
select is_empty($$ select id from public.books where id = 1001 $$,
  '1: B nao le o livro de A');
select is_empty($$ update public.books set title = 'Hackeado' where id = 1001 returning id $$,
  '2a: B nao edita o livro de A');
select is_empty($$ delete from public.books where id = 1001 returning id $$,
  '2b: B nao apaga o livro de A');
select throws_ok($$ insert into public.books (title, system, edition, user_id)
                    values ('X', 'S', '1', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') $$,
  '42501', null, '3: B nao cria livro com user_id de A');
select throws_ok($$ update public.books set user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' where id = 1002 $$,
  '42501', null, '4: B nao troca o user_id do proprio livro para A');
select is_empty($$ select id from public.authors where id = 2001 $$,
  '7a: B nao le os autores de A');
select is_empty($$ select book_id from public.book_authors where book_id = 1001 $$,
  '7b: B nao le as ligacoes de A');
select throws_ok($$ insert into public.book_authors (book_id, author_id, position) values (1002, 2001, 5) $$,
  '23503', null, '8: B nao liga o proprio livro a um autor de A');
select throws_ok($$ insert into public.book_authors (book_id, author_id, position) values (1001, 2002, 5) $$,
  '23503', null, '9: B nao liga o livro de A a um autor proprio');
select is_empty($$ delete from public.book_authors where book_id = 1001 returning book_id $$,
  '10: B nao apaga uma ligacao de A');
select is_empty($$ update public.authors set name = 'Hackeado' where id = 2001 returning id $$,
  '11: B nao renomeia um autor de A');
select throws_ok($$ select public.save_book(p_id => 1001, p_title => 'Hackeado', p_system => 'S',
                                             p_edition => '1', p_status => 'Quero', p_authors => array['Hacker']) $$,
  'P0002', null, '12: B nao edita o livro de A pela save_book');
select throws_ok($$ insert into public.authors (name, user_id) values ('Falso', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') $$,
  '42501', null, 'E2: B nao cria autor com user_id de A');
select throws_ok($$ update public.books set created_at = '2001-01-01' where id = 1002 $$,
  '42501', null, 'E3: B nao muda o created_at do proprio livro');

-- ===== Dados invalidos (como A) =====
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"}', true);
select throws_ok($$ insert into public.books (title, system, edition) values ('   ', 'S', '1') $$,
  '23514', null, '6: titulo so com espacos e recusado');

-- ===== Visitante sem login =====
set local role postgres;
set local role anon;
select throws_ok($$ select id from public.books $$,
  '42501', null, '5: sem login nao lista livros');
select throws_ok($$ select public.save_book(p_title => 'X', p_system => 'S', p_edition => '1', p_status => 'Quero') $$,
  '42501', null, '13: sem login nao chama save_book');
select throws_ok($$ select id from public.authors $$,
  '42501', null, 'E1: sem login nao lista autores');

-- ===== Os dados de A continuam intactos (conferido como postgres, sem RLS) =====
set local role postgres;
select is((select title from public.books where id = 1001), 'Numenera',
  'final: titulo do livro de A intacto');
select is((select count(*) from public.book_authors where book_id = 1001), 1::bigint,
  'final: ligacao do livro de A intacta');
select is((select name from public.authors where id = 2001), 'Monte Cook',
  'final: autor de A intacto');

select * from finish();
rollback;
