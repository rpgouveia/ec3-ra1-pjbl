#!/bin/sh
# Sobe o Supabase local com as portas presas ao loopback (127.0.0.1).
# Sem isso, o "supabase start" publica as portas em 0.0.0.0 e [::], acessiveis pela rede.
# Detalhes e testes: docs/SEGURANCA_LOCAL.md, secao 3.
set -eu

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SUPABASE="$ROOT/node_modules/.bin/supabase"   # CLI com versao fixa (package.json da raiz)
PROJECT_ID="ec3-ra1-pjbl"                     # "project_id" de supabase/config.jsonc
NETWORK="local-network"
OPTION="com.docker.network.bridge.host_binding_ipv4"

if [ ! -x "$SUPABASE" ]; then
  echo "Supabase CLI nao encontrada. Rode 'npm install' na raiz do projeto." >&2
  exit 1
fi

# 1. Rede presa ao loopback: cria se faltar; recusa se existir sem a opcao,
#    porque subir numa rede comum exporia todas as portas.
if ! docker network inspect "$NETWORK" >/dev/null 2>&1; then
  echo "Criando a rede $NETWORK (portas em 127.0.0.1)..."
  docker network create -o "$OPTION=127.0.0.1" "$NETWORK" >/dev/null
fi

binding="$(docker network inspect "$NETWORK" --format "{{index .Options \"$OPTION\"}}")"
if [ "$binding" != "127.0.0.1" ]; then
  echo "A rede $NETWORK existe, mas nao publica as portas em 127.0.0.1 (valor atual: '${binding:-nenhum}')." >&2
  echo "Pare a stack, remova a rede com 'docker network rm $NETWORK' e rode de novo." >&2
  exit 1
fi

# 2. Sobe a stack nessa rede.
"$SUPABASE" start --workdir "$ROOT" --network-id "$NETWORK"

# 3. Confere: nenhuma porta do projeto pode ficar em 0.0.0.0 ou [::].
#    Na duvida, desliga: melhor a stack parada do que exposta.
exposed="$(docker ps --filter "label=com.supabase.cli.project=$PROJECT_ID" --format '{{.Names}} {{.Ports}}' \
  | grep -E '0\.0\.0\.0:|\[::\]:|:::' || true)"
if [ -n "$exposed" ]; then
  echo "ERRO: portas publicadas fora do loopback:" >&2
  echo "$exposed" >&2
  echo "Parando a stack por seguranca." >&2
  "$SUPABASE" stop --workdir "$ROOT"
  exit 1
fi

echo "Stack no ar, com as portas presas a 127.0.0.1."
