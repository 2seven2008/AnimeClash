# Segurança: ameaças, defesas e como foram testadas

Princípio: **o servidor é a única autoridade**. O cliente só envia intenções (`drawId` + atributo) e só recebe visões filtradas.

| Ameaça | Defesa | Teste |
|---|---|---|
| Ler atributos antes do fim | `attributes` é `select:false`; `RoomView` não tem campo para eles (o tipo impede em compilação); personagem público montado por allowlist; atributos só saem em `result`, que só existe com a partida encerrada | `game.e2e` (varre todos os payloads/acks pré-fim; mutação deliberada de vazamento é detectada), `security.spec` |
| Escolher/forjar sorteio | Sorteio no servidor com CSPRNG; cliente nunca envia `characterId` (campo extra é rejeitado); `drawId` opaco por sorteio | `game.e2e` "adulteração" |
| Reusar personagem / slot | `PlayerBoard` valida; sem repetição na partida inteira | `board.spec`, `game-room.spec`, `game.e2e` |
| Duplicar requisição / corrida | Idempotência por `requestId`; lock por sala (memória ou Redis `SET NX PX` + Lua) | `board.spec`, `game.e2e` "concorrência", `redis-store.spec` |
| Ver sala/jogador alheio | Estado por `userId` do JWT; não-membro não recebe nada; ações exigem sala ativa e papel (anfitrião) | `game.e2e` "controle de acesso" |
| Admin indevido | Cadastro público sempre `player`; admin só por script; `/admin/*` com JWT + role | `security.spec` |
| Flood | Rate limit REST (Throttler) e por conexão WS (token bucket) | `game.e2e` "abuso" |
| Resultado adulterado depois | Compromisso SHA-256 publicado no início; semente revelada no fim; auditoria com pool, pesos, sorteios, escolhas e snapshot de valores/versão. Verificável no navegador | `draw.spec`, `game-room.spec`, `web/test/lib.test.ts` |
| Desconexão/saída | Reconexão restaura estado idêntico; offline além da tolerância é jogado automaticamente (atributo escolhido pela semente) | `game.e2e` "reconexão", `game-room.spec` |

## Não coberto / a verificar por você
- Comportamento com Mongo real (índices únicos, `select:false` em consulta real, agregação do ranking, auditoria).
- Pentest externo, headers de segurança (helmet/CSP), HTTPS/WSS e CORS do ambiente de produção.
- Múltiplas instâncias da API (ver limitações no README).
- Quem controla o servidor conhece a semente durante a partida (limite inerente ao commit-reveal com servidor confiável).
