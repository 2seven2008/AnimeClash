-- Tentativas erradas de login do admin, para bloquear quem tenta adivinhar a senha (5 erros / 15 min por IP).
CREATE TABLE login_failures (
  ip TEXT    NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX login_failures_ip ON login_failures (ip, at);
