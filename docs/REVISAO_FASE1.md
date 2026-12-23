# Revisão da Fase 1: GRANT, RLS, `USING` e `WITH CHECK`

Respostas às três perguntas de [MIGRACAO_SUPABASE.md](MIGRACAO_SUPABASE.md), com as correções da revisão e as evidências dos testes locais:

- [`database/teste_rls.sql`](../database/teste_rls.sql): resultados `com_politica = 1`, `sem_politica = 0`, `rls_desligado = 1`
- [`database/teste_harden.sql`](../database/teste_harden.sql): `42501` ao alterar `created_at` ou enviar `user_id`; `23514` com título só de tab ou com espaço no fim

## 1. Qual a diferença entre GRANT e RLS?

**Minha resposta:** GRANT concede permissão ou acesso a um recurso. RLS é uma segurança de acesso ao recurso, como uma chave de acesso para um usuário específico.

**Revisão:** a parte do GRANT está certa. A comparação do RLS com uma chave não descreve bem o mecanismo.

- **GRANT** dá permissão a um **papel** sobre uma **tabela ou coluna**. É tudo ou nada: o papel `authenticated` pode ou não pode rodar `SELECT` em `books`. O GRANT não sabe de quem é cada linha.
- **RLS** é um **filtro por linha**. Para cada linha, o Postgres avalia a condição da política, e a linha passa ou não passa.

O ponto principal: **todo usuário logado usa o mesmo papel, `authenticated`**. O GRANT não diferencia o usuário A do B. Só o RLS, com `auth.uid()` dentro da política, sabe *quem* é o usuário e compara isso com o `user_id` de cada linha. Por isso as duas camadas são necessárias.

| Camada | Quando bloqueia | Exemplo nos testes |
|---|---|---|
| GRANT | erro `42501` na hora, antes de olhar qualquer linha | alterar `created_at` em `teste_harden.sql` |
| RLS (`USING`) | sem erro, a linha simplesmente some | `sem_politica = 0` em `teste_rls.sql` |

## 2. Por que o UPDATE precisa de `USING` e de `WITH CHECK`?

**Minha resposta:** `USING` verifica antes da mudança e `WITH CHECK` verifica depois.

**Revisão:** correto. O "por quê" é que **um UPDATE envolve duas versões da linha**:

- `USING` decide **quais linhas existentes podem ser alvo**. Assim, B não edita os livros de A.
- `WITH CHECK` decide **o que a linha pode virar**. Sem ele, B poderia editar um livro dele e mudar o `user_id` para o de A, plantando um livro na conta de outra pessoa.

As falhas são diferentes:

| Cláusula | Quando barra |
|---|---|
| `USING` | zero linhas afetadas, sem erro (por isso a Fase 3 usa `.select()` no update e no delete) |
| `WITH CHECK` | erro `42501`, mensagem "new row violates row-level security policy" |

Detalhe do Postgres: **se uma política de UPDATE omitir o `WITH CHECK`, o Postgres reutiliza a expressão do `USING`**. Em `books_update_own`, o resultado seria o mesmo sem ele. Escrever os dois deixa a intenção explícita. Eles passam a ser diferentes quando a regra pede, por exemplo: "só pode editar livros com status `Quero`, mas pode mudar o status para qualquer valor".

Desde a migration `harden_books`, o `user_id` nem chega ao `WITH CHECK` pela API: `authenticated` não tem GRANT de update nessa coluna, então o GRANT barra antes, com `42501`. O `WITH CHECK` fica como segunda camada.

## 3. O que acontece se eu ligar o RLS e não criar nenhuma política?

**Minha resposta:** o usuário autenticado não enxerga nada, porque não há políticas de acesso definidas.

**Revisão:** correto. O RLS nega tudo por padrão: sem política, nenhuma linha passa.

- **A negação vale por comando.** No caso `sem_politica`, ainda existiam as políticas de insert, update e delete, mas sem a de **SELECT** a leitura deu 0. Cada comando precisa da sua política.
- **SELECT, UPDATE e DELETE** retornam vazio, sem erro. O **INSERT** dá erro `42501`.
- **Quem ignora o RLS:** o dono da tabela, o `postgres` e o papel `service_role`, que tem o atributo `BYPASSRLS`. Por isso a chave `secret` nunca vai para o `frontend/`: com ela a API roda como `service_role`, e o RLS deixa de existir.

O caso `rls_desligado = 1` mostra o outro lado: com o RLS desligado, o GRANT sozinho deixou um usuário qualquer ler o livro de outro. É o erro de configuração mais comum em projetos Supabase.

## Resumo

- GRANT responde "este **papel** pode usar esta tabela ou coluna?"
- RLS responde "este **usuário** pode ver ou mudar **esta linha**?"
- `USING` filtra as linhas que já existem. `WITH CHECK` valida como a linha fica depois da escrita.
- RLS ligado sem política significa ninguém, exceto quem tem `BYPASSRLS`.
- Uma falha de GRANT gera erro. Uma falha de `USING` não gera erro: volta vazio.
