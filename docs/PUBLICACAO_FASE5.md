# Fase 5: publicação

Registro da publicação do RPG Shelf (Fase 5 de [MIGRACAO_SUPABASE.md](MIGRACAO_SUPABASE.md)): o que foi configurado, como foi verificado e o que ainda está pendente.

**Site:** https://rpg-shelf.vercel.app

## 1. Projeto no Supabase

| Item | Valor |
|---|---|
| Projeto | `rpg-shelf`, organização pessoal, plano Free |
| Região | South America (São Paulo) |
| Data API | ligada (o app usa a API de dados) |
| "Grant API access to new tables automatically" | **desligado**: nada fica exposto sem um GRANT explícito, como nas migrations |
| "Enable RLS on new tables automatically" | **ligado**: rede de segurança para tabelas futuras (ver seção 4) |
| Integração com GitHub | não conectada: as migrations sobem pela CLI, com confirmação |

A senha do banco fica só no gerenciador de senhas. O endereço público da API (`https://<ref>.supabase.co`) não é segredo: ele vai no bundle do site.

## 2. Banco: migrations e testes no remoto

```bash
npx supabase login
npx supabase link --project-ref <ref>
npx supabase db push --remote --dry-run   # lista o que vai subir
npx supabase db push --remote             # aplica
npm run db:test:remote                    # 24 testes pgTAP no remoto
```

- Na CLI 3.x, o `db push` tem como alvo o banco **local** por padrão. O remoto exige `--remote`.
- As 6 migrations do projeto subiram, e depois a 7ª (seção 4).
- Os **24 testes pgTAP passaram no remoto**, e não deixaram dados: o banco continuou com 0 usuários, 0 livros e 0 autores.
- Rodar os testes no remoto exigiu dois ajustes, registrados em [ATAQUES_FASE4.md](ATAQUES_FASE4.md): a rede do host para o container (o banco direto só tem IPv6) e `set local role postgres` no teste (o papel temporário da CLI não herda as permissões de `postgres`).

## 3. Frontend na Vercel

| Item | Valor |
|---|---|
| Repositório | importado (não clonado) do GitHub, branch `main` |
| Root Directory | `frontend` |
| Preset | Vite (build `npm run build`, saída `dist`) |
| Variáveis | `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` (a chave **publishable** do projeto remoto) |
| Integração "Supabase" do Marketplace | **não adicionada**: injetaria segredos que o app não usa (menor privilégio) |
| `frontend/vercel.json` | `rewrites` para o `index.html`: recarregar uma rota do React Router não dá 404 |

As variáveis `VITE_*` entram no bundle **na hora do build**: mudar uma delas exige um novo deploy.

### Verificação do site publicado

Feita com `curl`, como um visitante:

| Verificação | Resultado |
|---|---|
| `/`, `/login`, `/books` | HTTP 200 |
| Recarregar `/books/123` | HTTP 200 (o `vercel.json` funciona) |
| Fundo escuro inline no `index.html` | presente (sem flash branco) |
| O bundle aponta para o Supabase remoto | sim, nenhuma referência a `127.0.0.1` |
| Chave no bundle | uma `sb_publishable_` do projeto remoto (esperada), e não a local |
| Segredos no bundle | nenhuma `sb_secret_` com valor, nenhum JWT, nenhum `service_role` |
| HSTS | enviado pela Vercel (`max-age=63072000; includeSubDomains; preload`) |

## 4. Security Advisor

**Achado (lints `0028` e `0029`, nível WARN):** a função `public.rls_auto_enable()` é `SECURITY DEFINER` e podia ser executada por `anon` e `authenticated` via `/rest/v1/rpc/rls_auto_enable`.

**Origem:** não veio de nenhuma migration do projeto. O Supabase cria essa função e o event trigger `ensure_rls` quando o projeto é criado com "Enable RLS on new tables automatically". Ela liga o RLS em toda tabela nova (`CREATE TABLE`, `CREATE TABLE AS`, `SELECT INTO`). Por isso, o banco remoto tinha um objeto que o local não tem.

**Impacto:** baixo. A função devolve `event_trigger`, e o Postgres recusa a chamada direta. Mas ninguém precisa executá-la pela API, então o acesso foi fechado.

**Correção:** a migration `restrict_rls_auto_enable` revoga o `EXECUTE` de `public`, `anon` e `authenticated`, só se a função existir (no local, ela não existe e a migration não faz nada).

**Verificação:**

| Onde | Resultado |
|---|---|
| Local, sem a função | a migration roda sem erro e não faz nada |
| Local, com uma função simulada e um event trigger | acesso revogado, chamada como `anon` recusada, e uma tabela nova **continuou recebendo RLS** |
| Remoto, função real (consulta só de leitura) | `EXECUTE` revogado para `anon`, `authenticated` e `public`; event trigger `ensure_rls` ativo |
| Remoto, testes pgTAP | 24/24 passando depois da correção |

Revogar o `EXECUTE` não desliga o recurso: a permissão sobre a função de um trigger é verificada quando o trigger é criado, não a cada disparo.

**Reexecução:** depois da correção, o Security Advisor foi rodado de novo e não mostrou **nenhum aviso nem erro**.

## 5. Auth no Supabase remoto

**URL Configuration** (necessário para o cadastro funcionar em produção): **Site URL** `https://rpg-shelf.vercel.app` e **Redirect URLs** `https://rpg-shelf.vercel.app/**`. Sem isso, o link do e-mail de confirmação apontaria para o endereço padrão, e não para o site.

**Authentication → Email:**

| Opção | Configuração | Motivo |
|---|---|---|
| Confirm email | ligado | A tela de cadastro mostra "Confira seu e-mail" quando o cadastro não devolve sessão |
| Minimum password length | 10 | Igual ao local e à tela de cadastro (era 8; ver "Senhas mais fortes" abaixo) |
| Secure email change | ligado | Trocar de e-mail exige confirmar no antigo e no novo |
| Secure password change | ligado | Trocar a senha exige login recente |
| Require current password when updating | ligado | Um token roubado não basta para trocar a senha e trancar o dono fora |
| Enable magic links and email OTP | desligado | O app não usa; ligado, permitiria pedir links de login para qualquer e-mail e criar contas sem senha |
| Password requirements | letras e números | Barra senhas como `12345678` e `abcdefghij` (ver abaixo) |
| Prevent use of leaked passwords | indisponível | Só no plano Pro |

### Senhas mais fortes

Com o mínimo de 8 e sem regras de composição, o cadastro aceitava `12345678`. A regra passou a ser **mínimo de 10 caracteres, com letras e números** (`letters_digits`).

- O bloqueio de senhas vazadas (HaveIBeenPwned) seria a proteção mais eficaz contra senhas comuns, mas é só do plano Pro. No Free, tamanho e composição são as alavancas disponíveis no servidor.
- A regra vale no **servidor**: no local, pelo `supabase/config.jsonc`; no remoto, pelo painel (Authentication → Email). A tela repete a mesma regra em `frontend/src/utils/password.ts`, só para explicar o que falta.
- Para o servidor, "letra" é só `a–z` e `A–Z`, sem acentos. A validação da tela usa a mesma definição, para não aceitar uma senha que o servidor recusaria.
- Vale para cadastro e troca de senha. Contas existentes mantêm a senha atual até a próxima troca.

**Testado no local** (cadastro direto pela API): `12345678`, `1234567890` e `abcdefghij` recusadas com `weak_password`, que informa os motivos (`length`, `characters`); `senha12345` aceita.

### Esqueci minha senha

Fluxo: `/forgot-password` pede o e-mail e chama `resetPasswordForEmail`, com retorno para `/reset-password`. O link do e-mail cria uma sessão de recuperação, e `/reset-password` grava a senha nova com `updateUser`.

- A tela responde do mesmo jeito exista a conta ou não, para não revelar quais e-mails estão cadastrados.
- O retorno precisa estar nas Redirect URLs: no remoto, `https://rpg-shelf.vercel.app/**` já cobre `/reset-password`; no local, o `config.jsonc` ganhou `http://localhost:5173/**` e `http://127.0.0.1:5173/**`.
- O link usa o fluxo `implicit` (padrão do `supabase-js`), então funciona em qualquer navegador, não só no que pediu.
- O local passou a espelhar o remoto em "Secure password change" e "Require current password" (`secure_password_change` e `require_current_password` no `config.jsonc`), para o teste valer para produção.

**Testado no local**, lendo o e-mail no Mailpit:

| Verificação | Resultado |
|---|---|
| Pedido de recuperação | e-mail enviado |
| O link volta para `/reset-password` | sim, com `type=recovery` e token |
| Troca de senha na sessão de recuperação, sem a senha atual | aceita: o link de recuperação é isento de "Require current password" |
| Login depois da troca | senha antiga recusada (`invalid_credentials`), nova aceita |
| O mesmo link usado de novo | recusado (`otp_expired`); a tela mostra "Link inválido ou expirado" |
| E-mail inexistente | mesma resposta de um e-mail cadastrado |
| `redirectTo` para um domínio não autorizado | ignorado: o link volta para o Site URL (sem redirecionamento aberto) |
| Sessão comum, sem link, trocando a senha sem a atual | recusada (`current_password_required`): um token roubado não basta |

**Testado em produção** (https://rpg-shelf.vercel.app), com um e-mail real, depois de ajustar a regra de senha no painel remoto: a regra de 10 caracteres com letras e números aparece no cadastro, e o fluxo completo funciona (pedido do link, e-mail recebido, "Criar nova senha", login com a senha nova). O site publicado responde em `/forgot-password` e `/reset-password`, e o bundle continua sem nenhuma chave secreta.

O e-mail padrão do Supabase chega em inglês ("Reset your password"). O texto pode ser traduzido em Authentication → Email Templates.

## 6. Pendências

- [x] Site URL e Redirect URLs no Auth (seção 5)
- [x] Opções de e-mail (seção 5)
- [x] Rodar o Security Advisor de novo (seção 4)
- [x] Teste de ponta a ponta no site: cadastro com e-mail real, confirmação pelo link, cadastrar, editar e excluir um livro com autores
- [ ] Revisar o checklist de produção do Supabase: https://supabase.com/docs/guides/security/production-checklist

**Opcionais, para depois:**

- Headers de segurança no `vercel.json` (`Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`). A CSP precisa liberar o domínio do Supabase e deve ser testada antes de publicar.
- Página "não encontrada" no React Router (hoje, uma rota inexistente carrega o app com a área de conteúdo vazia).
- `P0002` da `save_book` chega à API como HTTP 500 (ver [ATAQUES_FASE4.md](ATAQUES_FASE4.md)).
