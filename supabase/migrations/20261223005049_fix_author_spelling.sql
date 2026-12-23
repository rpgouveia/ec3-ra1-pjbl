-- Correcao: mudar so as maiusculas de um autor na edicao do livro nao era salvo.
-- Causa: a save_book insere autores com "on conflict do nothing" e liga pelo lower(name),
-- entao a grafia do primeiro cadastro nunca mudava.

-- 1. A funcao e security invoker, entao precisa do GRANT e da policy para atualizar autores.
--    O PATCH direto pela API tambem pode renomear autores proprios; a mudanca vale para
--    todos os livros ligados a esse cadastro. user_id, id e created_at continuam protegidos.
grant update (name) on public.authors to authenticated;

create policy "authors_update_own" on public.authors
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);


-- 2. save_book: igual a versao anterior, com o passo 3b novo.
--    "create or replace" com a mesma assinatura mantem dono e permissoes
--    (execute so para authenticated, definido na migration save_book_function).
create or replace function public.save_book(
  p_title     text,
  p_system    text,
  p_edition   text,
  p_status    text,
  p_publisher text   default null,
  p_notes     text   default null,
  p_authors   text[] default '{}',
  p_id        bigint default null   -- null = criar; preenchido = editar
)
returns public.books
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_book    public.books;
  v_authors text[];
begin
  -- 1. Autores: sem espaco nas pontas, sem vazios, sem repetidos (sem diferenciar
  --    maiusculas). Fica a grafia e a posicao da primeira ocorrencia.
  select coalesce(array_agg(d.name order by d.first_pos), '{}')
    into v_authors
  from (
    select min(s.ord) as first_pos,
           (array_agg(s.trimmed order by s.ord))[1] as name
    from (
      select regexp_replace(t.raw, '^\s+|\s+$', '', 'g') as trimmed, t.ord
      from unnest(coalesce(p_authors, '{}')) with ordinality as t(raw, ord)
    ) s
    where s.trimmed <> ''
    group by lower(s.trimmed)
  ) d;

  if cardinality(v_authors) > 10 then
    raise exception 'Um livro pode ter no máximo 10 autores.'
      using errcode = '23514';  -- mesmo codigo de um check do banco
  end if;

  -- 2. Livro. O RLS decide: no update, um livro de outra pessoa simplesmente nao e encontrado.
  if p_id is null then
    insert into public.books (title, system, publisher, edition, status, notes)
    values (p_title, p_system, p_publisher, p_edition, p_status, p_notes)
    returning * into v_book;
  else
    update public.books
       set title     = p_title,
           system    = p_system,
           publisher = p_publisher,
           edition   = p_edition,
           status    = p_status,
           notes     = p_notes
     where id = p_id
    returning * into v_book;

    if not found then
      raise exception 'Livro não encontrado'
        using errcode = 'P0002';  -- no_data_found; o api.ts converte em NotFoundError
    end if;
  end if;

  -- 3. Autores novos entram; os que ja existem para este usuario sao reaproveitados.
  insert into public.authors (name)
  select unnest(v_authors)
  on conflict (user_id, lower(name)) do nothing;

  -- 3b. Na edicao, corrige a grafia de autores que ja existem quando mudam so as maiusculas.
  --     O autor e um cadastro unico do usuario: a grafia nova vale em todos os livros dele.
  --     O filtro por dono repete o que a politica de update garante (defesa em profundidade).
  if p_id is not null then
    update public.authors a
       set name = t.name
      from unnest(v_authors) as t(name)
     where a.user_id = v_book.user_id
       and lower(a.name) = lower(t.name)
       and a.name <> t.name;
  end if;

  -- 4. Troca as ligacoes do livro pela lista nova, na ordem recebida.
  delete from public.book_authors
   where book_id = v_book.id;

  insert into public.book_authors (book_id, author_id, position)
  select v_book.id, a.id, (t.ord - 1)::smallint
  from unnest(v_authors) with ordinality as t(name, ord)
  join public.authors a
    on a.user_id = v_book.user_id
   and lower(a.name) = lower(t.name);

  return v_book;
end;
$$;
