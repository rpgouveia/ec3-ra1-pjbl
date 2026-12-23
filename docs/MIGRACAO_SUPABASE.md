# RPG Shelf: migração para Supabase e Vercel

Projeto de estudo. O objetivo é aprender Supabase, RLS e deploy na Vercel, não só terminar a migração.

## Arquitetura

- Antes: React (Vite) → Express → MySQL
- Depois: React (Vite) → Supabase (Auth, API de dados, Postgres com RLS), publicado na Vercel

O Express sai porque só fazia CRUD. Quem passa a proteger os dados é o Postgres: o navegador fala direto com a API do Supabase, então toda regra de segurança precisa estar no banco. Validação no React serve só para a experiência de uso.

O Vite fica. Trocar para Next.js agora misturaria duas migrações.

## Regras para o Claude Code

- Trabalhar uma fase por vez, na branch `supabase`, e parar ao fim de cada uma.
- Antes de escrever código, explicar o conceito novo em poucas linhas.
- Nas políticas de RLS e nos testes de ataque, eu escrevo primeiro e você revisa.
- Nunca usar a chave `secret`/`service_role` no `frontend/`. Nunca commitar `.env`.
- Toda mudança de banco vira migration em `supabase/migrations/`, nada direto no painel.
- Não rodar comandos contra o projeto remoto sem me perguntar.
- Conventional Commits, commits atômicos.

## O que mudar em relação ao código atual

| Hoje | Onde | Depois |
|---|---|---|
| Qualquer pessoa lê, edita e apaga qualquer livro | `routes/books.ts` sem autenticação | Login obrigatório e RLS por dono |
| CORS aberto para qualquer origem | `server.ts`, `cors()` | O Express deixa de existir |
| PUT aceita título, sistema e edição vazios | `booksController.update` | `check` no banco |
| Duplicado é único no sistema inteiro | índice `unique_book` | Único por usuário |
| Duas requisições simultâneas podem passar por `findDuplicate` e gerar erro 500 | `booksController.create` | Tratar o erro `23505` do Postgres |
| URL da API fixa no código | `services/api.ts` | Variáveis `VITE_*` |

## Fase 1: banco local

Conceitos: migrations, GRANT, RLS, `USING` e `WITH CHECK`.

- [x] `git checkout -b supabase`
- [x] Na raiz: `npx supabase init` (cria `supabase/config.jsonc`) e `npx supabase start` (precisa do Docker rodando)
- [x] `npx supabase migration new create_books` e colar o conteúdo de `create_books.sql`
- [x] `npx supabase db reset` (apaga e recria o banco local; na CLI 3.x o alvo local já é o padrão e `--local` sai na v4)
- [x] Abrir o Studio local (endereço em `npx supabase status`) e conferir a tabela e as 4 políticas

Pronto quando eu souber responder:
1. Qual a diferença entre GRANT e RLS?
2. Por que o UPDATE precisa de `USING` e de `WITH CHECK`?
3. O que acontece se eu ligar o RLS e não criar nenhuma política?

## Fase 2: login

Conceitos: Supabase Auth, sessão, JWT, `auth.uid()`.

- [x] Instalar `@supabase/supabase-js` em `frontend/`
- [x] Criar `src/services/supabase.ts` com `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`
- [x] Criar `frontend/.env.example` sem valores reais
- [x] Telas de cadastro e login, botão de sair no `Header`
- [x] Rotas `/books*` só para quem tem sessão (isso é conforto de uso, não segurança)

## Fase 3: trocar a API

Conceitos: supabase-js, tratamento de erro, tipos gerados.

- [x] Reescrever `services/api.ts` com supabase-js, mantendo os nomes das funções
- [x] Gerar os tipos do banco com `npx supabase gen types`
- [x] Tratar `23505` (duplicado) em `BookForm.tsx`, no lugar do status 409
- [x] Update e delete: usar `.select()` para saber se alguma linha mudou. Quando o RLS bloqueia, o Supabase não devolve erro, devolve zero linhas
- [x] Não enviar `id`, `user_id` nem `created_at` pelo formulário
- [x] Remover o axios e a pasta `backend/`

## Fase 3b: autores (muitos-para-muitos)

Conceitos: tabela de ligação, chave estrangeira composta, RLS em tabelas relacionadas, função no Postgres (RPC), transação, `security invoker` × `security definer`.

O texto livre em `books.author` vira um cadastro de autores por usuário, ligado aos livros:

- `authors (id, user_id, name)`: nome único por usuário, sem diferenciar maiúsculas
- `book_authors (book_id, author_id, user_id, position)`: a ordem dos autores, no máximo 10 por livro
- As chaves estrangeiras compostas `(book_id, user_id)` e `(author_id, user_id)` garantem no próprio banco que livro, autor e ligação têm o mesmo dono
- A função `save_book` grava o livro e os autores numa única transação, com `security invoker` (o RLS continua valendo dentro dela)

Decisões: `save_book` atômica (substitui o corpo de `createBook` e `updateBook`), autocompletar com `<datalist>`, autores sem livros continuam no cadastro.

Correção de grafia (migration `fix_author_spelling`): na edição de um livro, a `save_book` atualiza a grafia de um autor quando mudam só as maiúsculas. Para isso, `authenticated` ganhou `update (name)` em `authors` e a política `authors_update_own`. Esse GRANT também libera o `PATCH` direto em `/rest/v1/authors`, por onde o usuário consegue renomear um autor próprio para qualquer nome, e a mudança vale em todos os livros dele.

**Decisão: sem trigger para limitar esse caminho a maiúsculas.** Motivos:

- Só os dados do próprio usuário são afetados: o RLS impede tocar em autores de outra pessoa, e `user_id`, `id` e `created_at` continuam sem GRANT
- Os `check` (sem espaço nas pontas, até 255 caracteres) e o índice único continuam valendo no `PATCH` direto
- "Só maiúsculas" é regra de negócio, não de autorização. Uma política não compara o valor antigo com o novo; se a regra virar requisito, o caminho é um trigger `before update` comparando `lower(old.name)` com `lower(new.name)`

- [x] Migration `create_authors`: tabelas, constraints, GRANTs por coluna, RLS ligado, cópia de `books.author` e remoção da coluna
- [x] Migration `authors_policies` (eu escrevo, Claude revisa)
- [x] Migration `save_book_function` (Claude escreve, eu reviso)
- [x] Regerar os tipos, adaptar `api.ts`, criar `AuthorsInput` e ajustar `BookForm` e `BookDetails`
- [x] Testar no navegador e atualizar o README (tabela `books` e as novas tabelas)

## Fase 4: atacar o próprio app

Conceitos: IDOR, teste de autorização. É a parte mais próxima do trabalho da vaga.

Com os usuários A e B, usando o token de B direto na API (Insomnia ou curl), sem passar pela tela:

| Tentativa | Esperado |
|---|---|
| B lê um livro de A pelo id | zero linhas |
| B edita ou apaga um livro de A | zero linhas afetadas |
| B cria um livro com `user_id` de A | erro `42501` (*) |
| B troca o `user_id` de um livro seu para A | erro `42501` (*) |
| Sem login, listar livros | erro `42501` |
| A cadastra título só com espaços | erro `23514` |
| B lê os autores ou as ligações de A | zero linhas |
| B liga um livro seu a um autor de A | erro (`23503` pela chave composta, ou `42501` se a política checar o autor) |
| B liga um livro de A a um autor seu | erro (`23503` ou `42501`, como acima) |
| B apaga uma ligação de A | zero linhas afetadas |
| B renomeia um autor de A | zero linhas |
| B chama `save_book` com o id de um livro de A | erro `PT404` (HTTP 404) |
| Sem login, chamar `save_book` | erro `42501` |

(*) Desde a migration `harden_books`, `authenticated` só tem GRANT de insert e update nas colunas do formulário. Por isso esses dois testes são barrados pelo GRANT, antes de o RLS ser consultado: qualquer envio de `user_id` dá `42501`, até com o próprio id. O `with check` das políticas de insert e update continua lá como segunda camada. Para exercitá-lo, é preciso devolver o GRANT da coluna dentro de uma transação com rollback.

- [x] Fazer os ataques à mão
- [x] Trocar uma política por `using (true)`, repetir, ver o vazamento e desfazer
- [x] Transformar os ataques em testes automáticos com `npx supabase test db`

Resultados dos ataques, do `using (true)` e dos testes pgTAP em [ATAQUES_FASE4.md](ATAQUES_FASE4.md). Testes automáticos: `npm run db:test`.

## Fase 5: publicar

Conceitos: ambientes, segredos, deploy de preview.

- [x] Criar o projeto no Supabase, ligar com `npx supabase link` e enviar as migrations com `db push` (conferir as opções da versão instalada com `--help`)
  - Na CLI 3.x, o alvo padrão é o banco local: o envio é `npx supabase db push --remote` (antes, `--dry-run` para ver a lista). As 6 migrations subiram, e os 24 testes pgTAP passaram no remoto (`npm run db:test:remote`); detalhes em [ATAQUES_FASE4.md](ATAQUES_FASE4.md)
- [x] Importar o repositório na Vercel com Root Directory `frontend` (publicado em https://rpg-shelf.vercel.app)
- [x] Criar `frontend/vercel.json` para as rotas do React Router não darem 404 ao recarregar:

```json
{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
```

- [x] Cadastrar as variáveis `VITE_*` na Vercel
- [x] Ajustar Site URL e Redirect URLs no Auth do Supabase
- [x] Manter a confirmação de e-mail **ligada** no projeto remoto (Auth → Email → Confirm email). No local ela fica desligada para simplificar a Fase 2; a tela de cadastro já trata o caso sem sessão ("confira seu e-mail")
- [x] Rodar `npm audit` e atualizar as dependências (0 vulnerabilidades na raiz e no frontend)
- [ ] Rodar o Security Advisor e o checklist: https://supabase.com/docs/guides/security/production-checklist
  - Advisor rodado: um achado (`rls_auto_enable` executável sem login), corrigido pela migration `restrict_rls_auto_enable` e rodado de novo. Falta revisar o checklist de produção
- [x] Procurar chaves no bundle publicado e no histórico do Git (nenhuma chave secreta no bundle; no histórico, só valores de exemplo)
- [x] Atualizar o README (URL publicada e instruções de publicação)

Registro completo da publicação, do Security Advisor e das pendências em [PUBLICACAO_FASE5.md](PUBLICACAO_FASE5.md).

## Fase 6 (opcional): Next.js

Só se o protótipo da vaga usar Next.js. Conceitos: Server Components, Server Actions, sessão em cookies.
