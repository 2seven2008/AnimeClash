# Colocar o Anime Clash online (grátis)

Tudo roda na **Cloudflare, plano grátis, sem cartão de crédito**: o site, a API, as salas em tempo real e o banco de
dados ficam num único Worker. No fim você tem um link `https://anime-clash.<seu-nome>.workers.dev` para mandar aos amigos.

Tempo: uns 15 minutos. Todos os comandos são para o PowerShell, na pasta do projeto.

---

## 1. O que você precisa

- **Node.js 20 ou mais novo** (você já tem: é o que roda o projeto localmente).
- **Uma conta grátis na Cloudflare**: crie em <https://dash.cloudflare.com/sign-up> (só e-mail e senha).
- As dependências do projeto instaladas (`npm install` na raiz, se ainda não fez).

## 2. Entrar na sua conta pelo terminal

```powershell
cd apps\worker
npx wrangler login
```

Abre o navegador pedindo para autorizar o Wrangler (a ferramenta da Cloudflare). Clique em **Allow**.
Na primeira vez, o painel da Cloudflare pode pedir para escolher um subdomínio `workers.dev`: ele vira a parte
`<seu-nome>` do link final.

## 3. Criar o banco de dados

```powershell
npx wrangler d1 create anime-clash
```

A resposta mostra um bloco com `"database_id": "xxxxxxxx-xxxx-..."`. Se o Wrangler perguntar se deve adicionar a
configuração sozinho, responda **não** (ela já existe). Abra `apps/worker/wrangler.jsonc` e troque o
`database_id` cheio de zeros por esse valor:

```jsonc
{ "binding": "DB", "database_name": "anime-clash", "database_id": "COLE-AQUI-O-SEU-ID", "migrations_dir": "migrations" }
```

Depois crie as tabelas:

```powershell
npm run db:migrate:remote
```

Responda `y` se perguntar se quer aplicar as migrações.

## 4. Criar o seu login de admin

```powershell
npx wrangler secret put ADMIN_USERNAME
npx wrangler secret put ADMIN_PASSWORD
```

Cada comando pede o valor (não aparece na tela enquanto digita). A senha precisa ter **pelo menos 12 caracteres**;
sem isso o login do admin recusa tudo. Use uma senha diferente da do seu PC local.

> Se o Wrangler disser que o Worker ainda não existe e oferecer criá-lo, responda **y**.

## 5. Publicar

```powershell
npm run deploy
```

Isso compila o site e envia tudo. No fim aparece o link, algo como
`https://anime-clash.<seu-nome>.workers.dev`. Já dá para abrir, mas ainda **não há personagens**: falta o passo 6.

## 6. Levar os personagens (e a aparência que você configurou)

Os 90 personagens, com as imagens, estão no banco do seu PC. Copie para o banco online:

```powershell
npx wrangler d1 export anime-clash --local --table characters --table game_config --no-schema --output ..\..\d1-import.sql
npx wrangler d1 execute anime-clash --remote --file ..\..\d1-import.sql
```

O primeiro comando gera o arquivo `d1-import.sql` na raiz (ele não vai para o Git); o segundo envia para o banco
online. `game_config` leva junto os efeitos, cores, molduras e textos que você ajustou no painel local.
Rode isso **uma vez só**: rodar de novo dá erro de item duplicado.

Pronto: abra o link, crie uma sala e mande o código para um amigo.
O painel fica em `https://anime-clash.<seu-nome>.workers.dev/admin`, com o usuário e a senha do passo 4.

---

## Atualizar depois de mudar o código

```powershell
cd apps\worker
npm run deploy
```

Se a mudança trouxe uma migração nova (arquivo novo em `apps/worker/migrations`), rode antes `npm run db:migrate:remote`.
Personagens e aparência editados no painel online ficam salvos no banco online: o deploy não apaga nada.

## Trocar a senha do admin

```powershell
cd apps\worker
npx wrangler secret put ADMIN_PASSWORD
```

Vale na hora, sem novo deploy.

## Quanto aguenta de graça

O plano grátis tem limites diários (pedidos ao Worker, às salas e leituras do banco) que zeram todo dia. Para um jogo
entre amigos sobra muito. Se um dia passar do limite, o site para de responder até o dia seguinte; nada é cobrado
sem você colocar um cartão. Limites atuais: <https://developers.cloudflare.com/workers/platform/pricing/>.

## Se algo der errado

| Sintoma | O que fazer |
|---|---|
| `Authentication error` / pede login | `npx wrangler login` de novo. |
| `database_id` inválido ou `D1 binding not found` | Confira o ID no `wrangler.jsonc` (passo 3). `npx wrangler d1 list` mostra o ID certo. |
| Partida não começa: "Não há personagens suficientes aprovados" | Faltou o passo 6. |
| Login do admin sempre "Usuário ou senha incorretos" | Senha com menos de 12 caracteres, ou segredo não criado: refaça o passo 4. |
| "Muitas tentativas erradas" | 5 erros seguidos bloqueiam aquele IP por 15 minutos. Espere. |
| Ver erros do servidor ao vivo | `npx wrangler tail` (deixe rodando e use o site). |

## Usar um domínio próprio (opcional)

Se você tiver um domínio na Cloudflare, no painel vá em **Workers & Pages → anime-clash → Settings → Domains & Routes
→ Add → Custom domain**. O domínio custa dinheiro; o `workers.dev` continua grátis.
