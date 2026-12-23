# RPG Shelf

Sistema web de inventário de livros de RPG, desenvolvido com React, TypeScript e Supabase (Auth e Postgres com Row Level Security).

**Acesse:** https://rpg-shelf.vercel.app

## Sobre o Projeto

RPG Shelf é uma aplicação para gerenciar sua coleção de livros de RPG. Organize, catalogue e acompanhe o estado de leitura de cada livro da sua estante. Cada usuário tem a própria estante: ninguém vê nem altera os livros de outra pessoa.

### Funcionalidades

- Cadastro de conta e login com e-mail e senha (mínimo de 10 caracteres, com letras e números)
- Recuperação de senha por e-mail ("Esqueci minha senha"), com e-mails de confirmação e de recuperação em português
- Estante individual por usuário, protegida no banco por Row Level Security
- Listagem de livros com paginação, busca por título, filtro por status e ordenação
- Cadastro, visualização, edição e exclusão (com confirmação) de livros
- Vários autores por livro, em ordem, com sugestões dos autores já cadastrados
- Validação contra livros duplicados, por usuário e sem diferenciar maiúsculas de minúsculas
- Página "não encontrada" para endereços inexistentes
- Design responsivo (mobile-first)
- Acessibilidade: HTML semântico, atributos ARIA e contraste em conformidade com WCAG 2.0 AA

## Arquitetura

```
React (Vite)  →  Supabase: Auth, API de dados (PostgREST) e Postgres com RLS
```

Não há servidor próprio. O navegador fala direto com a API do Supabase usando a chave **publishable**, que é pública por definição. Por isso, toda regra de segurança fica no banco:

- **GRANT** decide o que cada papel pode fazer em cada tabela e coluna. O papel `anon` (visitante) não acessa a tabela `books`, e o usuário logado só pode escrever nas colunas do formulário.
- **RLS** decide quais linhas cada usuário enxerga e altera: só as próprias, comparando `auth.uid()` com `user_id`.
- **Constraints** (`check` e índice único) garantem a qualidade dos dados mesmo que o frontend seja contornado.

A validação no React serve só para a experiência de uso. No navegador, os headers de segurança enviados pela Vercel (`Content-Security-Policy`, `X-Frame-Options` e outros, em `frontend/vercel.json`) limitam de onde o site carrega scripts e para onde pode se conectar: só o próprio site e o projeto Supabase.

A migração da versão original (Express + MySQL) está documentada em [docs/MIGRACAO_SUPABASE.md](docs/MIGRACAO_SUPABASE.md).

## Tecnologias e Versões

- React 19.2.4 e React Router 7.18.8
- TypeScript 5.9.3
- Vite 8.4.5
- supabase-js 2.121.0
- Supabase CLI 3.8.0 (versão fixa no `package.json` da raiz), com Postgres 17 local em Docker
- React Toastify 11.0.5, React Spinners 0.17.0, Normalize.css 8.0.1

## Estrutura do Projeto

```
EC3-RA1-PJBL/
├── database/
│   ├── teste_harden.sql        # testes de GRANT por coluna e checks
│   └── teste_rls.sql           # teste manual das políticas de RLS
├── docs/
│   ├── ATAQUES_FASE4.md        # resultado dos ataques de autorização
│   ├── MIGRACAO_SUPABASE.md    # plano e andamento da migração
│   ├── PUBLICACAO_FASE5.md     # publicação no Supabase e na Vercel, Security Advisor
│   ├── REVISAO_FASE1.md        # revisão de GRANT, RLS, USING e WITH CHECK
│   ├── REVISAO_FASE2.md        # revisão de sessão, JWT e auth.uid()
│   ├── REVISAO_FASE3.md        # revisão de supabase-js, autores e funções no Postgres
│   ├── SEGURANCA_LOCAL.md      # precauções com a stack local e com as chaves
│   └── ...                     # ERD, coleção do Insomnia e PDF da versão original
├── frontend/
│   ├── .env.example
│   ├── vercel.json             # rotas do React Router e headers de segurança
│   └── src/
│       ├── components/         # AuthorsInput, Header, ProtectedRoute, Spinner
│       ├── contexts/           # AuthContext e AuthProvider (sessão)
│       ├── hooks/              # useAuth
│       ├── pages/              # Home, Login, SignUp, ForgotPassword, ResetPassword,
│       │                       # BookList, BookDetails, BookForm, NotFound
│       ├── services/
│       │   ├── api.ts          # acesso aos livros com supabase-js
│       │   └── supabase.ts     # cliente Supabase
│       ├── styles/
│       ├── types/              # database.types.ts (gerado), book.ts, spinner.ts
│       └── utils/              # authors.ts, bookId.ts, password.ts, redirect.ts
├── scripts/
│   └── supabase-start.sh       # sobe a stack com as portas presas a 127.0.0.1
├── supabase/
│   ├── config.jsonc            # configuração da stack local
│   ├── migrations/             # todo o schema, GRANTs e políticas
│   ├── templates/              # e-mails de Auth em português
│   └── tests/                  # testes pgTAP de autorização
├── package.json                # scripts do Supabase e CLI em versão fixa
└── README.md
```

## Pré-requisitos

- Node.js v24.12.0 e npm
- Docker em execução (a stack local do Supabase roda em containers)

A Supabase CLI é instalada pelo `npm install` na raiz, na versão fixa 3.8.0.

## Como Rodar o Projeto

### 1. Banco de dados local

Na raiz do projeto:

```bash
npm install          # instala a Supabase CLI na versão fixa
npm run db:start     # sobe Postgres, Auth, API e Studio no Docker, com as portas em 127.0.0.1
npm run db:reset     # recria o banco local aplicando supabase/migrations/
```

O `npm run db:status` mostra os endereços e as chaves locais. O Studio fica em `http://127.0.0.1:54323`.

> **Atenção:** use sempre `npm run db:start`. Um `supabase start` direto publica as portas para toda a rede, e o Studio não pede login. O script prende as portas ao seu computador e confere isso antes de terminar. Rode `npm run db:stop` quando não estiver usando. Detalhes em [docs/SEGURANCA_LOCAL.md](docs/SEGURANCA_LOCAL.md).

### Scripts da raiz

| Script | O que faz |
|---|---|
| `npm run db:start` | Sobe a stack com as portas presas a `127.0.0.1` (cria a rede `local-network` se faltar) |
| `npm run db:stop` | Para a stack, mantendo os dados no volume do Docker |
| `npm run db:status` | Mostra endereços e chaves locais |
| `npm run db:reset` | Apaga o banco local e aplica todas as migrations do zero |
| `npm run db:migrate` | Aplica só as migrations pendentes, sem apagar dados |
| `npm run db:new -- <nome>` | Cria uma migration vazia em `supabase/migrations/` |
| `npm run db:test` | Roda os testes pgTAP de autorização em `supabase/tests/` |
| `npm run db:test:remote` | Roda os mesmos testes no projeto remoto ligado (pede confirmação) |

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env.local
```

Preencha o `.env.local` com os valores do `npm run db:status` (na raiz):

```
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_PUBLISHABLE_KEY=<chave "Publishable", sb_publishable_...>
```

Use apenas a chave **publishable**. A chave **secret** ignora o RLS e nunca deve ir para o frontend: tudo que começa com `VITE_` acaba no navegador.

Inicie o app:

```bash
npm run dev
```

O frontend estará disponível em `http://localhost:5173`. Crie uma conta em "Criar conta": localmente, a confirmação de e-mail está desligada.

### Scripts do frontend

| Script | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Checagem de tipos e build de produção |
| `npm run lint` | ESLint |
| `npm run gen:types` | Regera `src/types/database.types.ts` a partir do banco local, com a CLI da raiz (rodar após cada migration) |

## Publicação

- **Frontend:** Vercel, importando este repositório (branch `main`) com Root Directory `frontend`. Variáveis: `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`, a chave **publishable** do projeto remoto. Elas entram no bundle na hora do build, então mudar uma delas exige um novo deploy. A CSP do `frontend/vercel.json` libera conexão só com o endereço do projeto Supabase: se o projeto mudar, ela muda junto.
- **Banco:** projeto no Supabase, atualizado pela CLI:

```bash
npx supabase link --project-ref <ref>
npx supabase db push --remote --dry-run   # confere o que vai subir
npx supabase db push --remote             # aplica as migrations pendentes
npm run db:test:remote                    # testes de autorização no remoto
```

- **Auth no projeto remoto:** confirmação de e-mail ligada, senha mínima de 10 caracteres com letras e números (mesma regra do `supabase/config.jsonc`), e Site URL e Redirect URLs (`https://rpg-shelf.vercel.app/**`) com o endereço da Vercel. O `/**` cobre o retorno do link de recuperação de senha. Os e-mails em português de `supabase/templates/` são colados em Authentication → Email Templates, porque o `config.jsonc` só vale no local.

Detalhes, verificações e o resultado do Security Advisor em [docs/PUBLICACAO_FASE5.md](docs/PUBLICACAO_FASE5.md).

## Banco de Dados

Todo o schema está em [supabase/migrations/](supabase/migrations/). Nada é criado pelo painel.

```
books ──< book_authors >── authors
```

Tabela `books`:

| Campo      | Tipo        | Regra                                                         |
|------------|-------------|---------------------------------------------------------------|
| id         | bigint (PK) | Identidade gerada pelo banco                                  |
| user_id    | uuid        | Dono do livro, preenchido com `auth.uid()`                    |
| title      | text        | Obrigatório, 1 a 255 caracteres, sem espaço nas pontas        |
| system     | text        | Obrigatório, 1 a 100 caracteres, sem espaço nas pontas        |
| publisher  | text        | Opcional, até 255 caracteres                                  |
| edition    | text        | Obrigatório, 1 a 50 caracteres, sem espaço nas pontas         |
| status     | text        | Quero, Tenho, Lendo ou Lido (padrão: Quero)                   |
| notes      | text        | Opcional, até 5000 caracteres                                 |
| created_at | timestamptz | Preenchido pelo banco                                         |

Tabela `authors` (cadastro de autores de cada usuário):

| Campo      | Tipo        | Regra                                                         |
|------------|-------------|---------------------------------------------------------------|
| id         | bigint (PK) | Identidade gerada pelo banco                                  |
| user_id    | uuid        | Dono do autor, preenchido com `auth.uid()`                    |
| name       | text        | 1 a 255 caracteres, sem espaço nas pontas, único por usuário sem diferenciar maiúsculas |
| created_at | timestamptz | Preenchido pelo banco                                         |

Tabela `book_authors` (ligação entre livros e autores):

| Campo     | Tipo     | Regra                                                          |
|-----------|----------|----------------------------------------------------------------|
| book_id   | bigint   | Livro; chave estrangeira composta `(book_id, user_id)`         |
| author_id | bigint   | Autor; chave estrangeira composta `(author_id, user_id)`       |
| user_id   | uuid     | Dono da ligação, preenchido com `auth.uid()`                   |
| position  | smallint | Ordem do autor no livro, de 0 a 9 (no máximo 10 autores)       |

- Um índice único em `(user_id, lower(title), lower(system), lower(edition))` impede livros duplicados por usuário.
- As chaves estrangeiras compostas garantem no próprio banco que livro, autor e ligação têm o mesmo dono.
- O usuário logado só tem GRANT de escrita nas colunas que a aplicação usa. Enviar `user_id` ou `created_at` é recusado com erro `42501`.
- Políticas de RLS limitam cada usuário às próprias linhas nas três tabelas.
- A função `save_book` (chamada com `supabase.rpc`) grava o livro e os autores numa única transação. Ela é `security invoker`: roda com as permissões de quem chama, então o GRANT e o RLS continuam valendo. Só usuários logados podem executá-la. Se o livro não existir ou for de outro usuário, ela responde com HTTP 404 (código `PT404`).

### Testes de segurança

Os testes automáticos de autorização usam pgTAP e rodam dentro do Postgres, numa transação com `rollback`:

```bash
npm run db:test
```

São 24 testes: controles positivos, tentativas de um usuário ler ou alterar dados de outro, dados inválidos e acesso sem login. O resultado dos ataques manuais, incluindo os feitos na camada da API, está em [docs/ATAQUES_FASE4.md](docs/ATAQUES_FASE4.md).

Os scripts em `database/` são testes manuais das Fases 1 e 3b. Também rodam numa transação com `rollback`, então não deixam dados:

```bash
docker exec -i supabase_db_ec3-ra1-pjbl psql -U postgres -d postgres < database/teste_rls.sql
docker exec -i supabase_db_ec3-ra1-pjbl psql -U postgres -d postgres < database/teste_harden.sql
```

O nome do container segue o `project_id` de `supabase/config.jsonc`.

## Autor

Desenvolvido por **Renato Gouveia** — PUCPR, Experiência Criativa III.

## Licença

Este projeto está sob a licença MIT. Veja o arquivo [LICENSE](LICENSE) para mais detalhes.
