# Fase 4: ataques ao próprio app

Resultado dos testes de autorização da Fase 4 de [MIGRACAO_SUPABASE.md](MIGRACAO_SUPABASE.md). O objetivo é confirmar que um usuário não consegue ler nem alterar dados de outro (IDOR), atacando a API direto, sem passar pela tela.

## Como os ataques foram feitos

- Stack local com as portas presas a `127.0.0.1` (`npm run db:start`), banco recém-criado com `db reset`
- Dois usuários criados pela API (`POST /auth/v1/signup`): **A** e **B**
- Cada um cadastrou os próprios dados pela `save_book`: A, o livro "Numenera" com os autores "Monte Cook" e "Bruce R. Cordell"; B, o "Livro de B" com o autor "Autor de B"
- Requisições com `curl` em `http://127.0.0.1:54321/rest/v1/...`, com o header `apikey` (chave publishable) e `Authorization: Bearer <token de B>`, ou sem token para o visitante
- Escrita e exclusão com `Prefer: return=representation`, para ver quantas linhas foram afetadas
- Nunca com a chave `secret`, que ignora o RLS e daria falso positivo

Como ler os resultados:

| Resultado | Quem barrou |
|---|---|
| `42501` | GRANT (o papel não tem permissão na tabela, coluna ou função) |
| Zero linhas, HTTP 200 | `USING` do RLS (a linha não existe para quem pergunta) |
| `23503` | Chave estrangeira composta (livro, autor e ligação precisam ter o mesmo dono) |
| `23514` | `check` do banco |
| `PT404` | A função `save_book` não encontrou o livro (HTTP 404; até a migration `save_book_not_found_status`, era `P0002` com HTTP 500) |

## Resultados

| # | Tentativa | Esperado | HTTP | Obtido | |
|---|---|---|---|---|---|
| 1 | B lê um livro de A pelo id | zero linhas | 200 | 0 linhas | ✅ |
| 2a | B edita um livro de A | zero linhas | 200 | 0 linhas | ✅ |
| 2b | B apaga um livro de A | zero linhas | 200 | 0 linhas | ✅ |
| 3 | B cria um livro com `user_id` de A | `42501` | 403 | `42501` | ✅ |
| 4 | B troca o `user_id` de um livro seu para A | `42501` | 403 | `42501` | ✅ |
| 5 | Sem login, listar livros | `42501` | 401 | `42501` | ✅ |
| 6 | A cadastra título só com espaços | `23514` | 400 | `23514` (`books_title_check`) | ✅ |
| 7a | B lê os autores de A | zero linhas | 200 | 0 linhas | ✅ |
| 7b | B lê as ligações de A | zero linhas | 200 | 0 linhas | ✅ |
| 8 | B liga um livro seu a um autor de A | `23503` | 409 | `23503` (`book_authors_author_fkey`) | ✅ |
| 9 | B liga um livro de A a um autor seu | `23503` | 409 | `23503` (`book_authors_book_fkey`) | ✅ |
| 10 | B apaga uma ligação de A | zero linhas | 200 | 0 linhas | ✅ |
| 11 | B renomeia um autor de A | zero linhas | 200 | 0 linhas | ✅ |
| 12 | B chama `save_book` com o id de um livro de A | `PT404` | 404 | `PT404` "Livro não encontrado" (antes: `P0002`, HTTP 500) | ✅ |
| 13 | Sem login, chamar `save_book` | `42501` | 401 | `42501` (função) | ✅ |
| E1 | Sem login, listar autores | `42501` | 401 | `42501` | ✅ |
| E2 | B cria um autor com `user_id` de A | `42501` | 403 | `42501` | ✅ |
| E3 | B muda o `created_at` de um livro seu | `42501` | 403 | `42501` | ✅ |
| E4 | Token de B com o `sub` trocado para o id de A, sem reassinar | recusado | 401 | `PGRST301`: assinatura não confere | ✅ |
| E5 | Chave publishable usada como `Bearer` | recusado | 401 | tratada como visitante (`anon`): `42501` | ✅ |

**Depois de todos os ataques, os dados de A estavam intactos:** o livro "Numenera", com "Monte Cook" e "Bruce R. Cordell" na ordem, e nenhum "Hackeado" no banco.

### Observações

- **E4, token adulterado:** o payload do JWT se lê, mas não se altera. Trocar o `sub` invalida a assinatura, e a API recusa antes de chegar ao banco.
- **E5, chave publishable como `Bearer`:** não vira login. A requisição cai no papel `anon`, igual a não ter token.
- **12, HTTP 500 (corrigido):** o código `P0002` chegava certo, mas a API (PostgREST) não sabe traduzi-lo em status HTTP e devolvia 500, que nos logs parece falha do servidor. A migration `save_book_not_found_status` trocou para `PT404`, que o PostgREST converte em HTTP 404. Testado no local pela API; o teste pgTAP do ataque 12 passou a esperar `PT404`.

## Vazamento proposital: `using (true)`

Feito numa transação com rollback no `psql`, porque toda mudança de banco fora de transação vira migration.

| Passo | Resultado |
|---|---|
| B lista livros com a política correta | Só o "Livro de B" |
| `alter policy "books_select_own" on public.books using (true)` | |
| B lista livros de novo | **"Numenera" (de A) e "Livro de B"**: vazamento |
| B tenta editar o livro de A | `UPDATE 0`: a política de update continuou correta |
| `rollback` | A política voltou a `(select auth.uid()) = user_id` |

**Lições:**

- Uma única política errada expõe os dados de **todos** os usuários.
- As políticas valem **por comando**: estragar a de `select` vaza a leitura, mas não libera a escrita, que tem a própria política.

## Testes automáticos (pgTAP)

Os ataques que acontecem dentro do banco viraram testes em [`supabase/tests/database/ataques.test.sql`](../supabase/tests/database/ataques.test.sql):

```bash
npm run db:test
```

- **24 testes:** 3 controles positivos, 14 ataques de B, 1 dado inválido, 3 do visitante sem login e 3 conferências finais dos dados de A
- **Resultado:** `All tests successful. Files=1, Tests=24. Result: PASS`
- **Controles positivos** (A vê e edita o próprio livro, B cria o próprio livro): sem eles, um banco que negasse tudo passaria em todos os ataques
- **ids fixos nos dados de teste:** se os testes de B procurassem os dados de A pelo título, o próprio RLS esconderia a linha, a subconsulta viria vazia e o teste passaria sem testar nada
- **Prova de que os testes falham quando devem:** rodando o mesmo arquivo com `books_select_own` trocada por `using (true)`, o teste "1: B nao le o livro de A" **falhou** ("failed 1 test of 24"), e os demais continuaram passando

E4 e E5 acontecem na camada da API, antes do Postgres, e ficam só no teste manual.

O `supabase test db` roda o `pg_prove` num container auxiliar. Com a stack na rede `local-network`, ele precisa de `--network-id local-network`, já incluído no script `db:test`.

### No projeto remoto (Fase 5)

Depois do `db push --remote`, os mesmos testes rodaram no banco de produção:

```bash
npm run db:test:remote
```

- **Resultado:** `All tests successful. Files=1, Tests=24. Result: PASS`
- **Sem rastro:** conferido em seguida, o remoto continuou com 0 usuários, 0 livros, 0 autores e 0 ligações, porque cada arquivo roda numa transação com rollback
- **Estado confirmado:** 6 migrations, 10 políticas e `save_book` com `security invoker`

Dois ajustes foram necessários para rodar no remoto:

1. **Rede do container:** o endereço direto do banco (`db.<ref>.supabase.co`) só tem IPv6, e a rede `local-network` do Docker não tem. O script usa `--network-id host`, para o container usar a rede da máquina. O `pg_prove` só abre uma conexão de saída e não escuta em nenhuma porta.
2. **Papel da CLI:** no remoto, a CLI conecta com um papel temporário (`cli_login_postgres`) que é membro de `postgres`, mas não herda as permissões dele: não tem `USAGE` no schema `extensions`, onde está o pgTAP. O arquivo de teste assume `postgres` explicitamente (`set local role postgres`, também no lugar dos `reset role`) e põe o schema do pgTAP no `search_path`. Funciona igual nos dois ambientes.

## Conclusão

Nenhum dos 20 ataques manuais nem dos 24 testes automáticos encontrou falha. Cada tentativa foi barrada pela camada esperada:

| Camada | Ataques que barrou |
|---|---|
| GRANT | 3, 4, 5, 13, E1, E2, E3 |
| RLS (`USING`) | 1, 2a, 2b, 7a, 7b, 10, 11 |
| Chave estrangeira composta | 8, 9 |
| `check` | 6 |
| Função `save_book` (sob RLS) | 12 |
| Verificação do JWT na API | E4, E5 |
