# Migração para Cloudflare (Workers + Durable Objects + D1)

Migração por etapas. **O backend NestJS (`apps/api`) continua funcionando e é o caminho de volta**
até o Worker estar validado em produção. Nada foi removido.

## Situação

| Fase | Estado |
|---|---|
| 1. Auditoria | ✅ |
| 2. Arquitetura e riscos | ✅ (abaixo) |
| 3. Infra local (Wrangler, D1 local, testes no runtime real) | ✅ |
| 4. Contratos Zod + protocolo WebSocket nativo | ✅ `packages/shared/src/protocol.ts` |
| 5. Salas e partidas em Durable Objects + matchmaking | ✅ `apps/worker/src/room.ts`, `matchmaker.ts` |
| 6. Persistência no D1 (+ script de migração do Mongo) | ✅ rotas de histórico, ranking, vitrine, config e admin; `export-to-d1` copia e confere |
| 7. Autenticação | ✅ convidado com sessão em cookie HttpOnly; admin único com usuário e senha (segredos `ADMIN_USERNAME`/`ADMIN_PASSWORD`) |
| 8. Frontend (Socket.IO → WebSocket, deploy do Next) | ✅ site exportado estático e servido pelo próprio Worker (mesma origem); WebSocket nativo, cookie, admin por token |
| 9. Segurança/concorrência/performance | parcial: testes de cliente malicioso, CSRF, sessão e concorrência existem; faltam métricas p50/p95/p99 e rate limit HTTP |
| 10. Docs e deploy | ⏳ |

## Arquitetura

```
navegador ──HTTP /api/*──┐
          ──WS /ws/room/:code──► Worker (auth + roteamento) ──► RoomDO (1 por sala)   ──► D1 (início/fim)
          ──WS /ws/queue───────┘                             └─► MatchmakerDO ("global") ─► RoomDO.createMatch
```

- **Lógica do jogo é a mesma**: o Worker importa `apps/api/src/domain` (sorteio commit-reveal, tabuleiro, pontuação,
  visão por jogador). Zero cópia. Quando o NestJS sair, a pasta `domain` vira um pacote próprio.
- **RoomDO**: estado da partida em memória + armazenamento do DO a cada mudança; ações em fila (uma por vez);
  timers da rodada e da desconexão = **alarme do DO** (sobrevive a reinício); WebSocket com **hibernação**.
- **D1 só no começo e no fim da partida**: no início lê pool + dados públicos + configuração (1 consulta cada);
  no fim lê os atributos dos personagens usados e grava auditoria + histórico numa transação. Nenhuma jogada consulta o banco.
- **Identidade** vem só da sessão verificada no Worker; cabeçalhos `X-User-*` vindos do cliente são sobrescritos.

## Autenticação (fase 7)

- **Jogador = convidado**: `POST /api/auth/guest { nickname }` cria o usuário e a sessão. Apelido repetido ganha sufixo; "admin" é reservado.
- **Sessão**: 32 bytes aleatórios no cookie `ac_session` (`HttpOnly; Secure; SameSite=Strict`, 30 dias). O D1 guarda **só o SHA-256** do token.
  `POST /api/auth/logout` apaga a sessão. Fora do navegador (testes, scripts) o mesmo token vale em `Authorization: Bearer`.
- **Admin**: `POST /api/auth/admin { username, password }` compara com os segredos `ADMIN_USERNAME` e `ADMIN_PASSWORD` (mín. 12 caracteres) em tempo constante; sessão de 12 h. Após 5 tentativas erradas em 15 min o IP recebe 429 (`login_failures`, migração 0003). Para trocar a senha: `wrangler secret put ADMIN_PASSWORD`.
- **Aparência**: aba "Aparência" do painel edita cor de destaque, nome e cor das raridades, nome/dica/cor dos atributos e os textos da tela inicial; o site lê de `GET /api/public/config` ao abrir. Efeito por raridade (nenhum, brilho, container) fica na aba Efeitos.
  Sem o segredo, ou com menos de 32 caracteres, o login de admin fica desligado.
- **Sem senhas**: nenhum hash caro de senha, então cabe no limite de CPU do plano grátis. Contas antigas com e-mail viram jogadores
  sem login (mantêm apelido, histórico e ranking).
- **CSRF**: cookie `SameSite=Strict` + toda escrita (POST/PATCH/DELETE) vinda de uma origem fora de `WEB_ORIGIN` é recusada (403).

## Rotas HTTP

| Rota | Acesso |
|---|---|
| `POST /api/auth/guest` · `POST /api/auth/admin` · `POST /api/auth/logout` | público |
| `GET /api/public/config` (só efeitos) · `GET /api/public/characters` (vitrine, sem id e sem atributos) | público |
| `GET /api/me` · `GET /api/me/active-room` · `POST /api/rooms` | sessão |
| `GET/PATCH /api/admin/config` · `GET/POST /api/admin/characters` · `GET/PATCH/DELETE /api/admin/characters/:id` · `PATCH …/:id/status` | admin |

## Protocolo WebSocket

Cliente → servidor: `{ "id": "m1", "t": "<evento>", "d": <payload> }` (máx. 4 KB; maior fecha a conexão com 1009).
Resposta (ack): `{ "id": "m1", "ok": true, ... }` ou `{ "id": "m1", "ok": false, "error": "CODIGO" }`.
Eventos do servidor: `{ "t": "room:state", "d": RoomView }`, `{ "t": "room:closed", "d": { code, reason } }`,
na fila: `{ "t": "queue:matched", "d": { code } }`, `{ "t": "queue:error", "d": { error } }`.

| Evento | Payload | Quem |
|---|---|---|
| `room:resync` · `room:leave` · `room:start` · `room:close` | — | membro / anfitrião |
| `room:settings` | `{ maxPlayers 2–8, roundSeconds 5–300 \| null }` | anfitrião, no lobby |
| `room:kick` | `{ playerId }` | anfitrião, no lobby |
| `game:place` | `{ requestId, drawId, attribute }` | membro; idempotente por `requestId` |
| `ping` | — | qualquer; resposta `{ serverNow }` (RTT) |

Entrar na sala = abrir `/ws/room/:code` (membro reconecta; novo entra só no lobby). Recusas chegam como
`room:closed` + fechamento com código 4000 e o motivo (`UNAUTHORIZED`, `ROOM_FULL`, `WRONG_PHASE`, `ALREADY_IN_ROOM`…).
Criar sala: `POST /api/rooms`. Retomar após recarregar: `GET /api/me/active-room`.

## Rodar localmente (sem conta Cloudflare)

O site agora fala **só com o Worker** (o NestJS não é mais usado por ele). Dois terminais:

```powershell
copy apps\worker\.dev.vars.example apps\worker\.dev.vars   # uma vez; defina ADMIN_USERNAME e ADMIN_PASSWORD (mín. 12)
npm run db:migrate:local -w @anime-rank/worker               # uma vez (e a cada migração nova)
npm run dev -w @anime-rank/worker                            # terminal 1: Worker em :8787
```

```powershell
npm run dev -w @anime-rank/web                               # terminal 2: site em http://localhost:3000
```

Em desenvolvimento o site chama o Worker no **mesmo host da página** na porta 8787, então `http://localhost:3000` e
`http://127.0.0.1:3000` são dois jogadores diferentes no mesmo PC (cada host tem seu cookie). Personagens: importe do Mongo
(seção abaixo) ou cadastre no `/admin`. Testes: `npm test -w @anime-rank/worker` (runtime real via Miniflare).

**Voltar ao backend antigo** (rollback): o commit `d2243e2` é a última versão em que o site usa o NestJS + Socket.IO;
o NestJS e o Mongo continuam intactos.

## Site servido pelo Worker (fase 8)

- `next build` gera arquivos estáticos em `apps/web/out` (`output: "export"`); o Worker os serve pelo binding `ASSETS`.
  Só `/api/*`, `/ws/*` e links antigos `/room/CODIGO` (redirecionados para `/room?code=CODIGO`) passam pelo código do Worker.
- Site, API e WebSocket na **mesma origem**: sem CORS, cookie `SameSite=Strict`, CSRF barrado pela origem.
- Cabeçalhos de segurança dos arquivos em `apps/web/public/_headers` (CSP, `X-Frame-Options: DENY`, `nosniff`…).
- Para testar como em produção, localmente: `npm run build -w @anime-rank/worker` e depois `npm run dev -w @anime-rank/worker`
  → tudo em `http://localhost:8787` (segundo jogador: `http://127.0.0.1:8787`).

## Publicar no Cloudflare

Conta grátis do Cloudflare. Todos os comandos dentro de `apps/worker`:

```powershell
cd apps/worker
npx wrangler login                                      # abre o navegador para autorizar
npx wrangler d1 create anime-clash                      # copie o database_id para wrangler.jsonc
npm run db:migrate:remote                               # cria as tabelas no D1 de produção
npx wrangler secret put ADMIN_USERNAME                  # seu usuário de admin
npx wrangler secret put ADMIN_PASSWORD                  # senha forte, mín. 12 caracteres
npm run deploy                                          # compila o site e publica: https://anime-clash.<sua-conta>.workers.dev
```

Personagens em produção: importe do Mongo (seção abaixo, com `--remote`) ou cadastre no `/admin`.

## Migrar os dados do Mongo (fase 6)

Não apaga nada no Mongo. Gere o SQL, importe e confira as contagens antes de desligar qualquer coisa:

```powershell
npm run build -w @anime-rank/api
$env:MONGO_URI = "mongodb://..."                      # Atlas ou o Mongo local
node apps/api/dist/scripts/export-to-d1.js           # gera d1-import.sql na raiz (fora do git)
cd apps/worker; npx wrangler d1 execute anime-clash --local --file ../../d1-import.sql; cd ../..   # produção: --remote
node apps/api/dist/scripts/export-to-d1.js --verify  # produção: --verify --remote
```

A conferência compara usuários, personagens, configuração, partidas e histórico. Se algo não bater, termina com erro e avisa
para não desligar o Mongo. Testado com o Mongo local: 18 usuários, 90 personagens, 7 partidas e 14 linhas de histórico conferidos.

## Riscos e decisões pendentes

1. **Login com senha**: decidido, só convidado + admin por token. Se um dia quiser contas com senha, calcule o hash dentro de um
   Durable Object (até 30 s de CPU por chamada; Workers grátis têm 10 ms).
2. **Next.js no Cloudflare**: decidido, exportação estática servida pelo Worker (o site é 100% cliente). Se um dia precisar de
   renderização no servidor, as opções são vinext (recomendado pelo Cloudflare) ou OpenNext.
3. **`database_id` do D1** em `wrangler.jsonc` é um marcador; o real sai de `wrangler d1 create anime-clash` no deploy.
4. **Limites grátis** (100 mil requisições/dia em Workers e em DOs; 13 mil GB-s/dia de DO): a hibernação de WebSocket evita cobrar sala parada.
   Mensagens WebSocket recebidas contam como requisições (fração), então uma partida de 2 jogadores usa poucas dezenas.
