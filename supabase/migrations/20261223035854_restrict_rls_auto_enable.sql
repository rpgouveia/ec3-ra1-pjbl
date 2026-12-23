-- Security Advisor (lints 0028 e 0029): public.rls_auto_enable() e SECURITY DEFINER
-- e podia ser executada por anon e authenticated via /rest/v1/rpc/rls_auto_enable.
--
-- A funcao nao e de uma migration deste projeto: o Supabase a cria quando o projeto
-- remoto e criado com "Enable RLS on new tables automatically" (event trigger que liga
-- o RLS em tabelas novas). Ninguem precisa chama-la pela API.
--
-- Revogar o EXECUTE nao desliga o recurso: a permissao sobre a funcao de um trigger e
-- verificada quando o trigger e criado, nao a cada disparo.
--
-- O banco local nao tem a funcao, por isso o revoke so roda se ela existir.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
