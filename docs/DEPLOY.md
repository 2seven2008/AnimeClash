# Colocar o jogo online (grátis): Render + MongoDB Atlas

> **Desatualizado.** O site agora é exportado estático e conversa só com o Worker do Cloudflare.
> Para publicar, siga [MIGRACAO-CLOUDFLARE.md › Publicar no Cloudflare](MIGRACAO-CLOUDFLARE.md#publicar-no-cloudflare).
> Este guia só vale para o backend antigo (NestJS), usado como caminho de volta a partir do commit `d2243e2`.

Resultado: um site `https://anime-clash-web.onrender.com` onde você cria uma sala e manda o link para os amigos.

| Peça | Onde | Plano |
|---|---|---|
| Site (Next.js) | Render — `anime-clash-web` | Free |
| API + WebSocket (NestJS) | Render — `anime-clash-api` | Free |
| Estado das salas | Render Key Value — `anime-clash-kv` | Free |
| Banco | MongoDB Atlas | M0 (free) |

> **Plano grátis do Render:** os serviços "dormem" após ~15 min sem uso. O primeiro acesso depois disso leva ~1 minuto para acordar. Partidas em andamento mantêm a API acordada.

## 1. MongoDB Atlas

1. No cluster, **Database Access** → crie um usuário com **senha forte** (gere uma aleatória).
2. **Network Access** → *Add IP Address* → `0.0.0.0/0` (o Render grátis não tem IP fixo; a senha forte é a proteção).
3. **Connect → Drivers** → copie a string `mongodb+srv://USUARIO:SENHA@.../anime-rank?retryWrites=true&w=majority`.
   Coloque o nome do banco (`anime-rank`) antes do `?`.

## 2. Código no GitHub

O Render faz deploy a partir de um repositório. Crie um repositório **privado** no GitHub e envie o projeto
(o `.gitignore` já impede o envio de `.env`, `.env.local`, `node_modules`, `dist` e `.dev-db`).

O repositório local já existe (branch `main`). Depois de criar o repositório vazio no GitHub:

```powershell
git remote add origin https://github.com/SEU_USUARIO/anime-clash.git
git push -u origin main
```

## 3. Render (Blueprint)

1. Em <https://dashboard.render.com> → **New → Blueprint** → escolha o repositório. O Render lê o `render.yaml`.
2. Ele pede as variáveis marcadas como `sync: false`:
   - `MONGO_URI` → a string do Atlas (passo 1).
   - `WEB_ORIGIN` → `https://anime-clash-web.onrender.com`
   - `NEXT_PUBLIC_API_URL` → `https://anime-clash-api.onrender.com`

   Se algum nome estiver ocupado, o Render adiciona um sufixo (ex.: `anime-clash-web-ab12`). Confira as URLs reais
   nos serviços e, se forem diferentes, corrija as duas variáveis e clique em **Manual Deploy** nos dois serviços
   (o site precisa ser reconstruído porque a URL da API entra no build).
3. `JWT_SECRET` é gerado automaticamente; `REDIS_URL` é ligado ao Key Value automaticamente.
4. Aguarde o build (5–10 min na primeira vez). Teste `https://anime-clash-api.onrender.com/health` → `{"ok":true,"db":"up"}`.

## 4. Personagens

O jogo só sorteia personagens **aprovados**. Para carregar o catálogo inicial (90 personagens, só inclui quem ainda não existe),
rode no seu computador apontando para o Atlas:

```powershell
npm run build -w @anime-rank/api
$env:MONGO_URI = "mongodb+srv://..."   # a mesma do Render
npm run seed-catalog -w @anime-rank/api
```

Os valores de `apps/api/scripts/catalog-data.ts` são uma **proposta inicial** baseada em `docs/BALANCEAMENTO.md`; revise à vontade.
Editar o arquivo e rodar de novo **não altera** quem já existe — para isso use o painel `/admin/characters`.

Admin (opcional, para o painel):

```powershell
$env:ADMIN_EMAIL = "voce@exemplo.com"; $env:ADMIN_NICKNAME = "admin"; $env:ADMIN_PASSWORD = "uma-senha-longa-de-verdade"
npm run create-admin -w @anime-rank/api
```

## 5. Jogar

Abra o site → **Jogar agora** (só apelido) → **Criar sala para amigos** → **Copiar link de convite** e envie.
Quem abrir o link entra com um apelido e cai direto na sala.

## Rodar localmente (sem Docker)

```powershell
npm install
npm run build:shared; npm run build -w @anime-rank/api
npm run dev-db -w @anime-rank/api                 # terminal 1: MongoDB local em 127.0.0.1:27017
```

```powershell
$env:MONGO_URI = "mongodb://127.0.0.1:27017/anime-rank"; npm run seed-catalog -w @anime-rank/api
$env:MONGO_URI = "mongodb://127.0.0.1:27017/anime-rank"; npm start -w @anime-rank/api   # terminal 2
```

```powershell
npm run dev -w @anime-rank/web                     # terminal 3: http://localhost:3000
```

Para simular um 2º jogador no mesmo PC, abra `http://127.0.0.1:3000` (outro endereço = outra sessão) e
inclua essa origem em `WEB_ORIGIN` (`http://localhost:3000,http://127.0.0.1:3000`).
