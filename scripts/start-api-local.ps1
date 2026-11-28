# Sobe a API apontando para o MongoDB local (npm run dev-db -w @anime-rank/api) em vez do Atlas do .env.
$env:MONGO_URI = 'mongodb://127.0.0.1:27017/anime-rank'
$env:WEB_ORIGIN = 'http://localhost:3000,http://127.0.0.1:3000'
npm start -w '@anime-rank/api'
