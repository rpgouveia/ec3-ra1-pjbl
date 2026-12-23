-- Fase 3b: autores como muitos-para-muitos.
-- As politicas de RLS ficam na migration seguinte (authors_policies).

-- 1. Alvo das chaves estrangeiras compostas: (id, user_id) precisa ser unico.
--    id ja e unico; o par existe so para a FK poder exigir "mesmo dono".
alter table public.books
  add constraint books_id_user_id_key unique (id, user_id);

-- 2. Cadastro de autores de cada usuario.
create table public.authors (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid()
             references auth.users (id) on delete cascade,
  name       text not null
             check (char_length(name) between 1 and 255 and name !~ '^\s|\s$'),
  created_at timestamptz not null default now(),
  constraint authors_id_user_id_key unique (id, user_id)
);

-- Mesmo autor uma vez por usuario, sem diferenciar maiusculas.
-- Comecar por user_id tambem atende o filtro das politicas.
create unique index authors_unique_per_user
  on public.authors (user_id, lower(name));

-- 3. Ligacao livro-autor, com a ordem de exibicao.
--    As FKs compostas garantem no banco que livro, autor e ligacao tem o mesmo dono:
--    nao existe ligacao "meu livro + autor de outra pessoa", com ou sem RLS.
create table public.book_authors (
  book_id   bigint   not null,
  author_id bigint   not null,
  user_id   uuid     not null default auth.uid(),
  position  smallint not null check (position between 0 and 9),
  primary key (book_id, author_id),
  constraint book_authors_position_key unique (book_id, position),
  constraint book_authors_book_fkey foreign key (book_id, user_id)
    references public.books (id, user_id) on delete cascade,
  constraint book_authors_author_fkey foreign key (author_id, user_id)
    references public.authors (id, user_id) on delete cascade
);

-- book_id ja e coberto pela PK. Estes atendem a FK do autor e o filtro por dono.
create index book_authors_author_idx on public.book_authors (author_id, user_id);
create index book_authors_user_idx on public.book_authors (user_id);

-- 4. GRANT: o usuario logado so escreve nas colunas que a aplicacao precisa.
--    Sem update: trocar autores e apagar as ligacoes e inserir de novo.
revoke all on public.authors from anon, authenticated;
grant select on public.authors to authenticated;
grant insert (name) on public.authors to authenticated;

revoke all on public.book_authors from anon, authenticated;
grant select, delete on public.book_authors to authenticated;
grant insert (book_id, author_id, position) on public.book_authors to authenticated;

-- 5. RLS ligado. Sem politicas ainda: tudo negado ate a migration authors_policies.
alter table public.authors enable row level security;
alter table public.book_authors enable row level security;

-- 6. Dados existentes: cada books.author vira UM autor (nao ha regra confiavel
--    para separar "A, B e C"). Roda como postgres, entao ignora GRANT e RLS.
insert into public.authors (user_id, name)
select user_id, regexp_replace(author, '^\s+|\s+$', '', 'g')
from public.books
where regexp_replace(coalesce(author, ''), '^\s+|\s+$', '', 'g') <> ''
on conflict (user_id, lower(name)) do nothing;

insert into public.book_authors (book_id, author_id, user_id, position)
select b.id, a.id, b.user_id, 0
from public.books b
join public.authors a
  on a.user_id = b.user_id
 and lower(a.name) = lower(regexp_replace(b.author, '^\s+|\s+$', '', 'g'))
where regexp_replace(coalesce(b.author, ''), '^\s+|\s+$', '', 'g') <> '';

-- 7. A coluna antiga sai. O GRANT de insert/update nela some junto.
alter table public.books drop column author;
