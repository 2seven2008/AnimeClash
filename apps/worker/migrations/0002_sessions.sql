-- Sessões de login. Guardamos só o SHA-256 do token: quem lê o banco não consegue usar a sessão.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users (id),
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);
