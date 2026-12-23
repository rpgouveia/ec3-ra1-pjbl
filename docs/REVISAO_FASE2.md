# Revisão da Fase 2: sessão, JWT e `auth.uid()`

Perguntas para revisar o que a Fase 2 ensinou, com as respostas, as evidências dos testes locais e as decisões tomadas. O plano está em [MIGRACAO_SUPABASE.md](MIGRACAO_SUPABASE.md).

## 1. Como o login chega até as políticas de RLS?

**Resposta:** por uma cadeia de quatro passos.

1. O login envia e-mail e senha ao Auth, que devolve uma **sessão**: um **access token** (o JWT, válido por 1 hora) e um **refresh token** (uso único, para pedir um JWT novo sem a senha).
2. A cada consulta, o `supabase-js` envia `Authorization: Bearer <JWT>`.
3. A API confere a assinatura e, dentro da transação, faz `set role authenticated` e grava os dados do token em `request.jwt.claims`.
4. A política chama `auth.uid()`, que lê o `sub` desses dados e compara com o `user_id` de cada linha.

O passo 3 é exatamente o que o [`teste_rls.sql`](../database/teste_rls.sql) faz à mão com `set_config` e `set local role`.

**Evidência (teste via `curl`):**

| Requisição | Resultado |
|---|---|
| `GET /books` com o JWT | `[]`, HTTP 200 |
| `GET /books` só com a chave publishable | `42501`, porque roda como `anon`, sem GRANT |

## 2. Um JWT é secreto?

**Resposta:** não no sentido de "ilegível". Ele tem três partes, `cabeçalho.dados.assinatura`, e os dados são só base64: qualquer pessoa consegue **ler**. O que ninguém consegue sem a chave do servidor é **alterar**: mudar o `sub` invalida a assinatura.

O payload decodificado no teste tinha `sub` (o id do usuário), `role: authenticated`, `email`, `exp` e `session_id`, com validade de 3600 segundos.

Consequência prática: o token não deve vazar, porque quem o tem age como o usuário até ele expirar. O `supabase-js` guarda a sessão no `localStorage`, que é o padrão para SPA; por isso um XSS no app conseguiria roubar o token. O estrago continua limitado pelo RLS, mas é o motivo de XSS importar.

## 3. Por que usar só o `onAuthStateChange`, sem `getSession`?

**Resposta:** porque o primeiro evento, `INITIAL_SESSION`, já entrega a sessão salva no navegador (ou `null`), depois de o cliente ler o `localStorage` e renovar o token se preciso. Usar os dois criaria duas fontes para o mesmo estado e abriria espaço para condição de corrida. A versão instalada (2.121) tem o evento.

Dois cuidados no `AuthProvider`:

- **Nada de `await` de chamadas ao Supabase dentro do callback.** Ele roda enquanto o cliente segura uma trava interna; uma chamada aguardada ali espera a mesma trava e pode travar o app.
- **O `StrictMode` monta o efeito duas vezes** em desenvolvimento. Cada nova inscrição recebe o próprio `INITIAL_SESSION`, e a limpeza cancela a anterior.

## 4. A rota protegida é uma medida de segurança?

**Resposta:** não. O `ProtectedRoute` é **conforto de uso**: quem tem o JavaScript na mão pula essa checagem. Quem protege os dados é o RLS no banco.

Detalhes do redirecionamento:

- A página de origem vai no **state do React Router**, nunca na URL. Assim não há parâmetro `?redirect=` para um atacante manipular.
- Mesmo vindo do state, o caminho é validado (`utils/redirect.ts`): só aceita rota interna (começa com `/`, mas não com `//` nem `/\`) e nunca `/login` ou `/signup`. É uma defesa contra redirecionamento aberto.

## 5. A mensagem de erro do login pode entregar informação?

**Resposta:** pode, e por isso a credencial errada mostra sempre "E-mail ou senha inválidos", sem dizer se o e-mail existe. Falha de rede, limite de tentativas (`429`) e erro do servidor (`5xx`) mostram outra mensagem, porque não revelam nada sobre a conta e porque "senha inválida" com a internet caída confundiria o usuário.

A lição maior é que **a proteção contra enumeração de contas tem que estar no servidor**:

- No login, a API já devolve `invalid_credentials` tanto para senha errada quanto para e-mail inexistente.
- No cadastro com a confirmação de e-mail desligada, a API devolve `user_already_exists`. Esconder isso na tela não protegeria nada, porque quem procura contas usa a API direto. Com a confirmação **ligada**, o Supabase finge sucesso. Por isso ela fica ligada no projeto remoto (anotado na Fase 5).

## 6. "Sair" deve encerrar a sessão em todos os dispositivos?

**Resposta:** não, por padrão. O `signOut()` usa o escopo `global`, que derruba o usuário em todos os aparelhos. O botão usa `{ scope: "local" }`: encerra só este navegador, e o refresh token desta sessão é revogado no servidor, não apenas apagado do `localStorage`.

## 7. O que ficou configurado no Auth local?

| Configuração | Valor | Motivo |
|---|---|---|
| `site_url` | `http://localhost:5173` | É a porta do Vite; vale para os links enviados por e-mail |
| `minimum_password_length` | 8 | Regra no servidor. A tela repete a regra só para evitar uma ida à rede |
| Confirmação de e-mail | desligada localmente | Simplifica a Fase 2. No remoto, fica ligada |

A tela de cadastro tem também o campo "Confirmar senha", porque ainda não existe fluxo de "esqueci a senha" e um erro de digitação trancaria a conta.

## 8. Por que a tela piscava ao abrir uma rota protegida sem login?

**Resposta:** eram dois problemas diferentes, encontrados um de cada vez.

1. **Estados intermediários.** O spinner "Verificando sessão..." aparecia por poucos milissegundos, e o `<Navigate>` do React Router renderiza `null` por um quadro antes de redirecionar. Correção: o spinner só aparece se a verificação passar de 300 ms.
2. **Fundo branco antes do CSS.** Em desenvolvimento, o CSS escuro é injetado pelo JavaScript. O Firefox pintava a página com o fundo branco padrão durante uns 133 ms (8 quadros do vídeo). Correção: `background: #0f0f0f` e `color-scheme: dark` direto no `index.html`.

**Lição de método:** a primeira medição foi num Chromium headless, que só pintou a tela depois do CSS e não mostrou o branco. O problema só apareceu analisando quadro a quadro o vídeo gravado no navegador real. Medir no ambiente do usuário evita descartar uma hipótese cedo demais.

## 9. Como saber se alguma chave vazou no bundle?

**Resposta:** procurando o **valor** da chave, não o prefixo. A chave publishable aparece no bundle, e isso é esperado: ela é pública por definição. A busca por `sb_secret_` deu um falso positivo, porque o próprio `supabase-js` contém esse prefixo para reconhecer o formato da chave. A chave secret real aparecia 0 vezes.

## Resumo

- Login → sessão (JWT + refresh token) → `Authorization: Bearer` → `set role` + `request.jwt.claims` → `auth.uid()` na política.
- JWT se lê, mas não se altera sem a chave do servidor.
- `onAuthStateChange` com `INITIAL_SESSION` como fonte única da sessão, sem `await` no callback.
- Rota protegida é conforto de uso; a origem vai no state do Router, validada.
- Proteção contra enumeração de contas é responsabilidade do servidor.
- Medir no navegador real; procurar chaves pelo valor.
