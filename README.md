# Anime Clash

Jogo web multiplayer em que cada jogador recebe personagens de anime sorteados e decide em qual dos 5 atributos secretosq
(Força, Velocidade, Resistência, Inteligência, Habilidade) cada um entra. Os valores só são revelados no fim; vence a maior média.
O nome fica em `apps/web/src/components/Logo.tsx` e no `layout.tsx`.

## Arquitetura

```
apps/api   NestJS + Socket.IO + Mongoose   (servidor autoritativo)
apps/web   Next.js + Tailwind + Framer Motion + Zustand   (só exibe; sem regra de negócio)
packages/shared   tipos e eventos públicos (nada secreto passa por aqui)
```

| Camada       | Onde                                                                                    | Responsabilidade                                                                               |
| ------------ | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Domínio puro | `api/src/domain`                                                                        | RNG semeado, commit-reveal, sorteio ponderado, tabuleiro, pontuação/ranks, agregado `GameRoom` |
| Casos de uso | `api/src/modules/game`                                                                  | `GameService` (lock → regra → revela → salva → notifica), matchmaking, gateway WS              |
| Persistência | Mongo (personagens, usuários, config, auditoria) · Redis (salas, presença, fila, locks) | `GameStore` tem implementação em memória (dev/teste) e Redis                                   |

## Migração para Cloudflare (em andamento)

Novo backend em `apps/worker` (Workers + Durable Objects + D1), ao lado do NestJS. Estado, arquitetura, protocolo e como rodar: **[docs/MIGRACAO-CLOUDFLARE.md](docs/MIGRACAO-CLOUDFLARE.md)**.

**Colocar online de graça:** passo a passo em [docs/COLOCAR-ONLINE.md](docs/COLOCAR-ONLINE.md).

## Colocar online

Passo a passo gratuito (Render + MongoDB Atlas): **[docs/DEPLOY.md](docs/DEPLOY.md)**. Também explica como rodar localmente sem Docker.

## Rodar com Docker

```bash
cp .env.example .env            # defina JWT_SECRET (openssl rand -hex 48)
docker compose up --build       # mongo, redis, api (3001), web (3000)

# primeira vez
docker compose run --rm api node apps/api/dist/scripts/create-admin.js   # com ADMIN_EMAIL/ADMIN_NICKNAME/ADMIN_PASSWORD no ambiente
docker compose run --rm api node apps/api/dist/scripts/seed-catalog.js   # catálogo inicial de 90 personagens reais
```

Desenvolvimento local: `npm install && npm run build:shared`, depois `npm run build -w @anime-rank/api && npm start -w @anime-rank/api` e `npm run dev -w @anime-rank/web`.
Verificações: `npm run typecheck && npm test && npm run build`.

Para jogar são necessários, no mínimo, `jogadores × 5` personagens **aprovados** (status `approved`) com raridade de peso > 0.
Cadastro e revisão: `/admin/characters` (JWT de admin). Critérios de atributos: `docs/BALANCEAMENTO.md`.

## Protocolo WebSocket (`auth: { token }` no handshake)

| Cliente → servidor              | Payload                                          | Quem                                  |
| ------------------------------- | ------------------------------------------------ | ------------------------------------- |
| `room:create` / `room:settings` | `{ maxPlayers 2–8, roundSeconds 5–300 \| null }` | qualquer / anfitrião (lobby)          |
| `room:join`                     | `{ code }`                                       | qualquer (reconecta se já for membro) |
| `room:leave` · `room:resync`    | —                                                | membro                                |
| `room:kick`                     | `{ playerId }`                                   | anfitrião (lobby)                     |
| `room:start` · `room:close`     | —                                                | anfitrião                             |
| `game:place`                    | `{ requestId, drawId, attribute }`               | membro (idempotente por `requestId`)  |
| `queue:join` / `queue:leave`    | —                                                | qualquer                              |

Servidor → cliente: `room:state` (visão personalizada por jogador) e `room:closed`. Toda resposta é um ack `{ ok: true, … } | { ok: false, error }`.

## Limitações conhecidas (leia antes de ir para produção)

- **Uma instância da API.** Timers de rodada/desconexão e salas do Socket.IO vivem no processo. Para escalar: adaptador Redis do Socket.IO e agendamento distribuído dos timeouts. Se a API reiniciar no meio de uma partida, os timers se perdem até a próxima ação/reconexão.
- O fluxo completo (convidado, sala por link, matchmaking, tempo esgotado, reconexão, resultado e auditoria) foi testado em navegador com MongoDB real local. O `docker compose` e o deploy no Render ainda não foram executados.
- Token JWT fica no `localStorage` (exposto a XSS). Para produção, considere cookie `HttpOnly` + CSRF.
- Sem imagens: o sistema aceita `imageUrl`/`imageLicense` por personagem; use apenas arte licenciada. Sem imagem, a carta mostra a inicial do nome.
- Fora do escopo desta entrega (apenas planejados na arquitetura): XP/níveis, conquistas, coleção, torneios, espectador, chat, denúncias.
