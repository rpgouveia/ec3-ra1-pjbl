# Segurança do ambiente local

Precauções para o desenvolvimento com o Supabase local (Docker) e para as chaves do projeto. Valem para todas as fases de [MIGRACAO_SUPABASE.md](MIGRACAO_SUPABASE.md).

## 1. Por padrão, as portas ficam abertas para a rede

O `npx supabase start` publica os serviços em `0.0.0.0` (IPv4) e `[::]` (IPv6), ou seja, **qualquer aparelho que alcance a máquina** consegue acessá-los, e não só o próprio computador. O `start` avisa:

> All services bind to 0.0.0.0 (network-accessible, not just localhost).
> API keys and JWT secrets are shared defaults. Do not use in production.
> Studio, pgMeta (/pg/*), and analytics have no authentication.

| Porta | Serviço | O que alguém que alcance a máquina consegue |
|---|---|---|
| 54321 | API (Kong) | Usar a chave `secret` padrão, que é igual em todas as instalações locais e está documentada, e com ela **ignorar o RLS** |
| 54322 | Postgres | Conectar como `postgres`, com a senha padrão `postgres` |
| 54323 | Studio | Painel completo do banco, **sem login**, com editor de SQL |
| 54324 | Mailpit | Ler os e-mails de teste (confirmação de conta, links de login) |
| 54327 | Analytics | Ver os logs dos serviços |

**Verificado nesta máquina, com a configuração padrão:**

- As portas 54321, 54322 e 54323 responderam pelo IP da máquina na rede Wi-Fi (`192.168.0.x`): **qualquer aparelho na mesma rede** conectaria.
- Também responderam por um **endereço IPv6 global** da máquina (um `2804:...` atribuído pelo provedor). Se o roteador não bloquear conexões IPv6 de entrada, o Studio sem login ficaria acessível **pela internet**. Muitos roteadores bloqueiam por padrão, mas isso não foi verificado: o teste precisaria vir de fora da rede.

## 2. O firewall pode não proteger

O Docker escreve as próprias regras de rede (iptables), e as portas publicadas por ele costumam passar por cima do `ufw`. Um firewall ativo não garante que essas portas estejam fechadas. A documentação do Docker indica a chain `DOCKER-USER` como o lugar para regras próprias, porque ela é avaliada antes das regras do Docker. O estado do firewall desta máquina não foi verificado (exige `sudo`).

## 3. A medida: rede Docker presa ao loopback

A documentação do Supabase recomenda, para redes não confiáveis, criar uma rede Docker que publica as portas só em `127.0.0.1` e subir a stack nela.

**Uma vez só:**

```bash
docker network create -o 'com.docker.network.bridge.host_binding_ipv4=127.0.0.1' local-network
```

**Em todo `start`:**

```bash
npx supabase start --network-id local-network
```

**Resultado verificado nesta máquina:**

| | Padrão | Com `--network-id local-network` |
|---|---|---|
| Portas no `ss -ltn` | `0.0.0.0` e `[::]` | só `127.0.0.1` |
| Pelo IP da rede local | 54321–54323 abertas | as 5 portas fechadas |
| Pelo IPv6 global | 54321–54323 abertas | as 5 portas fechadas |
| Acesso local (API, Auth, Studio, `npm run dev`) | funciona | funciona, sem mudar o `.env.local` |

Mesmo a opção se chamando `host_binding_ipv4`, as portas também deixaram de escutar no IPv6.

**Atenção:**

- **Um `start` sem a flag volta a expor tudo.** Testado: depois de um `stop`, um `start` sem `--network-id` publicou de novo em `0.0.0.0` e `[::]`, com a porta aberta pelo IP da rede. Por isso o projeto usa um script (ver abaixo), e não o comando direto.
- **O `db reset` mantém a rede.** Testado: um `db reset` sem a flag recriou o banco e os containers continuaram na `local-network`, com as portas em `127.0.0.1`.
- **O `supabase test db` precisa da flag.** Ele roda o `pg_prove` num container auxiliar e, sem `--network-id local-network`, procura a rede padrão do projeto e falha com "network not found". O script `npm run db:test` já passa a flag.
- **Como verificar a qualquer momento:** `ss -ltn | grep 5432` deve mostrar só `127.0.0.1:543xx`. O teste mais forte é tentar conectar pelo IP da máquina na rede, ou de outro aparelho.

**No projeto: `npm run db:start`.** O script [`scripts/supabase-start.sh`](../scripts/supabase-start.sh) transforma o jeito seguro no jeito padrão:

1. Cria a rede `local-network` se ela não existir, e **recusa continuar** se ela existir sem a opção de loopback
2. Sobe a stack com `--network-id local-network`, usando a CLI em versão fixa
3. Confere as portas do projeto: se alguma ficar em `0.0.0.0` ou `[::]`, **para a stack** e avisa

| Cenário testado | Resultado |
|---|---|
| Rede ausente | Criou a rede e subiu com as portas em `127.0.0.1` |
| Rede existente e correta | Reaproveitou a rede e subiu protegido |
| Rede comum com o mesmo nome, criada à mão | Recusou (código de saída 1), sem subir nenhum container |

A conferência do passo 3 não chegou a disparar nos testes, porque a rede já garante o loopback. Ela existe para um caso imprevisto.

**Alternativa (não testada):** `"ip": "127.0.0.1"` em `/etc/docker/daemon.json`, com restart do Docker, muda o padrão de **todos** os projetos Docker da máquina e exige `sudo`. A rede dedicada resolve o mesmo problema só para este projeto.

## 4. Chaves

| Chave | Onde pode estar | Por quê |
|---|---|---|
| **publishable** (`sb_publishable_...`) | `frontend/.env.local`, bundle do navegador | É pública por definição. Sozinha, só alcança o que o GRANT e o RLS permitem |
| **secret** (`sb_secret_...`) | em nenhum arquivo do projeto; só no painel do Supabase e em servidores próprios | **Ignora o RLS por completo** |

Regras:

- [ ] **A `secret` nunca vai para o `frontend/`.** Tudo que começa com `VITE_` acaba no bundle publicado.
- [ ] **Nunca commitar `.env`.** O `.gitignore` da raiz ignora `.env` e `.env.*`, exceto `.env.example`. O `supabase/.gitignore` ignora `.temp/`, que guarda o arquivo `start-secrets`.
- [ ] **As chaves locais são padrões públicos.** Valem só nesta máquina e não são segredo, mas nunca devem ser reutilizadas em produção.
- [ ] **A `secret` do projeto remoto (Fase 5) não é colada em lugar nenhum:** chat, issue, commit, print de tela.
- [ ] **Para procurar chaves no bundle ou no histórico, busque o valor, não o prefixo.** O próprio `supabase-js` contém a string `sb_secret_` para reconhecer o formato, o que dá falso positivo.
- [ ] Antes de cada push, procurar padrões de segredo nos commits que vão subir. O `gitleaks` faria isso de forma mais completa; ainda não está instalado.

## 5. Versões da CLI e das imagens

O `npx supabase` sem versão usa a CLI mais recente disponível, e as execuções podem escolher imagens Docker diferentes. Nesta migração, a CLI passou de 3.7.0 para 3.8.0 sozinha, e um `db reset` baixou imagens novas e deixou a stack com versões misturadas até um `stop` seguido de `start`.

- [x] A CLI está fixada em `3.8.0` como devDependency no `package.json` da raiz, sem `^` e com `package-lock.json`. Os scripts `npm run db:*` e o `gen:types` do frontend usam essa versão. Mudar de versão agora é uma decisão com commit.
- [ ] Evitar `npx supabase ...` direto, que pode baixar outra versão. Usar os scripts `npm run db:*`.
- [ ] No dia a dia, preferir `migration up` (aplica só o que falta e não mexe nos containers). O `db reset` fica para validar tudo do zero.

## 6. Outros projetos Supabase na mesma máquina

Todos os projetos locais usam as mesmas portas por padrão. Para subir este, é preciso parar o outro (`npx supabase stop --project-id <id>`). O `stop` mantém os dados do outro projeto no volume do Docker. Cada projeto precisa da mesma proteção da seção 3: subir o outro sem `--network-id` volta a expor serviços na rede.

## 7. Em uma empresa

Num ambiente profissional, a medida correta não é "lembrar de rodar `stop`": uma regra que depende da memória de cada pessoa é o controle mais fraco. O correto são camadas, da mais forte para a mais fraca:

| Camada | Medida |
|---|---|
| **Eliminar o risco** | Nenhum dado real (de produção ou pessoal) na máquina de desenvolvimento: usar dados sintéticos ou anonimizados. Com dados pessoais, também entra a LGPD |
| | Nenhum segredo de produção ou homologação no notebook: cofre de segredos e credenciais de curta duração |
| **Controles técnicos** | Serviços de desenvolvimento presos ao loopback por padrão, num script do repositório ou em configuração gerenciada |
| | Firewall do host que cubra o Docker (regras na `DOCKER-USER`), com entrada negada por padrão |
| | Máquinas gerenciadas pela empresa (MDM): padrão do Docker, firewall, criptografia de disco, bloqueio de tela |
| | Varredura de segredos automática: `gitleaks` num hook de pre-commit e no CI |
| | Versões fixadas (lockfile, imagens por versão) e atualizações via PR revisado |
| **Rede** | Isolamento entre clientes no Wi-Fi corporativo e VPN obrigatória em redes externas |
| **Alternativa** | Ambientes remotos ou efêmeros (devcontainers na nuvem, branching do Supabase): o banco de desenvolvimento nem fica no notebook |
| **Procedimento** | Checklists como o abaixo: a última camada, não a principal |

## Checklist rápido

Sempre que subir a stack:

- [ ] `npm run db:start` (nunca `supabase start` direto)
- [ ] Opcional, para conferir à mão: `ss -ltn | grep 5432` mostra só `127.0.0.1`

Antes de sair de casa com o notebook:

- [ ] `npm run db:stop`
- [ ] `docker ps` sem containers `supabase_*`

Antes de cada push:

- [ ] Nenhum `.env` nos commits
- [ ] Nenhum padrão de segredo nas linhas adicionadas

Antes da Fase 5 (projeto remoto):

- [ ] Gerar chaves novas no projeto remoto; nada das chaves locais
- [ ] Rodar o Security Advisor e o checklist de produção do Supabase
- [ ] Procurar as chaves remotas no bundle publicado e no histórico do Git, pelo valor

## Fontes

Supabase:

1. [Supabase: Local Development & CLI](https://supabase.com/docs/guides/local-development): recomenda a rede Docker presa ao loopback (`host_binding_ipv4=127.0.0.1` e `--network-id`) para redes não confiáveis
2. [Supabase: Running multiple local projects](https://supabase.com/docs/guides/local-development/running-multiple-local-projects.md): vários projetos locais na mesma máquina e as portas que eles disputam

Docker e firewall:

3. [Docker: Packet filtering and firewalls](https://docs.docker.com/engine/network/packet-filtering-firewalls/): documentação oficial; a chain `DOCKER-USER` é avaliada antes das regras do Docker e é o lugar para regras próprias
4. [SSD Nodes: Docker ports bypass UFW](https://www.ssdnodes.com/learn/docker-ports-bypass-ufw): por que as portas publicadas pelo Docker passam por cima do `ufw`, e o bind em `127.0.0.1` como correção do dia a dia
5. [DEV Community: Why Docker bypasses UFW](https://dev.to/alanwest/why-docker-bypasses-ufw-and-how-to-actually-lock-it-down-26ep): regras na `DOCKER-USER` e o cuidado de filtrar pelo endereço do container, porque o destino já foi reescrito quando o pacote chega nela
6. [Gist: Docker e o bind em loopback](https://gist.github.com/guns/1dc1742dce690eb560a3a2d7581a9632): análise individual e mais antiga que contesta se o bind em loopback basta em todos os cenários. É o motivo de recomendar o teste a partir de outra máquina
7. [ufw-docker](https://github.com/sschoen/ufw-docker): ferramenta para o `ufw` passar a controlar as portas publicadas pelo Docker

O comportamento descrito na seção 3 (portas, acesso pela rede local e pelo IPv6, `start` sem a flag e `db reset`) foi verificado diretamente nesta máquina, não apenas lido nas fontes.
