# Revisão das Fases 3 e 3b: supabase-js, autores e funções no Postgres

Perguntas para revisar o que as Fases 3 (trocar a API) e 3b (autores muitos-para-muitos) ensinaram, com as respostas, as evidências dos testes locais e as suas contribuições. O plano está em [MIGRACAO_SUPABASE.md](MIGRACAO_SUPABASE.md).

## Fase 3: trocar a API

### 1. Como o supabase-js trata erros, em comparação com o axios?

**Resposta:**

| | axios | supabase-js |
|---|---|---|
| Quando dá erro | **lança** exceção para status fora de 2xx | **não lança**: devolve `{ data, error }` |
| Como identificar o erro | status HTTP (`error.response.status`) | código do Postgres (`error.code`, o SQLSTATE) |
| Se ninguém olhar o erro | o `catch` pega | a falha passa **em silêncio**, com `data: null` |

Por isso toda função do `api.ts` checa `error` e o transforma em exceção. Códigos usados no app:

| Código | Significado |
|---|---|
| `23505` | duplicado (índice único) |
| `23514` | `check` violado |
| `42501` | sem permissão (GRANT) |
| `P0002` | "não encontrado", lançado pela `save_book` |
| `PGRST116` | gerado pela própria API (PostgREST) quando `.single()` não recebe exatamente uma linha |

### 2. O que acontece quando o RLS bloqueia um update ou um delete?

**Resposta:** **nada dá erro.** A consulta funciona e afeta zero linhas. Para o usuário, "não existe", "não é seu" e "deu certo" ficariam iguais. Por isso update e delete usam `.select()`: zero linhas devolvidas viram "Livro não encontrado".

**Evidência:** B tentando ler, editar ou apagar o livro de A recebeu **0 linhas, HTTP 200, sem erro**, e o livro de A continuou intacto.

### 3. `.single()`, `.maybeSingle()` ou array?

Essa foi uma pergunta sua, depois da revisão do seu `updateBook`.

**O bug que a revisão encontrou:** o `updateBook` usava `.single()`. Com zero linhas, o `.single()` devolve o erro `PGRST116` (HTTP 406), o `if (error) throw error` disparava antes, e o `if (!data) throw new NotFoundError()` nunca era alcançado. O usuário veria "Erro ao salvar livro.", em vez de "Livro não encontrado".

**A regra prática:**

- **`.single()`** quando uma linha é **garantida** e a ausência seria um bug. Exemplo: um insert que deu certo sempre devolve uma linha.
- **`.maybeSingle()`** quando **zero é um resultado legítimo**. Exemplos: buscar pelo id da URL, editar por id sob RLS.
- **Array** quando podem vir várias linhas, ou quando só importa quantas foram afetadas (o `deleteBook`).

**O limite do `.maybeSingle()`:** num update cujo filtro pegou duas linhas, ele devolveu erro, mas **as duas linhas já tinham sido alteradas**. Ele avisa, não protege. Quem garante "no máximo uma linha" é o filtro pela chave primária, e quem garante "só as suas" é o RLS.

### 4. Os tipos gerados dizem o que o usuário pode enviar?

**Resposta:** não. O `gen types` reflete as **colunas** da tabela, não os **GRANTs**. O tipo `Insert` de `books` aceitava `user_id` e `created_at`, que o banco recusa com `42501`. Quem impede o envio desses campos no código é o `toPayload`, e no banco, o GRANT por coluna.

Outros dois limites:

- Um `check` não vira união de tipos: `status` vem como `string`, e a união `BookStatus` é escrita à mão.
- Nos argumentos da `save_book`, os opcionais vêm como `p_publisher?: string`, sem `null`. O campo vazio é **omitido**, e a função usa o `default null`.

### 5. Por que os toasts de erro apareciam duplicados?

**Resposta:** o `<StrictMode>` monta cada efeito duas vezes em desenvolvimento, de propósito, para revelar efeitos sem limpeza. Duas requisições, dois toasts.

A correção foi um `AbortController` em cada efeito de carga. Um detalhe que você trouxe no plano: a requisição cancelada **não lança exceção**. O `supabase-js` devolve `error.code === ""`, com a mensagem `"AbortError: ..."`, e esse erro nem é `instanceof Error`. Por isso as telas testam `signal.aborted` antes de mostrar toast ou mudar estado, inclusive no `finally`.

### 6. Vários autores num campo de texto quebrariam o sistema?

Outra pergunta sua, com o livro do Numenera.

**Resposta:** não. O campo era `text`, e "Monte Cook, Bruce R. Cordell e Sean K. Reynolds" é uma string como outra qualquer. Os 7 campos voltaram idênticos do banco, inclusive `ª`, `ç` e `:`. Um apóstrofo também não quebra nada: o `supabase-js` envia JSON, e o Postgres recebe valores, não SQL montado com texto, o que também fecha a porta para SQL injection.

O limite era de **modelagem**: para o banco, eram um valor, não três pessoas. Foi isso que motivou a Fase 3b.

## Fase 3b: autores

### 7. O que é uma chave estrangeira composta e por que usá-la?

**Resposta:** uma foreign key comum garante que o `author_id` exista. A composta `(author_id, user_id) → authors (id, user_id)` garante que exista um autor com esse id **e com esse mesmo dono**. Como `book_authors` tem as duas chaves compostas, a ligação "meu livro + autor de outra pessoa" é impossível no próprio banco, com ou sem RLS. É defesa em profundidade.

**Evidência:** B ligando o próprio livro ao autor de A, ou o livro de A ao próprio autor, recebeu `23503`. Dois detalhes:

- O erro não revela se o id existe: para B, o livro de A e um id inexistente dão o mesmo `23503`.
- O `DETAIL` do erro diz só "Key is not present in table", **sem mostrar os valores da chave**, porque o Postgres omite valores que o usuário não tem permissão para ler.

### 8. Como escrever RLS numa tabela de ligação?

Você escreveu as políticas de `authors` e `book_authors`.

**Resposta:** com as chaves compostas, comparar `user_id` basta. No insert, o `user_id` vem sempre do `default auth.uid()` (o usuário não tem GRANT nessa coluna), e quem barra livro ou autor alheio é a chave composta. Um `exists (...)` repetiria a checagem com uma subconsulta a mais por linha.

**Evidência da pergunta 3 da Fase 1:** logo depois da migration `create_authors`, com o RLS ligado e nenhuma política, o usuário dono do autor viu **0 autores** e teve o insert recusado. Sem política, nem o dono passa.

### 9. Por que uma função no Postgres para salvar o livro?

**Resposta:** salvar um livro com autores é inserir o livro, inserir ou reaproveitar os autores e trocar as ligações. Em várias requisições do navegador, uma falha no meio deixa dados pela metade. A função `save_book`, chamada com `supabase.rpc()`, roda tudo **numa transação**: ou tudo é salvo, ou nada.

**Evidência:** um autor com 256 caracteres falha **depois** de o livro ser inserido, e o livro também não ficou salvo.

### 10. Quais são as três decisões de segurança da `save_book`?

**Resposta:**

1. **`security invoker`:** a função roda com as permissões de quem chama, então GRANT e RLS continuam valendo lá dentro. Com `security definer`, ela rodaria como o dono e ignoraria o RLS. **Evidência:** B chamando a função com o id do livro de A recebeu `P0002`; a mesma função, chamada por B, não enxerga o livro de A.
2. **`set search_path = ''`**, com todos os nomes qualificados (`public.books`). Ninguém consegue fazer a função usar outra tabela ou função com o mesmo nome.
3. **`revoke execute ... from public, anon`.** No Postgres, toda função nova pode ser executada por qualquer papel (`PUBLIC`), e o Supabase ainda concede `execute` a `anon` nas funções do schema `public`. **Evidência:** o visitante sem login recebeu `42501`.

Um detalhe útil: `create or replace` com a **mesma assinatura** mantém o dono e as permissões da função.

### 11. Uma revisão de migration basta para dizer que o sistema funciona?

Essa foi a sua revisão da `save_book`.

**Resposta:** não, e você mostrou por quê. A função estava correta, mas o comentário dela dizia que o frontend convertia `P0002` em `NotFoundError`, e o `api.ts` ainda não fazia isso. Você separou o parecer **da função** do parecer **da integração**, e leu o comentário como uma afirmação a confirmar, não como verdade. Sem a conversão, o "livro não encontrado" cairia no "Erro ao salvar livro.". A conversão entrou no `updateBook` e foi testada: B editando o livro de A pela `save_book` recebe `P0002`, e o `api.ts` lança `NotFoundError`.

### 12. Por que corrigir a grafia de um autor não funcionava?

Um bug que você encontrou na tela.

**Resposta:** a `save_book` inseria autores com `on conflict do nothing` e ligava pelo `lower(name)`. Mandar "Monte Cook" com "monte cook" já cadastrado não inseria nem atualizava nada, e a grafia antiga ficava para sempre.

A correção teve duas partes:

- **A sua:** `grant update (name)` em `authors` e a política `authors_update_own`, com `USING` e `WITH CHECK`.
- **A minha:** na edição, a função atualiza a grafia quando `lower()` é igual e o texto é diferente.

**O que o GRANT abriu:** ele não vale só para a função. Também libera o `PATCH` direto em `/rest/v1/authors`, por onde o usuário pode renomear um autor **próprio** para qualquer nome. Você documentou isso como escolha consciente. **Uma política não consegue comparar o valor antigo com o novo:** o `USING` vê a linha antiga, o `WITH CHECK` vê a nova, e nenhum dos dois vê as duas. Isso exigiria um trigger `before update`. A decisão de não usar trigger, e o motivo, estão no plano.

**Evidência:** B renomeando o autor de A pelo `PATCH` direto alterou 0 linhas, tanto no SQL quanto pela API real.

### 13. Qual a diferença entre `migration up` e `db reset`?

**Resposta:**

| Comando | O que faz | Quando usar |
|---|---|---|
| `migration up` | Aplica só as migrations pendentes; **mantém os dados** | No dia a dia, depois de criar uma migration |
| `db reset` | Apaga o banco e aplica **todas** as migrations do zero | Para validar a sequência inteira, como o `db push` fará num banco remoto vazio |

O `db reset` no fim da Fase 3b confirmou que as 6 migrations funcionam a partir de um banco vazio.

### 14. O que fazer quando a tela não mostra o que o código diz?

**Resposta:** conferir o que o servidor de desenvolvimento está entregando. Na Fase 3b, os detalhes do livro mostravam "—" com os autores gravados no banco e o código certo em disco. O `npm run dev` estava servindo uma versão antiga do `BookDetails`, porque três edições seguidas no mesmo arquivo pegaram o Vite no meio. Um `touch` resolveu. Lint e build verdes não garantem que o navegador recebeu o código novo.

## Resumo

- supabase-js devolve `{ data, error }`; quem não checa o erro tem falha silenciosa.
- RLS bloqueando dá zero linhas, não erro; `.select()` revela isso.
- `.single()` para "exatamente uma", `.maybeSingle()` para "zero ou uma"; nenhum dos dois desfaz um update amplo demais.
- Tipos gerados refletem colunas, não GRANTs.
- Chave estrangeira composta garante "mesmo dono" no próprio banco.
- Funções no Postgres: transação, `security invoker`, `search_path = ''` e `execute` só para quem tem login.
- Uma revisão de função não substitui a revisão da integração.
- Política compara linha com usuário, não valor antigo com valor novo.
