-- 1. Remove a permissão ampla
revoke insert, update on public.books from authenticated;

-- 2. Devolve só as colunas do formulário
grant update (title, system, publisher, author, edition, status, notes)
  on public.books to authenticated;
  
grant insert (title, system, publisher, author, edition, status, notes)
  on public.books to authenticated;

-- 3. Recusa espaço, tab ou quebra de linha nas pontas
alter table public.books
  add constraint books_title_trimmed
    check (title !~ '^\s|\s$'),
  add constraint books_system_trimmed
    check (system !~ '^\s|\s$'),
  add constraint books_edition_trimmed
    check (edition !~ '^\s|\s$');