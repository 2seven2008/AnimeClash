import type { MatchmakerDO } from './matchmaker';
import type { RoomDO } from './room';

export interface Env {
  DB: D1Database;
  /** Arquivos do site (apps/web/out). */
  ASSETS: Fetcher;
  ROOMS: DurableObjectNamespace<RoomDO>;
  MATCHMAKER: DurableObjectNamespace<MatchmakerDO>;
  /** Segredo do login de admin (mín. 32 caracteres). Sem ele, o login de admin fica desligado. */
  ADMIN_TOKEN?: string;
  /** Só desenvolvimento: origens extras aceitas (site em next dev). Produção usa a mesma origem do Worker. */
  WEB_ORIGIN?: string;
  DISCONNECT_GRACE_SECONDS?: string;
  MATCHMAKING_SIZE?: string;
  MATCHMAKING_ROUND_SECONDS?: string;
}
