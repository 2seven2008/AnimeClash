-- Esquema inicial do D1. Espelha as coleções do Mongo (users, characters, game_config, match_audits)
-- mais a sala ativa de cada jogador (antes no Redis). Estado de partida em andamento NÃO fica aqui: fica no Durable Object.

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT UNIQUE,              -- NULL para convidados
  nickname      TEXT NOT NULL UNIQUE,
  password_hash TEXT,                     -- NULL para convidados
  role          TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin')),
  guest         INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL
);

CREATE TABLE characters (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  anime         TEXT NOT NULL,
  description   TEXT NOT NULL DEFAULT '',
  image_url     TEXT,
  image_license TEXT,
  rarity        TEXT NOT NULL CHECK (rarity IN ('comum','incomum','raro','epico','lendario','mitico','secreto')),
  tags          TEXT NOT NULL DEFAULT '[]', -- JSON
  categories    TEXT NOT NULL DEFAULT '[]', -- JSON
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','review','approved')),
  version       INTEGER NOT NULL DEFAULT 1,
  -- atributos secretos: só lidos pelo servidor ao revelar e pelo admin
  forca         INTEGER NOT NULL CHECK (forca BETWEEN 0 AND 100),
  velocidade    INTEGER NOT NULL CHECK (velocidade BETWEEN 0 AND 100),
  resistencia   INTEGER NOT NULL CHECK (resistencia BETWEEN 0 AND 100),
  inteligencia  INTEGER NOT NULL CHECK (inteligencia BETWEEN 0 AND 100),
  habilidade    INTEGER NOT NULL CHECK (habilidade BETWEEN 0 AND 100),
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  UNIQUE (name, anime)
);
CREATE INDEX characters_status ON characters (status);

CREATE TABLE game_config (
  key   TEXT PRIMARY KEY,                 -- 'default'
  value TEXT NOT NULL                     -- JSON { rarityWeights, rankThresholds, effects }
);

CREATE TABLE match_audits (
  match_id    TEXT PRIMARY KEY,
  code        TEXT NOT NULL,
  record      TEXT NOT NULL,              -- JSON completo (semente, sorteios, escolhas, resultado)
  finished_at INTEGER NOT NULL
);

-- Uma linha por jogador por partida: alimenta histórico e ranking sem abrir o JSON.
CREATE TABLE match_players (
  match_id    TEXT NOT NULL REFERENCES match_audits (match_id),
  user_id     TEXT NOT NULL,
  nickname    TEXT NOT NULL,
  average     REAL NOT NULL,
  rank        TEXT NOT NULL,
  won         INTEGER NOT NULL,
  finished_at INTEGER NOT NULL,
  PRIMARY KEY (match_id, user_id)
);
CREATE INDEX match_players_user ON match_players (user_id, finished_at DESC);

CREATE TABLE active_rooms (
  user_id TEXT PRIMARY KEY,
  code    TEXT NOT NULL
);
