create policy "authors_select_own" on public.authors
	for select to authenticated
	using ((select auth.uid()) = user_id);

create policy "authors_insert_own" on public.authors
	for insert to authenticated
	with check ((select auth.uid()) = user_id);

create policy "book_authors_select_own" on public.book_authors
	for select to authenticated
	using ((select auth.uid()) = user_id);

create policy "book_authors_insert_own" on public.book_authors
	for insert to authenticated
	with check ((select auth.uid()) = user_id);

create policy "book_authors_delete_own" on public.book_authors
	for delete to authenticated
	using ((select auth.uid()) = user_id);
